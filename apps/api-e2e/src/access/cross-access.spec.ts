// SCRUM-23: không vượt quyền bằng cách đổi ID, PIN, link hay mã lớp (RB-19, NFR-02, AC-08, AC-11).
// Giảng viên A là Hà, giảng viên B là Huy (cùng tổ chức HCMUS), Yến ở tổ chức khác, Đạt là người học HCMUS ngoài lớp A.
// Mỗi nhóm có một kiểm tra đối chứng: chủ sở hữu đọc được, để "B bị từ chối" không đúng chỉ vì endpoint từ chối tất cả.
import {
  ACCOUNTS,
  ASSIGNMENTS,
  ATTEMPTS,
  CLASSES,
  LIVE,
  ORGS,
  PARTICIPANTS,
  QUIZZES,
  type Who,
} from '../support/data';
import { count, hasDatabase } from '../support/db';
import { as, anon, DENIED, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

type Probe = [
  name: string,
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  url: string,
  body?: unknown,
];

/** Gọi lần lượt từng thao tác bằng `who` và yêu cầu mọi thao tác bị từ chối. */
async function expectAllDenied(who: Who, probes: Probe[]) {
  const api = as(who);
  for (const [name, method, url, body] of probes) {
    const res =
      method === 'get' || method === 'delete'
        ? await api[method](url)
        : await api[method](url, body ?? {});
    expectStatus(
      res,
      DENIED,
      `${who}: ${name} (${method.toUpperCase()} ${url})`,
    );
  }
}

const SAVE_QUIZ = {
  title: 'Sửa trái phép',
  description: '',
  questions: [
    { text: 'Câu hỏi', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
  ],
  version: 1,
};

describeDb('Truy cập chéo (SCRUM-23, RB-19)', () => {
  describe('Quiz của giảng viên khác', () => {
    const q = QUIZZES.cppPrivate;
    const draft = QUIZZES.graphDraft;

    it('chủ sở hữu đọc được quiz riêng tư của mình (đối chứng)', async () => {
      const res = await as('ha').get(`/quizzes/${q}`);
      expectStatus(res, [200], 'Hà đọc quiz của mình');
    });

    it('giảng viên B không đọc, sửa, xuất bản, xoá hay nhân bản quiz riêng tư của A', async () => {
      await expectAllDenied('huy', [
        ['đọc quiz', 'get', `/quizzes/${q}`],
        ['lưu nháp', 'put', `/quizzes/${draft}`, SAVE_QUIZ],
        ['đổi công khai', 'patch', `/quizzes/${q}`, { visibility: 'PUBLIC' }],
        ['xoá', 'delete', `/quizzes/${draft}`],
        ['xem lỗi xuất bản', 'get', `/quizzes/${draft}/validation`],
        [
          'xuất bản',
          'post',
          `/quizzes/${draft}/publish`,
          { visibility: 'PRIVATE' },
        ],
        ['nhân bản quiz riêng tư', 'post', `/quizzes/${q}/duplicate`, {}],
        ['xem bản sửa', 'get', `/quizzes/${q}/revision`],
        ['tạo bản sửa', 'post', `/quizzes/${q}/revision`],
        ['xuất bản bản sửa', 'post', `/quizzes/${q}/revision/publish`],
      ]);
    });

    it('người học và tài khoản tổ chức khác cũng không đọc được', async () => {
      await expectAllDenied('minh', [['đọc quiz', 'get', `/quizzes/${q}`]]);
      await expectAllDenied('yen', [['đọc quiz', 'get', `/quizzes/${q}`]]);
    });

    it('quiz riêng tư không mở được qua đường dẫn tự chơi công khai', async () => {
      const res = await anon().get(`/public-quizzes/${q}`);
      expectStatus(res, [404], 'khách mở quiz riêng tư qua /public-quizzes');
    });

    it('thư viện của B không chứa quiz của A', async () => {
      const res = await as('huy').get('/quizzes');
      if (!expectStatus(res, [200], 'Huy xem thư viện')) return;
      const ids = (res.data.data as { id: string }[]).map((x) => x.id);
      expect(ids).not.toContain(q);
      expect(ids).not.toContain(draft);
    });
  });

  describe('Lớp của giảng viên khác (AC-11)', () => {
    const c = CLASSES.haClass;

    it('chủ lớp đọc được lớp và danh sách lớp (đối chứng)', async () => {
      expectStatus(await as('ha').get(`/classes/${c}`), [200], 'Hà đọc lớp');
      expectStatus(
        await as('ha').get(`/classes/${c}/members`),
        [200],
        'Hà đọc danh sách lớp',
      );
    });

    it('giảng viên B không đọc, sửa, lưu trữ, đổi mã, xem hay sửa danh sách lớp của A', async () => {
      await expectAllDenied('huy', [
        ['đọc lớp', 'get', `/classes/${c}`],
        ['đổi tên', 'patch', `/classes/${c}`, { name: 'Đổi tên trái phép' }],
        ['lưu trữ', 'post', `/classes/${c}/archive`],
        ['đổi mã', 'post', `/classes/${c}/rotate-code`],
        ['xem danh sách', 'get', `/classes/${c}/members`],
        ['loại người học', 'delete', `/classes/${c}/members/${ACCOUNTS.minh}`],
      ]);
    });

    it('người học trong lớp không xem được danh sách lớp', async () => {
      await expectAllDenied('minh', [
        ['đọc lớp', 'get', `/classes/${c}`],
        ['xem danh sách', 'get', `/classes/${c}/members`],
      ]);
    });

    it('nhập đúng mã thì vào được dù không thuộc tổ chức; chủ lớp, quản trị tổ chức thì không', async () => {
      const enroll = (who: Who) =>
        as(who).post('/class-enrollments', { code: CLASSES.haCode });
      for (const who of ['yen', 'yen', 'khoa'] as const)
        expectStatus(await enroll(who), [200], `${who} vào lớp bằng mã`);
      // Không thêm ai vào tổ chức của lớp (RB-46), vào lặp không trùng (RB-21).
      expect(
        await count(`class_members where class_id = $1 and account_id = $2`, [
          c,
          ACCOUNTS.yen,
        ]),
      ).toBe(1);
      expect(
        await count(
          `org_members where org_id = $1 and account_id = $2 and status = 'JOINED'`,
          [ORGS.hcmus, ACCOUNTS.khoa],
        ),
      ).toBe(0);

      const members = await as('ha').get(`/classes/${c}/members`);
      if (expectStatus(members, [200], 'Hà đọc danh sách lớp'))
        expect(
          members.data.find(
            (m: { accountId: string }) => m.accountId === ACCOUNTS.khoa,
          ),
        ).toMatchObject({ studentId: null });

      expectStatus(await enroll('ha'), [400], 'chủ lớp vào lớp mình (RB-123)');
      expectStatus(await enroll('vinh'), [403], 'quản trị tổ chức vào lớp');
      for (const who of ['yen', 'khoa'] as const)
        await as('ha').delete(`/classes/${c}/members/${ACCOUNTS[who]}`);
    });

    it('danh sách lớp của B không chứa lớp của A', async () => {
      const res = await as('huy').get('/classes');
      if (!expectStatus(res, [200], 'Huy xem lớp của mình')) return;
      const ids = (res.data.data as { id: string }[]).map((x) => x.id);
      expect(ids).toContain(CLASSES.huyClass);
      expect(ids).not.toContain(c);
    });
  });

  describe('Bài giao và lượt làm', () => {
    const a = ASSIGNMENTS.haOpen;

    it('chủ bài theo dõi OPEN nhưng chỉ đọc report/CSV sau CLOSED (đối chứng)', async () => {
      expectStatus(
        await as('ha').get(`/assignments/${a}`),
        [200],
        'Hà theo dõi bài OPEN',
      );
      for (const suffix of ['report', 'report.csv']) {
        const res = await as('ha').get(`/assignments/${a}/${suffix}`);
        if (
          expectStatus(res, [409], `Hà chưa được xem ${suffix} trước công bố`)
        ) {
          expect(res.data.code).toBe('RESULT_NOT_PUBLISHED');
        }
      }
      // Tạo bài độc lập để không đóng fixture OPEN mà các kiểm tra quyền/lượt làm còn dùng.
      const created = await as('ha').post('/assignments', {
        quizId: QUIZZES.cppPrivate,
        classId: CLASSES.haClass,
      });
      if (!expectStatus(created, [201], 'Hà tạo bài giao đối chứng')) return;
      const closed = await as('ha').post(
        `/assignments/${created.data.id}/close`,
      );
      if (!expectStatus(closed, [200], 'Hà đóng bài giao đối chứng')) return;
      for (const suffix of ['report', 'report.csv']) {
        expectStatus(
          await as('ha').get(`/assignments/${created.data.id}/${suffix}`),
          [200],
          `Hà xem ${suffix} sau công bố`,
        );
      }
    });

    it('giảng viên B không theo dõi, đóng hay xem báo cáo bài của A', async () => {
      await expectAllDenied('huy', [
        ['theo dõi', 'get', `/assignments/${a}`],
        ['đóng bài', 'post', `/assignments/${a}/close`],
        ['báo cáo', 'get', `/assignments/${a}/report`],
        ['xuất CSV', 'get', `/assignments/${a}/report.csv`],
      ]);
    });

    it('người học được giao không mở được màn theo dõi hay báo cáo của giáo viên', async () => {
      await expectAllDenied('minh', [
        ['theo dõi', 'get', `/assignments/${a}`],
        ['báo cáo', 'get', `/assignments/${a}/report`],
      ]);
    });

    it('người không được giao không bắt đầu được lượt làm (RB-22)', async () => {
      const res = await as('dat').post(`/assignments/${a}/attempts`);
      expectStatus(res, DENIED, 'Đạt (ngoài danh sách) bắt đầu lượt làm');
    });

    it('người làm đọc được lượt của mình (đối chứng)', async () => {
      const res = await as('minh').get(`/attempts/${ATTEMPTS.minh}`);
      expectStatus(res, [200], 'Minh đọc lượt của mình');
    });

    it('người học không đọc, lưu, nộp hay xem kết quả lượt làm của người khác', async () => {
      const t = ATTEMPTS.minh;
      await expectAllDenied('trang', [
        ['đọc lượt', 'get', `/attempts/${t}`],
        [
          'lưu đáp án',
          'put',
          `/attempts/${t}/answers/1`,
          { choice: 2, version: 2 },
        ],
        ['nhớ câu đang xem', 'patch', `/attempts/${t}`, { currentIndex: 2 }],
        ['nộp bài', 'post', `/attempts/${t}/submit`],
        ['xem kết quả', 'get', `/attempts/${t}/result`],
      ]);
      await expectAllDenied('huy', [['đọc lượt', 'get', `/attempts/${t}`]]);
    });
  });

  describe('Phiên live', () => {
    it('chủ phiên đọc được phiên và báo cáo (đối chứng)', async () => {
      expectStatus(
        await as('ha').get(`/live-sessions/${LIVE.ended.id}`),
        [200],
        'Hà đọc phiên',
      );
      expectStatus(
        await as('ha').get(`/live-sessions/${LIVE.ended.id}/report`),
        [200],
        'Hà xem báo cáo phiên',
      );
    });

    it('giảng viên B không điều khiển hay xem báo cáo phiên của A', async () => {
      await expectAllDenied('huy', [
        ['đọc phiên', 'get', `/live-sessions/${LIVE.ended.id}`],
        [
          'ẩn nhân vật',
          'patch',
          `/live-sessions/${LIVE.waiting.id}`,
          { hideAvatars: true },
        ],
        ['bắt đầu', 'post', `/live-sessions/${LIVE.waiting.id}/start`],
        [
          'chuyển câu',
          'post',
          `/live-sessions/${LIVE.running.id}/next-question`,
          { fromIndex: 0 },
        ],
        ['kết thúc', 'post', `/live-sessions/${LIVE.running.id}/end`],
        [
          'xem người tham gia',
          'get',
          `/live-sessions/${LIVE.waiting.id}/participants`,
        ],
        [
          'loại người tham gia',
          'delete',
          `/live-sessions/${LIVE.waiting.id}/participants/${PARTICIPANTS.waitingGuest.id}`,
        ],
        ['báo cáo', 'get', `/live-sessions/${LIVE.ended.id}/report`],
        ['xuất CSV', 'get', `/live-sessions/${LIVE.ended.id}/report.csv`],
        ['bảng xếp hạng', 'get', `/live-sessions/${LIVE.ended.id}/leaderboard`],
      ]);
    });

    it('token người tham gia của phiên này không dùng được cho phiên khác', async () => {
      const res = await participant(PARTICIPANTS.runningGuest.token).get(
        `/live-sessions/${LIVE.waiting.id}/participants/me`,
      );
      expectStatus(
        res,
        [401, 403, 404],
        'token phiên đang chạy dùng cho phiên đang chờ',
      );
    });

    it('người tham gia đọc được trạng thái của mình (đối chứng)', async () => {
      const res = await participant(PARTICIPANTS.runningGuest.token).get(
        `/live-sessions/${LIVE.running.id}/participants/me`,
      );
      expectStatus(res, [200], 'khách đọc trạng thái của mình');
    });

    it('live lớp cho người ngoài danh sách vào và không tự gắn kết quả (F14)', async () => {
      const res = await as('dat').post(
        `/live-sessions/${LIVE.classWaiting.id}/participants`,
        {},
      );
      if (
        !expectStatus(
          res,
          [201],
          'Đạt vào live lớp A với trạng thái ngoài danh sách',
        )
      )
        return;
      const people = await as('ha').get(
        `/live-sessions/${LIVE.classWaiting.id}/participants`,
      );
      expectStatus(people, [200], 'host kiểm tra người ngoài danh sách');
      expect(
        people.data.find(
          (person: { id: string }) => person.id === res.data.participant.id,
        ).studentLink,
      ).toMatchObject({ accountId: null, status: 'UNMATCHED' });
    });
  });

  describe('Không lộ đáp án và email (NFR-02, RB-16)', () => {
    it('người làm bài không nhận đáp án đúng trước khi công bố', async () => {
      const res = await as('minh').get(`/attempts/${ATTEMPTS.minh}`);
      if (!expectStatus(res, [200], 'Minh đọc lượt của mình')) return;
      expect(JSON.stringify(res.data)).not.toMatch(/correctIndex|"correct"/);
    });

    it('khách tự chơi quiz công khai không nhận đáp án đúng', async () => {
      const res = await anon().get(`/public-quizzes/${QUIZZES.avlPublic}`);
      if (!expectStatus(res, [200], 'khách mở quiz công khai')) return;
      expect(JSON.stringify(res.data)).not.toMatch(/correctIndex/);
    });

    it('người tham gia live không nhận đáp án của câu đang mở', async () => {
      const res = await participant(PARTICIPANTS.runningGuest2.token).get(
        `/live-sessions/${LIVE.running.id}/participants/me`,
      );
      if (!expectStatus(res, [200], 'khách đọc câu đang mở')) return;
      expect(JSON.stringify(res.data)).not.toMatch(/correctIndex|"correct"/);
    });

    it('bảng xếp hạng không chứa email', async () => {
      const res = await participant(PARTICIPANTS.endedGuest.token).get(
        `/live-sessions/${LIVE.ended.id}/leaderboard`,
      );
      if (!expectStatus(res, [200], 'khách xem bảng xếp hạng')) return;
      expect(JSON.stringify(res.data)).not.toMatch(/@/);
    });
  });
});
