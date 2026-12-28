import type { ReactNode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { tr } from '@classail/web-core/i18n';
import { aAuth } from '@classail/web-core/i18n/messages/a-auth';
import { common } from '@classail/web-core/i18n/messages/common';
import { P } from '../../routes';
import {
  ForgotPage,
  LoginPage,
  OAuthCallbackPage,
  RegisterPage,
  VerifyEmailPage,
} from './AuthPages';

const nav = jest.fn();
let search = new URLSearchParams();
const load = jest.fn();
/** Câu phiên giữ lại khi tài khoản bị khoá (RB-118); rỗng là không có. */
let sessionNotice = '';
let sessionErrorCode: string | null = null;
const verifyEmailCode = jest.fn();
const resetPasswordForEmail = jest.fn();
const resendVerificationEmail = jest.fn();
const signInWithPassword = jest.fn();
const signInWithOAuth = jest.fn();
const takeOAuthProvider = jest.fn();
const syncMicrosoftPhoto = jest.fn();
const isOAuthProviderEnabled = jest.fn();
const toast = jest.fn();
const signUpWithPassword = jest.fn();
const getSession = jest.fn();
const signOut = jest.fn();

jest.mock('../../lib/features', () => ({ FEATURES: { organizations: false } }));
const mockFeatures = jest.requireMock<{
  FEATURES: { organizations: boolean };
}>('../../lib/features').FEATURES;

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => nav,
  useSearchParams: () => [search],
}));

jest.mock('@classail/web-core/supabase', () => {
  const actual = jest.requireActual('@classail/web-core/supabase');
  return {
    EMAIL_OTP_LENGTH: actual.EMAIL_OTP_LENGTH,
    authErrorMessage: actual.authErrorMessage,
    cleanEmailCode: actual.cleanEmailCode,
    isSupabaseConfigured: () => true,
    verifyEmailCode: (...a: unknown[]) => verifyEmailCode(...a),
    resetPasswordForEmail: (...a: unknown[]) => resetPasswordForEmail(...a),
    resendVerificationEmail: (...a: unknown[]) => resendVerificationEmail(...a),
    signInWithOAuth: (...a: unknown[]) => signInWithOAuth(...a),
    takeOAuthProvider: () => takeOAuthProvider(),
    isOAuthProviderEnabled: (...a: unknown[]) => isOAuthProviderEnabled(...a),
    getSupabase: () => ({ auth: { getSession } }),
    signOut: (...a: unknown[]) => signOut(...a),
    signInWithPassword: (...a: unknown[]) => signInWithPassword(...a),
    signUpWithPassword: (...a: unknown[]) => signUpWithPassword(...a),
    updatePassword: jest.fn(),
  };
});

jest.mock('@classail/web-core/microsoft-photo', () => ({
  syncMicrosoftPhoto: (...a: unknown[]) => syncMicrosoftPhoto(...a),
}));

jest.mock('@classail/ui', () => ({
  ...jest.requireActual('@classail/ui'),
  toast: (...a: unknown[]) => toast(...a),
}));

jest.mock('@classail/web-core/session', () => {
  const state = () => ({
    load,
    waking: false,
    notice: sessionNotice,
    error: '',
    errorCode: sessionErrorCode,
    signOut,
  });
  return {
    useMe: () => null,
    isAdminAccount: (me: { modes?: string[] } | null) =>
      !!me && me.modes?.length === 1 && me.modes[0] === 'admin',
    useSession: Object.assign(
      (pick: (s: ReturnType<typeof state>) => unknown) => pick(state()),
      { getState: state },
    ),
  };
});

jest.mock('@classail/web-core/api', () => ({
  devBypassEnabled: () => false,
  setDevAccountId: jest.fn(),
}));

jest.mock('@classail/web-core/dev-accounts', () => ({
  DEV_ACCOUNTS: [],
  DEV_LOGIN_PASSWORD: '',
}));

