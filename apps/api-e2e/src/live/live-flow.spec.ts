// SCRUM-53: luồng live thành công từ tạo phòng đến bảng xếp hạng (AC-02, AC-03, AC-14).
// Mã lỗi theo JSDoc "Quy tắc" ở apps/api/src/modules/live/live.service.ts và reports.service.ts (getLeaderboard).
// Phiên tạo qua API ở chế độ giáo viên chuyển câu, mỗi câu 120 giây để không câu nào hết giờ trong lúc chạy test.
// Các bước chạy lần lượt và dùng chung phiên tạo ở bước đầu; fixtures.ts xoá phiên này ở lần chạy sau.
import { QUIZZES } from '../support/data';
import {
  clearLiveSessionCache,
  count,
  hasDatabase,
  withDb,
} from '../support/db';
import { anon, as, DENIED, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`Thiếu ${what}: bước trước chưa chạy được.`);
  return value;
}

/** Quiz C++ của Hà có 4 câu; đáp án đúng 0, 1, 3, 0 (fixtures.ts, CPP_QUESTIONS). */
const QUESTION_COUNT = 4;

interface Player {
  id: string;
  token: string;
  name: string;
}

describeDb('Live: luồng thành công (SCRUM-53)', () => {
  let sessionId: string | null = null;
  let pin: string | null = null;
  /** an, an2 cùng gõ tên "Minh Anh"; ngoc vào sau. */
  const players: Record<'an' | 'an2' | 'ngoc', Player | null> = {
    an: null,
    an2: null,
    ngoc: null,
  };

  const session = () => need(sessionId, 'phiên live');
  const player = (key: keyof typeof players) => need(players[key], key);
  const answerUrl = (i: number) =>
    `/live-sessions/${session()}/participants/me/answers/${i}`;
  const answer = (key: keyof typeof players, index: number, choice: number) =>
    participant(player(key).token).put(answerUrl(index), { choice });

  it('Hà tạo phòng: PIN 6 chữ số, phòng chờ và mở cho khách (T-04, RB-06)', async () => {
    const res = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      advanceMode: 'TEACHER',
      questionDuration: 120,
    });
    if (!expectStatus(res, [201], 'Hà tạo phòng live')) return;
    sessionId = res.data.id;
    pin = res.data.pin;
    expect(pin).toMatch(/^\d{6}$/);

    const room = await anon().get(`/live-rooms/${pin}`);
    if (!expectStatus(room, [200], 'khách tìm phòng bằng PIN')) return;
    expect(room.data).toMatchObject({
      sessionId,
      status: 'WAITING',
      kind: 'OPEN',
      joinable: true,
    });
  });

  it('chưa có ai thì chưa bắt đầu được (RB-08)', async () => {
    const res = await as('ha').post(`/live-sessions/${session()}/start`);
    if (expectStatus(res, [422], 'Hà bắt đầu phòng trống'))
      expect(res.data.code).toBe('LIVE_NO_PARTICIPANTS');
  });

  it('khách vào phòng: tên trùng có hậu tố, tên không hợp lệ bị chặn (G-01, RB-29, RB-40)', async () => {
    const join = (name: string) =>
      anon().post(`/live-sessions/${session()}/participants`, { name });

    for (const [key, name] of [
      ['an', 'Minh Anh'],
      ['an2', 'Minh Anh'],
      ['ngoc', 'Bảo Ngọc'],
    ] as const) {
      const res = await join(name);
      if (!expectStatus(res, [201], `khách "${name}" vào phòng`)) return;
      expect(typeof res.data.participantToken).toBe('string');
      players[key] = {
        id: res.data.participant.id,
        token: res.data.participantToken,
        name: res.data.participant.name,
      };
    }
    expect(player('an').name).toBe('Minh Anh');
    expect(player('an2').name).toBe('Minh Anh (2)');
    expect(player('an2').id).not.toBe(player('an').id);

    const blank = await join('   ');
    if (expectStatus(blank, [400], 'khách vào với tên toàn khoảng trắng'))
      expect(blank.data.code).toBe('NAME_INVALID');
    const tooLong = await join('Nguyễn Thị Minh Khai');
    if (expectStatus(tooLong, [400], 'khách vào với tên quá 16 ký tự'))
      expect(tooLong.data.code).toBe('NAME_INVALID');

    const lobby = await as('ha').get(
      `/live-sessions/${session()}/participants`,
    );
    if (!expectStatus(lobby, [200], 'Hà xem sảnh chờ')) return;
    expect(lobby.data.map((p: { name: string }) => p.name)).toEqual([
      'Minh Anh',
      'Minh Anh (2)',
      'Bảo Ngọc',
    ]);
  });

  it('Hà đổi chủ đề phòng: người tham gia nhận cùng chủ đề; mã lạ, người khác bị chặn (RB-139, AC-74)', async () => {
    const url = `/live-sessions/${session()}`;
    const myTheme = async () =>
      (await participant(player('an').token).get(`${url}/participants/me`)).data
        .theme;

    const before = await as('ha').get(url);
    if (!expectStatus(before, [200], 'Hà xem phòng mới tạo')) return;
    expect(before.data.themeChoice).toBe('AUTO');
    expect(await myTheme()).toBe(before.data.theme);

    const picked = await as('ha').patch(url, { themeChoice: 'DEEP_SEA' });
    if (!expectStatus(picked, [200], 'Hà chọn chủ đề Biển đêm')) return;
    expect(picked.data).toMatchObject({
      themeChoice: 'DEEP_SEA',
      theme: 'DEEP_SEA',
    });
    expect(await myTheme()).toBe('DEEP_SEA');

    const unknown = await as('ha').patch(url, { themeChoice: 'KHONG_CO' });
    if (expectStatus(unknown, [400], 'Hà gửi mã chủ đề lạ'))
      expect(unknown.data.code).toBe('VALIDATION_FAILED');
    const other = await as('minh').patch(url, { themeChoice: 'TET' });
    expectStatus(other, DENIED, 'người khác đổi chủ đề phòng của Hà');
    expect(await myTheme()).toBe('DEEP_SEA');
  });

  it('trước khi bắt đầu: chưa trả lời được, chưa có bảng xếp hạng (RB-16, RB-28)', async () => {
    const early = await answer('an', 0, 0);
    if (expectStatus(early, [409], 'khách trả lời khi phòng còn chờ'))
      expect(early.data.code).toBe('LIVE_NOT_RUNNING');

    const board = await as('ha').get(`/live-sessions/${session()}/leaderboard`);
    if (expectStatus(board, [409], 'Hà xem bảng xếp hạng khi chưa kết thúc'))
      expect(board.data.code).toBe('LIVE_NOT_ENDED');
  });

  it('Hà bắt đầu: mở câu 0, đóng cửa phòng (RB-05, RB-07)', async () => {
    const res = await as('ha').post(`/live-sessions/${session()}/start`);
    if (!expectStatus(res, [200], 'Hà bắt đầu phiên')) return;
    expect(res.data).toMatchObject({
      status: 'RUNNING',
      currentIndex: 0,
      participantCount: 3,
      answeredCount: 0,
      questionCount: QUESTION_COUNT,
    });
    // Câu còn giờ: host chưa thấy đáp án (RB-16).
    expect(res.data.currentQuestion.correctIndex).toBeNull();

    const again = await as('ha').post(`/live-sessions/${session()}/start`);
    if (expectStatus(again, [409], 'Hà bấm bắt đầu lần hai'))
      expect(again.data.code).toBe('LIVE_ALREADY_STARTED');

    const theme = await as('ha').patch(`/live-sessions/${session()}`, {
      themeChoice: 'AUTO',
    });
    if (expectStatus(theme, [409], 'Hà đổi chủ đề khi phiên đang chạy'))
      expect(theme.data.code).toBe('LIVE_ALREADY_STARTED');

    const late = await anon().post(`/live-sessions/${session()}/participants`, {
      name: 'Đến muộn',
    });
    if (expectStatus(late, [409], 'khách vào khi phiên đang chạy'))
      expect(late.data.code).toBe('LIVE_ALREADY_STARTED');

    const room = await anon().get(`/live-rooms/${need(pin, 'PIN')}`);
    if (expectStatus(room, [200], 'khách tìm phòng đang chạy'))
      expect(room.data).toMatchObject({ status: 'RUNNING', joinable: false });

    const me = await participant(player('an').token).get(
      `/live-sessions/${session()}/participants/me`,
    );
    if (!expectStatus(me, [200], 'khách đọc câu đang mở')) return;
    expect(me.data).toMatchObject({ status: 'RUNNING', myChoice: null });
    expect(me.data.question.index).toBe(0);
    expect(JSON.stringify(me.data)).not.toMatch(/correctIndex/);
  });

  it('câu 0: trả lời câu đang mở, câu chưa mở bị khoá (RB-26)', async () => {
    const a = await answer('an', 0, 0);
    if (!expectStatus(a, [200], 'Minh Anh trả lời câu 0')) return;
    expect(a.data).toMatchObject({ outcome: 'ACCEPTED', choice: 0 });
    expect(JSON.stringify(a.data)).not.toMatch(/correct|points/);

    const b = await answer('an2', 0, 0);
    expectStatus(b, [200], 'Minh Anh (2) trả lời câu 0');

    const ahead = await answer('ngoc', 1, 1);
    if (expectStatus(ahead, [409], 'Bảo Ngọc trả lời câu chưa mở'))
      expect(ahead.data.code).toBe('ANSWER_LOCKED');

    const host = await as('ha').get(`/live-sessions/${session()}`);
    if (expectStatus(host, [200], 'Hà xem số người đã trả lời'))
      expect(host.data).toMatchObject({ currentIndex: 0, answeredCount: 2 });
  });

  it('chuyển câu khoá câu cũ ngay, kể cả khi còn giờ (RB-27, AC-03)', async () => {
    const next = await as('ha').post(
      `/live-sessions/${session()}/next-question`,
      { fromIndex: 0 },
    );
    if (!expectStatus(next, [200], 'Hà chuyển sang câu 1')) return;
    expect(next.data.currentIndex).toBe(1);

    // Bảo Ngọc chưa trả lời câu 0: gửi lần đầu sau khi đã chuyển câu bị chặn, không ghi điểm.
    const late = await answer('ngoc', 0, 0);
    if (expectStatus(late, [409], 'Bảo Ngọc trả lời câu 0 sau khi chuyển'))
      expect(late.data.code).toBe('ANSWER_LOCKED');
    expect(
      await count(
        `live_answers where participant_id = $1 and question_index = 0`,
        [player('ngoc').id],
      ),
    ).toBe(0);
  });

  it('các câu còn lại và câu cuối kết thúc phiên (T-06)', async () => {
    // Câu 1 (đúng: 1), câu 2 (đúng: 3), câu 3 (đúng: 0).
    const plan: [number, Record<keyof typeof players, number>][] = [
      [1, { an: 1, an2: 1, ngoc: 1 }],
      [2, { an: 0, an2: 3, ngoc: 0 }],
      [3, { an: 0, an2: 2, ngoc: 0 }],
    ];
    for (const [index, choices] of plan) {
      for (const key of Object.keys(choices) as (keyof typeof players)[]) {
        const res = await answer(key, index, choices[key]);
        if (
          !expectStatus(res, [200], `${player(key).name} trả lời câu ${index}`)
        )
          return;
        expect(res.data.outcome).toBe('ACCEPTED');
      }
      const next = await as('ha').post(
        `/live-sessions/${session()}/next-question`,
        { fromIndex: index },
      );
      if (!expectStatus(next, [200], `Hà chuyển từ câu ${index}`)) return;
      if (index + 1 < QUESTION_COUNT)
        expect(next.data).toMatchObject({
          status: 'RUNNING',
          currentIndex: index + 1,
        });
      // Đang ở câu cuối thì chuyển câu là kết thúc phiên.
      else expect(next.data.status).toBe('ENDED');
    }
  });

  it('sau khi kết thúc: không chuyển câu, không nhận đáp án mới, không vào phòng (RB-05, RB-06)', async () => {
    const next = await as('ha').post(
      `/live-sessions/${session()}/next-question`,
      { fromIndex: QUESTION_COUNT - 1 },
    );
    if (expectStatus(next, [409], 'Hà chuyển câu sau khi kết thúc'))
      expect(next.data.code).toBe('LIVE_ENDED');

    // Kết thúc lặp trả trạng thái hiện tại, không lỗi.
    const end = await as('ha').post(`/live-sessions/${session()}/end`);
    if (expectStatus(end, [200], 'Hà bấm kết thúc lặp')) {
      expect(end.data.status).toBe('ENDED');
      expect(end.data.endedAt).not.toBeNull();
    }

    const late = await answer('ngoc', 0, 0);
    if (expectStatus(late, [409], 'Bảo Ngọc trả lời sau khi kết thúc'))
      expect(late.data.code).toBe('LIVE_ENDED');

    // Câu đã trả lời thì gửi lại vẫn trả đáp án cũ (RB-09).
    const repeat = await answer('an', 3, 2);
    if (expectStatus(repeat, [200], 'Minh Anh gửi lại câu 3 sau khi kết thúc'))
      expect(repeat.data).toMatchObject({ outcome: 'DUPLICATE', choice: 0 });

    const join = await anon().post(`/live-sessions/${session()}/participants`, {
      name: 'Đến muộn',
    });
    if (expectStatus(join, [409], 'khách vào phòng đã kết thúc'))
      expect(join.data.code).toBe('LIVE_ENDED');

    const room = await anon().get(`/live-rooms/${need(pin, 'PIN')}`);
    if (expectStatus(room, [200], 'khách tìm phòng đã kết thúc'))
      expect(room.data).toMatchObject({ status: 'ENDED', joinable: false });
  });

  it('bảng xếp hạng: 100 điểm mỗi câu đúng, đồng điểm đồng hạng 1, 1, 3 (RB-17, RB-28, AC-14)', async () => {
    // Minh Anh: đúng 0, 1, 3 → 300. Minh Anh (2): đúng 0, 1, 2 → 300. Bảo Ngọc: câu 0 bị khoá, đúng 1, 3 → 200.
    const res = await as('ha').get(`/live-sessions/${session()}/leaderboard`);
    if (!expectStatus(res, [200], 'Hà xem bảng xếp hạng')) return;
    expect(res.data.total).toBe(3);
    expect(res.data.me).toBeNull();
    const rows = res.data.rows.map(
      (r: { participantId: string; rank: number; score: number }) => [
        r.participantId,
        r.rank,
        r.score,
      ],
    );
    expect(rows).toEqual(
      expect.arrayContaining([
        [player('an').id, 1, 300],
        [player('an2').id, 1, 300],
        [player('ngoc').id, 3, 200],
      ]),
    );
    expect(rows[2]).toEqual([player('ngoc').id, 3, 200]);
    expect(JSON.stringify(res.data)).not.toMatch(/@/);

    const mine = await participant(player('ngoc').token).get(
      `/live-sessions/${session()}/leaderboard`,
    );
    if (!expectStatus(mine, [200], 'Bảo Ngọc xem bảng xếp hạng')) return;
    expect(mine.data.me).toMatchObject({
      participantId: player('ngoc').id,
      name: 'Bảo Ngọc',
      rank: 3,
      score: 200,
      correctCount: 2,
    });
  });
});

