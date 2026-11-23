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
   */
  async getVersioned<T>(
    prefix: string,
    id: string,
    ttlSeconds: number,
    load: () => Promise<T | null>,
  ): Promise<T | null> {
    const redis = this.client;
    if (!redis) return load();
    let version: string;
    try {
      version = (await redis.get(`${prefix}:${id}:ver`)) ?? '0';
      const cached = await redis.get(`${prefix}:${id}:v${version}`);
      if (cached !== null) return JSON.parse(cached, reviveDates) as T;
    } catch (e) {
      this.logError(e);
      return load();
    }
    const value = await load();
    if (value !== null)
      redis
        .set(
          `${prefix}:${id}:v${version}`,
          JSON.stringify(value, keepDates),
          'EX',
          ttlSeconds,
        )
        .catch((e: unknown) => this.logError(e));
    return value;
  }

  /** Đánh dấu dữ liệu `<prefix>:<id>` đã đổi: lượt đọc sau đọc lại từ database. */
  async bump(prefix: string, id: string): Promise<void> {
    const redis = this.client;
    if (!redis) return;
    try {
      await redis
        .multi()
        .incr(`${prefix}:${id}:ver`)
        .expire(`${prefix}:${id}:ver`, 24 * 3600)
        .exec();
    } catch (e) {
      this.logError(e);
    }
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
