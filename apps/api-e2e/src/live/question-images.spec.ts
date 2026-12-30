// SCRUM-178: ảnh trong câu hỏi ở phòng live và tự chơi (BRD RB-155 đến RB-157, RB-16; AC-90, AC-91). Máy e2e không có
// kho ảnh nên ghi thẳng dòng question_images; URL là dạng dự phòng, mỗi ảnh một bề rộng riêng để kiểm đúng vị trí.
import { randomUUID } from 'node:crypto';
import { LIVE_SOCKET, type LiveSignal } from '@classail/contracts';
import { io, type Socket } from 'socket.io-client';
import { ACCOUNTS, type Who } from '../support/data';
import { hasDatabase, withDb } from '../support/db';
import { anon, as, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;
const socketUrl = `http://${process.env['HOST'] ?? 'localhost'}:${process.env['PORT'] ?? '3333'}${LIVE_SOCKET.namespace}`;

const PATH_PREFIX = 'e2e-live-question-images-';
/** Bề rộng ghi vào database của ảnh câu hỏi, bốn lựa chọn và ảnh lựa chọn B của câu 2. */
const WIDTHS = { stem: 1600, a: 401, b: 402, c: 403, d: 404, second: 500 };
type Name = keyof typeof WIDTHS;

const image = (name: Name, alt: string) => ({
  url: expect.any(String),
  urlExpiresAt: expect.any(String),
  width: WIDTHS[name],
  height: 300,
  alt,
});
/** Câu 1: ảnh ở câu và cả bốn lựa chọn, lựa chọn C (đáp án đúng) để trống chữ. */
const FIRST = {
  index: 0,
  text: 'CSC10004: cây nào là cây AVL?',
  options: ['Cây A', 'Cây B', '', 'Cây D'],
  image: image('stem', 'Bốn cây nhị phân'),
  optionImages: [
    image('a', 'Cây lệch trái'),
    image('b', ''),
    image('c', 'Cây cân bằng'),
    image('d', 'Cây lệch phải'),
  ],
};
const SECOND = {
  index: 1,
  type: 'MULTIPLE_CHOICE',
  text: 'CSC10004: chọn các cấu trúc tuyến tính',
  options: ['Mảng', 'Cây', 'Danh sách', 'Đồ thị'],
  optionImages: [null, image('second', 'Một cây'), null, null],
};
/** Không bao giờ có trong thứ gửi đi trước khi câu khoá (RB-16, RB-157). */
const LEAKS = /imageId|correctIndex|correctAnswer|"correct"|explanation/;

const quizzes: string[] = [];
const sessions: { id: string; host: Who }[] = [];
const sockets: Socket[] = [];

/** Quiz đã xuất bản của Hà gồm hai câu có ảnh; `isPublic` đặt thẳng ở database để không phụ thuộc bước duyệt. */
async function publishedQuiz(isPublic: boolean): Promise<string> {
  const created = await as('ha').post('/quizzes');
  expectStatus(created, [201], 'tạo quiz có ảnh');
  const id = created.data.id as string;
  quizzes.push(id);
  const refs = await withDb(async (db) => {
    const ids = {} as Record<Name, string>;
    for (const [name, width] of Object.entries(WIDTHS)) {
      const imageId = randomUUID();
      await db.query(
        `insert into question_images (id, quiz_id, path, width, height) values ($1, $2, $3, $4, 300)`,
        [imageId, id, `${PATH_PREFIX}${imageId}.webp`, width],
      );
      ids[name as Name] = imageId;
    }
    return ids;
  });
  const saved = await as('ha').put(`/quizzes/${id}`, {
    title: 'CSC10004 live có ảnh',
    description: '',
    version: created.data.version,
    questions: [
      {
        type: 'SINGLE_CHOICE',
        text: FIRST.text,
        options: FIRST.options,
        correctIndex: 2,
        image: { imageId: refs.stem, alt: 'Bốn cây nhị phân' },
        optionImages: [
          { imageId: refs.a, alt: 'Cây lệch trái' },
          { imageId: refs.b, alt: '' },
          { imageId: refs.c, alt: 'Cây cân bằng' },
          { imageId: refs.d, alt: 'Cây lệch phải' },
        ],
      },
      {
        type: 'MULTIPLE_CHOICE',
        text: SECOND.text,
        options: SECOND.options,
        correctIndexes: [0, 2],
        optionImages: [
          null,
          { imageId: refs.second, alt: 'Một cây' },
          null,
          null,
        ],
      },
    ],
  });
  expectStatus(saved, [200], 'lưu câu có ảnh, lựa chọn C trống chữ');
  expectStatus(
    await as('ha').post(`/quizzes/${id}/publish`, { visibility: 'PRIVATE' }),
    [200],
    'xuất bản quiz có ảnh',
  );
  if (isPublic)
    await withDb((db) =>
      db.query(`update quizzes set visibility = 'PUBLIC' where id = $1`, [id]),
    );
  return id;
}

async function openRoom(
  host: Who,
  quizId: string,
  advanceMode: 'TEACHER' | 'AUTO',
) {
  const created = await as(host).post('/live-sessions', {
    quizId,
    kind: 'OPEN',
    advanceMode,
    questionDuration: 120,
  });
  expectStatus(created, [201], 'mở phòng live từ quiz có ảnh');
  const id = created.data.id as string;
  sessions.push({ id, host });
  const joined = await anon().post(`/live-sessions/${id}/participants`, {
    name: 'Phạm Quân',
  });
  expectStatus(joined, [201], 'khách vào phòng');
  const token = joined.data.participantToken as string;
  const base = `/live-sessions/${id}/participants/me`;
  return {
    id,
    token,
    me: () => participant(token).get(base),
    answer: (index: number, body: object) =>
      participant(token).put(`${base}/answers/${index}`, body),
    result: () => participant(token).get(`${base}/result`),
  };
}

async function listen(
  auth: Record<string, string>,
  who?: Who,
): Promise<LiveSignal[]> {
  const signals: LiveSignal[] = [];
  const socket = io(socketUrl, {
    path: LIVE_SOCKET.path,
    auth,
    extraHeaders: who ? { 'X-Dev-Account-Id': ACCOUNTS[who] } : undefined,
    reconnection: false,
    forceNew: true,
  });
  sockets.push(socket);
  socket.on(LIVE_SOCKET.event, (signal: LiveSignal) => signals.push(signal));
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return signals;
}

/** Chờ tín hiệu `reason` thứ `nth`, tối đa 5 giây. */
async function signalOf(signals: LiveSignal[], reason: string, nth = 1) {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const found = signals.filter((s) => s.reason === reason)[nth - 1];
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Không nhận được tín hiệu ${reason} thứ ${nth}`);
}

describeDb('Ảnh trong câu hỏi ở live và tự chơi (SCRUM-178)', () => {
  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    for (const { id, host } of sessions)
      await as(host).post(`/live-sessions/${id}/end`);
    await withDb(async (db) => {
      await db.query('delete from live_sessions where id = any($1::uuid[])', [
        sessions.map(({ id }) => id),
      ]);
      await db.query('delete from quizzes where id = any($1::uuid[])', [
        quizzes,
      ]);
      await db.query('delete from question_images where path like $1', [
        `${PATH_PREFIX}%`,
      ]);
    });
  });

  it('chế độ giáo viên: chủ phòng, người chơi, tín hiệu và kết quả đều đúng ảnh đúng vị trí (AC-90, AC-91)', async () => {
    const room = await openRoom('ha', await publishedQuiz(false), 'TEACHER');
    const hostSignals = await listen({ sessionId: room.id }, 'ha');
    const guestSignals = await listen({
      sessionId: room.id,
      participantToken: room.token,
    });

    const started = await as('ha').post(`/live-sessions/${room.id}/start`);
    expectStatus(started, [200], 'bắt đầu phòng có ảnh');
    const host = await as('ha').get(`/live-sessions/${room.id}`);
    for (const { data } of [started, host]) {
      expect(data.currentQuestion).toEqual({ ...FIRST, correctIndex: null });
      expect(JSON.stringify(data)).not.toContain('imageId');
    }
    const me = await room.me();
    expect(me.data.question).toEqual(FIRST);
    expect(JSON.stringify(me.data)).not.toMatch(LEAKS);
    for (const signals of [hostSignals, guestSignals])
      for (const reason of ['session.started', 'question.opened']) {
        const signal = await signalOf(signals, reason);
        expect(signal.state?.question).toEqual(me.data.question);
        expect(JSON.stringify(signal)).not.toMatch(LEAKS);
      }

    // Chọn lựa chọn chỉ có ảnh.
    const answered = await room.answer(0, { choice: 2 });
    expect(answered.data).toMatchObject({ outcome: 'ACCEPTED', choice: 2 });
    expect(answered.data.state.question).toEqual(FIRST);
    expect(JSON.stringify(answered.data)).not.toMatch(LEAKS);

    const next = await as('ha').post(
      `/live-sessions/${room.id}/next-question`,
      { fromIndex: 0 },
    );
    expect(next.data.currentQuestion).toEqual({
      ...SECOND,
      correctIndex: null,
    });
    const opened = await signalOf(guestSignals, 'question.opened', 2);
    expect(opened.state?.question).toEqual(SECOND);
    expect(JSON.stringify(opened)).not.toMatch(LEAKS);

    expectStatus(
      await as('ha').post(`/live-sessions/${room.id}/end`),
      [200],
      'kết thúc phòng có ảnh',
    );
    const result = await room.result();
    expectStatus(result, [200], 'kết quả của tôi');
    expect(result.data.items).toEqual([
      expect.objectContaining({
        options: FIRST.options,
        image: FIRST.image,
        optionImages: FIRST.optionImages,
        choice: 2,
        grade: 'CORRECT',
        correctIndex: 2,
      }),
      expect.objectContaining({
        type: 'MULTIPLE_CHOICE',
        optionImages: SECOND.optionImages,
        grade: 'BLANK',
      }),
    ]);
    expect(JSON.stringify(result.data)).not.toContain('imageId');
  });

  it('quiz công khai có ảnh: tự chơi và phòng tự động do người khác mở đều có ảnh (TC-23, TC-25)', async () => {
    const quizId = await publishedQuiz(true);
    const practice = await anon().get(`/public-quizzes/${quizId}`);
    expectStatus(practice, [200], 'khách mở quiz công khai có ảnh');
    expect(practice.data.questions).toEqual([FIRST, SECOND]);
    expect(JSON.stringify(practice.data)).not.toMatch(LEAKS);
    const graded = await anon().post(
      `/public-quizzes/${quizId}/practice-answers`,
      { questionIndex: 0, choice: 2 },
    );
    expect(graded.data).toMatchObject({ correct: true, correctIndex: 2 });
    expect(JSON.stringify(graded.data)).not.toMatch(/image/i);

    const room = await openRoom('minh', quizId, 'AUTO');
    expectStatus(
      await as('minh').post(`/live-sessions/${room.id}/start`),
      [200],
      'Minh bắt đầu phòng từ quiz của Hà',
    );
    expect((await room.me()).data.question).toEqual(FIRST);
    const answered = await room.answer(0, { choice: 0 });
    expect(answered.data.state.question).toEqual(SECOND);
    expect(JSON.stringify(answered.data)).not.toMatch(LEAKS);
  });
});
