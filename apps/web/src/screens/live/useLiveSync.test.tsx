import { act, renderHook } from '@testing-library/react';
import type { LiveSignal } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { LIVE_SYNC, useLiveSync } from './common';
import type { SignalHandling } from './signalState';

type Listener = (payload?: unknown) => void;

/** Socket giả: test tự bắn sự kiện `connect`, `live.changed`, `disconnect`, `connect_error`. */
class FakeSocket {
  connected = false;
  /** true: socket.io tự nối lại (lỗi đường truyền); false: máy chủ từ chối bắt tay. */
  active = true;
  readonly listeners = new Map<string, Listener[]>();
  readonly connect = jest.fn();
  readonly disconnect = jest.fn();
  readonly removeAllListeners = jest.fn();
  on(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }
  fire(event: string, payload?: unknown) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect' || event === 'connect_error')
      this.connected = false;
    for (const listener of this.listeners.get(event) ?? []) listener(payload);
  }
}

let socket: FakeSocket;
const io = jest.fn();
jest.mock('socket.io-client', () => ({
  io: (...args: unknown[]) => io(...args),
}));
jest.mock('@classail/web-core/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'jwt' } } }),
    },
  }),
}));

const SID = '44444444-4444-4444-8444-444444444444';
const signal = (patch: Partial<LiveSignal> = {}): LiveSignal => ({
  sessionId: SID,
  reason: 'question.opened',
  serverTime: '2026-12-25T02:01:00.000Z',
  ...patch,
});

/** Cho các promise đang chờ (authHeaders, refresh) chạy xong mà không đẩy đồng hồ. */
const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

async function mount(options: {
  role: 'player' | 'host';
  onSignal?: (signal: LiveSignal) => SignalHandling;
  refresh?: () => Promise<void>;
}) {
  const refresh = jest.fn(options.refresh ?? (async () => undefined));
  const onError = jest.fn();
  const hook = renderHook(() =>
    useLiveSync(
      SID,
      options.role === 'player' ? 'tok-an' : undefined,
      refresh,
      onError,
      true,
      options.onSignal,
    ),
  );
  await flush();
  return { refresh, onError, hook };
}

