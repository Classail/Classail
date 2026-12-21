import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RATE_LIMITS } from '@classail/contracts';
import type { ActivationView, InvitationView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';
import { P } from '../../routes';
import { ActivatePage } from './Activate';

const apiMock = jest.fn();
const nav = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => nav,
  useParams: () => ({ id: 'tok-1', token: 'tok-1' }),
}));

// Mặc định không có Supabase: bỏ qua bước tự đăng nhập, chỉ kiểm điều hướng. Nhóm test SCRUM-384 bật lại.
const mockSupabaseConfigured = jest.fn(() => false);
const mockSignIn = jest.fn();
jest.mock('@classail/web-core/supabase', () => ({
  isSupabaseConfigured: () => mockSupabaseConfigured(),
  signInWithPassword: (...a: unknown[]) => mockSignIn(...a),
}));

// Turnstile không chạy trong jsdom: giả lập token CAPTCHA đã có (hoặc chưa có) như useCaptcha trả về.
const mockCaptcha = {
  widget: null,
  token: 'captcha-tok' as string | undefined,
  ready: true,
  reset: jest.fn(),
};
jest.mock('@classail/ui/turnstile', () => ({
  useCaptcha: () => mockCaptcha,
}));

jest.mock('@classail/web-core/session', () => ({
  useSession: (pick: (s: { load: () => Promise<void> }) => unknown) =>
    pick({ load: jest.fn() }),
}));

jest.mock('@classail/web-core/api', () => {
  const actual = jest.requireActual('@classail/web-core/api');
  return { ...actual, api: (...a: unknown[]) => apiMock(...a) };
});

const mockToast = jest.fn();
jest.mock('@classail/ui', () => {
  const actual = jest.requireActual('@classail/ui');
  return { ...actual, toast: (...a: unknown[]) => mockToast(...a) };
});

// Khung trang người học đọc phiên; test chỉ cần biểu mẫu và nút ở `footer`.
jest.mock('../../shells', () => ({
  LearnerShell: ({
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
  LogoMark: () => null,
}));

const activation: ActivationView = {
  email: 'sv.moi01@hcmus.edu.vn',
  orgName: 'HCMUS',
  role: 'LEARNER',
  expired: false,
  expiresAt: '2026-12-31T00:00:00.000Z',
};

const invitation = (status: InvitationView['status']): InvitationView => ({
  memberId: 'm1',
  orgId: 'org-1',
  orgName: 'HCMUS',
  role: 'LEARNER',
  status,
  invitedBy: 'Lê Quang Vinh',
  invitedAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-31T00:00:00.000Z',
  expired: false,
});

async function activate(status: InvitationView['status']) {
  apiMock.mockImplementation((path: string, init?: { method?: string }) =>
    init?.method === 'POST'
      ? Promise.resolve(invitation(status))
      : Promise.resolve(activation),
  );
  render(<ActivatePage />);
  const user = userEvent.setup();
  await user.type(
    await screen.findByLabelText(tr(cAdmin, 'activate.displayName')),
    'Sinh viên mới',
  );
  await user.type(
    screen.getByLabelText(tr(cAdmin, 'activate.password')),
    'password123',
  );
  await user.click(
    screen.getByRole('button', { name: tr(cAdmin, 'activate.submit') }),
  );
  await waitFor(() => expect(nav).toHaveBeenCalled());
}

describe('ActivatePage: điều hướng sau kích hoạt theo trạng thái (SCRUM-294)', () => {
  beforeEach(() => {
    apiMock.mockReset();
    nav.mockReset();
  });

  it('lời mời còn PENDING (quản trị viên mời) sang I-01 để chấp nhận hay từ chối (BR-ORG-04, RB-33)', async () => {
    await activate('PENDING');
    expect(nav).toHaveBeenCalledWith(P.invitation('m1'), { replace: true });
  });

  it('dòng đã JOINED (sinh viên nhập qua lớp, RB-56) vào thẳng trang chủ người học', async () => {
    await activate('JOINED');
    expect(nav).toHaveBeenCalledWith(P.learnerHome, { replace: true });
  });
});

describe('ActivatePage: tự đăng nhập sau kích hoạt khi Supabase bật CAPTCHA (SCRUM-384)', () => {
  beforeEach(() => {
    apiMock.mockReset();
    nav.mockReset();
    mockToast.mockReset();
    mockSignIn.mockReset();
    mockSupabaseConfigured.mockReturnValue(true);
    mockCaptcha.token = 'captcha-tok';
    mockCaptcha.ready = true;
  });

  afterAll(() => mockSupabaseConfigured.mockReturnValue(false));

  it('gửi token CAPTCHA khi tự đăng nhập rồi vào thẳng trang chủ người học', async () => {
    mockSignIn.mockResolvedValue({});
    await activate('JOINED');
    expect(mockSignIn).toHaveBeenCalledWith(
      activation.email,
      'password123',
      'captcha-tok',
    );
    expect(nav).toHaveBeenCalledWith(P.learnerHome, { replace: true });
  });

  it('Supabase từ chối tự đăng nhập: báo đã kích hoạt và sang trang đăng nhập, đăng nhập xong về đúng trang', async () => {
    mockSignIn.mockRejectedValue(new Error('captcha protection'));
    await activate('PENDING');
    expect(mockToast).toHaveBeenCalledWith(
      tr(cAdmin, 'activate.activatedSignIn'),
    );
    expect(nav).toHaveBeenCalledWith(P.login(P.invitation('m1')), {
      replace: true,
    });
  });

  it('chưa có token CAPTCHA: vẫn kích hoạt, không gọi đăng nhập thiếu token mà sang trang đăng nhập', async () => {
    mockCaptcha.token = undefined;
    mockCaptcha.ready = false;
    await activate('JOINED');
    expect(apiMock).toHaveBeenCalledWith(
      '/activations/tok-1',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith(P.login(P.learnerHome), {
      replace: true,
    });
  });
});

describe('ActivatePage: thông báo giới hạn gửi lại email (SCRUM-366)', () => {
  beforeEach(() => {
    apiMock.mockReset();
    apiMock.mockImplementation((path: string) => {
      if (path === '/activations/tok-1') {
        return Promise.resolve({ ...activation, expired: true });
      }
      return Promise.reject(
        new ApiError(429, 'RATE_LIMITED', 'Rate limited', [], 75),
      );
    });
  });

  it('nói giới hạn thuộc về mạng và lấy thời gian chờ từ Retry-After', async () => {
    render(<ActivatePage />);
    await userEvent.setup().click(
      await screen.findByRole('button', {
        name: tr(cAdmin, 'activate.resend'),
      }),
    );

    expect(
      await screen.findByText(
        new RegExp(
          `mạng hiện tại.*${RATE_LIMITS.resendEmail.limit} lần trong 1 giờ.*1 phút 15 giây`,
        ),
      ),
    ).toBeInTheDocument();
  });
});
