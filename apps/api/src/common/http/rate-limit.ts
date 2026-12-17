import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  Optional,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  RATE_LIMITS,
  type ProblemDetails,
  type RateLimitKey,
  type RateLimitRule,
} from '@classail/contracts';
import type { NextFunction, Request, Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import {
  type Observable,
  catchError,
  from,
  map,
  mergeMap,
  throwError,
} from 'rxjs';
import { RedisService } from '../../infrastructure/redis/redis.service';
import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';

export const RATE_LIMIT_METADATA = 'classail:rate-limit';

/**
 * Giới hạn tần suất của route theo RATE_LIMITS ở @classail/contracts (NFR-10, RB-70). Vượt ngưỡng: 429 RATE_LIMITED,
 * header Retry-After (giây). Nhiều route cùng một khoá thì dùng chung một bộ đếm.
 */
export const RateLimit = (key: RateLimitKey) =>
  SetMetadata(RATE_LIMIT_METADATA, key);

interface Bucket {
  count: number;
  resetAt: number;
}

/** Số lần đã tính trong cửa sổ hiện tại và số giây tới cửa sổ mới. */
export interface RateLimitCount {
  count: number;
  retryAfter: number;
}

/**
 * Bộ đếm cửa sổ cố định. `add` tăng và trả số đếm sau khi tăng trong một thao tác nguyên tử: interceptor quyết định
 * chặn hay cho qua theo đúng giá trị này, nên N request song song không cùng đọc được số đếm cũ (SCRUM-286).
 * `peek` chỉ đọc, dùng cho quy tắc `countOnly: 'failures'` (chưa biết lần gọi có lỗi hay không trước khi chạy).
 */
export interface RateLimitStore {
  peek(key: string, now: number): Promise<RateLimitCount>;
  add(key: string, windowSeconds: number, now: number): Promise<RateLimitCount>;
}

/**
 * Bộ đếm trong bộ nhớ của tiến trình: dùng khi không có Redis (máy dev, một instance). Chạy nhiều instance thì
 * mỗi instance đếm riêng, nên môi trường dùng thật đặt REDIS_URL để dùng RedisRateLimitStore.
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = 0;

  async peek(key: string, now: number): Promise<RateLimitCount> {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) return { count: 0, retryAfter: 0 };
    return {
      count: bucket.count,
      retryAfter: secondsUntil(bucket.resetAt, now),
    };
  }

  /** Đọc và tăng trong cùng một lượt đồng bộ (không có await ở giữa) nên không lời gọi nào chen vào được. */
  async add(
    key: string,
    windowSeconds: number,
    now: number,
  ): Promise<RateLimitCount> {
    this.sweep(now);
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowSeconds * 1000 };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    return {
      count: bucket.count,
      retryAfter: secondsUntil(bucket.resetAt, now),
    };
  }

  /** Bỏ các cửa sổ đã hết hạn, tối đa mỗi phút một lần, để Map không phình mãi. */
  private sweep(now: number): void {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets)
      if (bucket.resetAt <= now) this.buckets.delete(key);
  }
}

/**
 * Bộ đếm ở Redis (F56, ADR-0008): dùng chung giữa các instance và không mất khi API khởi động lại. Khoá
 * `rl:<quy tắc>:<đối tượng>` tự hết hạn theo cửa sổ. Redis lỗi thì cho qua (không chặn người dùng vì hạ tầng hỏng).
 */
export class RedisRateLimitStore implements RateLimitStore {
  constructor(private readonly redis: RedisService) {}

  async peek(key: string): Promise<RateLimitCount> {
    const client = this.redis.client;
    if (!client) return { count: 0, retryAfter: 0 };
    try {
      const result = await client
        .multi()
        .get(`rl:${key}`)
        .pttl(`rl:${key}`)
        .exec();
      const count = Number(result?.[0]?.[1] ?? 0);
      const ttl = Number(result?.[1]?.[1] ?? -1);
      if (!count || ttl <= 0) return { count: 0, retryAfter: 0 };
      return { count, retryAfter: Math.max(1, Math.ceil(ttl / 1000)) };
    } catch (e) {
      this.redis.logError(e);
      return { count: 0, retryAfter: 0 };
    }
  }

  /**
   * MULTI/EXEC chạy liền ba lệnh, không lệnh của client khác chen vào: NX chỉ đặt hạn ở lần đầu của cửa sổ, INCR trả
   * số đếm sau khi tăng (mỗi lời gọi song song nhận một số khác nhau), PTTL cho Retry-After.
   */
  async add(key: string, windowSeconds: number): Promise<RateLimitCount> {
    const client = this.redis.client;
    if (!client) return { count: 0, retryAfter: 0 };
    try {
      const result = await client
        .multi()
        .set(`rl:${key}`, '0', 'PX', windowSeconds * 1000, 'NX')
        .incr(`rl:${key}`)
        .pttl(`rl:${key}`)
        .exec();
      const failed = result?.find(([err]) => err)?.[0];
      if (failed) throw failed;
      const count = Number(result?.[1]?.[1] ?? 0);
      const ttl = Number(result?.[2]?.[1] ?? -1);
      return {
        count,
        retryAfter:
          ttl > 0 ? Math.max(1, Math.ceil(ttl / 1000)) : windowSeconds,
      };
    } catch (e) {
      this.redis.logError(e);
      return { count: 0, retryAfter: 0 };
    }
  }
}

