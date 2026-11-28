// Mọi bảng trong schema public phải bật RLS, kể cả bảng _prisma_migrations do Prisma tự tạo. Data API của Supabase
// mở schema public theo mặc định, nên bảng thiếu RLS đọc ghi được bằng khoá publishable (docs/backend/supabase.md mục 2).
import { hasDatabase, withDb } from '../support/db';

const describeDb = hasDatabase() ? describe : describe.skip;

describeDb('RLS trên schema public', () => {
  it('không còn bảng nào tắt RLS sau khi migrate', async () => {
    const tables = await withDb(async (db) => {
      const res = await db.query<{ tablename: string }>(
        `select tablename from pg_tables
          where schemaname = 'public' and not rowsecurity
          order by tablename`,
      );
      return res.rows.map((r) => r.tablename);
    });
    expect(tables).toEqual([]);
  });
});
