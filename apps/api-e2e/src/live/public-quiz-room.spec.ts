// Mở phòng live từ quiz công khai của người khác và chỉnh cài đặt trong sảnh (BRD v1.0 mục 7.10: BR-42, BR-43,
// RB-128 đến RB-132; AC-63, AC-66, AC-67 phần API). Quy tắc ở JSDoc LiveService.create, LiveService.update và
// docs/backend/rest-api.md mục Live.
// Tài khoản: Minh (người học, không phải tác giả) mở phòng từ quiz công khai của Hà; Khoa dùng riêng cho giới hạn
// tần suất để bộ đếm không ảnh hưởng test khác; Vinh là quản trị tổ chức.
import { RATE_LIMITS } from '@classail/contracts';
import { QUIZZES } from '../support/data';
import {
  clearLiveSessionCache,
  count,
  hasDatabase,
  withDb,
} from '../support/db';
import { anon, as, expectStatus } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

const playsOf = (quizId: string) =>
  withDb(async (db) => {
    const { rows } = await db.query<{ plays: number }>(
      'select plays from quizzes where id = $1',
      [quizId],
    );
    return Number(rows[0]?.plays);
  });

const setHidden = (quizId: string, hidden: boolean) =>
  withDb((db) =>
    db.query('update quizzes set public_hidden_at = $2 where id = $1', [
      quizId,
      hidden ? new Date() : null,
    ]),
  );

describeDb('Live: mở phòng từ quiz công khai (RB-128, RB-129)', () => {
  const opened: string[] = [];

  afterAll(async () => {
    await setHidden(QUIZZES.huyPublic, false);
    for (const id of opened) await as('minh').post(`/live-sessions/${id}/end`);
  });

  it('AC-63: người không phải tác giả mở phòng, cài đặt mặc định, bấm lại vào đúng phòng cũ, không tăng lượt chơi', async () => {
    const playsBefore = await playsOf(QUIZZES.avlPublic);
    const first = await as('minh').post('/live-sessions', {
      quizId: QUIZZES.avlPublic,
      kind: 'OPEN',
    });
    if (!expectStatus(first, [201], 'Minh mở phòng từ quiz công khai của Hà'))
      return;
    expect(first.data).toEqual({
      id: expect.any(String),
      pin: expect.stringMatching(/^\d{6}$/),
      resumed: false,
    });
    opened.push(first.data.id);

    const view = await as('minh').get(`/live-sessions/${first.data.id}`);
    if (expectStatus(view, [200], 'Minh xem sảnh của phòng mình mở'))
      expect(view.data).toEqual(
        expect.objectContaining({
          kind: 'OPEN',
          status: 'WAITING',
          advanceMode: 'TEACHER',
          questionDuration: 30,
          speedScoring: false,
        }),
      );

    const again = await as('minh').post('/live-sessions', {
      quizId: QUIZZES.avlPublic,
      kind: 'OPEN',
    });
    if (expectStatus(again, [200], 'Minh bấm Chơi lại khi phòng còn CHỜ'))
      expect(again.data).toEqual({ ...first.data, resumed: true });
    expect(
      await count(
        "live_sessions where quiz_id = $1 and owner_id = (select owner_id from live_sessions where id = $2) and status = 'WAITING'",
        [QUIZZES.avlPublic, first.data.id],
      ),
    ).toBe(1);

    // Tác giả quiz không thấy phiên của người khác (RB-19, RB-128).
    const author = await as('ha').get(`/live-sessions/${first.data.id}`);
    expectStatus(author, [403, 404], 'Hà (tác giả) đọc phiên của Minh');
    expect(await playsOf(QUIZZES.avlPublic)).toBe(playsBefore);
  });

  it('quiz riêng tư của người khác: 404 QUIZ_NOT_PUBLIC; live lớp từ quiz công khai của người khác: NOT_OWNER', async () => {
    const priv = await as('minh').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
    });
    if (expectStatus(priv, [404], 'Minh mở phòng từ quiz riêng tư của Hà'))
      expect(priv.data.code).toBe('QUIZ_NOT_PUBLIC');
    const cls = await as('huy').post('/live-sessions', {
      quizId: QUIZZES.avlPublic,
      kind: 'CLASS',
      classId: '0e000000-0000-4000-8000-000000000041',
    });
    if (expectStatus(cls, [403], 'Huy mở live lớp từ quiz công khai của Hà'))
      expect(cls.data.code).toBe('NOT_OWNER');
  });

  it('AC-64: tài khoản quản trị tổ chức không mở được phòng', async () => {
    const res = await as('vinh').post('/live-sessions', {
      quizId: QUIZZES.avlPublic,
      kind: 'OPEN',
    });
    if (expectStatus(res, [403], 'Vinh (quản trị tổ chức) bấm Chơi'))
      expect(res.data.code).toBe('REGULAR_ACCOUNT_ONLY');
  });

  it('AC-67: quiz bị ẩn thì không mở phòng mới; phòng đã mở trước đó vẫn chạy tới khi kết thúc', async () => {
    const before = await as('minh').post('/live-sessions', {
      quizId: QUIZZES.huyPublic,
      kind: 'OPEN',
    });
    if (!expectStatus(before, [201], 'Minh mở phòng từ quiz của Huy')) return;
    opened.push(before.data.id);
    const join = await anon().post(
      `/live-sessions/${before.data.id}/participants`,
      { name: 'Bảo Ngọc' },
    );
    expectStatus(join, [201], 'khách vào phòng trước khi quiz bị ẩn');

    await setHidden(QUIZZES.huyPublic, true);
    await clearLiveSessionCache();
    const blocked = await as('dat').post('/live-sessions', {
      quizId: QUIZZES.huyPublic,
      kind: 'OPEN',
    });
    if (expectStatus(blocked, [404], 'Đạt bấm Chơi khi quiz đã bị ẩn'))
      expect(blocked.data.code).toBe('QUIZ_NOT_PUBLIC');

    const start = await as('minh').post(
      `/live-sessions/${before.data.id}/start`,
    );
    if (expectStatus(start, [200], 'phòng mở trước khi ẩn vẫn bắt đầu được'))
      expect(start.data.status).toBe('RUNNING');
    const end = await as('minh').post(`/live-sessions/${before.data.id}/end`);
    if (expectStatus(end, [200], 'phòng mở trước khi ẩn kết thúc bình thường'))
      expect(end.data.status).toBe('ENDED');
  });
});

