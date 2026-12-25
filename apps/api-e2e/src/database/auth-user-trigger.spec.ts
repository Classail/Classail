// Trigger tạo dòng accounts khi Supabase Auth có người dùng mới (DR-01). Postgres của e2e không có schema auth nên
// migration bỏ qua trigger; ở đây dựng auth.users tối thiểu, chạy lại migration mới nhất định nghĩa hàm rồi chèn thử.
// Mọi thứ nằm trong một transaction luôn rollback, không đổi dữ liệu của các bộ test khác.
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hasDatabase, withDb } from '../support/db';

const describeDb = hasDatabase() ? describe : describe.skip;

const MIGRATIONS = join(__dirname, '../../../api/prisma/migrations');

/** SQL của migration mới nhất định nghĩa hàm trigger, tức bản đang chạy trên Supabase. */
function latestTriggerSql(): string {
  const found = readdirSync(MIGRATIONS)
    .sort()
    .reverse()
    .map((dir) => join(MIGRATIONS, dir, 'migration.sql'))
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, 'utf8'))
    .find((sql) =>
      sql.includes('CREATE OR REPLACE FUNCTION public.handle_new_auth_user()'),
    );
  if (!found) throw new Error('Không thấy migration định nghĩa trigger.');
  return found;
}

/** Tạo người dùng Auth với `metadata`, trả dòng accounts mà trigger ghi. */
async function signUp(
  email: string,
  metadata: Record<string, unknown> | null,
): Promise<{ name: string; locale: string }> {
  return withDb(async (db) => {
    await db.query('begin');
    try {
      await db.query('create schema auth');
      await db.query(
        'create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb)',
      );
      await db.query(latestTriggerSql());
      await db.query(
        `create trigger on_auth_user_created after insert on auth.users
           for each row execute function public.handle_new_auth_user()`,
      );
      const id = randomUUID();
      await db.query('insert into auth.users values ($1, $2, $3)', [
        id,
        email,
        metadata && JSON.stringify(metadata),
      ]);
      const res = await db.query<{ name: string; locale: string }>(
        'select name, locale from public.accounts where id = $1',
        [id],
      );
      return res.rows[0];
    } finally {
      await db.query('rollback');
    }
  });
}

describeDb('Database: tài khoản tạo từ người dùng Supabase Auth', () => {
  const email = 'oauth.trigger@hcmus.edu.vn';

  it('đăng ký bằng email: lấy tên và ngôn ngữ web gửi', async () => {
    expect(
      await signUp(email, { name: 'Trần Minh', locale: 'EN' }),
    ).toMatchObject({ name: 'Trần Minh', locale: 'EN' });
  });

  it('Google gửi cả name và full_name: lấy name', async () => {
    expect(
      await signUp(email, { name: 'Trần Minh', full_name: 'Trần Minh' }),
    ).toMatchObject({ name: 'Trần Minh', locale: 'VI' });
  });

  it('Microsoft chỉ có full_name: lấy full_name, không lấy phần đầu email (SCRUM-374)', async () => {
    expect(await signUp(email, { full_name: 'Trần Minh' })).toMatchObject({
      name: 'Trần Minh',
    });
  });

  it('không có tên hoặc tên trống: lấy phần đầu email', async () => {
    expect(await signUp(email, null)).toMatchObject({ name: 'oauth.trigger' });
    expect(await signUp(email, { name: ' ', full_name: '' })).toMatchObject({
      name: 'oauth.trigger',
    });
  });
});
