import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMITS } from '@aquora/contracts';
import RedisMock from 'ioredis-mock';
import { lastValueFrom, of, throwError } from 'rxjs';
import type { RedisService } from '../../infrastructure/redis/redis.service';
import { AppError } from '../errors/app-error';
import {
  MemoryRateLimitStore,
  RATE_LIMIT_METADATA,
  RateLimitInterceptor,
  RedisRateLimitStore,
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

describe('MemoryRateLimitStore', () => {
  it('đếm trong cửa sổ, hết cửa sổ thì về 0 và báo số giây còn lại', async () => {
    const store = new MemoryRateLimitStore();
    await store.add('k', 60, 0);
    await store.add('k', 60, 1000);
    await expect(store.peek('k', 1500)).resolves.toEqual({
      count: 2,
      retryAfter: 59,
    });
    await expect(store.peek('k', 60_000)).resolves.toEqual({
      count: 0,
      retryAfter: 0,
    });
  });
});

describe('RedisRateLimitStore (F56)', () => {
  function redisService(client: unknown) {
    return {
      client,
      isConfigured: true,
      logError: jest.fn(),
    } as unknown as RedisService;
  }

  it('đếm bằng khoá rl:<khoá> có hạn theo cửa sổ, dùng chung giữa các instance', async () => {
    const client = new RedisMock();
    const one = new RedisRateLimitStore(redisService(client));
    const two = new RedisRateLimitStore(redisService(client));
    await one.add('exportData:account:a', 3600);
    await two.add('exportData:account:a', 3600);
    const seen = await one.peek('exportData:account:a');
    expect(seen.count).toBe(2);
    expect(seen.retryAfter).toBeGreaterThan(3590);
    expect(await client.pttl('rl:exportData:account:a')).toBeGreaterThan(0);
    await expect(two.peek('exportData:account:b')).resolves.toEqual({
      count: 0,
      retryAfter: 0,
    });
  });

  it('Redis lỗi thì cho qua và ghi log, không chặn người dùng', async () => {
    const broken = {
      multi: () => {
        throw new Error('ECONNREFUSED');
      },
    };
    const service = redisService(broken);
    const store = new RedisRateLimitStore(service);
    await expect(store.peek('k')).resolves.toEqual({ count: 0, retryAfter: 0 });
    await expect(store.add('k', 60)).resolves.toBeUndefined();
    expect(service.logError).toHaveBeenCalledTimes(2);
  });

  it('interceptor dùng Redis khi có REDIS_URL', () => {
    const interceptor = new RateLimitInterceptor(
      new Reflector(),
      redisService(new RedisMock()),
    );
    expect(interceptor.store).toBeInstanceOf(RedisRateLimitStore);
    expect(new RateLimitInterceptor(new Reflector()).store).toBeInstanceOf(
      MemoryRateLimitStore,
    );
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
    await expect(
      lastValueFrom(interceptor.intercept(a.ctx, ok)),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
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

    await expect(
      lastValueFrom(interceptor.intercept(ctx, ok)),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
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
