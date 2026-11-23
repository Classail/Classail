// Kết nối Postgres cho e2e: nạp fixtures (global-setup) và kiểm tra trạng thái database sau một thao tác.
// Chỉ chạy trên database tạm (Postgres của job CI hoặc container trên máy). Không chạy lên Supabase dùng chung.
import { createHash } from 'node:crypto';
import Redis from 'ioredis';
import { Client } from 'pg';

/** Chuỗi kết nối database e2e: E2E_DATABASE_URL, không có thì DATABASE_URL (cùng database API đang dùng). */
export function e2eDatabaseUrl(): string | null {
  return process.env['E2E_DATABASE_URL'] || process.env['DATABASE_URL'] || null;
}

/**
 * Chặn ghi lên database thật: fixtures xoá và ghi đè dữ liệu. Chỉ cho localhost, 127.0.0.1 hoặc tên service
 * `postgres` của CI, trừ khi đặt E2E_ALLOW_REMOTE_DB=true (chỉ dùng cho database thử riêng, không phải dev chung).
 */
export function assertSafeDatabase(url: string): void {
  const host = new URL(url).hostname;
  const local = ['localhost', '127.0.0.1', '::1', 'postgres'].includes(host);
  if (local || process.env['E2E_ALLOW_REMOTE_DB'] === 'true') return;
  throw new Error(
    `e2e không chạy trên database ${host}: fixtures sẽ ghi đè dữ liệu. ` +
      'Dùng Postgres tạm (docs/testing/e2e.md) hoặc đặt E2E_ALLOW_REMOTE_DB=true cho database thử riêng.',
  );
}

export const hasDatabase = (): boolean => e2eDatabaseUrl() !== null;

/**
 * API chạy có REDIS_URL thì cache dòng phiên live (F56, ADR-0008). Test sửa thẳng database (giả lập hết giờ, nạp
 * fixtures) phải xoá cache phiên để API đọc lại; không có REDIS_URL thì không làm gì. Chỉ cho Redis trên máy.
 */
export async function clearLiveSessionCache(): Promise<void> {
  const url = process.env['REDIS_URL'];
  if (!url) return;
  const host = new URL(url).hostname;
  if (!['localhost', '127.0.0.1', '::1', 'redis'].includes(host))
    throw new Error(`e2e không xoá cache trên Redis ${host}.`);
  const redis = new Redis(url);
  try {
    const keys = await redis.keys('live:session:*');
    if (keys.length) await redis.del(...keys);
  } finally {
    redis.disconnect();
  }
}

export async function withDb<T>(fn: (db: Client) => Promise<T>): Promise<T> {
  const url = e2eDatabaseUrl();
  if (!url) throw new Error('Thiếu E2E_DATABASE_URL hoặc DATABASE_URL.');
  assertSafeDatabase(url);
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

/** Đếm số dòng thoả điều kiện, dùng để kiểm tra "không tạo trùng", "không xoá dữ liệu". */
export async function count(
  sql: string,
  params: unknown[] = [],
): Promise<number> {
  return withDb(async (db) => {
    const res = await db.query<{ n: string }>(
      `select count(*)::text as n from ${sql}`,
      params,
    );
    return Number(res.rows[0]?.n ?? 0);
  });
}

/** Giống hashToken() của API (common/auth/participant-token.decorator.ts). */
export const sha256 = (token: string) =>
  createHash('sha256').update(token).digest('hex');