describeDb('Live: đúng sai từng câu khi câu khoá (RB-16, RB-39, AC-58)', () => {
  const EXPLANATION = 'const khai báo hằng số trong C++.';

  /** Đẩy mốc mở câu về quá khứ để câu hiện tại khoá theo giờ máy chủ (RB-26), rồi xoá cache phiên. */
  async function lockCurrentQuestion(id: string) {
    await withDb((db) =>
      db.query(
        `UPDATE live_sessions SET question_started_at = now() - interval '121 seconds' WHERE id = $1`,
        [id],
      ),
    );
    await clearLiveSessionCache();
  }

  it('chế độ giáo viên: trước khi khoá không lộ gì; khoá xong mỗi người thấy đúng sai của mình, không điểm, không giải thích', async () => {
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      advanceMode: 'TEACHER',
      questionDuration: 120,
    });
    if (!expectStatus(created, [201], 'Hà tạo phòng live')) return;
    const id: string = created.data.id;
    const base = `/live-sessions/${id}`;
    // Giải thích của câu 0 trong bản chụp: chỉ được trả sau khi phiên kết thúc (RB-103).
    await withDb((db) =>
      db.query(
        `UPDATE live_sessions SET questions = jsonb_set(questions, '{0,explanation}', to_jsonb($2::text)) WHERE id = $1`,
        [id, EXPLANATION],
      ),
    );
    const a = await anon().post(`${base}/participants`, { name: 'Minh Anh' });
    if (!expectStatus(a, [201], 'A vào phòng')) return;
    const b = await anon().post(`${base}/participants`, { name: 'Bảo Ngọc' });
    if (!expectStatus(b, [201], 'B vào phòng')) return;
    const c = await anon().post(`${base}/participants`, { name: 'Thu Trang' });
    if (!expectStatus(c, [201], 'C vào phòng')) return;
    if (!expectStatus(await as('ha').post(`${base}/start`), [200], 'bắt đầu'))
      return;
    const pa = participant(a.data.participantToken);
    const pb = participant(b.data.participantToken);
    const pc = participant(c.data.participantToken);

    // Câu 0 đáp án đúng 0: A đúng, B sai, C không trả lời.
    expectStatus(
      await pa.put(`${base}/participants/me/answers/0`, { choice: 0 }),
      [200],
      'A trả lời câu 0',
    );
    expectStatus(
      await pb.put(`${base}/participants/me/answers/0`, { choice: 2 }),
      [200],
      'B trả lời câu 0',
    );

    const open = await pa.get(`${base}/participants/me`);
    if (!expectStatus(open, [200], 'A đọc trạng thái khi câu chưa khoá'))
      return;
    expect(open.data.lastResult).toBeNull();
    expect(JSON.stringify(open.data)).not.toMatch(
      /correctIndex|"correct"|correctAnswer|explanation/,
    );

    await lockCurrentQuestion(id);

    const ra = await pa.get(`${base}/participants/me`);
    const rb = await pb.get(`${base}/participants/me`);
    const rc = await pc.get(`${base}/participants/me`);
    if (
      !expectStatus(ra, [200], 'A đọc sau khi câu khoá') ||
      !expectStatus(rb, [200], 'B đọc sau khi câu khoá') ||
      !expectStatus(rc, [200], 'C đọc sau khi câu khoá')
    )
      return;
    expect(ra.data.lastResult).toEqual({
      questionIndex: 0,
      answered: true,
      correct: true,
      correctAnswer: { choice: 0 },
    });
    expect(rb.data.lastResult).toEqual({
      questionIndex: 0,
      answered: true,
      correct: false,
      correctAnswer: { choice: 0 },
    });
    expect(rc.data.lastResult).toEqual({
      questionIndex: 0,
      answered: false,
      correct: false,
      correctAnswer: { choice: 0 },
    });
    for (const r of [ra, rb, rc]) {
      expect(JSON.stringify(r.data)).not.toMatch(
        /explanation|"points"|"score"|"rank"/,
      );
      expect(r.data.question).not.toHaveProperty('correctIndex');
    }

    // Giáo viên mở câu 1: câu mới chưa khoá nên không còn kết quả.
    const next = await as('ha').post(`${base}/next-question`, {
      fromIndex: 0,
    });
    if (!expectStatus(next, [200], 'Hà chuyển sang câu 1')) return;
    const after = await pa.get(`${base}/participants/me`);
    if (!expectStatus(after, [200], 'A đọc câu 1 đang mở')) return;
    expect(after.data.question.index).toBe(1);
    expect(after.data.lastResult).toBeNull();

    expectStatus(await as('ha').post(`${base}/end`), [200], 'Hà kết thúc');
    const ended = await pa.get(`${base}/participants/me`);
    if (expectStatus(ended, [200], 'A đọc sau khi kết thúc'))
      expect(ended.data.lastResult).toBeNull();
  });

  it('chế độ tự động: câu hết giờ cũng không báo đúng sai khi phiên còn chạy (RB-39)', async () => {
    const created = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      advanceMode: 'AUTO',
      questionDuration: 120,
    });
    if (!expectStatus(created, [201], 'Hà tạo phòng AUTO')) return;
    const id: string = created.data.id;
    const base = `/live-sessions/${id}`;
    const a = await anon().post(`${base}/participants`, { name: 'Minh Anh' });
    if (!expectStatus(a, [201], 'A vào phòng AUTO')) return;
    const b = await anon().post(`${base}/participants`, { name: 'Bảo Ngọc' });
    if (!expectStatus(b, [201], 'B vào phòng AUTO')) return;
    if (!expectStatus(await as('ha').post(`${base}/start`), [200], 'bắt đầu'))
      return;
    const pa = participant(a.data.participantToken);
    expectStatus(
      await pa.put(`${base}/participants/me/answers/0`, { choice: 0 }),
      [200],
      'A trả lời câu 0',
    );
    // Câu 1 của A hết giờ theo đồng hồ riêng: vẫn không có đúng sai.
    await withDb((db) =>
      db.query(
        `UPDATE live_participants SET question_started_at = now() - interval '121 seconds' WHERE id = $1`,
        [a.data.participant.id],
      ),
    );
    await clearLiveSessionCache();
    const state = await pa.get(`${base}/participants/me`);
    if (!expectStatus(state, [200], 'A đọc trạng thái AUTO')) return;
    expect(state.data.status).toBe('RUNNING');
    expect(state.data.lastResult).toBeNull();
    expect(JSON.stringify(state.data)).not.toMatch(
      /correctIndex|"correct"|correctAnswer/,
    );
    expectStatus(await as('ha').post(`${base}/end`), [200], 'Hà kết thúc');
  });
});
