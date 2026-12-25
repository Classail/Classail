// Realtime (ADR-0003, ADR-0016, docs/testing/e2e.md mục 5): Socket.IO của live trên API và database thật.
// Gateway báo hiệu `live.changed` { sessionId, reason, serverTime }; REST vẫn là nguồn sự thật. Tín hiệu cả phòng
// (session.started, question.opened, session.ended) kèm `state`: trạng thái chung mà ai trong phòng cũng đọc được qua
// REST; answer.received kèm `answered` (số người đã trả lời) và chỉ chủ phiên nhận. Kiểm tra bắt tay từ chối đúng
// người, tín hiệu tới đúng phòng (bảng người nhận ở ADR-0003 mục 4) và không mang tên, đáp án (RB-16, RISK-04).
// Chủ phiên bắt tay bằng header X-Dev-Account-Id (API chạy AUTH_DEV_BYPASS=true), giống REST trong e2e.
import { LIVE_SOCKET, type LiveSignal } from '@classail/contracts';
import { io, type Socket } from 'socket.io-client';
import { ACCOUNTS, QUIZZES, type Who } from '../support/data';
import { hasDatabase } from '../support/db';
import { anon, as, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;
const url = `http://${process.env['HOST'] ?? 'localhost'}:${process.env['PORT'] ?? '3333'}${LIVE_SOCKET.namespace}`;

interface Opened {
  socket: Socket;
  signals: LiveSignal[];
}

const sockets: Socket[] = [];

function connect(auth: Record<string, string>, who?: Who): Promise<Opened> {
  const socket = io(url, {
    path: LIVE_SOCKET.path,
    auth,
    extraHeaders: who ? { 'X-Dev-Account-Id': ACCOUNTS[who] } : undefined,
    reconnection: false,
    forceNew: true,
  });
  sockets.push(socket);
  const signals: LiveSignal[] = [];
  socket.on(LIVE_SOCKET.event, (s: LiveSignal) => signals.push(s));
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Socket không kết nối trong 10 giây')),
      10000,
    );
    socket.once('connect', () => {
      clearTimeout(timeout);
      resolve({ socket, signals });
    });
    socket.once('connect_error', (e) => {
      clearTimeout(timeout);
      reject(e);
    });
  });
}

/** Mã lỗi `data.code` của connect_error khi bắt tay bị từ chối. */
async function rejected(
  auth: Record<string, string>,
  who?: Who,
): Promise<string> {
  try {
    await connect(auth, who);
  } catch (e) {
    return (e as { data?: { code?: string } }).data?.code ?? String(e);
  }
  throw new Error('Bắt tay lẽ ra phải bị từ chối');
}

/** Chờ tới khi `signals` có đủ `count` tín hiệu `reason`, tối đa 5 giây. */
async function waitFor(signals: LiveSignal[], reason: string, count = 1) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (signals.filter((s) => s.reason === reason).length >= count) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(
    `Không nhận đủ ${count} tín hiệu ${reason}; đã nhận: ${signals.map((s) => s.reason).join(', ') || 'không có'}`,
  );
}

const BASE_KEYS = ['reason', 'serverTime', 'sessionId'];
/** Thứ không bao giờ được nằm trong tín hiệu: đáp án, đúng sai, điểm, giải thích, tên người tham gia (RB-16, RISK-04). */
const LEAKS =
  /correctIndex|correctAnswer|acceptedAnswers|"correct"|points|explanation|Phạm Quân|Ngô Thảo/;

async function createSession() {
  const created = await as('ha').post('/live-sessions', {
    quizId: QUIZZES.cppPrivate,
    kind: 'OPEN',
    questionDuration: 120,
  });
  expect(created.status).toBe(201);
  return created.data.id as string;
}

async function join(sessionId: string, name: string) {
  const joined = await anon().post(`/live-sessions/${sessionId}/participants`, {
    name,
  });
  expect(joined.status).toBe(201);
  return joined.data as {
    participantToken: string;
    participant: { id: string };
  };
}

