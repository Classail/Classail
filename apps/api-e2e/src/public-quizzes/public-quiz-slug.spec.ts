// Địa chỉ trang tự chơi theo tên quiz (BRD v1.0 RB-152, AC-87): đặt khi quiz Công khai lần đầu, trùng tên thì thêm số,
// đổi tên không đổi địa chỉ, link cũ dạng id vẫn mở được. e2e không có AI nên quiz bật Công khai vào "Chờ duyệt", quản
// trị nền tảng duyệt thì mới Công khai (RB-99).
import { QUIZZES } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
import { anon, as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;
const TITLE = 'CSC10004: Đồ thị có hướng (slug e2e)';
const SLUG = 'csc10004-do-thi-co-huong-slug-e2e';

/** Khoa nhân bản quiz mẫu với tên `TITLE` rồi xuất bản, chọn Công khai; trả id quiz đang chờ duyệt. */
async function pendingQuiz(): Promise<string> {
  const copy = await as('khoa').post(
    `/quizzes/${QUIZZES.avlPublic}/duplicate`,
    { title: TITLE },
  );
  expectStatus(copy, [201], 'nhân bản quiz');
  const id: string = copy.data.id;
  expectStatus(
    await as('khoa').post(`/quizzes/${id}/publish`, { visibility: 'PUBLIC' }),
    [200],
    'xuất bản Công khai',
  );
  return id;
}

async function approve(quizId: string) {
  const moderationId = await withDb(
    async (db) =>
      (
        await db.query(
          `select id from quiz_moderations where quiz_id = $1 and status = 'PENDING'`,
          [quizId],
        )
      ).rows[0].id as string,
  );
  return as('vanhanh').post(
    `/platform-admin/moderations/${moderationId}/approve`,
  );
}

const slugOf = async (quizId: string): Promise<string> =>
  (await anon().get(`/public-quizzes/${quizId}`)).data.slug;

describeDb('Địa chỉ trang tự chơi theo tên quiz (RB-152)', () => {
  let ids: string[] = [];
  const clean = () =>
    withDb((db) =>
      db.query('delete from quizzes where slug like $1 or title = $2', [
        `${SLUG}%`,
        TITLE,
      ]),
    );

  beforeAll(async () => {
    await clean();
    ids = [await pendingQuiz(), await pendingQuiz(), await pendingQuiz()];
  });
  afterAll(clean);

  it('chưa Công khai thì chưa mở được bằng tên', async () => {
    expect((await anon().get(`/public-quizzes/${SLUG}`)).status).toBe(404);
  });

  it('ba quiz cùng tên được duyệt cùng lúc nhận ba địa chỉ khác nhau', async () => {
    const results = await Promise.all(ids.map(approve));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    const slugs = await Promise.all(ids.map(slugOf));
    expect(slugs.sort()).toEqual([SLUG, `${SLUG}-2`, `${SLUG}-3`]);
  });

  it('mở bằng slug và bằng id ra cùng một quiz', async () => {
    const slug = await slugOf(ids[0]);
    const bySlug = await anon().get(`/public-quizzes/${slug}`);
    expect(bySlug.status).toBe(200);
    expect(bySlug.data.id).toBe(ids[0]);
  });

  it('đổi tên bằng bản sửa thì địa chỉ giữ nguyên', async () => {
    const slug = await slugOf(ids[0]);
    const revision = await as('khoa').post(`/quizzes/${ids[0]}/revision`);
    expectStatus(revision, [200, 201], 'tạo bản sửa');
    const { id, version, description, questions } = revision.data;
    expectStatus(
      await as('khoa').put(`/quizzes/${id}`, {
        title: 'Tên đã đổi (slug e2e)',
        description,
        version,
        questions: questions.map(
          ({ id: _id, ...question }: { id: string }) => question,
        ),
      }),
      [200],
      'đổi tên trong bản sửa',
    );
    expectStatus(
      await as('khoa').post(`/quizzes/${ids[0]}/revision/publish`),
      [200],
      'xuất bản bản sửa',
    );
    const row = await withDb(
      async (db) =>
        (
          await db.query('select title, slug from quizzes where id = $1', [
            ids[0],
          ])
        ).rows[0],
    );
    expect(row).toEqual({ title: 'Tên đã đổi (slug e2e)', slug });
  });

  it('tắt Công khai thì địa chỉ báo như quiz không tồn tại', async () => {
    const slug = await slugOf(ids[1]);
    expectStatus(
      await as('khoa').patch(`/quizzes/${ids[1]}`, { visibility: 'PRIVATE' }),
      [200],
      'tắt Công khai',
    );
    const off = await anon().get(`/public-quizzes/${slug}`);
    expect(off.status).toBe(404);
    expect(off.data.code).toBe('QUIZ_NOT_PUBLIC');
    expect(JSON.stringify(off.data)).not.toContain('Đồ thị');
  });
});
