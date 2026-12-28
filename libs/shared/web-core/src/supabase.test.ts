const verifyOtp = jest.fn();
const authSignOut = jest.fn();
const authSignInWithOAuth = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      verifyOtp,
      signOut: authSignOut,
      signInWithOAuth: authSignInWithOAuth,
    },
  }),
}));

type SupabaseModule = typeof import('./supabase');

/** `supabase.ts` đọc biến môi trường lúc nạp: đặt biến trước rồi mới nạp module. */
function loadModule(configured = true): SupabaseModule {
  if (configured) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  } else {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  }
  let mod: SupabaseModule | undefined;
  jest.isolateModules(() => {
    mod = require('./supabase');
  });
  return mod as SupabaseModule;
}

describe('cleanEmailCode', () => {
  const { cleanEmailCode } = loadModule();

  it('giữ chữ số, bỏ khoảng trắng và gạch nối khi dán', () => {
    expect(cleanEmailCode(' 123 456 ')).toBe('123456');
    expect(cleanEmailCode('123-456')).toBe('123456');
  });

  it('cắt theo độ dài mã', () => {
    expect(cleanEmailCode('12345678')).toBe('123456');
  });
});

describe('verifyEmailCode', () => {
  beforeEach(() => verifyOtp.mockReset());

  it('gửi email chuẩn hoá, mã chỉ có số và đúng loại xác minh đăng ký', async () => {
    const { verifyEmailCode } = loadModule();
    verifyOtp.mockResolvedValue({
      data: { session: { access_token: 'x' } },
      error: null,
    });

    const data = await verifyEmailCode(
      '  Minh.Tran@HCMUS.edu.vn ',
      '123 456',
      'email',
    );

    expect(verifyOtp).toHaveBeenCalledWith({
      email: 'minh.tran@hcmus.edu.vn',
      token: '123456',
      type: 'email',
    });
    expect(data.session).toEqual({ access_token: 'x' });
  });

  it('dùng loại recovery cho mã đặt lại mật khẩu', async () => {
    const { verifyEmailCode } = loadModule();
    verifyOtp.mockResolvedValue({ data: { session: null }, error: null });

    await verifyEmailCode('ha.nt@hcmus.edu.vn', '654321', 'recovery');

    expect(verifyOtp).toHaveBeenCalledWith({
      email: 'ha.nt@hcmus.edu.vn',
      token: '654321',
      type: 'recovery',
    });
  });

  it('ném lỗi của Supabase khi mã sai hoặc hết hạn', async () => {
    const { verifyEmailCode } = loadModule();
    const err = Object.assign(new Error('Token has expired or is invalid'), {
      code: 'otp_expired',
    });
    verifyOtp.mockResolvedValue({ data: {}, error: err });

    await expect(
      verifyEmailCode('ha.nt@hcmus.edu.vn', '000000', 'recovery'),
    ).rejects.toBe(err);
  });

  it('báo lỗi khi chưa cấu hình Supabase', async () => {
    const { verifyEmailCode } = loadModule(false);

    await expect(
      verifyEmailCode('ha.nt@hcmus.edu.vn', '123456', 'email'),
    ).rejects.toThrow();
    expect(verifyOtp).not.toHaveBeenCalled();
  });
});

describe('signOut', () => {
  beforeEach(() => authSignOut.mockReset());

  it('mặc định thu hồi mọi phiên', async () => {
    const { signOut } = loadModule();
    await signOut();
    expect(authSignOut).toHaveBeenCalledWith({ scope: 'global' });
  });

  it('scope local chỉ đăng xuất phiên trên thiết bị hiện tại', async () => {
    const { signOut } = loadModule();
    await signOut('local');
    expect(authSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

describe('signInWithOAuth (F65)', () => {
  beforeEach(() => authSignInWithOAuth.mockReset());

  it('chuyển hướng Google về callback và giữ returnTo đã mã hoá', async () => {
    const { signInWithOAuth } = loadModule();
    authSignInWithOAuth.mockResolvedValue({
      data: { provider: 'google', url: 'https://accounts.google.com/' },
      error: null,
    });

    await signInWithOAuth('google', '/practice/quiz-1');

    expect(authSignInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo:
          'http://localhost/auth/callback?returnTo=%2Fpractice%2Fquiz-1',
      },
    });
  });

  it('xin email và họ tên khi bắt đầu đăng nhập Microsoft', async () => {
    const { signInWithOAuth } = loadModule();
    authSignInWithOAuth.mockResolvedValue({ data: {}, error: null });

    await signInWithOAuth('azure');

    expect(authSignInWithOAuth).toHaveBeenCalledWith({
      provider: 'azure',
      options: {
        redirectTo: 'http://localhost/auth/callback',
        scopes: 'email profile User.Read',
      },
    });
  });

  it('nhớ nhà cung cấp của lần đăng nhập này, lấy ra một lần', async () => {
    const { signInWithOAuth, takeOAuthProvider } = loadModule();
    authSignInWithOAuth.mockResolvedValue({ data: {}, error: null });
    await signInWithOAuth('google');
    await signInWithOAuth('azure');
    expect(takeOAuthProvider()).toBe('azure');
    expect(takeOAuthProvider()).toBeNull();
  });

  it('ném lỗi Supabase để giao diện báo và cho phép thử lại', async () => {
    const { signInWithOAuth } = loadModule();
    const error = new Error('provider is not enabled');
    authSignInWithOAuth.mockResolvedValue({ data: null, error });

    await expect(signInWithOAuth('google')).rejects.toBe(error);
  });
});

describe('isOAuthProviderEnabled (SCRUM-388)', () => {
  const realFetch = global.fetch;
  const fetchMock = jest.fn();
  const settings = (external: Record<string, boolean>) => ({
    ok: true,
    json: async () => ({ external }),
  });

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('đọc cấu hình công khai của Supabase Auth theo từng nhà cung cấp', async () => {
    const { isOAuthProviderEnabled } = loadModule();
    fetchMock.mockResolvedValue(settings({ google: true, azure: false }));

    await expect(isOAuthProviderEnabled('google')).resolves.toBe(true);
    await expect(isOAuthProviderEnabled('azure')).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/settings',
      { headers: { apikey: 'sb_publishable_test' } },
    );
  });

  it('cấu hình không nhắc tới nhà cung cấp thì coi là chưa bật', async () => {
    const { isOAuthProviderEnabled } = loadModule();
    fetchMock.mockResolvedValue(settings({}));
    await expect(isOAuthProviderEnabled('google')).resolves.toBe(false);
  });

  it('Supabase trả lỗi hay chưa cấu hình thì ném lỗi, không coi là chưa bật', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    await expect(
      loadModule().isOAuthProviderEnabled('google'),
    ).rejects.toThrow();
    fetchMock.mockClear();
    await expect(
      loadModule(false).isOAuthProviderEnabled('google'),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
