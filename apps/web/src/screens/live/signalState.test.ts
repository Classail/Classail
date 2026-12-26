import type {
  LiveHostView,
  LiveSignal,
  ParticipantStateView,
} from '@classail/contracts';
import {
  applyAnsweredToHost,
  applySignalToParticipant,
  hostNeedsRefreshAfterWrite,
  mergeHostView,
  routeHostSignal,
  type HostSignalContext,
} from './signalState';

const SID = '44444444-4444-4444-8444-444444444444';

const question = (index: number) =>
  ({
    index,
    text: `Câu ${index + 1} của CSC10004`,
    options: ['A', 'B', 'C', 'D'],
  }) as unknown as NonNullable<ParticipantStateView['question']>;

function player(
  patch: Partial<ParticipantStateView> = {},
): ParticipantStateView {
  return {
    sessionId: SID,
    status: 'WAITING',
    theme: 'WINTER',
    participant: {
      id: 'p-1',
      name: 'Minh Anh',
      avatar: { skin: 'cat', color: '#FF9A3D', accessory: 'none' },
      joinedAt: '2026-12-25T02:00:00.000Z',
      currentIndex: 0,
      answeredCurrent: false,
      finished: false,
    },
    questionCount: 3,
    question: null,
    questionEndsAt: null,
    myChoice: null,
    myResponse: null,
    lastResult: null,
    kicked: false,
    serverTime: '2026-12-25T02:00:00.000Z',
    ...patch,
  };
}

function opened(index: number, patch: Partial<LiveSignal> = {}): LiveSignal {
  return {
    sessionId: SID,
    reason: 'question.opened',
    serverTime: '2026-12-25T02:01:00.000Z',
    state: {
      status: 'RUNNING',
      question: question(index),
      questionEndsAt: '2026-12-25T02:01:30.000Z',
    },
    ...patch,
  };
}