function secondsUntil(resetAt: number, now: number): number {
  return Math.max(1, Math.ceil((resetAt - now) / 1000));
}

type RateLimitedRequest = Request & { user?: AuthUser };

/**
 * Interceptor toàn cục: chạy sau guard xác thực (biết tài khoản) và trước interceptor đọc file của route
 * (vượt ngưỡng thì không nhận file). Quy tắc `by: 'account'` mà người gọi chưa đăng nhập thì đếm theo IP.
 * Quy tắc `countOnly: 'failures'` chỉ tính lần gọi bị lỗi 4xx (dò PIN), để cả lớp chung một IP vẫn vào được.
 * Quy tắc `countOnly: 'created'` chỉ tính lần gọi trả 201; route đặt 200 khi trả lại bản ghi đã có thì không tính.
 */
@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  readonly store: RateLimitStore;
  /** Đồng hồ của bộ đếm; test gán lại để không phải chờ hết cửa sổ. */
  now: () => number = Date.now;

  constructor(
    private readonly reflector: Reflector,
    @Optional() redis?: RedisService,
  ) {
    this.store = redis?.isConfigured
      ? new RedisRateLimitStore(redis)
      : new MemoryRateLimitStore();
  }

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const name = this.reflector.getAllAndOverride<RateLimitKey | undefined>(
      RATE_LIMIT_METADATA,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!name) return next.handle();

    const rule: RateLimitRule = RATE_LIMITS[name];
    const req = ctx.switchToHttp().getRequest<RateLimitedRequest>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const key = `${name}:${rateLimitSubject(rule, req)}`;
    const now = this.now();

    const reject = (retryAfter: number) => {
      res.setHeader('Retry-After', String(retryAfter));
      return throwError(
        () =>
          new AppError(
            'RATE_LIMITED',
            `Bạn thao tác quá nhanh, thử lại sau ${retryAfter} giây.`,
          ),
      );
    };

    // Chỉ đếm lần tạo mới (201): lần trả lại bản ghi đã có (200, như bấm Chơi lại vào phòng CHỜ cũ) không tính. Kiểm
    // số đếm trước rồi tăng sau khi thành công, nên vài request song song có thể vượt ngưỡng một chút, như `failures`.
    if (rule.countOnly === 'created')
      return from(this.store.peek(key, now)).pipe(
        mergeMap(({ count, retryAfter }) => {
          if (count >= rule.limit) return reject(retryAfter);
          return next
            .handle()
            .pipe(
              mergeMap((body: unknown) =>
                from(
                  res.statusCode === 201
                    ? this.store.add(key, rule.windowSeconds, this.now())
                    : Promise.resolve(),
                ).pipe(map(() => body)),
              ),
            );
        }),
      );

    // Đếm mọi lần gọi: tăng trước rồi kiểm số đếm vừa nhận, nên N request song song chỉ đúng `limit` lần qua.
    if (rule.countOnly === undefined)
      return from(this.store.add(key, rule.windowSeconds, now)).pipe(
        mergeMap(({ count, retryAfter }) =>
          count > rule.limit ? reject(retryAfter) : next.handle(),
        ),
      );

    // Chỉ đếm lần lỗi: chưa chạy thì chưa biết có lỗi không, nên kiểm số lần lỗi đã có rồi mới chạy. Tăng trước (rồi
    // trả lại khi thành công) sẽ chặn nhầm cả lớp vào phòng cùng lúc chung một IP, đúng điều quy tắc này tránh.
    return from(this.store.peek(key, now)).pipe(
      mergeMap(({ count, retryAfter }) => {
        if (count >= rule.limit) return reject(retryAfter);
        return next.handle().pipe(
          catchError((err: unknown) => {
            const counted =
              err instanceof AppError && err.status >= 400 && err.status < 500;
            return from(
              counted
                ? this.store.add(key, rule.windowSeconds, this.now())
                : Promise.resolve(),
            ).pipe(mergeMap(() => throwError(() => err)));
          }),
        );
      }),
    );
  }
}

/** Đối tượng bị đếm: tài khoản nếu quy tắc theo tài khoản và đã đăng nhập, còn lại là IP. */
export function rateLimitSubject(
  rule: RateLimitRule,
  req: RateLimitedRequest,
): string {
  if (rule.by === 'account' && req.user) return `account:${req.user.id}`;
  return `ip:${req.ip ?? req.socket?.remoteAddress ?? 'unknown'}`;
}

// ---------- Lớp biên Cloudflare (F82): IP thật của người gọi, chặn gọi thẳng vào Render ----------

/** Header bí mật Cloudflare gắn vào mọi request (Transform Rule, docs/production.md mục 1.2b). */
export const EDGE_SECRET_HEADER = 'x-classail-edge-secret';
/**
 * Tên header cũ trước khi đổi tên kỹ thuật sang Classail (17/12/2026). Vẫn nhận để API không chặn hết request khi
 * Transform Rule của Cloudflare chưa đổi sang `X-Classail-Edge-Secret`; bỏ sau khi staging và production đã đổi.
 */
