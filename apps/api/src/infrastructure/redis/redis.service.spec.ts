import RedisMock from 'ioredis-mock';
import { RedisService } from './redis.service';

/** Cache theo phiên bản (F56, ADR-0008): ghi thì tăng phiên bản, lượt đọc cũ không đè được dữ liệu mới. */
describe('RedisService.getVersioned', () => {
  function service(client: unknown) {
    const redis = Object.create(RedisService.prototype) as RedisService;
    Object.assign(redis, {
      client,
      lastErrorLog: 0,
      logger: { warn: jest.fn() },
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
});
