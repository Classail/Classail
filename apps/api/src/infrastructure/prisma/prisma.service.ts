import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import type { Env } from '../../config/env.validation';
import { AppError } from '../../common/errors/app-error';

/**
 * Điều kiện tìm email đúng từng chữ, chỉ bỏ qua hoa thường. Dùng hàm này thay cho `{ equals, mode: 'insensitive' }`:
 * Prisma dịch `equals` không phân biệt hoa thường thành ILIKE mà không thoát ký tự, nên `_` và `%` trong email khớp cả
 * email của người khác. `in` được dịch thành LOWER(email) IN (LOWER($1)), so đúng từng chữ (SCRUM-403).
 */
export const emailIs = (email: string) => ({
  in: [email],
  mode: 'insensitive' as const,
});

/**
 * Cửa duy nhất vào Postgres của Supabase. Repository gọi `this.prisma.db.<model>`;
 * giao dịch: `this.prisma.db.$transaction(async (tx) => { … })`.
 * Chưa có DATABASE_URL thì `db` ném 503 DATABASE_NOT_CONFIGURED thay vì làm API dừng.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly client: PrismaClient | null;

  constructor(config: ConfigService<Env, true>) {
    const url = config.get('DATABASE_URL', { infer: true });
    this.client = url
      ? new PrismaClient({
          adapter: new PrismaPg({
            connectionString: url,
            // Mặc định pg đóng kết nối rảnh sau 10 giây; lần gọi kế tiếp phải bắt tay TCP, TLS và
            // đăng nhập lại, mất vài lượt đi về database. Giữ kết nối rảnh 5 phút cho đỡ mở lại.
            idleTimeoutMillis: 5 * 60_000,
            keepAlive: true,
          }),
        })
      : null;
    if (!url)
      this.logger.warn(
        'Chưa có DATABASE_URL: API chạy không database (xem docs/backend/supabase.md).',
      );
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  get db(): PrismaClient {
    if (!this.client)
      throw new AppError(
        'DATABASE_NOT_CONFIGURED',
        'API chưa nối database. Điền DATABASE_URL trong apps/api/.env (docs/backend/supabase.md).',
      );
    return this.client;
  }

  /** Dùng cho /health: thử một truy vấn ngắn, quá thời gian thì coi là không kết nối được. */
  async ping(timeoutMs = 2000): Promise<boolean> {
    if (!this.client) return false;
    const query = this.client.$queryRaw`select 1`;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    });
    try {
      await Promise.race([query, timeout]);
      return true;
    } catch (e) {
      this.logger.warn(`Không kết nối được database: ${(e as Error).message}`);
      return false;
    } finally {
      // Truy vấn xong trước hạn thì bỏ hẹn giờ, không giữ event loop và không tạo timer rò rỉ mỗi lần /health.
      clearTimeout(timer);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.$disconnect();
  }
}
