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
  type RateLimitKey,
  type RateLimitRule,
} from '@aquora/contracts';
import type { Request, Response } from 'express';
import { type Observable, catchError, from, mergeMap, throwError } from 'rxjs';
import { RedisService } from '../../infrastructure/redis/redis.service';
import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';

export const RATE_LIMIT_METADATA = 'aquora:rate-limit';

/**
 * Giới hạn tần suất của route theo RATE_LIMITS ở @aquora/contracts (NFR-10, RB-70). Vượt ngưỡng: 429 RATE_LIMITED,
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

    // Đếm mọi lần gọi: tăng trước rồi kiểm số đếm vừa nhận, nên N request song song chỉ đúng `limit` lần qua.
    if (rule.countOnly !== 'failures')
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