describe('applySignalToParticipant: đổi màn người chơi ngay khi nhận tín hiệu (ADR-0016)', () => {
  it('phiên bắt đầu: từ sảnh sang câu 0, chưa trả lời, chưa có đúng sai', () => {
    const next = applySignalToParticipant(
      player(),
      opened(0, { reason: 'session.started' }),
    );
    expect(next).toMatchObject({
      status: 'RUNNING',
      question: { index: 0 },
      questionEndsAt: '2026-12-25T02:01:30.000Z',
      myChoice: null,
      myResponse: null,
      lastResult: null,
      serverTime: '2026-12-25T02:01:00.000Z',
      participant: { currentIndex: 0, answeredCurrent: false },
    });
  });

  it('chuyển câu: bỏ lựa chọn và đúng sai của câu cũ, giữ phần riêng của người chơi', () => {
    const current = player({
      status: 'RUNNING',
      question: question(0),
      questionEndsAt: '2026-12-25T02:00:30.000Z',
      myChoice: 2,
      lastResult: {
        questionIndex: 0,
        answered: true,
        correct: true,
        correctAnswer: null,
      },
      participant: { ...player().participant, answeredCurrent: true },
    });
    const next = applySignalToParticipant(current, opened(1));
    expect(next).toMatchObject({
      question: { index: 1 },
      myChoice: null,
      lastResult: null,
      participant: {
        id: 'p-1',
        name: 'Minh Anh',
        currentIndex: 1,
        answeredCurrent: false,
      },
      theme: 'WINTER',
      questionCount: 3,
    });
  });

  it('tín hiệu lặp lại câu đang hiển thị (session.started rồi question.opened) giữ nguyên đáp án đã gửi', () => {
    const current = player({
      status: 'RUNNING',
      question: question(0),
      questionEndsAt: '2026-12-25T02:01:30.000Z',
      myChoice: 1,
      participant: { ...player().participant, answeredCurrent: true },
    });
    expect(applySignalToParticipant(current, opened(0))).toBe(current);
  });

  it('không lùi về câu cũ hơn câu đang làm (chế độ tự động mỗi người một nhịp, RB-38)', () => {
    const current = player({
      status: 'RUNNING',
      question: question(2),
      questionEndsAt: '2026-12-25T02:03:30.000Z',
    });
    expect(applySignalToParticipant(current, opened(0))).toBeNull();
  });

  it('phiên kết thúc: không còn câu, giữ điểm danh và nhân vật', () => {
    const current = player({
      status: 'RUNNING',
      question: question(2),
      questionEndsAt: '2026-12-25T02:03:30.000Z',
      myChoice: 0,
    });
    const next = applySignalToParticipant(current, {
      sessionId: SID,
      reason: 'session.ended',
      serverTime: '2026-12-25T02:04:00.000Z',
      state: { status: 'ENDED', question: null, questionEndsAt: null },
    });
    expect(next).toMatchObject({
      status: 'ENDED',
      question: null,
      questionEndsAt: null,
      myChoice: null,
      lastResult: null,
      serverTime: '2026-12-25T02:04:00.000Z',
      participant: { id: 'p-1' },
    });
  });

  it('không áp được thì trả null để gọi lại REST: thiếu trạng thái, người bị loại, phiên khác, phiên đã kết thúc', () => {
    const { state: _state, ...bare } = opened(0);
    expect(applySignalToParticipant(player(), bare)).toBeNull();
    expect(
      applySignalToParticipant(player({ kicked: true }), opened(0)),
    ).toBeNull();
    expect(
      applySignalToParticipant(
        player(),
        opened(0, { sessionId: '55555555-5555-4555-8555-555555555555' }),
      ),
    ).toBeNull();
    expect(
      applySignalToParticipant(player({ status: 'ENDED' }), opened(1)),
    ).toBeNull();
    // Trạng thái RUNNING mà thiếu câu hoặc mốc khoá câu là không đủ để vẽ màn câu hỏi.
    expect(
      applySignalToParticipant(player(), {
        ...opened(0),
        state: { status: 'RUNNING', question: null, questionEndsAt: null },
      }),
    ).toBeNull();
  });

  it('không tự thêm thông tin đúng sai hay đáp án vào trạng thái (RB-16)', () => {
    const next = applySignalToParticipant(player(), opened(0));
    expect(JSON.stringify(next)).not.toMatch(/correctIndex|correctAnswer/);
    expect(next?.lastResult).toBeNull();
  });
});

function host(patch: Partial<LiveHostView> = {}): LiveHostView {
  return {
    id: SID,
    pin: '123456',
    title: 'Ôn tập C++ cơ bản',
    kind: 'OPEN',
    classId: null,
    form: null,
    advanceMode: 'TEACHER',
    questionDuration: 30,
    status: 'RUNNING',
    hideAvatars: false,
    themeChoice: 'AUTO',
    theme: 'WINTER',
    questionCount: 3,
    currentIndex: 1,
    currentQuestion: null,
    questionStartedAt: '2026-12-25T02:01:00.000Z',
    questionEndsAt: '2026-12-25T02:01:30.000Z',
    answeredCount: 4,
    participantCount: 30,
    startedAt: '2026-12-25T02:00:00.000Z',
    endedAt: null,
    serverTime: '2026-12-25T02:01:05.000Z',
    ...patch,
  };
}

const answered = (questionIndex: number, count: number): LiveSignal => ({
  sessionId: SID,
  reason: 'answer.received',
  serverTime: '2026-12-25T02:01:06.000Z',
  answered: { questionIndex, count },
});

