import { tr } from './i18n/core';
import { common } from './i18n/messages/common';
import { signOut } from './supabase';
import { defaultMode, startSession, useSession } from './session';
import { api } from './api';

type AuthListener = (
  event: string,
  session: { user: { id: string } } | null,
) => void;
/** Hàm theo dõi đăng nhập mà startSession đăng ký với Supabase; test gọi để giả lập sự kiện. */
let authListener: AuthListener | null = null;

jest.mock('./supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: 'token-test' } },
      }),
      onAuthStateChange: (fn: AuthListener) => {
        authListener = fn;
      },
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
    const detail = 'Tài khoản đã bị khoá. Liên hệ đội vận hành Classail.';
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

describe('403 TERMS_NOT_ACCEPTED ở request bất kỳ (RB-62)', () => {
  const fetchMock = jest.fn();
  const forbidden = () =>
    Promise.resolve({
      ok: false,
      status: 403,
      json: async () => ({
        code: 'TERMS_NOT_ACCEPTED',
        detail: 'Bạn cần đồng ý Điều khoản sử dụng trước khi tiếp tục.',
      }),
      headers: new Headers(),
    } as Response);

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
    // /me vẫn được miễn: trả hồ sơ cũ (chưa biết phải đồng ý); request khác bị chặn.
    fetchMock.mockImplementation((url: string) =>
      String(url).endsWith('/me')
        ? Promise.resolve(ok({ ...me, mustAcceptTerms: false }))
        : forbidden(),
    );
    useSession.setState({ me: null, status: 'loading', error: '' });
  });

  it('đánh dấu hồ sơ phải đồng ý để màn chặn hiện trang điều khoản, lỗi vẫn ném cho nơi gọi', async () => {
    startSession();
    await useSession.getState().load();
    expect(useSession.getState().me).toMatchObject({ mustAcceptTerms: false });

    await expect(api('/quizzes')).rejects.toMatchObject({
      code: 'TERMS_NOT_ACCEPTED',
    });
    expect(useSession.getState()).toMatchObject({
      status: 'ready',
      me: { id: 'acc-1', mustAcceptTerms: true },
    });
  });

  it('chưa có hồ sơ (trang khách gọi API trước khi /me xong) thì tải lại /me', async () => {
    startSession();
    useSession.setState({ me: null, status: 'loading' });
    fetchMock.mockClear();

    await expect(
      api('/live-sessions/join', { method: 'POST' }),
    ).rejects.toMatchObject({ code: 'TERMS_NOT_ACCEPTED' });
    await Promise.resolve();
    const meCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/me'),
    );
    expect(meCalls.length).toBeGreaterThanOrEqual(1);
  });
});

describe('startSession: sự kiện đăng nhập của Supabase', () => {
  const fetchMock = jest.fn();
  const meCalls = () =>
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/me')).length;
  /** Chờ load() đi qua authHeaders (async) tới lúc gọi fetch. */
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(ok(me));
    global.fetch = fetchMock as typeof fetch;
    useSession.setState({
      me: null,
      status: 'loading',
      error: '',
      waking: false,
    });
  });

  it('SIGNED_IN khi tab focus lại (cùng tài khoản) không gọi lại /me; đổi tài khoản hay SIGNED_OUT thì tải lại', async () => {
    startSession();
    expect(authListener).not.toBeNull();
    await useSession.getState().load();
    await flush();
    expect(useSession.getState().me?.id).toBe('acc-1');
    const before = meCalls();

    authListener?.('SIGNED_IN', { user: { id: 'acc-1' } });
    await flush();
    expect(meCalls()).toBe(before);

    authListener?.('SIGNED_IN', { user: { id: 'acc-2' } });
    await flush();
    expect(meCalls()).toBe(before + 1);

    authListener?.('SIGNED_OUT', null);
    await flush();
    expect(meCalls()).toBe(before + 2);
  });
});

describe('defaultMode: giao diện mở sau lần đăng nhập đầu (RB-46)', () => {
  const account = (roles: string[], modes = ['teacher', 'learner']) =>
    ({
      ...me,
      modes,
      canTeachClasses: true,
      memberships: roles.map((role, i) => ({ orgId: `org-${i}`, role })),
    }) as unknown as Parameters<typeof defaultMode>[0];

  it('người chỉ là Người học trong tổ chức mở giao diện Người học, dù tạo được lớp', () => {
    expect(defaultMode(account(['LEARNER']))).toBe('learner');
  });

  it('giảng viên, người có cả hai vai trò và người ngoài tổ chức mở giao diện dạy', () => {
    expect(defaultMode(account(['TEACHER']))).toBe('teacher');
    expect(defaultMode(account(['LEARNER', 'TEACHER']))).toBe('teacher');
    expect(defaultMode(account([]))).toBe('teacher');
  });

  it('tài khoản quản trị tổ chức mở giao diện Quản trị (RB-43)', () => {
    expect(defaultMode(account(['ADMIN'], ['admin']))).toBe('admin');
  });
});
