// SCRUM-66: phân quyền tổ chức và vòng đời lời mời (RB-31..34, RB-43, RB-44, AC-17).
// Vinh là tài khoản quản trị HCMUS; Hà là Giảng viên, Minh là Người học; Yến ở Trung tâm Tin học.
import type { AxiosResponse } from 'axios';
import {
  ACCOUNTS,
  EMAILS,
  EXPIRED_ACTIVATION_TOKEN,
  MEMBERS,
  ORGS,
  QUIZZES,
  type Who,
} from '../support/data';
import { count, hasDatabase, withDb } from '../support/db';
import { anon, as, DENIED, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;
const org = ORGS.hcmus;

describeDb('Tổ chức và lời mời (SCRUM-66)', () => {
  describe('Chỉ Quản trị quản lý thành viên', () => {
    it('quản trị xem được thành viên (đối chứng)', async () => {
      const res = await as('vinh').get(`/organizations/${org}/members`);
      expectStatus(res, [200], 'Vinh xem thành viên');
    });

    it.each<Who>(['ha', 'minh', 'yen'])(
      '%s không mời, đổi vai trò, loại thành viên hay gửi lại lời mời',
      async (who) => {
        const api = as(who);
        const allowed = who === 'yen' ? DENIED : [403];
        const body = { emails: [EMAILS.khoa], role: 'LEARNER' };
        const calls: [string, () => Promise<AxiosResponse>][] = [
          ['xem thành viên', () => api.get(`/organizations/${org}/members`)],
          [
            'xem trước lời mời',
            () => api.post(`/organizations/${org}/invitations/preview`, body),
          ],
          [
            'gửi lời mời',
            () => api.post(`/organizations/${org}/invitations`, body),
          ],
          [
            'đổi vai trò',
            () =>
              api.patch(`/organizations/${org}/members/${MEMBERS.dat}`, {
                role: 'TEACHER',
              }),
          ],
          [
            'loại thành viên',
            () => api.delete(`/organizations/${org}/members/${MEMBERS.tuan}`),
          ],
          [
            'gửi lại lời mời',
            () =>
              api.post(
                `/organizations/${org}/members/${MEMBERS.yenExpiredInvite}/resend-invitation`,
              ),
          ],
        ];
        for (const [name, call] of calls)
          expectStatus(await call(), allowed, `${who}: ${name}`);
        // Không có thay đổi nào lọt qua.
        expect(
          await count(`org_members where org_id = $1 and email = $2`, [
            org,
            EMAILS.khoa,
          ]),
        ).toBe(0);
      },
    );
  });

  describe('Quản trị và Giảng viên tách biệt (RB-43, AC-17)', () => {
    it('tài khoản quản trị không soạn quiz, không mở lớp', async () => {
      expectStatus(await as('vinh').post('/quizzes'), [403], 'Vinh tạo quiz');
      expectStatus(await as('vinh').get('/classes'), [403], 'Vinh xem lớp');
    });

    it('giảng viên không mở cổng quản trị', async () => {
      expectStatus(
        await as('ha').get(`/organizations/${org}`),
        [403],
        'Hà xem thông tin tổ chức',
      );
    });

    it('không đổi vai trò thành Quản trị', async () => {
      const res = await as('vinh').patch(
        `/organizations/${org}/members/${MEMBERS.dat}`,
        { role: 'ADMIN' },
      );
      expectStatus(res, [400, 422], 'Vinh đổi Đạt thành Quản trị');
    });

    it('không loại được quản trị viên cuối cùng', async () => {
      const vinhMember = await withDb(async (db) => {
        const r = await db.query<{ id: string }>(
          `select id from org_members where org_id = $1 and email = $2`,
          [org, EMAILS.vinh],
        );
        return r.rows[0]?.id;
      });
      const res = await as('vinh').delete(
        `/organizations/${org}/members/${vinhMember}`,
      );
      if (!expectStatus(res, [422], 'Vinh tự loại mình (quản trị cuối)'))
        return;
      expect(res.data.code).toBe('LAST_ADMIN');
    });
  });

  describe('Lời mời hết hạn (RB-32)', () => {
    const id = MEMBERS.yenExpiredInvite;

    it('người nhận thấy lời mời đã hết hạn và không chấp nhận được', async () => {
      const view = await as('yen').get(`/invitations/${id}`);
      if (expectStatus(view, [200], 'Yến xem lời mời hết hạn'))
        expect(view.data.expired).toBe(true);

      const res = await as('yen').post(`/invitations/${id}/accept`);
      if (!expectStatus(res, [410], 'Yến chấp nhận lời mời hết hạn')) return;
      expect(res.data.code).toBe('INVITATION_EXPIRED');
      expect(
        await count(`org_members where id = $1 and status = 'PENDING'`, [id]),
      ).toBe(1);
    });

    it('người khác không xem hay trả lời lời mời không gửi cho mình', async () => {
      const api = as('minh');
      expectStatus(
        await api.get(`/invitations/${id}`),
        DENIED,
        'Minh xem lời mời của Yến',
      );
      expectStatus(
        await api.post(`/invitations/${id}/accept`),
        DENIED,
        'Minh chấp nhận lời mời của Yến',
      );
      expectStatus(
        await api.post(`/invitations/${id}/decline`),
        DENIED,
        'Minh từ chối lời mời của Yến',
      );
    });

    it('quản trị gửi lại thì lời mời có hạn mới và chấp nhận được', async () => {
      const resend = await as('vinh').post(
        `/organizations/${org}/members/${id}/resend-invitation`,
      );
      if (!expectStatus(resend, [200, 201], 'Vinh gửi lại lời mời')) return;
      expect(
        await count(
          `org_members where id = $1 and status = 'PENDING' and expires_at > now() + interval '6 days'`,
          [id],
        ),
      ).toBe(1);

      const res = await as('yen').post(`/invitations/${id}/accept`);
      if (!expectStatus(res, [200], 'Yến chấp nhận lời mời đã gửi lại')) return;
      expect(
        await count(
          `org_members where id = $1 and status = 'JOINED' and account_id = $2`,
          [id, ACCOUNTS.yen],
        ),
      ).toBe(1);
    });
  });

  describe('Tài khoản chưa kích hoạt (RB-33)', () => {
    it('liên kết kích hoạt hết hạn không dùng được', async () => {
      // Xem liên kết hết hạn vẫn trả 200 với expired true để I-02 hiện trạng thái hết hạn
      // (JSDoc getActivation, ActivationView); chỉ POST kích hoạt mới bị chặn bằng 410.
      const view = await anon().get(`/activations/${EXPIRED_ACTIVATION_TOKEN}`);
      if (expectStatus(view, [200], 'mở liên kết kích hoạt hết hạn')) {
        expect(view.data.expired).toBe(true);
        expect(view.data).not.toHaveProperty('token');
        expect(view.data).not.toHaveProperty('accountId');
      }

      const res = await anon().post(
        `/activations/${EXPIRED_ACTIVATION_TOKEN}`,
        {
          name: 'Trịnh Như Quỳnh',
          password: 'Csc10004@E2e',
        },
      );
      expectStatus(res, [410], 'kích hoạt bằng liên kết hết hạn');
      expect(
        await count(`org_members where id = $1 and status = 'INACTIVE'`, [
          MEMBERS.inactiveExpired,
        ]),
      ).toBe(1);
    });

    it('liên kết không tồn tại trả không tìm thấy', async () => {
      const res = await anon().get('/activations/khong-co-lien-ket-nay');
      expectStatus(res, [404], 'mở liên kết kích hoạt không tồn tại');
    });
  });

  describe('Từ chối lời mời không đổi tài khoản', () => {
    it('Linh từ chối lời mời của Trung tâm Tin học, vẫn là Người học HCMUS', async () => {
      const snapshot = () =>
        withDb(async (db) => {
          const acc = await db.query(
            `select email, name, active_org_id from accounts where id = $1`,
            [ACCOUNTS.linh],
          );
          const joined = await db.query(
            `select org_id, role from org_members where account_id = $1 and status = 'JOINED' order by org_id`,
            [ACCOUNTS.linh],
          );
          return { account: acc.rows[0], joined: joined.rows };
        });
      const before = await snapshot();

      const res = await as('linh').post(
        `/invitations/${MEMBERS.linhPendingInvite}/decline`,
      );
      if (!expectStatus(res, [200], 'Linh từ chối lời mời')) return;

      expect(await snapshot()).toEqual(before);
      expect(
        await count(`org_members where id = $1 and status = 'DECLINED'`, [
          MEMBERS.linhPendingInvite,
        ]),
      ).toBe(1);
    });
  });

  describe('Loại thành viên không xoá dữ liệu (RB-34)', () => {
    it('Tuấn bị loại khỏi tổ chức, quiz của Tuấn vẫn còn nguyên', async () => {
      const res = await as('vinh').delete(
        `/organizations/${org}/members/${MEMBERS.tuan}`,
      );
      if (!expectStatus(res, [204], 'Vinh loại Tuấn')) return;

      expect(
        await count(
          `org_members where id = $1 and status = 'JOINED' and removed_at is not null`,
          [MEMBERS.tuan],
        ),
      ).toBe(1);
      expect(
        await count(`quizzes where id = $1 and owner_id = $2`, [
          QUIZZES.tuanPrivate,
          ACCOUNTS.tuan,
        ]),
      ).toBe(1);
      expect(
        await count(`questions where quiz_id = $1`, [QUIZZES.tuanPrivate]),
      ).toBe(2);
      expect(await count(`accounts where id = $1`, [ACCOUNTS.tuan])).toBe(1);
    });
  });

  describe('Mời email đã có tài khoản (RB-32)', () => {
    it('không tạo tài khoản trùng, mời lặp không tạo dòng trùng', async () => {
      const res = await as('vinh').post(`/organizations/${org}/invitations`, {
        emails: [EMAILS.khoa],
        role: 'LEARNER',
      });
      if (!expectStatus(res, [200, 201], 'Vinh mời Khoa')) return;
      expect(JSON.stringify(res.data)).toContain('TH1');

      const again = await as('vinh').post(`/organizations/${org}/invitations`, {
        emails: [EMAILS.khoa],
        role: 'LEARNER',
      });
      if (expectStatus(again, [200, 201], 'Vinh mời lại Khoa'))
        expect(JSON.stringify(again.data)).toContain('SKIP');

      expect(await count(`accounts where email = $1`, [EMAILS.khoa])).toBe(1);
      expect(
        await count(`org_members where org_id = $1 and email = $2`, [
          org,
          EMAILS.khoa,
        ]),
      ).toBe(1);
    });
  });
});