describe('applyAnsweredToHost: số đã trả lời tăng ngay trên màn chủ phiên (ADR-0016)', () => {
  it('nhận số lớn hơn cho đúng câu đang mở', () => {
    expect(applyAnsweredToHost(host(), answered(1, 7))?.answeredCount).toBe(7);
  });

  it('tín hiệu tới lệch thứ tự không làm số tụt lại', () => {
    const current = host({ answeredCount: 9 });
    expect(applyAnsweredToHost(current, answered(1, 7))).toBe(current);
  });

  it('trả null (gọi lại REST) khi không áp được: câu khác, chế độ tự động, phiên chưa chạy, thiếu số', () => {
    expect(applyAnsweredToHost(host(), answered(0, 30))).toBeNull();
    expect(
      applyAnsweredToHost(host({ advanceMode: 'AUTO' }), answered(1, 7)),
    ).toBeNull();
    expect(
      applyAnsweredToHost(host({ status: 'ENDED' }), answered(1, 7)),
    ).toBeNull();
    expect(
      applyAnsweredToHost(host(), {
        sessionId: SID,
        reason: 'answer.received',
        serverTime: '2026-12-25T02:01:06.000Z',
      }),
    ).toBeNull();
  });
});

describe('mergeHostView: số đã trả lời không nhảy lùi khi một GET cũ hơn về sau tín hiệu (ADR-0016 mục 4)', () => {
  it('GET đếm trước các tín hiệu vừa áp về sau: giữ số lớn hơn, các trường khác lấy bản mới', () => {
    const shown = host({ answeredCount: 30 });
    const late = host({
      answeredCount: 28,
      serverTime: '2026-12-25T02:01:07.000Z',
    });
    expect(mergeHostView(shown, late)).toEqual({ ...late, answeredCount: 30 });
  });

  it('bản mới đếm được nhiều hơn thì dùng nguyên bản mới', () => {
    const next = host({ answeredCount: 12 });
    expect(mergeHostView(host({ answeredCount: 9 }), next)).toBe(next);
  });

  it('sang câu khác, phiên kết thúc, chế độ tự động hoặc chưa có bản nào: không giữ số cũ', () => {
    const shown = host({ answeredCount: 30 });
    const nextQuestion = host({ currentIndex: 2, answeredCount: 0 });
    expect(mergeHostView(shown, nextQuestion)).toBe(nextQuestion);
    const ended = host({ status: 'ENDED', answeredCount: 3 });
    expect(mergeHostView(shown, ended)).toBe(ended);
    const auto = host({ advanceMode: 'AUTO', answeredCount: 1 });
    expect(
      mergeHostView(host({ advanceMode: 'AUTO', answeredCount: 5 }), auto),
    ).toBe(auto);
    expect(mergeHostView(null, nextQuestion)).toBe(nextQuestion);
  });
});