jest.mock('@classail/ui/turnstile', () => ({
  useCaptcha: () => ({
    ready: true,
    token: '',
    reset: jest.fn(),
    widget: null,
  }),
  captchaPending: () => 'captcha',
}));

let mobile = false;
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => mobile }));

// Khung trang đo màn hình và dựng bố cục (Frame.test.tsx kiểm riêng); test chỉ cần nội dung bên trong.
jest.mock('./Frame', () => ({
  keepAuthFrame: jest.fn(),
  Frame: ({
    children,
    footer,
  }: {
    children: ReactNode;
    footer?: ReactNode;
  }) => (
    <main>
      {children}
      {footer && <footer>{footer}</footer>}
    </main>
  ),
}));

/** Lỗi Supabase trả về khi mã sai hoặc hết hạn (cùng một mã lỗi cho cả hai). */
const otpExpired = () =>
  Object.assign(new Error('Token has expired or is invalid'), {
    code: 'otp_expired',
  });

const codeInput = () => screen.getByLabelText(tr(aAuth, 'code.label'));

beforeEach(() => {
  jest.clearAllMocks();
  search = new URLSearchParams();
  sessionNotice = '';
  sessionErrorCode = null;
  mobile = false;
});

describe('RegisterPage: gợi ý đăng ký tổ chức (A-01)', () => {
  beforeEach(() => {
    mockFeatures.organizations = true;
  });
  afterEach(() => {
    mockFeatures.organizations = false;
  });

  it.each([false, true])(
    'cờ tổ chức tắt thì không có gợi ý (mobile: %s)',
    (m) => {
      mockFeatures.organizations = false;
      mobile = m;
      render(<RegisterPage />);
      expect(document.body.textContent).not.toMatch(/tổ chức/i);
    },
  );

  const orgLink = () =>
    screen.getByRole('link', { name: tr(aAuth, 'register.orgLink') });
  const submit = () =>
    screen.getByRole('button', { name: tr(aAuth, 'register.submit') });

  it('desktop: ở cuối form, cạnh liên kết Đăng nhập', () => {
    render(<RegisterPage />);
    expect(orgLink()).toHaveAttribute('href', P.orgCreate);
    expect(orgLink().closest('form')).toBeNull();
    expect(orgLink().closest('footer')).not.toBeNull();
  });

  it('mobile: ngay dưới nút Tạo tài khoản trong form, thanh đáy chỉ còn Đăng nhập', () => {
    mobile = true;
    render(<RegisterPage />);
    expect(screen.getAllByText(tr(aAuth, 'register.orgLink'))).toHaveLength(1);
    expect(orgLink()).toHaveAttribute('href', P.orgCreate);
    expect(orgLink().closest('form')).not.toBeNull();
    expect(
      submit().compareDocumentPosition(orgLink()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const bar = screen.getByRole('link', {
      name: tr(aAuth, 'register.signIn'),
    });
    expect(bar.closest('footer')).not.toContainElement(orgLink());
  });
});

describe('LoginPage: tài khoản bị khoá (RB-118)', () => {
  it('phiên vừa bị kết thúc vì khoá thì hiện câu máy chủ trả', () => {
    sessionNotice = 'Tài khoản đã bị khoá. Liên hệ đội vận hành Classail.';
    render(<LoginPage />);
    expect(screen.getByText(sessionNotice)).toBeInTheDocument();
  });

  it('Supabase báo tài khoản bị cấm thì đổi thành câu tài khoản bị khoá', () => {
    const { authErrorMessage } = jest.requireActual(
      '@classail/web-core/supabase',
    );
    expect(authErrorMessage(new Error('User is banned'), 'x')).toBe(
      tr(aAuth, 'error.accountSuspended'),
    );
  });
});

describe('VerifyEmailPage: nhập mã xác minh đăng ký', () => {
  beforeEach(() => {
    search = new URLSearchParams({ email: 'minh.tran@hcmus.edu.vn' });
  });

  it('đúng mã thì xác minh, tải hồ sơ và vào trang vào', async () => {
    const user = userEvent.setup();
    verifyEmailCode.mockResolvedValue({});
    load.mockResolvedValue({ memberships: [] });
    render(<VerifyEmailPage />);

    await user.type(codeInput(), '123 456');
    expect(codeInput()).toHaveValue('123456');
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'verify.verify') }),
    );

    await waitFor(() =>
      expect(nav).toHaveBeenCalledWith(P.enter, { replace: true }),
    );
    expect(verifyEmailCode).toHaveBeenCalledWith(
      'minh.tran@hcmus.edu.vn',
      '123456',
      'email',
    );
    expect(load).toHaveBeenCalled();
  });

  it('người chỉ là Người học cũng vào Trang chủ', async () => {
    const user = userEvent.setup();
    verifyEmailCode.mockResolvedValue({});
    load.mockResolvedValue({
      memberships: [{ role: 'LEARNER' }],
    });
    render(<VerifyEmailPage />);

    await user.type(codeInput(), '123456');
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'verify.verify') }),
    );

    await waitFor(() =>
      expect(nav).toHaveBeenCalledWith(P.enter, { replace: true }),
    );
  });

  it('mã thiếu chữ số thì báo, không gọi Supabase', async () => {
    const user = userEvent.setup();
    render(<VerifyEmailPage />);

    await user.type(codeInput(), '1234');
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'verify.verify') }),
    );

    expect(
      await screen.findByText(tr(aAuth, 'code.incomplete', { n: 6 })),
    ).toBeInTheDocument();
    expect(verifyEmailCode).not.toHaveBeenCalled();
  });

  it('mã sai hoặc hết hạn thì báo và gợi ý gửi lại, không chuyển trang', async () => {
    const user = userEvent.setup();
    verifyEmailCode.mockRejectedValue(otpExpired());
    render(<VerifyEmailPage />);

    await user.type(codeInput(), '000000');
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'verify.verify') }),
    );

    expect(
      await screen.findByText(tr(aAuth, 'code.invalid')),
    ).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();
    expect(nav).not.toHaveBeenCalled();
  });

  it('vẫn giữ lối cho người đã bấm liên kết trong email', async () => {
    const user = userEvent.setup();
    render(<VerifyEmailPage />);

    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'verify.done') }),
    );

    expect(nav).toHaveBeenCalledWith(P.login(), { replace: true });
  });
});

