import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  RATE_LIMITS,
  type RateLimitKey,
  type RateLimitRule,
} from '@aquora/contracts';
import type { Request, Response } from 'express';
import { type Observable, catchError, throwError } from 'rxjs';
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

/**
 * Bộ đếm cửa sổ cố định trong bộ nhớ của tiến trình. Đủ cho một máy chủ API (Render một instance); chạy nhiều
 * instance thì mỗi instance đếm riêng, cần chuyển sang kho dùng chung (docs/operations/runbook.md).
 */
export class RateLimitStore {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = 0;

  /** Số lần đã tính trong cửa sổ hiện tại và số giây đến khi cửa sổ mới bắt đầu. */
  peek(key: string, now: number): { count: number; retryAfter: number } {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) return { count: 0, retryAfter: 0 };
    return {
      count: bucket.count,
      retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  add(key: string, windowSeconds: number, now: number): void {
    this.sweep(now);
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now)
      this.buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    else bucket.count += 1;
  }

  /** Bỏ các cửa sổ đã hết hạn, tối đa mỗi phút một lần, để Map không phình mãi. */
  private sweep(now: number): void {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets)
      if (bucket.resetAt <= now) this.buckets.delete(key);
  }
}

type RateLimitedRequest = Request & { user?: AuthUser };

/**
 * Interceptor toàn cục: chạy sau guard xác thực (biết tài khoản) và trước interceptor đọc file của route
 * (vượt ngưỡng thì không nhận file). Quy tắc `by: 'account'` mà người gọi chưa đăng nhập thì đếm theo IP.
 * Quy tắc `countOnly: 'failures'` chỉ tính lần gọi bị lỗi 4xx (dò PIN), để cả lớp chung một IP vẫn vào được.
 */
@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  private readonly store = new RateLimitStore();
  /** Đồng hồ của bộ đếm; test gán lại để không phải chờ hết cửa sổ. */
  now: () => number = Date.now;

  constructor(private readonly reflector: Reflector) {}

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

    const { count, retryAfter } = this.store.peek(key, now);
    if (count >= rule.limit) {
      res.setHeader('Retry-After', String(retryAfter));
      throw new AppError(
        'RATE_LIMITED',
        `Bạn thao tác quá nhanh, thử lại sau ${retryAfter} giây.`,
      );
    }

    if (rule.countOnly !== 'failures') {
      this.store.add(key, rule.windowSeconds, now);
      return next.handle();
    }
    return next.handle().pipe(
      catchError((err: unknown) => {
        if (err instanceof AppError && err.status >= 400 && err.status < 500)
          this.store.add(key, rule.windowSeconds, this.now());
        return throwError(() => err);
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