describe('routeHostSignal: màn chủ phiên làm gì với một tín hiệu (ADR-0016)', () => {
  const at = (iso: string) => Date.parse(iso);
  const context = (
    patch: Partial<HostSignalContext> = {},
  ): HostSignalContext => ({
    session: host(),
    writing: false,
    peopleOpen: false,
    ownViewAt: 0,
    ...patch,
  });
  const sig = (
    reason: LiveSignal['reason'],
    serverTime: string,
  ): LiveSignal => ({
    sessionId: SID,
    reason,
    serverTime,
  });

  it('answer.received kèm số, cột người tham gia đóng: tăng số tại chỗ, không gọi REST', () => {
    const route = routeHostSignal(answered(1, 7), context());
    expect(route).toMatchObject({ handling: 'handled', defer: null });
    expect(route.session?.answeredCount).toBe(7);
  });

  it('answer.received kèm số, cột người tham gia mở: tăng số và vẫn tải lại để thấy ai đã trả lời', () => {
    const route = routeHostSignal(
      answered(1, 7),
      context({ peopleOpen: true }),
    );
    expect(route).toMatchObject({ handling: 'refresh', defer: null });
    expect(route.session?.answeredCount).toBe(7);
  });

  it('answer.received không áp được số (chế độ tự động, câu khác): gọi lại REST như trước', () => {
    expect(
      routeHostSignal(
        answered(1, 7),
        context({ session: host({ advanceMode: 'AUTO' }) }),
      ),
    ).toEqual({ session: null, handling: 'refresh', defer: null });
    expect(routeHostSignal(answered(0, 30), context())).toEqual({
      session: null,
      handling: 'refresh',
      defer: null,
    });
  });

  it('đang chạy thao tác ghi của tab này: gác lại theo loại, không gọi REST ngay', () => {
    const writing = context({ writing: true });
    expect(
      routeHostSignal(
        sig('question.opened', '2026-12-25T02:02:00.000Z'),
        writing,
      ),
    ).toEqual({ session: null, handling: 'handled', defer: 'view' });
    expect(
      routeHostSignal(
        sig('session.updated', '2026-12-25T02:02:00.000Z'),
        writing,
      ),
    ).toEqual({ session: null, handling: 'handled', defer: 'view' });
    // Người vào đúng lúc chủ phiên đang lưu cài đặt: host view không chứa danh sách người nên phải tải lại sau.
    expect(
      routeHostSignal(
        sig('participant.joined', '2026-12-25T02:02:00.000Z'),
        writing,
      ),
    ).toEqual({ session: null, handling: 'handled', defer: 'people' });
    // Số đã trả lời vẫn được áp ngay cả khi đang chạy thao tác khác.
    expect(routeHostSignal(answered(1, 9), writing)).toMatchObject({
      handling: 'handled',
      defer: null,
      session: { answeredCount: 9 },
    });
  });

  it('tín hiệu dội về muộn của chính thao tác vừa xong (session.started rồi question.opened) bị bỏ qua', () => {
    const ownViewAt = at('2026-12-25T02:02:00.050Z');
    const late = sig('question.opened', '2026-12-25T02:02:00.049Z');
    expect(routeHostSignal(late, context({ ownViewAt }))).toEqual({
      session: null,
      handling: 'handled',
      defer: null,
    });
    // Cùng mili giây với bản của thao tác: bản đó được dựng sau khi phát tín hiệu nên vẫn đủ.
    expect(
      routeHostSignal(
        sig('question.opened', '2026-12-25T02:02:00.050Z'),
        context({ ownViewAt }),
      ).handling,
    ).toBe('handled');
  });

  it('tín hiệu mới hơn bản của thao tác (tab khác vừa đổi), hoặc đổi danh sách người, thì gọi lại REST', () => {
    const ownViewAt = at('2026-12-25T02:02:00.050Z');
    expect(
      routeHostSignal(
        sig('session.updated', '2026-12-25T02:02:03.000Z'),
        context({ ownViewAt }),
      ).handling,
    ).toBe('refresh');
    // participant.* luôn tải lại dù serverTime cũ hơn: danh sách người không có serverTime để so.
    expect(
      routeHostSignal(
        sig('participant.joined', '2026-12-25T02:01:59.000Z'),
        context({ ownViewAt }),
      ).handling,
    ).toBe('refresh');
  });
});

describe('hostNeedsRefreshAfterWrite: thao tác ghi xong, tín hiệu đã gác lại có cần đồng bộ không', () => {
  const latest = Date.parse('2026-12-25T02:02:00.050Z');

  it('chỉ có tín hiệu dội của chính thao tác (không mới hơn bản vừa áp): không gọi lại', () => {
    expect(
      hostNeedsRefreshAfterWrite({ viewAt: latest - 1, people: false }, latest),
    ).toBe(false);
    expect(
      hostNeedsRefreshAfterWrite({ viewAt: latest, people: false }, latest),
    ).toBe(false);
    expect(
      hostNeedsRefreshAfterWrite({ viewAt: 0, people: false }, latest),
    ).toBe(false);
  });

  it('có tín hiệu mới hơn bản vừa áp, hoặc có tín hiệu đổi danh sách người: gọi lại', () => {
    expect(
      hostNeedsRefreshAfterWrite({ viewAt: latest + 1, people: false }, latest),
    ).toBe(true);
    expect(
      hostNeedsRefreshAfterWrite({ viewAt: 0, people: true }, latest),
    ).toBe(true);
  });
});
