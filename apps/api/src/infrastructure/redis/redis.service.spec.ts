import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import RedisMock from 'ioredis-mock';
import type { Env } from '../../config/env.validation';
import { RedisService } from './redis.service';

// Đường tạo kết nối thật của RedisService (constructor → connect) dùng client giả, để test được cả handler 'ready'.
jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.requireActual('ioredis-mock'),
}));

/** Cache theo phiên bản (F56, ADR-0008): ghi thì tăng phiên bản, lượt đọc cũ không đè được dữ liệu mới. */
describe('RedisService.getVersioned', () => {
  function service(client: unknown) {
    const redis = Object.create(RedisService.prototype) as RedisService;
    Object.assign(redis, {
      client,
      lastErrorLog: 0,
      logger: { warn: jest.fn() },
      loading: new Map(),
      stale: new Set(),
      rebumping: new Set(),
    });
    return redis;
  }

  it('đọc lần hai lấy từ cache, giữ kiểu Date', async () => {
    const redis = service(new RedisMock());
    const load = jest.fn().mockResolvedValue({
      id: 's1',
      startedAt: new Date('2026-11-23T08:00:00.000Z'),
      questions: [{ text: 'Câu 1' }],
    });
    await redis.getVersioned('live:session', 's1', 30, load);
    const second = await redis.getVersioned('live:session', 's1', 30, load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(second).toEqual({
      id: 's1',
      startedAt: new Date('2026-11-23T08:00:00.000Z'),
      questions: [{ text: 'Câu 1' }],
    });
    expect((second as { startedAt: Date }).startedAt).toBeInstanceOf(Date);
  });

  it('bump sau khi ghi thì lượt đọc sau đọc lại database', async () => {
    const redis = service(new RedisMock());
    const load = jest
      .fn()
      .mockResolvedValueOnce({ currentIndex: 0 })
      .mockResolvedValueOnce({ currentIndex: 1 });
    await redis.getVersioned('live:session', 's2', 30, load);
    await redis.bump('live:session', 's2');
    await expect(
      redis.getVersioned('live:session', 's2', 30, load),
    ).resolves.toEqual({ currentIndex: 1 });
  });

  it('lượt đọc chậm bắt đầu trước khi ghi không đè dữ liệu mới vào cache', async () => {
    const client = new RedisMock();
    const redis = service(client);
    let release!: () => void;
    const slowOld = new Promise<{ currentIndex: number }>((resolve) => {
      release = () => resolve({ currentIndex: 0 });
    });
    const pending = redis.getVersioned('live:session', 's3', 30, () => slowOld);
    // Ghi xảy ra trong lúc lượt đọc cũ còn chờ database.
    await new Promise((r) => setTimeout(r, 5));
    await redis.bump('live:session', 's3');
    release();
    await pending;
    await new Promise((r) => setTimeout(r, 5));
    const fresh = jest.fn().mockResolvedValue({ currentIndex: 1 });
    await expect(
      redis.getVersioned('live:session', 's3', 30, fresh),
    ).resolves.toEqual({ currentIndex: 1 });
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it('không có Redis hoặc Redis lỗi thì đọc thẳng database', async () => {
    const load = jest.fn().mockResolvedValue({ id: 's4' });
    await expect(
      service(null).getVersioned('live:session', 's4', 30, load),
    ).resolves.toEqual({ id: 's4' });
    const broken = service({
      get: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    });
    await expect(
      broken.getVersioned('live:session', 's4', 30, load),
    ).resolves.toEqual({ id: 's4' });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('nhiều lượt đọc trượt cache cùng lúc chỉ đọc database một lần, mỗi nơi nhận bản sao riêng', async () => {
    const redis = service(new RedisMock());
    let release!: () => void;
    const load = jest.fn(
      () =>
        new Promise<{ currentIndex: number; startedAt: Date }>((resolve) => {
          release = () =>
            resolve({
              currentIndex: 2,
              startedAt: new Date('2026-12-25T02:00:00.000Z'),
            });
        }),
    );
    const reads = Array.from({ length: 120 }, () =>
      redis.getVersioned('live:session', 's5', 30, load),
    );
    // Cả 120 lượt đã đọc xong số phiên bản và đang chờ chung một lượt đọc database.
    await new Promise((r) => setTimeout(r, 10));
    release();
    const results = await Promise.all(reads);
    expect(load).toHaveBeenCalledTimes(1);
    for (const result of results)
      expect(result).toEqual({
        currentIndex: 2,
        startedAt: new Date('2026-12-25T02:00:00.000Z'),
      });
    // Sửa bản của một nơi gọi không được lộ sang nơi khác.
    expect(results[1]).not.toBe(results[2]);
    expect(results[0]).not.toBe(results[1]);
  });

  it('lượt đọc tới sau khi ghi không ghép vào lượt đọc bắt đầu trước khi ghi', async () => {
    const redis = service(new RedisMock());
    let release!: () => void;
    const slowOld = new Promise<{ currentIndex: number }>((resolve) => {
      release = () => resolve({ currentIndex: 0 });
    });
    const before = redis.getVersioned('live:session', 's6', 30, () => slowOld);
    await new Promise((r) => setTimeout(r, 5));
    await redis.bump('live:session', 's6');
    const fresh = jest.fn().mockResolvedValue({ currentIndex: 1 });
    const after = redis.getVersioned('live:session', 's6', 30, fresh);
    await expect(after).resolves.toEqual({ currentIndex: 1 });
    expect(fresh).toHaveBeenCalledTimes(1);
    release();
    await expect(before).resolves.toEqual({ currentIndex: 0 });
  });

  it('lượt đọc database lỗi thì mọi nơi đang chờ chung đều nhận lỗi, lượt sau đọc lại', async () => {
    const redis = service(new RedisMock());
    const load = jest
      .fn()
      .mockRejectedValueOnce(new Error('P1001'))
      .mockResolvedValueOnce({ id: 's7' });
    const first = redis.getVersioned('live:session', 's7', 30, load);
    const second = redis.getVersioned('live:session', 's7', 30, load);
    await expect(first).rejects.toThrow('P1001');
    await expect(second).rejects.toThrow('P1001');
    await expect(
      redis.getVersioned('live:session', 's7', 30, load),
    ).resolves.toEqual({ id: 's7' });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('tăng phiên bản lỗi (Redis chập chờn lúc ghi) thì đọc thẳng database tới khi tăng lại được', async () => {
    const client = new RedisMock();
    const redis = service(client);
    const load = jest
      .fn()
      .mockResolvedValueOnce({ currentIndex: 0 })
      .mockResolvedValueOnce({ currentIndex: 1 })
      .mockResolvedValueOnce({ currentIndex: 1 });
    await redis.getVersioned('live:session', 's8', 30, load);
    // Ghi database xong nhưng MULTI lỗi cả hai lần thử: bản cache phiên bản cũ vẫn còn hạn.
    const multi = jest.spyOn(client, 'multi').mockImplementation(() => {
      throw new Error('Connection is closed.');
    });
    await redis.bump('live:session', 's8');
    expect(multi).toHaveBeenCalledTimes(2);
    multi.mockRestore();
    // Không được trả currentIndex 0 từ cache; lượt đọc này cũng tự thử tăng lại phiên bản.
    await expect(
      redis.getVersioned('live:session', 's8', 30, load),
    ).resolves.toEqual({ currentIndex: 1 });
    await new Promise((r) => setTimeout(r, 5));
    // Phiên bản đã tăng: đọc lại database một lần rồi dùng cache của phiên bản mới.
    await expect(
      redis.getVersioned('live:session', 's8', 30, load),
    ).resolves.toEqual({ currentIndex: 1 });
    await new Promise((r) => setTimeout(r, 5));
    await expect(
      redis.getVersioned('live:session', 's8', 30, load),
    ).resolves.toEqual({ currentIndex: 1 });
    expect(load).toHaveBeenCalledTimes(3);
  });
});

describe('RedisService: Redis nối lại thì trả nợ các lần tăng phiên bản đã lỡ (ADR-0008)', () => {
  const created: RedisService[] = [];
  function connected() {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const redis = new RedisService({
      get: () => 'redis://localhost:6379',
    } as unknown as ConfigService<Env, true>);
    created.push(redis);
    const client = redis.client;
    if (!client) throw new Error('RedisService không tạo kết nối');
    return { redis, client, warn };
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

  afterEach(async () => {
    jest.restoreAllMocks();
    for (const redis of created.splice(0)) await redis.onModuleDestroy();
  });

  it("sự kiện 'ready' tăng lại phiên bản của khoá còn nợ, để instance khác cũng thôi đọc bản cache cũ", async () => {
    const { redis, client } = connected();
    const load = jest
      .fn()
      .mockResolvedValueOnce({ currentIndex: 0 })
      .mockResolvedValueOnce({ currentIndex: 1 });
    await redis.getVersioned('live:session', 'ready-1', 30, load);
    await tick();
    // Ghi database xong đúng lúc Redis chớp: cả hai lần thử tăng phiên bản đều lỗi.
    const multi = jest.spyOn(client, 'multi').mockImplementation(() => {
      throw new Error('Connection is closed.');
    });
    await redis.bump('live:session', 'ready-1');
    multi.mockRestore();
    expect(await client.get('live:session:ready-1:ver')).toBeNull();

    // Instance này chưa đọc lại khoá đó; Redis nối lại là đủ để phiên bản tăng.
    client.emit('ready');
    await tick();
    expect(await client.get('live:session:ready-1:ver')).toBe('1');
    await expect(
      redis.getVersioned('live:session', 'ready-1', 30, load),
    ).resolves.toEqual({ currentIndex: 1 });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("'ready' mà tăng lại vẫn lỗi thì khoá vẫn còn nợ: lượt đọc tiếp tục đi thẳng database", async () => {
    const { redis, client } = connected();
    const load = jest.fn().mockResolvedValue({ currentIndex: 2 });
    await redis.getVersioned('live:session', 'ready-2', 30, load);
    await tick();
    const multi = jest.spyOn(client, 'multi').mockImplementation(() => {
      throw new Error('Connection is closed.');
    });
    await redis.bump('live:session', 'ready-2');
    client.emit('ready');
    await tick();
    load.mockClear();
    await redis.getVersioned('live:session', 'ready-2', 30, load);
    await redis.getVersioned('live:session', 'ready-2', 30, load);
    expect(load).toHaveBeenCalledTimes(2);
    multi.mockRestore();
  });
});
