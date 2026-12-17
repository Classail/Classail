// Realtime (ADR-0003, docs/testing/e2e.md mục 5): Socket.IO của live trên API và database thật.
// Gateway chỉ báo hiệu `live.changed` { sessionId, reason, serverTime }; dữ liệu lấy lại qua REST. Kiểm tra bắt tay
// từ chối đúng người, tín hiệu tới đúng phòng (bảng người nhận ở ADR-0003 mục 4) và không mang tên, đáp án (RISK-04).
// Chủ phiên bắt tay bằng header X-Dev-Account-Id (API chạy AUTH_DEV_BYPASS=true), giống REST trong e2e.
import { LIVE_SOCKET, type LiveSignal } from '@classail/contracts';
import { io, type Socket } from 'socket.io-client';
import { ACCOUNTS, QUIZZES, type Who } from '../support/data';
import { hasDatabase } from '../support/db';
import { anon, as } from '../support/http';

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

/** Chờ tới khi `signals` có tín hiệu `reason`, tối đa 5 giây. */
async function waitFor(signals: LiveSignal[], reason: string) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (signals.some((s) => s.reason === reason)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(
    `Không nhận tín hiệu ${reason}; đã nhận: ${signals.map((s) => s.reason).join(', ') || 'không có'}`,
  );
}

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

  it('tín hiệu tới đúng người và không mang dữ liệu', async () => {
    const id = await createSession();
    try {
      const host = await connect({ sessionId: id }, 'ha');
      const first = await join(id, 'Phạm Quân');
      const guest = await connect({
        sessionId: id,
        participantToken: first.participantToken,
      });

      // Người mới vào: chỉ chủ phiên nhận.
      await join(id, 'Ngô Thảo');
      await waitFor(host.signals, 'participant.joined');

      // Bắt đầu: cả phòng nhận.
      expect((await as('ha').post(`/live-sessions/${id}/start`)).status).toBe(
        200,
      );
      await waitFor(host.signals, 'session.started');
      await waitFor(guest.signals, 'session.started');
      expect(guest.signals.map((s) => s.reason)).not.toContain(
        'participant.joined',
      );

      for (const s of [...host.signals, ...guest.signals]) {
        expect(Object.keys(s).sort()).toEqual([
          'reason',
          'serverTime',
          'sessionId',
        ]);
        expect(s.sessionId).toBe(id);
      }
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