describe('ForgotPage: nhập mã đặt lại mật khẩu', () => {
  /** Bước 1: gửi email đặt lại cho ha.nt@hcmus.edu.vn, chờ sang bước nhập mã. */
  async function requestCode(user: ReturnType<typeof userEvent.setup>) {
    resetPasswordForEmail.mockResolvedValue({});
    render(<ForgotPage />);
    await user.type(
      screen.getByLabelText(tr(aAuth, 'field.email')),
      ' Ha.NT@hcmus.edu.vn',
    );
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'forgot.submit') }),
    );
    await screen.findByLabelText(tr(aAuth, 'code.label'));
    expect(resetPasswordForEmail).toHaveBeenCalledWith(
      'ha.nt@hcmus.edu.vn',
      '',
    );
  }

  it('gửi email, nhập đúng mã thì sang trang đặt mật khẩu mới', async () => {
    const user = userEvent.setup();
    verifyEmailCode.mockResolvedValue({});
    await requestCode(user);

    await user.type(codeInput(), '654321');
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'forgot.verify') }),
    );

    await waitFor(() =>
      expect(nav).toHaveBeenCalledWith(P.reset, { replace: true }),
    );
    expect(verifyEmailCode).toHaveBeenCalledWith(
      'ha.nt@hcmus.edu.vn',
      '654321',
      'recovery',
    );
  });

  it('mã sai hoặc hết hạn thì báo, ở lại bước nhập mã', async () => {
    const user = userEvent.setup();
    verifyEmailCode.mockRejectedValue(otpExpired());
    await requestCode(user);

    await user.type(codeInput(), '000000');
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'forgot.verify') }),
    );

    expect(
      await screen.findByText(tr(aAuth, 'code.invalid')),
    ).toBeInTheDocument();
    expect(nav).not.toHaveBeenCalled();
    expect(codeInput()).toBeInTheDocument();
  });

  it('đổi email thì quay lại bước nhập email', async () => {
    const user = userEvent.setup();
    await requestCode(user);

    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'forgot.changeEmail') }),
    );

    expect(
      screen.getByRole('button', { name: tr(aAuth, 'forgot.submit') }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(tr(aAuth, 'code.label'))).toBeNull();
  });

  it('gửi email thất bại thì ở lại bước nhập email', async () => {
    const user = userEvent.setup();
    resetPasswordForEmail.mockRejectedValue(new Error('rate limit exceeded'));
    render(<ForgotPage />);

    await user.type(
      screen.getByLabelText(tr(aAuth, 'field.email')),
      'ha.nt@hcmus.edu.vn',
    );
    await user.click(
      screen.getByRole('button', { name: tr(aAuth, 'forgot.submit') }),
    );

    await waitFor(() => expect(resetPasswordForEmail).toHaveBeenCalled());
    expect(screen.queryByLabelText(tr(aAuth, 'code.label'))).toBeNull();
  });
});