beforeEach(() => {
  jest.useFakeTimers();
  // Lấy luôn đầu dải rải ngẫu nhiên để mốc thời gian trong test xác định.
  jest.spyOn(Math, 'random').mockReturnValue(0);
  socket = new FakeSocket();
  io.mockReset().mockImplementation(() => socket);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useLiveSync: lịch gọi lại REST theo tín hiệu (ADR-0003, ADR-0016)', () => {
  it('đồng bộ một lần khi mở màn và một lần mỗi khi socket nối được', async () => {
    const { refresh } = await mount({ role: 'player' });
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => socket.fire('connect'));
    await flush();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('tín hiệu đã áp tại chỗ (handled) không gọi REST', async () => {
    const onSignal = jest.fn((): SignalHandling => 'handled');
    const { refresh } = await mount({ role: 'player', onSignal });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () => socket.fire('live.changed', signal()));
    await advance(10_000);
    expect(onSignal).toHaveBeenCalledWith(signal());
    expect(refresh).not.toHaveBeenCalled();
  });

  it('tín hiệu đã đổi màn (reconcile) chỉ đối chiếu REST ở nền, sau 1 đến 3 giây', async () => {
    const { refresh } = await mount({
      role: 'player',
      onSignal: () => 'reconcile',
    });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () => socket.fire('live.changed', signal()));
    await advance(LIVE_SYNC.reconcile[0] - 1);
    expect(refresh).not.toHaveBeenCalled();
    await advance(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('người chơi, tín hiệu không kèm trạng thái: rải 100–300 ms và gộp các tín hiệu trong lúc chờ', async () => {
    const { refresh } = await mount({ role: 'player' });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () => {
      socket.fire('live.changed', signal({ reason: 'session.started' }));
      socket.fire('live.changed', signal());
    });
    await advance(LIVE_SYNC.signalJitter[0] - 1);
    expect(refresh).not.toHaveBeenCalled();
    await advance(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('tín hiệu riêng một người (refresh-now) không rải', async () => {
    const { refresh } = await mount({
      role: 'player',
      onSignal: () => 'refresh-now',
    });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () =>
      socket.fire('live.changed', signal({ reason: 'participant.left' })),
    );
    await advance(LIVE_SYNC.pairWindow);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('lượt gọi gấp thay cho lượt đối chiếu đang hẹn, không gọi hai lần', async () => {
    const handling: SignalHandling[] = ['reconcile', 'refresh-now'];
    const { refresh } = await mount({
      role: 'player',
      onSignal: () => handling.shift() ?? 'handled',
    });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () => {
      socket.fire('live.changed', signal());
      socket.fire('live.changed', signal({ reason: 'participant.left' }));
    });
    await advance(LIVE_SYNC.pairWindow);
    expect(refresh).toHaveBeenCalledTimes(1);
    await advance(LIVE_SYNC.reconcile[1]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('markFresh huỷ lượt đối chiếu đang hẹn (đã có trạng thái mới từ response của PUT) nhưng không huỷ lượt gọi gấp', async () => {
    const handling: SignalHandling[] = ['reconcile', 'reconcile', 'refresh'];
    const { refresh, hook } = await mount({
      role: 'player',
      onSignal: () => handling.shift() ?? 'handled',
    });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();

    await act(async () => socket.fire('live.changed', signal()));
    act(() => hook.result.current.markFresh());
    await advance(LIVE_SYNC.reconcile[1]);
    expect(refresh).not.toHaveBeenCalled();

    // Lượt đối chiếu đang hẹn, rồi một tín hiệu cần gọi REST thật tới: lượt này không còn huỷ được.
    await act(async () => {
      socket.fire('live.changed', signal());
      socket.fire('live.changed', signal({ reason: 'session.theme_changed' }));
    });
    act(() => hook.result.current.markFresh());
    await advance(LIVE_SYNC.signalJitter[0]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('việc gấp ghép vào lượt đối chiếu sắp tới hạn: markFresh không còn huỷ được lượt đó', async () => {
    const handling: SignalHandling[] = ['reconcile', 'refresh'];
    const { refresh, hook } = await mount({
      role: 'player',
      onSignal: () => handling.shift() ?? 'handled',
    });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();

    // Lượt đối chiếu hẹn ở +1000 ms. Ở +950 ms một tín hiệu cần gọi REST tới (đến hạn muộn hơn, nên ghép vào lượt
    // +1000); rồi PUT đáp án về và màn gọi markFresh.
    await act(async () => socket.fire('live.changed', signal()));
    await advance(LIVE_SYNC.reconcile[0] - 50);
    await act(async () =>
      socket.fire('live.changed', signal({ reason: 'session.theme_changed' })),
    );
    act(() => hook.result.current.markFresh());
    await advance(50);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('chủ phiên: tín hiệu đầu gọi gần như ngay, loạt tín hiệu sau gộp theo cửa sổ 250 ms', async () => {
    const { refresh } = await mount({ role: 'host' });
    await act(async () => socket.fire('connect'));
    await flush();
    await advance(LIVE_SYNC.hostWindow);
    refresh.mockClear();
    await act(async () =>
      socket.fire('live.changed', signal({ reason: 'participant.joined' })),
    );
    await advance(LIVE_SYNC.pairWindow);
    expect(refresh).toHaveBeenCalledTimes(1);
    // Mười người vào liên tiếp trong 100 ms: chỉ thêm một lượt gọi ở cuối cửa sổ.
    for (let i = 0; i < 10; i++) {
      await act(async () =>
        socket.fire('live.changed', signal({ reason: 'participant.joined' })),
      );
      await advance(10);
    }
    expect(refresh).toHaveBeenCalledTimes(1);
    await advance(LIVE_SYNC.hostWindow);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('bỏ qua tín hiệu của phiên khác', async () => {
    const onSignal = jest.fn((): SignalHandling => 'refresh-now');
    const { refresh } = await mount({ role: 'player', onSignal });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () =>
      socket.fire(
        'live.changed',
        signal({ sessionId: '55555555-5555-4555-8555-555555555555' }),
      ),
    );
    await advance(5000);
    expect(onSignal).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('useLiveSync: mất kết nối và dự phòng (ADR-0003 mục 5, NFR-04)', () => {
  it('lần bắt tay đầu không báo mất kết nối; quá 5 giây chưa nối được mới báo và hỏi lại REST mỗi 3 giây', async () => {
    const { refresh, hook } = await mount({ role: 'player' });
    expect(hook.result.current.connected).toBe(true);
    await advance(LIVE_SYNC.lostAfter - 1);
    expect(hook.result.current.connected).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
    await advance(1000);
    expect(hook.result.current.connected).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(2);
    await advance(LIVE_SYNC.fallbackEvery);
    expect(refresh).toHaveBeenCalledTimes(3);

    await act(async () => socket.fire('connect'));
    await flush();
    expect(hook.result.current.connected).toBe(true);
    const calls = refresh.mock.calls.length;
    await advance(10_000);
    expect(refresh).toHaveBeenCalledTimes(calls);
  });

  it('rớt socket chớp nhoáng: hỏi lại REST một lần, nối lại trong 5 giây thì không hiện dải mất kết nối', async () => {
    const { refresh, hook } = await mount({ role: 'player' });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();
    await act(async () => socket.fire('disconnect'));
    await advance(LIVE_SYNC.afterDisconnect[0]);
    expect(refresh).toHaveBeenCalledTimes(1);
    await advance(2000);
    // Đang rớt nhưng chưa quá 5 giây: màn chưa báo mất kết nối.
    expect(hook.result.current.connected).toBe(true);
    await act(async () => socket.fire('connect'));
    await flush();
    await advance(10_000);
    expect(hook.result.current.connected).toBe(true);
  });

  it('đã nối rồi rớt quá 5 giây: báo mất kết nối và hỏi lại REST mỗi 3 giây tới khi nối lại', async () => {
    const { refresh, hook } = await mount({ role: 'player' });
    await act(async () => socket.fire('connect'));
    await flush();
    await act(async () => socket.fire('disconnect'));
    await advance(LIVE_SYNC.lostAfter - 1);
    expect(hook.result.current.connected).toBe(true);
    await advance(1);
    expect(hook.result.current.connected).toBe(false);
    refresh.mockClear();
    await advance(LIVE_SYNC.fallbackEvery * 3);
    expect(refresh.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(refresh.mock.calls.length).toBeLessThanOrEqual(3);
    await act(async () => socket.fire('connect'));
    await flush();
    expect(hook.result.current.connected).toBe(true);
  });

  it('lượt gọi lại lỗi tạm thời thì tự thử lại, giãn dần; lỗi không tạm thời thì không', async () => {
    let fail: unknown = null;
    const { refresh, onError } = await mount({
      role: 'player',
      refresh: async () => {
        if (fail) throw fail;
      },
    });
    await act(async () => socket.fire('connect'));
    await flush();
    refresh.mockClear();

    // Socket vẫn nối nhưng lượt GET sau tín hiệu rớt mạng hai lần liền.
    fail = new ApiError(0, 'NETWORK', 'Mất mạng');
    await act(async () => socket.fire('live.changed', signal()));
    await advance(LIVE_SYNC.signalJitter[0]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    await advance(LIVE_SYNC.retryAfterError[0]);
    expect(refresh).toHaveBeenCalledTimes(2);
    fail = null;
    await advance(LIVE_SYNC.retryAfterError[1]);
    expect(refresh).toHaveBeenCalledTimes(3);
    await advance(20_000);
    expect(refresh).toHaveBeenCalledTimes(3);

    // 404 (vé hết hiệu lực) gọi lại cũng vẫn lỗi: không tự thử lại.
    fail = new ApiError(404, 'PARTICIPANT_NOT_FOUND', 'Không tìm thấy');
    await act(async () => socket.fire('live.changed', signal()));
    await advance(LIVE_SYNC.signalJitter[0]);
    expect(refresh).toHaveBeenCalledTimes(4);
    await advance(20_000);
    expect(refresh).toHaveBeenCalledTimes(4);
  });

  it('máy chủ từ chối bắt tay vì lỗi tạm thời thì tự nối lại; bị loại thì không', async () => {
    await mount({ role: 'player' });
    socket.active = false;
    await act(async () =>
      socket.fire(
        'connect_error',
        Object.assign(new Error('Máy chủ gặp lỗi.'), {
          data: { code: 'INTERNAL_ERROR' },
        }),
      ),
    );
    await advance(LIVE_SYNC.reconnectAfterRefusal[0]);
    expect(socket.connect).toHaveBeenCalledTimes(1);

    await act(async () =>
      socket.fire(
        'connect_error',
        Object.assign(new Error('Bạn đã bị mời ra.'), {
          data: { code: 'PARTICIPANT_KICKED' },
        }),
      ),
    );
    await advance(60_000);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });

  it('lỗi đường truyền để socket.io tự nối lại, không tự gọi connect thêm', async () => {
    await mount({ role: 'player' });
    socket.active = true;
    await act(async () =>
      socket.fire('connect_error', new Error('xhr poll error')),
    );
    await advance(60_000);
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('gỡ màn thì ngắt socket; lượt đã hẹn và vòng dự phòng đang chạy không còn gọi REST', async () => {
    const { refresh, hook } = await mount({
      role: 'player',
      onSignal: () => 'reconcile',
    });
    await act(async () => socket.fire('connect'));
    await flush();
    // Có một lượt đối chiếu đang hẹn, rồi socket rớt (vòng dự phòng sẽ chạy sau 5 giây) thì mới gỡ màn.
    await act(async () => socket.fire('live.changed', signal()));
    await act(async () => socket.fire('disconnect'));
    refresh.mockClear();
    hook.unmount();
    expect(socket.disconnect).toHaveBeenCalled();
    await advance(60_000);
    expect(refresh).not.toHaveBeenCalled();
  });
});
