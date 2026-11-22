import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMITS } from '@aquora/contracts';
import { lastValueFrom, of, throwError } from 'rxjs';
import { AppError } from '../errors/app-error';
import {
  RATE_LIMIT_METADATA,
  RateLimitInterceptor,
  RateLimitStore,
  rateLimitSubject,
} from './rate-limit';

function context(
  key: string | undefined,
  req: { ip?: string; user?: { id: string } },
) {
  const headers: Record<string, string> = {};
  const handler = () => undefined;
  if (key) Reflect.defineMetadata(RATE_LIMIT_METADATA, key, handler);
  const ctx = {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({
        setHeader: (name: string, value: string) => {
          headers[name] = value;
        },
      }),
    }),
  } as unknown as ExecutionContext;
  return { ctx, headers };
}

const ok: CallHandler = { handle: () => of('ok') };
const notFound: CallHandler = {
  handle: () =>
    throwError(() => new AppError('ROOM_NOT_FOUND', 'Không có phòng.')),
};

function setup(start = 1_000_000) {
  const interceptor = new RateLimitInterceptor(new Reflector());
  let now = start;
  interceptor.now = () => now;
  return {
    interceptor,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('RateLimitStore', () => {
  it('đếm trong cửa sổ, hết cửa sổ thì về 0 và báo số giây còn lại', () => {
    const store = new RateLimitStore();
    store.add('k', 60, 0);
    store.add('k', 60, 1000);
    expect(store.peek('k', 1500)).toEqual({ count: 2, retryAfter: 59 });
    expect(store.peek('k', 60_000)).toEqual({ count: 0, retryAfter: 0 });
  });
});

describe('RateLimitInterceptor (F37, NFR-10, RB-70)', () => {
  it('route không gắn @RateLimit thì không đếm', async () => {
    const { interceptor } = setup();
    const { ctx } = context(undefined, { ip: '1.1.1.1' });
    for (let i = 0; i < 50; i++)
      await expect(lastValueFrom(interceptor.intercept(ctx, ok))).resolves.toBe(
        'ok',
      );
  });

  it('vượt ngưỡng theo tài khoản thì 429 RATE_LIMITED kèm Retry-After; tài khoản khác không bị ảnh hưởng', async () => {
    const { interceptor, advance } = setup();
    const rule = RATE_LIMITS.exportData;
    const a = context('exportData', { ip: '1.1.1.1', user: { id: 'acc-a' } });
    for (let i = 0; i < rule.limit; i++)
      await lastValueFrom(interceptor.intercept(a.ctx, ok));

    advance(1000);
    expect(() => interceptor.intercept(a.ctx, ok)).toThrow(
      expect.objectContaining({ code: 'RATE_LIMITED' }),
    );
    expect(a.headers['Retry-After']).toBe(String(rule.windowSeconds - 1));

    const b = context('exportData', { ip: '1.1.1.1', user: { id: 'acc-b' } });
    await expect(lastValueFrom(interceptor.intercept(b.ctx, ok))).resolves.toBe(
      'ok',
    );

    advance(rule.windowSeconds * 1000);
    await expect(lastValueFrom(interceptor.intercept(a.ctx, ok))).resolves.toBe(
      'ok',
    );
  });

  it('joinRoom chỉ đếm lần gọi lỗi 4xx: cả lớp chung IP vào phòng thành công không bị chặn', async () => {
    const { interceptor } = setup();
    const rule = RATE_LIMITS.joinRoom;
    const { ctx } = context('joinRoom', { ip: '10.0.0.1' });

    for (let i = 0; i < rule.limit * 5; i++)
      await lastValueFrom(interceptor.intercept(ctx, ok));

    for (let i = 0; i < rule.limit; i++)
      await expect(
        lastValueFrom(interceptor.intercept(ctx, notFound)),
      ).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });

    expect(() => interceptor.intercept(ctx, ok)).toThrow(
      expect.objectContaining({ code: 'RATE_LIMITED' }),
    );
    const other = context('joinRoom', { ip: '10.0.0.2' });
    await expect(
      lastValueFrom(interceptor.intercept(other.ctx, ok)),
    ).resolves.toBe('ok');
  });

  it('quy tắc theo tài khoản mà chưa đăng nhập thì đếm theo IP', () => {
    expect(
      rateLimitSubject(RATE_LIMITS.resendEmail, { ip: '2.2.2.2' } as never),
    ).toBe('ip:2.2.2.2');
    expect(
      rateLimitSubject(RATE_LIMITS.resendEmail, {
        ip: '2.2.2.2',
        user: { id: 'acc' },
      } as never),
    ).toBe('account:acc');
  });
});
