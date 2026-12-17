// F70, AC-55: quản trị nền tảng khoá tài khoản giảng viên (RB-118). Phiên đang mở nhận 403 ACCOUNT_SUSPENDED (kể cả
// route mở khi gửi token), quiz công khai của người đó biến khỏi trang Khám phá; mở khoá thì trở lại như cũ.
// Dữ liệu: seed (apps/api/prisma/seed.ts). Huy có quiz công khai QUIZZES.huyPublic; "Đội vận hành Classail"
// (vanhanh@hcmus.edu.vn, người thứ 37 trong seed) là quản trị nền tảng. e2e không cấu hình Supabase nên bước cấm đăng
// nhập ở Supabase Auth lỗi và chỉ ghi log; API vẫn trả thành công (account-admin.service.ts).
import axios from 'axios';
import { ACCOUNTS, QUIZZES } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
import { anon, as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const OPS_ID = '0b000000-0000-4000-8000-000000000037';
const host = process.env['HOST'] ?? 'localhost';
const port = process.env['PORT'] ?? '3333';
const ops = axios.create({
  baseURL: `http://${host}:${port}/api/v1`,
  headers: { 'X-Dev-Account-Id': OPS_ID },
  validateStatus: () => true,
});

async function publicIds(): Promise<string[] | null> {
  const res = await anon().get('/public-quizzes', {
    params: { pageSize: 100 },
  });
  return expectStatus(res, [200], 'GET /public-quizzes')
    ? (res.data.data as { id: string }[]).map((q) => q.id)
    : null;
}

describeDb('Khoá tài khoản (F70, AC-55)', () => {
  // Dù test giữa chừng lỗi cũng mở khoá lại để không ảnh hưởng bộ test khác dùng tài khoản Huy.
  afterAll(() =>
    withDb((db) =>
      db.query(
        'update accounts set suspended_at = null, suspend_reason = null where id = $1',
        [ACCOUNTS.huy],
      ),
    ),
  );

  it('không khoá được quản trị nền tảng hay chính mình', async () => {
    const res = await ops.post(`/platform-admin/accounts/${OPS_ID}/suspend`, {
      reason: 'Thử khoá chính mình',
    });
    if (!expectStatus(res, [422], 'POST suspend chính mình')) return;
    expect(res.data.code).toBe('CANNOT_SUSPEND_PLATFORM_ADMIN');
  });

  it('khoá thì phiên đang mở nhận 403, quiz công khai biến mất; mở khoá thì trở lại', async () => {
    const before = await publicIds();
    if (!before) return;
    expect(before).toContain(QUIZZES.huyPublic);

    const suspended = await ops.post(
      `/platform-admin/accounts/${ACCOUNTS.huy}/suspend`,
      { reason: 'Đăng quiz công khai vi phạm (e2e)' },
    );
    if (!expectStatus(suspended, [200], 'POST suspend Huy')) return;
    expect(suspended.data).toMatchObject({
      id: ACCOUNTS.huy,
      status: 'SUSPENDED',
      suspendReason: 'Đăng quiz công khai vi phạm (e2e)',
    });

    const me = await as('huy').get('/me');
    expect(me.status).toBe(403);
    expect(me.data.code).toBe('ACCOUNT_SUSPENDED');
    // Route mở nhưng có token: vẫn từ chối.
    const withToken = await as('huy').get('/public-quizzes');
    expect(withToken.status).toBe(403);
    expect(withToken.data.code).toBe('ACCOUNT_SUSPENDED');

    expect(await publicIds()).not.toContain(QUIZZES.huyPublic);
    const search = await anon().get('/public-quizzes', {
      params: { q: 'pham quang huy' },
    });
    expect(search.data.data.map((q: { id: string }) => q.id)).not.toContain(
      QUIZZES.huyPublic,
    );
    const detail = await anon().get(`/public-quizzes/${QUIZZES.huyPublic}`);
    expect(detail.status).toBe(404);
    expect(detail.data.code).toBe('QUIZ_NOT_PUBLIC');

    const unsuspended = await ops.post(
      `/platform-admin/accounts/${ACCOUNTS.huy}/unsuspend`,
    );
    if (!expectStatus(unsuspended, [200], 'POST unsuspend Huy')) return;
    expect(unsuspended.data).toMatchObject({
      status: 'ACTIVE',
      suspendedAt: null,
    });
    expect((await as('huy').get('/me')).status).toBe(200);
    expect(await publicIds()).toContain(QUIZZES.huyPublic);
  });
});
