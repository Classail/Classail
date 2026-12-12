import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { tr } from '@aquora/web-core/i18n';
import { aAuth } from '@aquora/web-core/i18n/messages/a-auth';
import { common } from '@aquora/web-core/i18n/messages/common';
import { Toaster } from '@aquora/ui';
import { P } from '../../routes';
import {
  ForgotPage,
  LoginPage,
  RegisterPage,
  VerifyEmailPage,
} from './AuthPages';

const nav = jest.fn();
let search = new URLSearchParams();
const load = jest.fn();
/** Câu phiên giữ lại khi tài khoản bị khoá (RB-118); rỗng là không có. */
let sessionNotice = '';
const verifyEmailCode = jest.fn();
const resetPasswordForEmail = jest.fn();
const resendVerificationEmail = jest.fn();
const signInWithPassword = jest.fn();
const signUpWithPassword = jest.fn();

jest.mock('@aquora/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => nav,
  useSearchParams: () => [search],
}));

jest.mock('@aquora/web-core/supabase', () => {
  const actual = jest.requireActual('@aquora/web-core/supabase');
  return {
    EMAIL_OTP_LENGTH: actual.EMAIL_OTP_LENGTH,
    authErrorMessage: actual.authErrorMessage,
    cleanEmailCode: actual.cleanEmailCode,
    isSupabaseConfigured: () => true,
    verifyEmailCode: (...a: unknown[]) => verifyEmailCode(...a),
    resetPasswordForEmail: (...a: unknown[]) => resetPasswordForEmail(...a),
    resendVerificationEmail: (...a: unknown[]) => resendVerificationEmail(...a),
    signInWithPassword: (...a: unknown[]) => signInWithPassword(...a),
    signUpWithPassword: (...a: unknown[]) => signUpWithPassword(...a),
    updatePassword: jest.fn(),
  };
});

jest.mock('@aquora/web-core/session', () => {
  const state = () => ({
    load,
    waking: false,
    notice: sessionNotice,
    error: '',
  });
  return {
    useMe: () => null,
    useSession: Object.assign(
      (pick: (s: ReturnType<typeof state>) => unknown) => pick(state()),
      { getState: state },
    ),
  };
});

jest.mock('@aquora/web-core/api', () => ({
  devBypassEnabled: () => false,
  setDevAccountId: jest.fn(),
}));

jest.mock('@aquora/web-core/dev-accounts', () => ({
  DEV_ACCOUNTS: [],
  DEV_LOGIN_PASSWORD: '',
}));

jest.mock('@aquora/ui/turnstile', () => ({
  useCaptcha: () => ({
    ready: true,
    token: '',
    reset: jest.fn(),
    widget: null,
  }),
  captchaPending: () => 'captcha',
}));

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
      {footer}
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
});

describe('LoginPage: tài khoản bị khoá (RB-118)', () => {
  it('phiên vừa bị kết thúc vì khoá thì hiện câu máy chủ trả', () => {
    sessionNotice = 'Tài khoản đã bị khoá. Liên hệ đội vận hành Aquora.';
    render(<LoginPage />);
    expect(screen.getByText(sessionNotice)).toBeInTheDocument();
  });

  it('Supabase báo tài khoản bị cấm thì đổi thành câu tài khoản bị khoá', () => {
    const { authErrorMessage } = jest.requireActual(
      '@aquora/web-core/supabase',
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

  it('người chỉ là Người học thì vào trang học', async () => {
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
      expect(nav).toHaveBeenCalledWith(P.learnerHome, { replace: true }),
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

describe('Tiếp tục với Google, Microsoft: chưa nối Supabase OAuth', () => {
  it.each([
    ['LoginPage', () => <LoginPage />],
    ['RegisterPage', () => <RegisterPage />],
  ])(
    '%s: bấm nút thì báo tính năng đang được phát triển, không điều hướng, không gọi Supabase',
    async (_, page) => {
      render(
        <>
          {page()}
          <Toaster />
        </>,
      );
      // Kho toast dùng chung giữa các test (tự tắt sau 3 giây): đếm thêm so với lúc trước khi bấm.
      const msg = tr(common, 'inDevelopment');
      const before = screen.queryAllByText(msg).length;
      for (const key of ['sso.google', 'sso.microsoft'] as const) {
        await userEvent.click(
          screen.getByRole('button', { name: tr(aAuth, key) }),
        );
      }
      await waitFor(() =>
        expect(screen.getAllByText(msg)).toHaveLength(before + 2),
      );
      expect(nav).not.toHaveBeenCalled();
      expect(signInWithPassword).not.toHaveBeenCalled();
      expect(signUpWithPassword).not.toHaveBeenCalled();
    },
  );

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
