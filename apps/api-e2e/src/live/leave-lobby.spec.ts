// Khách tự rời sảnh chờ (bấm "Về trang đầu"): số người và danh sách của giảng viên phải giảm theo.
// Quy tắc ở JSDoc LiveService.leave (apps/api/src/modules/live/live.service.ts) và docs/backend/rest-api.md mục Live.
// Đóng tab hay mất mạng không phải rời phòng (NFR-04): người chỉ đọc lại trạng thái vẫn còn trong sảnh.
import { QUIZZES } from '../support/data';
import { count, hasDatabase } from '../support/db';
import { anon, as, expectStatus, participant } from '../support/http';

const describeDb = hasDatabase() ? describe : describe.skip;

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`Thiếu ${what}: bước trước chưa chạy được.`);
  return value;
}

describeDb('Live: khách tự rời sảnh chờ', () => {
  let sessionId: string | null = null;
  const tokens: Record<string, string> = {};
  const session = () => need(sessionId, 'phiên live');

  const join = async (key: string, name: string) => {
    const res = await anon().post(`/live-sessions/${session()}/participants`, {
      name,
    });
    if (!expectStatus(res, [201], `khách "${name}" vào phòng`)) return null;
    tokens[key] = res.data.participantToken;
    return res.data.participant as { id: string; name: string };
  };
  const lobbyNames = async () => {
    const res = await as('ha').get(`/live-sessions/${session()}/participants`);
    if (!expectStatus(res, [200], 'Hà xem sảnh chờ')) return null;
    return (res.data as { name: string }[]).map((p) => p.name);
  };
  const leave = (key: string) =>
    participant(need(tokens[key], `token của ${key}`)).delete(
      `/live-sessions/${session()}/participants/me`,
    );

  it('Hà tạo phòng, hai khách vào sảnh', async () => {
    const res = await as('ha').post('/live-sessions', {
      quizId: QUIZZES.cppPrivate,
      kind: 'OPEN',
      advanceMode: 'TEACHER',
      questionDuration: 120,
    });
    if (!expectStatus(res, [201], 'Hà tạo phòng live')) return;
    sessionId = res.data.id;
    await join('an', 'Minh Anh');
    await join('ngoc', 'Bảo Ngọc');
    expect(await lobbyNames()).toEqual(['Minh Anh', 'Bảo Ngọc']);
  });

  it('khách bấm rời thì biến khỏi danh sách và số người của giảng viên', async () => {
    const res = await leave('an');
    if (!expectStatus(res, [204], 'Minh Anh rời sảnh')) return;
    expect(await lobbyNames()).toEqual(['Bảo Ngọc']);
    expect(
      await count('live_participants where session_id = $1', [session()]),
    ).toBe(1);

    // Token cũ hết hiệu lực: không đọc được trạng thái, không rời lần nữa.
    const me = await participant(tokens['an']).get(
      `/live-sessions/${session()}/participants/me`,
    );
    if (expectStatus(me, [404], 'Minh Anh đọc lại trạng thái sau khi rời'))
      expect(me.data.code).toBe('PARTICIPANT_NOT_FOUND');
  });

  it('khách chỉ đọc lại trạng thái (nối lại) thì vẫn giữ chỗ (NFR-04)', async () => {
    const me = await participant(tokens['ngoc']).get(
      `/live-sessions/${session()}/participants/me`,
    );
    expectStatus(me, [200], 'Bảo Ngọc nối lại');
    expect(await lobbyNames()).toEqual(['Bảo Ngọc']);
  });

  it('phiên đã bắt đầu thì không rời được, kết quả giữ nguyên (RB-41)', async () => {
    const start = await as('ha').post(`/live-sessions/${session()}/start`);
    if (!expectStatus(start, [200], 'Hà bắt đầu phiên')) return;
    const res = await leave('ngoc');
    if (expectStatus(res, [409], 'Bảo Ngọc rời khi phiên đang chạy'))
      expect(res.data.code).toBe('LIVE_ALREADY_STARTED');
    expect(await lobbyNames()).toEqual(['Bảo Ngọc']);
    await as('ha').post(`/live-sessions/${session()}/end`);
  });
});

describeDb(
  'Live: tên trùng chỉ đánh số theo người còn trong phòng (RB-40)',
  () => {
    let sessionId: string | null = null;
    const session = () => need(sessionId, 'phiên live');
    const join = async () => {
      const res = await anon().post(
        `/live-sessions/${session()}/participants`,
        {
          name: 'test',
        },
      );
      if (!expectStatus(res, [201], 'khách "test" vào phòng')) return null;
      return res.data as {
        participant: { id: string; name: string };
        participantToken: string;
      };
    };

    it('khách 1, 2 tên "test" vào rồi rời; khách 3 vào phòng trống vẫn là "test"', async () => {
      const res = await as('ha').post('/live-sessions', {
        quizId: QUIZZES.cppPrivate,
        kind: 'OPEN',
        advanceMode: 'TEACHER',
        questionDuration: 120,
      });
      if (!expectStatus(res, [201], 'Hà tạo phòng live')) return;
      sessionId = res.data.id;

      for (const guest of ['khách 1', 'khách 2']) {
        const joined = need(await join(), guest);
        expect(joined.participant.name).toBe('test');
        const left = await participant(joined.participantToken).delete(
          `/live-sessions/${session()}/participants/me`,
        );
        expectStatus(left, [204], `${guest} rời sảnh`);
      }
      const third = need(await join(), 'khách 3');
      expect(third.participant.name).toBe('test');
    });

    it('người bị loại không giữ tên: người sau đặt cùng tên không bị đánh số (RB-41)', async () => {
      const lobby = await as('ha').get(
        `/live-sessions/${session()}/participants`,
      );
      if (!expectStatus(lobby, [200], 'Hà xem sảnh chờ')) return;
      const current = (lobby.data as { id: string; name: string }[])[0];
      const kick = await as('ha').delete(
        `/live-sessions/${session()}/participants/${current.id}`,
      );
      if (!expectStatus(kick, [204], 'Hà loại "test"')) return;

      const next = need(await join(), 'người vào sau');
      expect(next.participant.name).toBe('test');
      const another = need(await join(), 'người cùng tên đang có người');
      expect(another.participant.name).toBe('test (2)');
      await as('ha').post(`/live-sessions/${session()}/end`);
    });
  },
);