export const LEGACY_EDGE_SECRET_HEADER = 'x-aquora-edge-secret';
/** Header Cloudflare ghi IP của người gọi; Cloudflare ghi đè giá trị người gọi tự gửi. */
export const CLOUDFLARE_IP_HEADER = 'cf-connecting-ip';
/** Render kiểm tra sống gọi thẳng vào dịch vụ (không qua Cloudflare) nên route này luôn cho qua. */
export const EDGE_EXEMPT_PATH = '/api/v1/health';

/** Cấu hình lớp biên đọc từ TRUSTED_EDGE và EDGE_SECRET (env.validation.ts). */
export interface TrustedEdgeOptions {
  edge?: 'cloudflare';
  secret?: string;
}

/**
 * IP người gọi do lớp biên báo: CF-Connecting-IP khi TRUSTED_EDGE=cloudflare và header là một IP hợp lệ; không có
 * thì undefined (dùng req.ip theo trust proxy như cũ). Dùng chung cho HTTP và handshake Socket.IO.
 */
export function edgeClientIp(
  headers: IncomingHttpHeaders,
  edge: TrustedEdgeOptions['edge'],
): string | undefined {
  if (edge !== 'cloudflare') return undefined;
  const value = headers[CLOUDFLARE_IP_HEADER];
  const ip = (Array.isArray(value) ? value[0] : value)?.trim();
  return ip && isIP(ip) ? ip : undefined;
}

/** Request có header bí mật đúng không. So bằng băm SHA-256 và timingSafeEqual để không lộ độ dài hay từng ký tự. */
export function hasEdgeSecret(
  headers: IncomingHttpHeaders,
  secret: string,
): boolean {
  const value =
    headers[EDGE_SECRET_HEADER] ?? headers[LEGACY_EDGE_SECRET_HEADER];
  if (typeof value !== 'string' || !value) return false;
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(value), digest(secret));
}

/** Đường dẫn được miễn kiểm header bí mật: chỉ /api/v1/health (không phân biệt hoa thường, bỏ / ở cuối như Express). */
export function isEdgeExempt(path: string): boolean {
  return path.replace(/\/+$/, '').toLowerCase() === EDGE_EXEMPT_PATH;
}

const EDGE_REQUIRED_PROBLEM: ProblemDetails = {
  type: 'https://classail.live/errors/edge-required',
  title: 'Không có quyền',
  status: 403,
  code: 'EDGE_REQUIRED',
  detail: 'Chỉ nhận yêu cầu gửi qua địa chỉ chính thức của Classail.',
};

/**
 * Middleware Express đặt đầu tiên trong main.ts, trước CORS, Swagger và mọi route:
 * - có EDGE_SECRET: thiếu hoặc sai header bí mật thì trả 403 EDGE_REQUIRED (problem+json), trừ /api/v1/health;
 * - TRUSTED_EDGE=cloudflare: req.ip là CF-Connecting-IP, nên khoá giới hạn tần suất (rateLimitSubject), LTI và log
 *   thấy IP của người gọi chứ không phải IP máy chủ Cloudflare.
 * Không đặt cả hai biến (máy dev, e2e) thì trả null: main.ts không gắn gì, hành vi như trước.
 */
export function trustedEdgeMiddleware(
  options: TrustedEdgeOptions,
): ((req: Request, res: Response, next: NextFunction) => void) | null {
  const { edge, secret } = options;
  if (!edge && !secret) return null;
  return (req, res, next) => {
    if (
      secret &&
      !isEdgeExempt(req.path) &&
      !hasEdgeSecret(req.headers, secret)
    ) {
      res
        .status(EDGE_REQUIRED_PROBLEM.status)
        .type('application/problem+json')
        .json(EDGE_REQUIRED_PROBLEM);
      return;
    }
    const ip = edgeClientIp(req.headers, edge);
    // req.ip là getter trên prototype của Express; đặt thuộc tính riêng của request để ghi đè.
    if (ip)
      Object.defineProperty(req, 'ip', {
        value: ip,
        configurable: true,
        enumerable: true,
      });
    next();
  };
}

/**
 * `allowRequest` của Socket.IO (handshake đi thẳng vào engine.io, không qua middleware Express): có EDGE_SECRET thì
 * từ chối handshake thiếu hoặc sai header bí mật. Không đặt EDGE_SECRET thì undefined (Socket.IO nhận mọi handshake).
 * IP người gọi khi bắt tay lấy bằng edgeClientIp(socket.handshake.headers, edge).
 */
export function edgeAllowRequest(
  options: TrustedEdgeOptions,
):
  | ((
      req: IncomingMessage,
      callback: (err: string | null | undefined, success: boolean) => void,
    ) => void)
  | undefined {
  const { secret } = options;
  if (!secret) return undefined;
  return (req, callback) => {
    if (hasEdgeSecret(req.headers, secret)) callback(null, true);
    else callback(EDGE_REQUIRED_PROBLEM.detail, false);
  };
}
