// Ràng buộc ở tầng database (docs/testing/e2e.md mục 5): quy tắc nghiệp vụ quan trọng không chỉ dựa
// vào service mà database cũng chặn, để hai request song song không ghi được dữ liệu sai.
// Mỗi ca chép một dòng có sẵn (seed, fixtures), sửa vài cột rồi chèn lại trong một transaction luôn rollback, nên
// không đổi dữ liệu của các bộ test khác.
import type { Client } from 'pg';
import { hasDatabase, withDb } from '../support/db';

const describeDb = hasDatabase() ? describe : describe.skip;

interface PgError {
  code?: string;
  constraint?: string;
}

/**
 * Chép một dòng của `table` thoả `where`, đặt lại các cột trong `set` (biểu thức SQL) rồi chèn. Trả lỗi Postgres nếu
 * bị chặn, null nếu chèn được. Luôn rollback.
 */
async function insertCopy(
  table: string,
  where: string,
  set: Record<string, string>,
): Promise<PgError | null> {
  return withDb(async (db: Client) => {
    await db.query('begin');
    try {
      const found = await db.query(
        `create temp table copy_row on commit drop as select * from "${table}" where ${where} limit 1`,
      );
      if (found.rowCount === 0)
        throw new Error(`Không có dòng ${table} nào thoả ${where} để chép.`);
      const assignments = Object.entries(set)
        .map(([col, expr]) => `"${col}" = ${expr}`)
        .join(', ');
      if (assignments) await db.query(`update copy_row set ${assignments}`);
      await db.query('savepoint try_insert');
      try {
        await db.query(`insert into "${table}" select * from copy_row`);
        return null;
      } catch (e) {
        await db.query('rollback to savepoint try_insert');
        return e as PgError;
      }
    } finally {
      await db.query('rollback');
    }
  });
}

const newId = { id: 'gen_random_uuid()' };

describeDb('Database: ràng buộc chặn dữ liệu sai', () => {
  it('đối chứng: chép một dòng với khoá mới thì chèn được', async () => {
    expect(
      await insertCopy('classes', 'true', {
        ...newId,
        code: `'Z9Z9Z9'`,
      }),
    ).toBeNull();
  });

  it('email tài khoản không trùng', async () => {
    const err = await insertCopy('accounts', 'true', newId);
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'accounts_email_key',
    });
  });

  it('mã lớp không trùng', async () => {
    const err = await insertCopy('classes', 'true', newId);
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'classes_code_key',
    });
  });

  it('một email chỉ một lần trong một tổ chức (BR-ORG-02)', async () => {
    const err = await insertCopy('org_members', 'true', {
      ...newId,
      activation_token_hash: 'null',
      student_id: 'null',
    });
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'org_members_org_id_email_key',
    });
  });

  it('MSSV không trùng trong một tổ chức khi có nhập (F11)', async () => {
    const err = await withDb(async (db) => {
      await db.query('begin');
      try {
        const m = await db.query<{ id: string; org_id: string }>(
          `select id, org_id from org_members order by invited_at limit 2`,
        );
        if (m.rows.length < 2) throw new Error('Cần ít nhất 2 thành viên.');
        await db.query(
          `update org_members set student_id = '20120001' where id = $1`,
          [m.rows[0].id],
        );
        await db.query('savepoint s');
        try {
          await db.query(
            `update org_members set student_id = '20120001', org_id = $2 where id = $1`,
            [m.rows[1].id, m.rows[0].org_id],
          );
          return null;
        } catch (e) {
          return e as PgError;
        }
      } finally {
        await db.query('rollback');
      }
    });
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'org_members_org_id_student_id_key',
    });
  });

  it('mỗi người học một lượt làm cho mỗi bài giao', async () => {
    const err = await insertCopy('attempts', 'true', newId);
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'attempts_assignment_id_account_id_key',
    });
  });

  it('PIN không trùng giữa các phiên live chưa kết thúc (RB-06)', async () => {
    const err = await insertCopy('live_sessions', `status <> 'ENDED'`, newId);
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'live_sessions_active_pin_key',
    });
  });

  it('phiên đã kết thúc được trùng PIN với phiên mới', async () => {
    expect(
      await insertCopy('live_sessions', `status <> 'ENDED'`, {
        ...newId,
        status: `'ENDED'`,
      }),
    ).toBeNull();
  });

  it('mỗi người tham gia trả lời một câu một lần', async () => {
    const err = await insertCopy('live_answers', 'true', {});
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'live_answers_pkey',
    });
  });

  it('thành viên lớp phải trỏ tới lớp có thật', async () => {
    const err = await insertCopy('class_members', 'true', {
      class_id: 'gen_random_uuid()',
    });
    expect(err).toMatchObject({ code: '23503' });
  });

  it('số sao đánh giá chỉ từ 1 đến 5', async () => {
    const err = await withDb(async (db) => {
      await db.query('begin');
      try {
        await db.query(
          `insert into quiz_ratings (id, quiz_id, account_id, stars)
           select gen_random_uuid(), q.id, a.id, 6 from quizzes q, accounts a limit 1`,
        );
        return null;
      } catch (e) {
        return e as PgError;
      } finally {
        await db.query('rollback');
      }
    });
    expect(err).toMatchObject({
      code: '23514',
      constraint: 'quiz_ratings_stars_check',
    });
  });
});