describeDb('Realtime: Socket.IO của live', () => {
  afterAll(() => sockets.forEach((s) => s.disconnect()));

  it('bắt tay từ chối người không có quyền', async () => {
    const a = await createSession();
    const b = await createSession();
    const guest = await join(a, 'Lê Hoà');
    try {
      expect(await rejected({ sessionId: a })).toBe('UNAUTHENTICATED');
      expect(
        await rejected({ sessionId: a, participantToken: 'khong-ton-tai' }),
      ).toBe('PARTICIPANT_NOT_FOUND');
      // Token của phiên A không mở được phiên B (AC-08).
      expect(
        await rejected({
          sessionId: b,
          participantToken: guest.participantToken,
        }),
      ).toBe('PARTICIPANT_NOT_FOUND');
      // Giảng viên khác không nghe được phiên của Hà.
      expect(['NOT_OWNER', 'LIVE_NOT_FOUND']).toContain(
        await rejected({ sessionId: a }, 'huy'),
      );
      // Đối chứng: chủ phiên và người tham gia đúng phiên kết nối được.
      await connect({ sessionId: a }, 'ha');
      await connect({ sessionId: a, participantToken: guest.participantToken });
    } finally {
      await as('ha').post(`/live-sessions/${a}/end`);
      await as('ha').post(`/live-sessions/${b}/end`);
    }
  });

  it('tín hiệu tới đúng người; chỉ kèm trạng thái chung của phòng và số đã trả lời cho chủ phiên (ADR-0016, RISK-04)', async () => {
    const id = await createSession();
    try {
      const host = await connect({ sessionId: id }, 'ha');
      const first = await join(id, 'Phạm Quân');
      const guest = await connect({
        sessionId: id,
        participantToken: first.participantToken,
      });
      const me = () =>
        participant(first.participantToken).get(
          `/live-sessions/${id}/participants/me`,
        );
      const answer = (token: string, choice: number) =>
        participant(token).put(
          `/live-sessions/${id}/participants/me/answers/0`,
          { choice },
        );

      // Người mới vào: chỉ chủ phiên nhận, payload không kèm gì.
      const second = await join(id, 'Ngô Thảo');
      await waitFor(host.signals, 'participant.joined');

      // Bắt đầu: cả phòng nhận session.started rồi question.opened, cả hai kèm câu 0 ở dạng người chơi.
      expect((await as('ha').post(`/live-sessions/${id}/start`)).status).toBe(
        200,
      );
      await waitFor(host.signals, 'question.opened');
      await waitFor(guest.signals, 'question.opened');
      expect(guest.signals.map((s) => s.reason)).toEqual([
        'session.started',
        'question.opened',
      ]);

      // `state` là bản sao sớm của đúng thứ người tham gia đọc được qua GET …/participants/me.
      const mine = await me();
      expect(mine.status).toBe(200);
      expect(mine.data.question).toMatchObject({ index: 0 });
      for (const s of [...host.signals, ...guest.signals]) {
        expect(s.sessionId).toBe(id);
        expect(JSON.stringify(s)).not.toMatch(LEAKS);
        if (s.reason === 'session.started' || s.reason === 'question.opened') {
          expect(Object.keys(s).sort()).toEqual([...BASE_KEYS, 'state']);
          expect(s.state).toEqual({
            status: 'RUNNING',
            question: mine.data.question,
            questionEndsAt: mine.data.questionEndsAt,
          });
          expect(s.state?.question?.index).toBe(0);
          expect(s.state?.question).not.toHaveProperty('correctIndex');
          expect(
            Date.parse(s.state?.questionEndsAt ?? '') -
              Date.parse(s.serverTime),
          ).toBeGreaterThan(0);
          // Tín hiệu phát sau khi đã ghi: phản hồi REST đọc sau đó không cũ hơn tín hiệu (serverTime, ADR-0016).
          expect(Date.parse(mine.data.serverTime)).toBeGreaterThanOrEqual(
            Date.parse(s.serverTime),
          );
        } else {
          // Lý do chỉ chủ phiên nhận (participant.joined…): không có dữ liệu kèm.
          expect(Object.keys(s).sort()).toEqual(BASE_KEYS);
        }
      }

      // Trả lời: PUT trả kèm `state` của chính người gửi; chủ phiên nhận answer.received kèm số đã trả lời tăng dần.
      const a1 = await answer(first.participantToken, 0);
      expect(a1.status).toBe(200);
      expect(a1.data).toMatchObject({
        outcome: 'ACCEPTED',
        choice: 0,
        state: {
          sessionId: id,
          status: 'RUNNING',
          question: { index: 0 },
          myChoice: 0,
          lastResult: null,
        },
      });
      expect(JSON.stringify(a1.data)).not.toMatch(/correctIndex|"correct"/);
      // Sau khi nhận response thì trạng thái đọc lại qua REST giống hệt `state` (trừ giờ máy chủ lúc đọc).
      const reread = await me();
      expect({ ...a1.data.state, serverTime: null }).toEqual({
        ...reread.data,
        serverTime: null,
      });
      const a2 = await answer(second.participantToken, 1);
      expect(a2.status).toBe(200);
      expect(a2.data.state).toMatchObject({ sessionId: id, myChoice: 1 });
      // Gửi lặp: DUPLICATE vẫn kèm state với lựa chọn đã lưu, không phát thêm tín hiệu.
      const dup = await answer(first.participantToken, 3);
      expect(dup.status).toBe(200);
      expect(dup.data).toMatchObject({
        outcome: 'DUPLICATE',
        choice: 0,
        state: { sessionId: id, myChoice: 0 },
      });

      await waitFor(host.signals, 'answer.received', 2);
      const received = host.signals.filter(
        (s) => s.reason === 'answer.received',
      );
      expect(received.map((s) => s.answered)).toEqual([
        { questionIndex: 0, count: 1 },
        { questionIndex: 0, count: 2 },
      ]);
      for (const s of received) {
        expect(Object.keys(s).sort()).toEqual(['answered', ...BASE_KEYS]);
        expect(JSON.stringify(s)).not.toMatch(LEAKS);
      }

      // Chuyển câu: cả phòng nhận question.opened kèm câu 1; mốc khoá trùng với phản hồi REST của chủ phiên.
      const next = await as('ha').post(`/live-sessions/${id}/next-question`, {
        fromIndex: 0,
      });
      expect(next.status).toBe(200);
      await waitFor(host.signals, 'question.opened', 2);
      await waitFor(guest.signals, 'question.opened', 2);
      for (const conn of [host, guest]) {
        const opened = conn.signals.filter(
          (s) => s.reason === 'question.opened',
        )[1];
        expect(Object.keys(opened).sort()).toEqual([...BASE_KEYS, 'state']);
        expect(opened.state).toMatchObject({
          status: 'RUNNING',
          question: { index: 1 },
          questionEndsAt: next.data.questionEndsAt,
        });
        expect(opened.state?.question).not.toHaveProperty('correctIndex');
        expect(JSON.stringify(opened)).not.toMatch(LEAKS);
        // Phản hồi REST đọc trước lần chuyển câu (`reread`) có serverTime nhỏ hơn tín hiệu của lần chuyển câu đó.
        expect(Date.parse(reread.data.serverTime)).toBeLessThan(
          Date.parse(opened.serverTime),
        );
      }
      const afterNext = await me();
      expect(
        guest.signals.filter((s) => s.reason === 'question.opened')[1].state
          ?.question,
      ).toEqual(afterNext.data.question);

      // Kết thúc: cả phòng nhận session.ended kèm trạng thái ENDED.
      expect((await as('ha').post(`/live-sessions/${id}/end`)).status).toBe(
        200,
      );
      await waitFor(host.signals, 'session.ended');
      await waitFor(guest.signals, 'session.ended');
      for (const conn of [host, guest]) {
        const ended = conn.signals.filter((s) => s.reason === 'session.ended');
        expect(ended).toHaveLength(1);
        expect(Object.keys(ended[0]).sort()).toEqual([...BASE_KEYS, 'state']);
        expect(ended[0].state).toEqual({
          status: 'ENDED',
          question: null,
          questionEndsAt: null,
        });
      }

      // Người tham gia chỉ nhận tín hiệu cả phòng: không có participant.joined, answer.received hay payload có answered.
      expect(guest.signals.map((s) => s.reason)).toEqual([
        'session.started',
        'question.opened',
        'question.opened',
        'session.ended',
      ]);
      for (const s of guest.signals) expect(s).not.toHaveProperty('answered');
      // Chủ phiên không nhận state ở lý do nào ngoài ba tín hiệu cả phòng.
      for (const s of host.signals)
        if (
          !['session.started', 'question.opened', 'session.ended'].includes(
            s.reason,
          )
        )
          expect(s).not.toHaveProperty('state');
    } finally {
      await as('ha').post(`/live-sessions/${id}/end`);
    }
  });

  it('người bị loại nhận participant.left rồi bị ngắt, không nối lại được', async () => {
    const id = await createSession();
    try {
      const kicked = await join(id, 'Đỗ Khang');
      const conn = await connect({
        sessionId: id,
        participantToken: kicked.participantToken,
      });
      const disconnected = new Promise<void>((resolve) =>
        conn.socket.once('disconnect', () => resolve()),
      );
      const res = await as('ha').delete(
        `/live-sessions/${id}/participants/${kicked.participant.id}`,
      );
      expect([200, 204]).toContain(res.status);
      await waitFor(conn.signals, 'participant.left');
      await disconnected;
      expect(
        await rejected({
          sessionId: id,
          participantToken: kicked.participantToken,
        }),
      ).toMatch(/PARTICIPANT_KICKED|PARTICIPANT_NOT_FOUND/);
    } finally {
      await as('ha').post(`/live-sessions/${id}/end`);
    }
  });
});
