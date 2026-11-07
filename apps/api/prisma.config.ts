// Cấu hình Prisma CLI (generate, migrate, seed, studio). Chạy từ thư mục apps/api; đọc apps/api/.env.
// Migration dùng DIRECT_URL (Session pooler, cổng 5432). Lúc chạy, API dùng DATABASE_URL (xem prisma.service.ts).
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Để trống khi chưa nối Supabase: `prisma generate` vẫn chạy được, migrate sẽ báo thiếu URL.
    url: process.env['DIRECT_URL'] ?? '',
  },
});