describe('Tiếp tục với Google, Microsoft (F65)', () => {
  beforeEach(() => {
    toast.mockReset();
    signInWithOAuth.mockReset();
    isOAuthProviderEnabled.mockReset().mockResolvedValue(true);
  });

  it.each([
    ['google', 'sso.google'],
    ['azure', 'sso.microsoft'],
  ] as const)(
    '%s chưa bật trên Supabase: ở lại trang, báo đang phát triển (SCRUM-388)',
    async (provider, label) => {
      isOAuthProviderEnabled.mockResolvedValue(false);
      render(<LoginPage />);
      await userEvent.click(
        screen.getByRole('button', { name: tr(aAuth, label) }),
      );
      await waitFor(() =>
        expect(toast).toHaveBeenCalledWith(tr(common, 'inDevelopment'), 'info'),
      );
      expect(isOAuthProviderEnabled).toHaveBeenCalledWith(provider);
      expect(signInWithOAuth).not.toHaveBeenCalled();
      expect(
        screen.getByRole('button', { name: tr(aAuth, label) }),
      ).toBeEnabled();
    },
  );

  it.each([true, false])(
    'rời trang trong lúc hỏi Supabase thì không chuyển trang, không báo gì (đã bật = %s)',
    async (enabled) => {
      let answer: (value: boolean) => void = () => undefined;
      isOAuthProviderEnabled.mockReturnValue(
        new Promise<boolean>((resolve) => (answer = resolve)),
      );
      const { unmount } = render(<LoginPage />);
      await userEvent.click(
        screen.getByRole('button', { name: tr(aAuth, 'sso.google') }),
      );
      unmount();
      await act(async () => answer(enabled));
      expect(signInWithOAuth).not.toHaveBeenCalled();
      expect(toast).not.toHaveBeenCalled();
    },
  );

  it('không hỏi được Supabase: báo lỗi, không chuyển trang, cho thử lại', async () => {
    isOAuthProviderEnabled.mockRejectedValue(new Error('settings 503'));
    render(<LoginPage />);
    await userEvent.click(
      screen.getByRole('button', { name: tr(aAuth, 'sso.google') }),
    );
    expect(
      await screen.findByText(tr(aAuth, 'sso.failed')),
    ).toBeInTheDocument();
    expect(signInWithOAuth).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: tr(aAuth, 'sso.google') }),
    ).toBeEnabled();
  });

  it.each([
    ['LoginPage', () => <LoginPage />],
    ['RegisterPage', () => <RegisterPage />],
  ])(
    '%s: gọi Supabase OAuth và khoá cả hai nút trong lúc chuyển hướng',
    async (_, page) => {
      signInWithOAuth.mockReturnValue(new Promise(() => undefined));
      render(page());
      await userEvent.click(
        screen.getByRole('button', { name: tr(aAuth, 'sso.google') }),
      );
      await waitFor(() =>
        expect(signInWithOAuth).toHaveBeenCalledWith('google', undefined),
      );
      expect(
        screen.getByRole('button', { name: tr(aAuth, 'sso.googleRedirect') }),
      ).toBeDisabled();
      expect(
        screen.getByRole('button', { name: tr(aAuth, 'sso.microsoft') }),
      ).toBeDisabled();
      expect(nav).not.toHaveBeenCalled();
      expect(signInWithPassword).not.toHaveBeenCalled();
      expect(signUpWithPassword).not.toHaveBeenCalled();
    },
  );

  it('hiện lỗi provider và cho phép thử lại', async () => {
    signInWithOAuth.mockRejectedValueOnce(new Error('provider is not enabled'));
    render(<LoginPage />);
    await userEvent.click(
      screen.getByRole('button', { name: tr(aAuth, 'sso.google') }),
    );
    expect(
      await screen.findByText(tr(aAuth, 'sso.failed')),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: tr(aAuth, 'sso.google') }),
    ).toBeEnabled();
  });

  it('vạch "hoặc dùng email" nằm giữa hai nút và ô Email', () => {
    render(<LoginPage />);
    const microsoft = screen.getByRole('button', {
      name: tr(aAuth, 'sso.microsoft'),
    });
    const or = screen.getByText(tr(aAuth, 'sso.or'));
    const email = screen.getByLabelText(tr(aAuth, 'field.email'));
    expect(
      microsoft.compareDocumentPosition(or) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      or.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe('OAuthCallbackPage (F65)', () => {
  it('tải hồ sơ từ phiên Supabase rồi quay về trang mặc định', async () => {
    getSession.mockResolvedValue({
      data: { session: { access_token: 'oauth-token' } },
      error: null,
    });
    load.mockResolvedValue({ memberships: [], modes: ['teacher'] });
    render(<OAuthCallbackPage />);

    await waitFor(() =>
      expect(nav).toHaveBeenCalledWith('/', { replace: true }),
    );
  });

  it('chỉ lấy ảnh bằng token của lần đăng nhập Microsoft, không đưa token Google sang Microsoft', async () => {
    getSession.mockResolvedValue({
      data: { session: { access_token: 'a', provider_token: 'token-ncc' } },
      error: null,
    });
    load.mockResolvedValue({ memberships: [], modes: ['teacher'] });
    takeOAuthProvider.mockReturnValueOnce('google');
    const first = render(<OAuthCallbackPage />);
    await waitFor(() => expect(nav).toHaveBeenCalledTimes(1));
    expect(syncMicrosoftPhoto).not.toHaveBeenCalled();
    first.unmount();

    takeOAuthProvider.mockReturnValueOnce('azure');
    render(<OAuthCallbackPage />);
    await waitFor(() => expect(nav).toHaveBeenCalledTimes(2));
    expect(syncMicrosoftPhoto).toHaveBeenCalledWith('token-ncc');
  });

  it('đăng xuất cục bộ và chặn callback cho tài khoản quản trị', async () => {
    getSession.mockResolvedValue({
      data: { session: { access_token: 'oauth-token' } },
      error: null,
    });
    load.mockResolvedValue(null);
    sessionErrorCode = 'REGULAR_ACCOUNT_ONLY';
    signOut.mockResolvedValue(undefined);
    render(<OAuthCallbackPage />);

    expect(
      await screen.findByText(tr(aAuth, 'callback.adminOnly')),
    ).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledWith('local');
    expect(nav).not.toHaveBeenCalled();
  });
});
