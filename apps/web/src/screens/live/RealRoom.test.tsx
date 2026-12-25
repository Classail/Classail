import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  LiveAnswerResponse,
  LiveSignal,
  ParticipantStateView,
} from '@classail/contracts';
import RealRoom from './RealRoom';
import type { SignalHandling } from './signalState';

// Màn người chơi nối ba nguồn trạng thái: GET …/participants/me, tín hiệu kèm trạng thái và response của PUT đáp án
// (ADR-0016). Các test này ghim thứ tự giữa ba nguồn đó; socket và REST đều là giả, test tự quyết lúc nào cái gì về.

const SID = '44444444-4444-4444-8444-444444444444';

type Sync = {
  refresh: () => Promise<void>;
  onSignal: (signal: LiveSignal) => SignalHandling;
};
let sync: Sync;
const markFresh = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  useParams: () => ({ sid: '44444444-4444-4444-8444-444444444444' }),
  useSearchParams: () => [new URLSearchParams()],
  useNavigate: () => jest.fn(),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));
jest.mock('../../shells', () => ({
  GuestShell: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('@/lib/sound/useSound', () => ({
  useSoundPlayer: () => ({
    player: { play: jest.fn() },
    state: { enabled: false, volume: 1 },
  }),
}));
jest.mock('./SoundControl', () => ({ SoundControl: () => null }));
jest.mock('./common', () => {
  const actual = jest.requireActual('./common');
  return {
    ...actual,
    // Hook thật mở socket và tự hẹn giờ; ở đây test đóng vai hook: tự gọi refresh và onSignal.
    useLiveSync: (
      _sid: string,
      _token: string,
      refresh: Sync['refresh'],
      _onError: unknown,
      _enabled: boolean,
      onSignal: Sync['onSignal'],
    ) => {
      sync = { refresh, onSignal };
      return { connected: true, markFresh };
    },
  };
});

const me = jest.fn<Promise<ParticipantStateView>, [string, string]>();
const answer = jest.fn<Promise<LiveAnswerResponse>, unknown[]>();
jest.mock('./api', () => {
  const actual = jest.requireActual('./api');
  return {
    ...actual,
    getParticipantToken: () => 'tok-minh-anh',
    getRoomInfo: () => ({ pin: '123456', title: 'Ôn tập C++ cơ bản' }),
    liveApi: {
      ...actual.liveApi,
      me: (...args: [string, string]) => me(...args),
      answer: (...args: unknown[]) => answer(...args),
      leaderboard: jest.fn(() => new Promise(() => undefined)),
      myResult: jest.fn(() => new Promise(() => undefined)),
    },
  };
});

const T0 = Date.parse('2026-12-25T02:00:00.000Z');
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();
const question = (index: number) =>
  ({
    index,
    text: `Câu hỏi số ${index + 1} của CSC10004`,
    options: ['const', 'let', 'static', 'var'],
  }) as unknown as NonNullable<ParticipantStateView['question']>;

function state(
  patch: Partial<ParticipantStateView> = {},
): ParticipantStateView {
  return {
    sessionId: SID,
    status: 'RUNNING',
    theme: 'WINTER',
    participant: {
      id: 'p-1',
      name: 'Minh Anh',
      avatar: { skin: 'cat', color: '#FF9A3D', accessory: 'none' },
      joinedAt: iso(-60_000),
      currentIndex: 0,
      answeredCurrent: false,
      finished: false,
    },
    questionCount: 3,
    question: question(0),
    // Hạn câu rất xa: đồng hồ của test không bao giờ chạm tới, các nhánh "hết giờ" không chen vào.
    questionEndsAt: new Date(Date.now() + 600_000).toISOString(),
    myChoice: null,
    myResponse: null,
    lastResult: null,
    kicked: false,
    serverTime: iso(0),
    ...patch,
  };
}

const opened = (index: number, at: number): LiveSignal => ({
  sessionId: SID,
  reason: 'question.opened',
  serverTime: iso(at),
  state: {
    status: 'RUNNING',
    question: question(index),
    questionEndsAt: new Date(Date.now() + 600_000).toISOString(),
  },
});

/** Promise mà test tự cho về lúc cần. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const showsQuestion = (n: number) =>
  expect(screen.getByText(`Câu hỏi số ${n} của CSC10004`)).toBeInTheDocument();

/** Dựng màn và cho lượt GET đầu về với câu 1 đang mở. */
async function openRoom(first: ParticipantStateView = state()) {
  me.mockResolvedValueOnce(first);
  render(<RealRoom />);
  await act(async () => {
    await sync.refresh();
  });
  showsQuestion(1);
}

beforeEach(() => {
  me.mockReset();
  answer.mockReset();
  markFresh.mockReset();
});

describe('RealRoom: thứ tự giữa tín hiệu kèm trạng thái, GET trạng thái và response của PUT (ADR-0016)', () => {
  it('tín hiệu question.opened đổi sang câu mới ngay, không chờ GET; hook chỉ cần đối chiếu ở nền', async () => {
    await openRoom();
    let handling: SignalHandling | undefined;
    act(() => {
      handling = sync.onSignal(opened(1, 5_000));
    });
    expect(handling).toBe('reconcile');
    showsQuestion(2);
    expect(me).toHaveBeenCalledTimes(1);
  });

  it('GET đang bay (đọc trước lúc chuyển câu) về SAU tín hiệu thì bị bỏ, màn không quay lại câu cũ', async () => {
    await openRoom();
    const late = deferred<ParticipantStateView>();
    me.mockReturnValueOnce(late.promise);
    let refreshing!: Promise<void>;
    act(() => {
      refreshing = sync.refresh();
    });
    act(() => {
      sync.onSignal(opened(1, 5_000));
    });
    showsQuestion(2);
    // Phản hồi mang câu 1, serverTime trước tín hiệu (máy chủ lấy serverTime trước khi đọc).
    await act(async () => {
      late.resolve(state({ serverTime: iso(4_900) }));
      await refreshing;
    });
    showsQuestion(2);
  });

  it('tín hiệu cũ hơn bản đang hiển thị (GET dựng sau tín hiệu đã về trước) thì không làm gì', async () => {
    await openRoom(
      state({ question: question(1), serverTime: iso(6_000) }),
    ).catch(() => undefined);
    showsQuestion(2);
    let handling: SignalHandling | undefined;
    act(() => {
      handling = sync.onSignal(opened(1, 5_000));
    });
    expect(handling).toBe('handled');
    showsQuestion(2);
  });

  it('PUT trả state: áp luôn, không gọi thêm GET và huỷ lượt đối chiếu đang hẹn (markFresh)', async () => {
    const user = userEvent.setup();
    await openRoom();
    answer.mockResolvedValueOnce({
      outcome: 'ACCEPTED',
      choice: 0,
      answeredAt: iso(2_000),
      state: state({
        myChoice: 0,
        participant: { ...state().participant, answeredCurrent: true },
        serverTime: iso(2_000),
      }),
    });
    await user.click(screen.getByRole('button', { name: /const/ }));
    await user.click(screen.getByRole('button', { name: 'Gửi đáp án' }));
    expect(await screen.findByText(/Đã ghi nhận đáp án/)).toBeInTheDocument();
    expect(answer).toHaveBeenCalledTimes(1);
    expect(me).toHaveBeenCalledTimes(1);
    expect(markFresh).toHaveBeenCalledTimes(1);
  });

  it('máy chủ cũ (PUT không trả state): đánh dấu đã trả lời tại chỗ rồi gọi GET như trước', async () => {
    const user = userEvent.setup();
    await openRoom();
    answer.mockResolvedValueOnce({
      outcome: 'ACCEPTED',
      choice: 0,
      answeredAt: iso(2_000),
    });
    me.mockResolvedValueOnce(
      state({
        myChoice: 0,
        participant: { ...state().participant, answeredCurrent: true },
        serverTime: iso(2_100),
      }),
    );
    await user.click(screen.getByRole('button', { name: /const/ }));
    await user.click(screen.getByRole('button', { name: 'Gửi đáp án' }));
    expect(await screen.findByText(/Đã ghi nhận đáp án/)).toBeInTheDocument();
    expect(me).toHaveBeenCalledTimes(2);
    expect(markFresh).not.toHaveBeenCalled();
  });

  it('PUT câu 1 đang bay thì giáo viên chuyển câu: state của PUT (cũ hơn tín hiệu) không được đánh dấu câu 2 là đã trả lời', async () => {
    const user = userEvent.setup();
    await openRoom();
    const put = deferred<LiveAnswerResponse>();
    answer.mockReturnValueOnce(put.promise);
    // Lượt đồng bộ lại sau PUT (state của PUT bị bỏ vì cũ hơn tín hiệu) trả đúng câu 2 chưa trả lời.
    me.mockResolvedValue(
      state({
        question: question(1),
        participant: { ...state().participant, currentIndex: 1 },
        serverTime: iso(5_200),
      }),
    );
    await user.click(screen.getByRole('button', { name: /const/ }));
    await user.click(screen.getByRole('button', { name: 'Gửi đáp án' }));
    act(() => {
      sync.onSignal(opened(1, 5_000));
    });
    showsQuestion(2);
    await act(async () => {
      put.resolve({
        outcome: 'ACCEPTED',
        choice: 0,
        answeredAt: iso(4_000),
        state: state({
          myChoice: 0,
          participant: { ...state().participant, answeredCurrent: true },
          serverTime: iso(4_000),
        }),
      });
      await put.promise;
    });
    showsQuestion(2);
    expect(screen.queryByText(/Đã ghi nhận đáp án/)).not.toBeInTheDocument();
    // Câu 2 vẫn chọn và gửi được.
    expect(screen.getByRole('button', { name: /const/ })).toBeEnabled();
    expect(markFresh).not.toHaveBeenCalled();
    expect(me.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('tín hiệu session.ended chuyển sang màn kết thúc ngay và không cần GET trạng thái', async () => {
    await openRoom();
    let handling: SignalHandling | undefined;
    act(() => {
      handling = sync.onSignal({
        sessionId: SID,
        reason: 'session.ended',
        serverTime: iso(9_000),
        state: { status: 'ENDED', question: null, questionEndsAt: null },
      });
    });
    expect(handling).toBe('handled');
    expect(
      screen.queryByText('Câu hỏi số 1 của CSC10004'),
    ).not.toBeInTheDocument();
    expect(me).toHaveBeenCalledTimes(1);
  });

  it('tín hiệu không kèm trạng thái (máy chủ cũ) hoặc riêng người này bị loại: để hook gọi lại REST', async () => {
    await openRoom();
    const bare: LiveSignal = {
      sessionId: SID,
      reason: 'question.opened',
      serverTime: iso(5_000),
    };
    expect(sync.onSignal(bare)).toBe('refresh');
    expect(sync.onSignal({ ...bare, reason: 'participant.left' })).toBe(
      'refresh-now',
    );
    showsQuestion(1);
  });
});
