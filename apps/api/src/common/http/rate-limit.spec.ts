import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMITS } from '@aquora/contracts';
import RedisMock from 'ioredis-mock';
import { lastValueFrom, of, throwError } from 'rxjs';
import type { RedisService } from '../../infrastructure/redis/redis.service';
import { ClassesController } from '../../modules/classes/classes.controller';
import { PublicQuizzesController } from '../../modules/public-quizzes/public-quizzes.controller';
import { QuizzesController } from '../../modules/quizzes/quizzes.controller';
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
    await expect(store.add('k', 60, 0)).resolves.toEqual({
      count: 1,
      retryAfter: 60,
    });
    await expect(store.add('k', 60, 1000)).resolves.toEqual({
      count: 2,
      retryAfter: 59,
    });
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
    await expect(one.add('exportData:account:a', 3600)).resolves.toMatchObject({
      count: 1,
    });
    const added = await two.add('exportData:account:a', 3600);
    expect(added.count).toBe(2);
    expect(added.retryAfter).toBeGreaterThan(3590);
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
    await expect(store.add('k', 60)).resolves.toEqual({
      count: 0,
      retryAfter: 0,
    });
    expect(service.logError).toHaveBeenCalledTimes(2);
  });

  it('nhiều lần tăng song song nhận số đếm khác nhau, không lần nào đọc trùng (SCRUM-286)', async () => {
    const store = new RedisRateLimitStore(redisService(new RedisMock()));
    const counts = await Promise.all(
      Array.from({ length: 10 }, () => store.add('exportData:account:p', 60)),
    );
    expect(counts.map((c) => c.count).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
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

  it('nhiều request song song chỉ cho đúng limit lần qua, bộ đếm trong bộ nhớ (SCRUM-286)', async () => {
    const { interceptor } = setup();
    const rule = RATE_LIMITS.exportData;
    const { ctx } = context('exportData', { ip: '1.1.1.1', user: { id: 'p' } });
    const results = await Promise.allSettled(
      Array.from({ length: rule.limit * 4 }, () =>
        lastValueFrom(interceptor.intercept(ctx, ok)),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(
      rule.limit,
    );
    for (const r of results.filter((r) => r.status === 'rejected'))
      expect((r as PromiseRejectedResult).reason).toMatchObject({
        code: 'RATE_LIMITED',
      });
  });

  it('nhiều request song song chỉ cho đúng limit lần qua, bộ đếm ở Redis (SCRUM-286)', async () => {
    const interceptor = new RateLimitInterceptor(new Reflector(), {
      client: new RedisMock(),
      isConfigured: true,
      logError: jest.fn(),
    } as unknown as RedisService);
    const rule = RATE_LIMITS.exportData;
    // ioredis-mock dùng chung dữ liệu giữa các client: tài khoản riêng để không trùng khoá của test khác.
    const { ctx, headers } = context('exportData', {
      ip: '1.1.1.1',
      user: { id: 'parallel-redis' },
    });
    const results = await Promise.allSettled(
      Array.from({ length: rule.limit * 4 }, () =>
        lastValueFrom(interceptor.intercept(ctx, ok)),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(
      rule.limit,
    );
    expect(Number(headers['Retry-After'])).toBeGreaterThan(0);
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

describe('Route có giới hạn tần suất (SCRUM-286)', () => {
  const limitOf = (handler: unknown) =>
    Reflect.getMetadata(RATE_LIMIT_METADATA, handler as object);

  it('tra mã lớp và vào lớp bằng mã đếm lần sai theo IP như dò PIN', () => {
    expect(RATE_LIMITS.joinClass).toEqual(RATE_LIMITS.joinRoom);
    expect(limitOf(ClassesController.prototype.lookupByCode)).toBe('joinClass');
    expect(limitOf(ClassesController.prototype.enroll)).toBe('joinClass');
  });

  it('xuất bản, xuất bản bản sửa và bật công khai (gọi AI kiểm duyệt) đếm theo tài khoản', () => {
    expect(RATE_LIMITS.publishQuiz.by).toBe('account');
    expect(limitOf(QuizzesController.prototype.publish)).toBe('publishQuiz');
    expect(limitOf(QuizzesController.prototype.publishRevision)).toBe(
      'publishQuiz',
    );
    expect(limitOf(QuizzesController.prototype.updateVisibility)).toBe(
      'publishQuiz',
    );
  });

  it('ghi lượt chơi quiz công khai (route mở) đếm theo IP', () => {
    expect(RATE_LIMITS.recordPlay.by).toBe('account');
    expect(limitOf(PublicQuizzesController.prototype.recordPlay)).toBe(
      'recordPlay',
    );
  });
});
