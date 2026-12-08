import { tr } from './i18n/core';
import { common } from './i18n/messages/common';
import { signOut } from './supabase';
import { useSession } from './session';

jest.mock('./supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'token-test' } },
      }),
      onAuthStateChange: jest.fn(),
    },
  }),
  signOut: jest.fn(),
}));

jest.mock('./theme', () => ({ applyAccountTheme: jest.fn() }));

const me = {
  id: 'acc-1',
  email: 'vinh.lq@hcmus.edu.vn',
  modes: ['admin'],
  memberships: [],
  canTeachClasses: false,
  theme: 'SYSTEM',
  locale: 'VI',
};

const ok = (body: unknown) =>
  ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
    json: async () => body,
  }) as Response;

/** Trình duyệt chặn phản hồi thiếu header CORS (trang lỗi của Render khi máy chủ đang ngủ): fetch ném TypeError. */
const corsBlocked = () => Promise.reject(new TypeError('Failed to fetch'));

/** Chạy load() và đẩy hết các lần chờ thử lại. */
async function loadWithTimers() {
  const done = useSession.getState().load();
  await jest.runAllTimersAsync();
  return done;
}

describe('useSession.load khi API staging đang ngủ', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
    useSession.setState({
      me: null,
      status: 'loading',
      error: '',
      waking: false,
    });
  });

  afterEach(() => jest.useRealTimers());

  it('lần gọi /me đầu bị chặn CORS: báo đang khởi động, thử lại rồi vào được', async () => {
    fetchMock
      .mockImplementationOnce(corsBlocked)
      .mockImplementationOnce(corsBlocked)
      .mockResolvedValue(ok(me));
    const seenWaking: boolean[] = [];
    const unsub = useSession.subscribe((s) => seenWaking.push(s.waking));

    const result = await loadWithTimers();
    unsub();

    expect(result).toMatchObject({ id: 'acc-1' });
    // Hai lần bị chặn, lần thứ ba được (sau đó app tự tải số thông báo chưa đọc).
    const meCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/me'),
    );
    expect(meCalls).toHaveLength(3);
    expect(seenWaking).toContain(true);
    expect(useSession.getState()).toMatchObject({
      status: 'ready',
      error: '',
      waking: false,
    });
  });

  it('máy chủ không lên sau mọi lần thử: báo lỗi tiếng Việt dễ hiểu, không phải câu CORS', async () => {
    fetchMock.mockImplementation(corsBlocked);

    expect(await loadWithTimers()).toBeNull();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    expect(useSession.getState()).toMatchObject({
      status: 'error',
      waking: false,
      error: tr(common, 'error.serverUnavailable'),
    });
  });

  it('401 không thử lại: về trạng thái chưa đăng nhập', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ code: 'UNAUTHENTICATED' }),
      headers: new Headers(),
    } as Response);

    expect(await loadWithTimers()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useSession.getState().status).toBe('anonymous');
  });

  it('403 ACCOUNT_SUSPENDED (RB-118): đăng xuất trên trình duyệt, giữ câu máy chủ trả để trang đăng nhập hiện', async () => {
    const detail = 'Tài khoản đã bị khoá. Liên hệ đội vận hành Aquora.';
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ code: 'ACCOUNT_SUSPENDED', detail }),
      headers: new Headers(),
    } as Response);

    expect(await loadWithTimers()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith('local');
    expect(useSession.getState()).toMatchObject({
      me: null,
      status: 'anonymous',
      error: '',
      notice: detail,
    });
  });
});
