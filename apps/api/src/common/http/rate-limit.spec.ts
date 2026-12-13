import {
  type CallHandler,
  Controller,
  type ExecutionContext,
  Get,
  Req,
  VersioningType,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import type { IncomingMessage } from 'node:http';
import { NodeEnv, validateEnv } from '../../config/env.validation';
import { RATE_LIMITS } from '@aquora/contracts';
import RedisMock from 'ioredis-mock';
import { lastValueFrom, of, throwError } from 'rxjs';
import type { RedisService } from '../../infrastructure/redis/redis.service';
import { ClassesController } from '../../modules/classes/classes.controller';
import { LiveController } from '../../modules/live/live.controller';
import { PublicQuizzesController } from '../../modules/public-quizzes/public-quizzes.controller';
import { QuizzesController } from '../../modules/quizzes/quizzes.controller';
import { AppError } from '../errors/app-error';
import {
  EDGE_SECRET_HEADER,
  MemoryRateLimitStore,
  RATE_LIMIT_METADATA,
  RateLimitInterceptor,
  RedisRateLimitStore,
  type TrustedEdgeOptions,
  edgeAllowRequest,
  edgeClientIp,
  rateLimitSubject,
  trustedEdgeMiddleware,
} from './rate-limit';

function context(
  key: string | undefined,
  req: { ip?: string; user?: { id: string } },
  res: { statusCode?: number } = {},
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
      getResponse: () =>
        Object.assign(res, {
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

  it('createLive chỉ đếm lần tạo phòng mới (201); vào lại phòng CHỜ cũ (200) không tính (RB-129)', async () => {
    const { interceptor } = setup();
    const rule = RATE_LIMITS.createLive;
    const user = { id: 'acc-live' };
    const resumed = context(
      'createLive',
      { ip: '1.1.1.1', user },
      {
        statusCode: 200,
      },
    );
    for (let i = 0; i < rule.limit * 2; i++)
      await expect(
        lastValueFrom(interceptor.intercept(resumed.ctx, ok)),
      ).resolves.toBe('ok');

    const created = context(
      'createLive',
      { ip: '1.1.1.1', user },
      {
        statusCode: 201,
      },
    );
    for (let i = 0; i < rule.limit; i++)
      await expect(
        lastValueFrom(interceptor.intercept(created.ctx, ok)),
      ).resolves.toBe('ok');
    await expect(
      lastValueFrom(interceptor.intercept(created.ctx, ok)),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(Number(created.headers['Retry-After'])).toBeGreaterThan(0);
    // Hết lượt thì cả lần vào lại phòng cũ cũng bị chặn: request bị từ chối trước khi chạy.
    await expect(
      lastValueFrom(interceptor.intercept(resumed.ctx, ok)),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('createLive: lần gọi lỗi không tính', async () => {
    const { interceptor } = setup();
    const { ctx } = context(
      'createLive',
      { user: { id: 'acc-err' } },
      {
        statusCode: 201,
      },
    );
    for (let i = 0; i < RATE_LIMITS.createLive.limit * 2; i++)
      await expect(
        lastValueFrom(interceptor.intercept(ctx, notFound)),
      ).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
    await expect(lastValueFrom(interceptor.intercept(ctx, ok))).resolves.toBe(
      'ok',
    );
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

  it('mở phòng live đếm theo tài khoản (RB-70, RB-128)', () => {
    expect(RATE_LIMITS.createLive.by).toBe('account');
    expect(limitOf(LiveController.prototype.create)).toBe('createLive');
  });

  it('ghi lượt chơi quiz công khai (route mở) đếm theo IP', () => {
    expect(RATE_LIMITS.recordPlay.by).toBe('account');
    expect(limitOf(PublicQuizzesController.prototype.recordPlay)).toBe(
      'recordPlay',
    );
  });
});

// ---------- Lớp biên Cloudflare (F82, SCRUM-337) ----------

const SECRET = 'f'.repeat(64);
const CLOUDFLARE: TrustedEdgeOptions = { edge: 'cloudflare', secret: SECRET };

/** Route thử: /api/v1/health và /api/v1/whoami (trả req.ip), gắn middleware lớp biên như main.ts. */
@Controller()
class EdgeProbeController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('whoami')
  whoami(@Req() req: Request) {
    return { ip: req.ip };
  }
}

async function withEdgeApp(
  options: TrustedEdgeOptions,
  run: (url: string) => Promise<void>,
) {
  const moduleRef = await Test.createTestingModule({
    controllers: [EdgeProbeController],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  // Như Render (TRUST_PROXY=1): không có lớp biên thì IP lấy từ X-Forwarded-For.
  app.set('trust proxy', 1);
  const middleware = trustedEdgeMiddleware(options);
  if (middleware) app.use(middleware);
  await app.listen(0, '127.0.0.1');
  try {
    await run(`${await app.getUrl()}/api/v1`);
  } finally {
    await app.close();
  }
}

async function call(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers });
  return {
    status: res.status,
    type: res.headers.get('content-type') ?? '',
    body: (await res.json()) as Record<string, unknown>,
  };
}

describe('Không có Cloudflare (máy dev, e2e: không đặt TRUSTED_EDGE, EDGE_SECRET)', () => {
  it('không gắn middleware, Socket.IO nhận mọi handshake', () => {
    expect(trustedEdgeMiddleware({})).toBeNull();
    expect(edgeAllowRequest({})).toBeUndefined();
  });

  it('IP theo X-Forwarded-For như trước; CF-Connecting-IP tự gửi bị bỏ qua (không giả IP được)', async () => {
    await withEdgeApp({}, async (api) => {
      const res = await call(`${api}/whoami`, {
        'x-forwarded-for': '203.0.113.7',
        'cf-connecting-ip': '198.51.100.99',
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ip: '203.0.113.7' });
    });
    expect(
      edgeClientIp({ 'cf-connecting-ip': '198.51.100.99' }, undefined),
    ).toBeUndefined();
  });
});

describe('Có Cloudflare và đúng header bí mật', () => {
  it('IP người gọi lấy từ CF-Connecting-IP thay cho IP máy chủ Cloudflare trong X-Forwarded-For', async () => {
    await withEdgeApp(CLOUDFLARE, async (api) => {
      const res = await call(`${api}/whoami`, {
        [EDGE_SECRET_HEADER]: SECRET,
        'x-forwarded-for': '203.0.113.7, 172.70.1.1',
        'cf-connecting-ip': '2001:db8::1',
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ip: '2001:db8::1' });
    });
  });

  it('CF-Connecting-IP không phải IP hợp lệ thì giữ IP theo trust proxy', () => {
    expect(
      edgeClientIp({ 'cf-connecting-ip': 'không phải ip' }, 'cloudflare'),
    ).toBeUndefined();
    expect(edgeClientIp({}, 'cloudflare')).toBeUndefined();
    expect(
      edgeClientIp({ 'cf-connecting-ip': ' 203.0.113.7 ' }, 'cloudflare'),
    ).toBe('203.0.113.7');
  });

  it('hai máy khác mạng có bộ đếm riêng; cả phòng 120 người chung wifi HCMUS vẫn vào live được (RB-100)', async () => {
    const { interceptor } = setup();
    const join = (cfIp: string) => {
      const req = {
        path: '/api/v1/live/join',
        headers: { [EDGE_SECRET_HEADER]: SECRET, 'cf-connecting-ip': cfIp },
      } as unknown as Request;
      trustedEdgeMiddleware(CLOUDFLARE)?.(req, {} as never, () => undefined);
      return req;
    };
    expect(rateLimitSubject(RATE_LIMITS.joinRoom, join('203.0.113.7'))).toBe(
      'ip:203.0.113.7',
    );
    expect(rateLimitSubject(RATE_LIMITS.joinRoom, join('198.51.100.20'))).toBe(
      'ip:198.51.100.20',
    );

    const results = await Promise.all(
      Array.from({ length: 120 }, () =>
        lastValueFrom(
          interceptor.intercept(
            context('joinRoom', join('203.0.113.7')).ctx,
            ok,
          ),
        ),
      ),
    );
    expect(results.every((r) => r === 'ok')).toBe(true);
  });

  it('handshake Socket.IO có header bí mật đúng được nhận', () => {
    const allow = edgeAllowRequest(CLOUDFLARE);
    const callback = jest.fn();
    allow?.(
      {
        headers: { [EDGE_SECRET_HEADER]: SECRET },
      } as unknown as IncomingMessage,
      callback,
    );
    expect(callback).toHaveBeenCalledWith(null, true);
  });
});

describe('Có Cloudflare nhưng sai hoặc thiếu header bí mật (gọi thẳng vào Render)', () => {
  it('thiếu hoặc sai header: 403 EDGE_REQUIRED dạng problem+json', async () => {
    await withEdgeApp(CLOUDFLARE, async (api) => {
      const cases: Record<string, string>[] = [
        {},
        { [EDGE_SECRET_HEADER]: 'sai' },
        { [EDGE_SECRET_HEADER]: `${SECRET}x` },
        { [EDGE_SECRET_HEADER]: '' },
      ];
      for (const headers of cases) {
        const res = await call(`${api}/whoami`, {
          ...headers,
          'cf-connecting-ip': '198.51.100.99',
        });
        expect(res.status).toBe(403);
        expect(res.type).toContain('application/problem+json');
        expect(res.body).toMatchObject({ status: 403, code: 'EDGE_REQUIRED' });
      }
      // Route không tồn tại cũng bị chặn trước khi tới router.
      expect((await call(`${api}/khong-ton-tai`)).status).toBe(403);
    });
  });

  it('/api/v1/health luôn cho qua để Render kiểm tra sống', async () => {
    await withEdgeApp(CLOUDFLARE, async (api) => {
      expect((await call(`${api}/health`)).status).toBe(200);
      expect((await call(`${api}/health/`)).status).toBe(200);
      expect((await call(`${api}/health?x=1`)).status).toBe(200);
    });
  });

  it('handshake Socket.IO thiếu hoặc sai header bị từ chối', () => {
    const allow = edgeAllowRequest(CLOUDFLARE);
    const cases: Record<string, string>[] = [
      {},
      { [EDGE_SECRET_HEADER]: 'sai' },
    ];
    for (const headers of cases) {
      const callback = jest.fn();
      allow?.({ headers } as unknown as IncomingMessage, callback);
      expect(callback).toHaveBeenCalledWith(expect.any(String), false);
    }
  });
});

describe('Biến môi trường lớp biên (env.validation.ts)', () => {
  const production = {
    NODE_ENV: NodeEnv.Production,
    DATABASE_URL: 'postgresql://localhost:6543/postgres',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
    SUPABASE_JWKS_URL:
      'https://example.supabase.co/auth/v1/.well-known/jwks.json',
    TRUST_PROXY: '1',
  };

  it('production không có Cloudflare vẫn khởi động như trước', () => {
    expect(validateEnv(production).TRUSTED_EDGE).toBeUndefined();
  });

  it('production có TRUSTED_EDGE thì bắt buộc EDGE_SECRET', () => {
    expect(() =>
      validateEnv({ ...production, TRUSTED_EDGE: 'cloudflare' }),
    ).toThrow(/EDGE_SECRET: bắt buộc ở production/);
    expect(
      validateEnv({
        ...production,
        TRUSTED_EDGE: 'cloudflare',
        EDGE_SECRET: SECRET,
      }),
    ).toMatchObject({ TRUSTED_EDGE: 'cloudflare', EDGE_SECRET: SECRET });
  });

  it('EDGE_SECRET cần TRUSTED_EDGE, đủ 32 ký tự; TRUSTED_EDGE chỉ nhận cloudflare', () => {
    expect(() => validateEnv({ EDGE_SECRET: SECRET })).toThrow(
      /TRUSTED_EDGE: bắt buộc khi đặt EDGE_SECRET/,
    );
    expect(() =>
      validateEnv({ TRUSTED_EDGE: 'cloudflare', EDGE_SECRET: 'ngan' }),
    ).toThrow(/EDGE_SECRET: dài ít nhất 32 ký tự/);
    expect(() => validateEnv({ TRUSTED_EDGE: 'fastly' })).toThrow(
      /TRUSTED_EDGE/,
    );
    // Máy dev: TRUSTED_EDGE không kèm EDGE_SECRET vẫn chạy (thử tay CF-Connecting-IP).
    expect(validateEnv({ TRUSTED_EDGE: 'cloudflare' }).TRUSTED_EDGE).toBe(
      'cloudflare',
    );
  });
});
