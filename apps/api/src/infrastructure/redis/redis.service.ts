import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { Env } from '../../config/env.validation';

/**
 * Kết nối Redis (Render Key Value) theo REDIS_URL (F56, ADR-0008). Không có REDIS_URL thì `client` là null và các nơi
 * dùng tự chạy bằng bộ nhớ trong như trước (một instance). Redis lỗi giữa chừng thì nơi dùng bỏ qua cache, không làm
 * hỏng request: Redis chỉ là lớp tăng tốc và phối hợp giữa các instance, dữ liệu gốc vẫn ở Postgres.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis | null;
  private lastErrorLog = 0;
  /**
   * Lượt đọc trượt cache đang chạy, theo khoá đã có số phiên bản. Sau một tín hiệu cả phòng gọi lại REST gần như cùng
   * lúc: N request trùng nhau chỉ đọc database một lần, các request còn lại chờ chung kết quả.
   */
  private readonly loading = new Map<string, Promise<string | null>>();
  /**
   * Khoá đã ghi database nhưng chưa tăng được phiên bản (Redis chập chờn đúng lúc ghi). Còn trong tập này thì đọc thẳng
   * database, không tin bản cache của phiên bản cũ.
   */
  private readonly stale = new Set<string>();
  private readonly rebumping = new Set<string>();

  constructor(config: ConfigService<Env, true>) {
    const url = config.get('REDIS_URL', { infer: true });
    this.client = url ? this.connect(url) : null;
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  /**
   * Kết nối riêng cho Socket.IO adapter (một kết nối publish, một kết nối chỉ subscribe). Khác kết nối chính: giữ hàng
   * đợi khi mất kết nối và thử lại không giới hạn, vì tín hiệu live không được rơi khi Redis chập chờn vài giây.
   */
  duplicate(): Redis {
    if (!this.client) throw new Error('REDIS_URL chưa cấu hình');
    const copy = this.client.duplicate({
      enableOfflineQueue: true,
      maxRetriesPerRequest: null,
    });
    copy.on('error', (e) => this.logError(e));
    return copy;
  }

  /** Ghi lỗi Redis tối đa mỗi phút một lần để không làm ngập log khi Redis mất kết nối. */
  logError(e: unknown): void {
    const now = Date.now();
    if (now - this.lastErrorLog < 60_000) return;
    this.lastErrorLog = now;
    this.logger.warn(
      `Redis lỗi, tạm chạy không Redis: ${(e as Error).message}`,
    );
  }

  /**
   * Cache theo phiên bản: dữ liệu nằm ở `<prefix>:<id>:v<n>`, n đọc từ `<prefix>:<id>:ver`. Ghi thì gọi `bump` (tăng n),
   * nên một lượt đọc chậm bắt đầu trước khi ghi chỉ ghi vào khoá phiên bản cũ, không ai đọc lại. Redis lỗi thì đọc
   * thẳng `load()`. Date được giữ nguyên kiểu khi đọc lại.
   *
   * Các lượt trượt cache của cùng một phiên bản gộp làm một lần `load()` (khoá gộp có số phiên bản, nên lượt đọc tới
   * sau `bump` không bao giờ ghép vào lượt đọc bắt đầu trước khi ghi). Mỗi nơi gọi nhận một bản sao riêng, không dùng
   * chung đối tượng.
   */
  async getVersioned<T>(
    prefix: string,
    id: string,
    ttlSeconds: number,
    load: () => Promise<T | null>,
  ): Promise<T | null> {
    const redis = this.client;
    if (!redis) return load();
    const base = `${prefix}:${id}`;
    if (this.stale.has(base)) {
      this.rebump(redis, base);
      return load();
    }
    let key: string;
    try {
      const version = (await redis.get(`${base}:ver`)) ?? '0';
      key = `${base}:v${version}`;
      const cached = await redis.get(key);
      if (cached !== null) return JSON.parse(cached, reviveDates) as T;
    } catch (e) {
      this.logError(e);
      return load();
    }
    const running = this.loading.get(key);
    if (running) {
      const shared = await running;
      return shared === null ? null : (JSON.parse(shared, reviveDates) as T);
    }
    const loaded = load();
    const task = loaded.then((value) =>
      value === null ? null : JSON.stringify(value, keepDates),
    );
    // Lỗi của lượt đọc đã tới nơi gọi qua `loaded`; không ai chờ chung thì không để lại rejection chưa xử lý.
    task.catch(() => undefined);
    this.loading.set(key, task);
    try {
      const value = await loaded;
      const text = await task;
      if (text !== null)
        redis
          .set(key, text, 'EX', ttlSeconds)
          .catch((e: unknown) => this.logError(e));
      return value;
    } finally {
      this.loading.delete(key);
    }
  }

  /**
   * Đánh dấu dữ liệu `<prefix>:<id>` đã đổi: lượt đọc sau đọc lại từ database. Tăng phiên bản không được (Redis mất
   * kết nối đúng lúc ghi) thì thử lại một lần; vẫn lỗi thì ghi nhớ khoá để các lượt đọc bỏ qua cache cho tới khi tăng
   * được, vì bản cache của phiên bản cũ vẫn còn hạn và sẽ trả dữ liệu cũ cho cả phòng.
   */
  async bump(prefix: string, id: string): Promise<void> {
    const redis = this.client;
    if (!redis) return;
    const base = `${prefix}:${id}`;
    if ((await this.tryBump(redis, base)) || (await this.tryBump(redis, base)))
      this.stale.delete(base);
    else this.stale.add(base);
  }

  private async tryBump(redis: Redis, base: string): Promise<boolean> {
    try {
      await redis
        .multi()
        .incr(`${base}:ver`)
        .expire(`${base}:ver`, 24 * 3600)
        .exec();
      return true;
    } catch (e) {
      this.logError(e);
      return false;
    }
  }

  /** Thử tăng lại phiên bản của một khoá còn nợ, mỗi khoá một lượt tại một thời điểm. */
  private rebump(redis: Redis, base: string): void {
    if (this.rebumping.has(base)) return;
    this.rebumping.add(base);
    void this.tryBump(redis, base).then((done) => {
      this.rebumping.delete(base);
      if (done) this.stale.delete(base);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit().catch(() => undefined);
  }

  private connect(url: string): Redis {
    const client = new Redis(url, {
      // Lệnh không chờ quá lâu khi Redis chết: lỗi nhanh để nơi dùng chuyển sang đường không Redis.
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
      enableOfflineQueue: false,
    });
    client.on('error', (e) => this.logError(e));
    // Nối lại được thì trả nợ các lần tăng phiên bản đã lỡ, để instance khác cũng thôi đọc bản cũ.
    client.on('ready', () => {
      for (const base of this.stale) this.rebump(client, base);
    });
    return client;
  }
}

function keepDates(this: Record<string, unknown>, key: string, value: unknown) {
  const raw = this[key];
  return raw instanceof Date ? { $date: raw.toISOString() } : value;
}

function reviveDates(_key: string, value: unknown) {
  if (
    value !== null &&
    typeof value === 'object' &&
    '$date' in value &&
    Object.keys(value).length === 1
  )
    return new Date((value as { $date: string }).$date);
  return value;
}