describeDb('Live: cài đặt trong sảnh (RB-132, AC-66)', () => {
  let sessionId: string | null = null;
  const session = () => {
    if (!sessionId) throw new Error('Thiếu phiên: bước trước chưa chạy được.');
    return sessionId;
  };

  afterAll(async () => {
    if (sessionId) await as('minh').post(`/live-sessions/${sessionId}/end`);
  });

  it('phòng còn CHỜ: đổi sang tự động, 20 giây, bật điểm tốc độ; người khác không đổi được', async () => {
    const created = await as('minh').post('/live-sessions', {
      quizId: QUIZZES.huyPublic,
      kind: 'OPEN',
    });
    if (!expectStatus(created, [201], 'Minh mở phòng để chỉnh cài đặt')) return;
    sessionId = created.data.id;

    const other = await as('ha').patch(`/live-sessions/${session()}`, {
      questionDuration: 20,
    });
    expectStatus(other, [403, 404], 'Hà đổi cài đặt phòng của Minh');

    const res = await as('minh').patch(`/live-sessions/${session()}`, {
      advanceMode: 'AUTO',
      questionDuration: 20,
      speedScoring: true,
    });
    if (expectStatus(res, [200], 'Minh đổi cài đặt khi phòng còn CHỜ'))
      expect(res.data).toEqual(
        expect.objectContaining({
          status: 'WAITING',
          advanceMode: 'AUTO',
          questionDuration: 20,
          speedScoring: true,
        }),
      );

    const bad = await as('minh').patch(`/live-sessions/${session()}`, {
      questionDuration: 5,
    });
    expectStatus(bad, [400], 'thời gian mỗi câu dưới 10 giây');
    const empty = await as('minh').patch(`/live-sessions/${session()}`, {});
    expectStatus(empty, [400], 'PATCH không có trường nào');
  });

  it('bắt đầu chạy đúng cài đặt đã đổi; sau đó đổi thời gian mỗi câu bị chặn', async () => {
    const join = await anon().post(`/live-sessions/${session()}/participants`, {
      name: 'Minh Anh',
    });
    if (!expectStatus(join, [201], 'khách vào sảnh')) return;
    const start = await as('minh').post(`/live-sessions/${session()}/start`);
    if (!expectStatus(start, [200], 'Minh bắt đầu phòng')) return;
    expect(start.data).toEqual(
      expect.objectContaining({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        questionDuration: 20,
        speedScoring: true,
      }),
    );

    const late = await as('minh').patch(`/live-sessions/${session()}`, {
      questionDuration: 60,
    });
    if (expectStatus(late, [409], 'đổi thời gian mỗi câu sau khi bắt đầu'))
      expect(late.data.code).toBe('LIVE_ALREADY_STARTED');
    // Ẩn nhân vật vẫn đổi được khi đang chạy (RB-42).
    const hide = await as('minh').patch(`/live-sessions/${session()}`, {
      hideAvatars: true,
    });
    if (expectStatus(hide, [200], 'ẩn nhân vật khi đang chạy'))
      expect(hide.data).toEqual(
        expect.objectContaining({ hideAvatars: true, questionDuration: 20 }),
      );
  });
});

describeDb('Live: giới hạn mở phòng (RB-70, AC-67)', () => {
  it('mở phòng mới liên tục vượt ngưỡng thì 429 RATE_LIMITED kèm Retry-After', async () => {
    const { limit, windowSeconds } = RATE_LIMITS.createLive;
    let limited:
      | {
          status: number;
          data: { code?: string };
          headers: Record<string, unknown>;
        }
      | undefined;
    // Linh không mở live ở bộ test nào khác: hết lượt ở đây không chặn test chạy sau.
    // Mỗi lần kết thúc phòng vừa mở để lần sau tạo phòng mới (phòng CHỜ cũ được trả lại và không tính).
    for (let i = 0; i <= limit; i++) {
      const res = await as('linh').post('/live-sessions', {
        quizId: QUIZZES.avlPublic,
        kind: 'OPEN',
      });
      if (res.status === 429) {
        limited = res;
        break;
      }
      expectStatus(res, [201], `Linh mở phòng lần ${i + 1}`);
      await as('linh').post(`/live-sessions/${res.data.id}/end`);
    }
    expect(limited).toBeDefined();
    if (!limited) return;
    expect(limited.data.code).toBe('RATE_LIMITED');
    const retryAfter = Number(limited.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(windowSeconds);
  });
});
