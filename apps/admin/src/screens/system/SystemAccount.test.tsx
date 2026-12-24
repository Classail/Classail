import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  PlatformAccountDetail,
  PlatformAccountPersonal,
} from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { system } from '../../messages/system';
import SystemAccount from './SystemAccount';

const accountFn = jest.fn();
const suspendFn = jest.fn();
const unsuspendFn = jest.fn();
const assignFn = jest.fn();
const lockClassesFn = jest.fn();
const unlockClassesFn = jest.fn();
const plansFn = jest.fn();

const HA_ID = '0b000000-0000-4000-8000-000000000001';

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ accountId: '0b000000-0000-4000-8000-000000000001' }),
}));

jest.mock('./api', () => ({
  systemApi: {
    account: (...a: unknown[]) => accountFn(...a),
    suspendAccount: (...a: unknown[]) => suspendFn(...a),
    unsuspendAccount: (...a: unknown[]) => unsuspendFn(...a),
    assignPersonalPlan: (...a: unknown[]) => assignFn(...a),
    suspendAccountClasses: (...a: unknown[]) => lockClassesFn(...a),
    unsuspendAccountClasses: (...a: unknown[]) => unlockClassesFn(...a),
    plans: (...a: unknown[]) => plansFn(...a),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({
    children,
    actions,
  }: {
    children: ReactNode;
    actions?: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

const at = '2026-12-06T08:30:00.000Z';

const FREE: PlatformAccountPersonal = {
  plan: {
    code: 'personal-free',
    name: 'Miễn phí',
    state: 'NONE',
    assignedPlanName: null,
    expiresAt: null,
    graceEndsAt: null,
    features: [],
    readOnlyFeatures: [],
    limits: {
      maxClasses: 3,
      maxLearners: 50,
      maxConcurrentLive: 1,
      aiCallsPerMonth: 0,
      maxLms: 0,
    },
    used: { classes: 2, learners: 31, concurrentLive: 0, aiCallsThisMonth: 0 },
  },
  subscriptions: [],
  space: { suspendedAt: null, suspendReason: null },
};

function detail(
  over: Partial<PlatformAccountDetail> = {},
): PlatformAccountDetail {
  return {
    id: HA_ID,
    email: 'ha.nt@hcmus.edu.vn',
    name: 'Nguyễn Thu Hà',
    status: 'ACTIVE',
    isPlatformAdmin: false,
    createdAt: '2026-11-01T01:00:00.000Z',
    lastSignInAt: at,
    memberships: [
      {
        orgId: '0a000000-0000-4000-8000-000000000001',
        orgName: 'ĐH Khoa học Tự nhiên',
        role: 'TEACHER',
      },
    ],
    suspendedAt: null,
    suspendReason: null,
    publicQuizCount: 4,
    reportCount: 7,
    personal: FREE,
    auditLogs: [
      {
        id: 'log-1',
        actorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        action: 'account.unsuspend',
        targetId: HA_ID,
        orgId: null,
        at,
      },
    ],
    ...over,
  };
}

const k = (key: Parameters<typeof tr<typeof system.vi>>[1]) => tr(system, key);
const btn = (key: Parameters<typeof tr<typeof system.vi>>[1]) =>
  screen.queryByRole('button', { name: k(key) });

beforeEach(() => {
  accountFn.mockReset();
  suspendFn.mockReset();
  unsuspendFn.mockReset();
  for (const fn of [assignFn, lockClassesFn, unlockClassesFn, plansFn])
    fn.mockReset();
  accountFn.mockResolvedValue(detail());
});

describe('SystemAccount (F70)', () => {
  it('hiện tổ chức và vai trò (chỉ xem), số quiz công khai, số báo cáo, nhật ký', async () => {
    render(<SystemAccount />);
    expect(await screen.findByText('ĐH Khoa học Tự nhiên')).toBeInTheDocument();
    expect(accountFn).toHaveBeenCalledWith(HA_ID);
    expect(screen.getByText(k('orgRole.TEACHER'))).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getAllByTestId('account-history-row')).toHaveLength(1);
    expect(screen.getByText('account.unsuspend')).toBeInTheDocument();
    // Không có nút đổi vai trò: chỉ khoá.
    expect(btn('account.suspend')).toBeInTheDocument();
    expect(btn('account.unsuspend')).not.toBeInTheDocument();
  });

  it('khoá cần lý do; gửi lý do thì gọi API và hiện trạng thái bị khoá', async () => {
    const user = userEvent.setup();
    suspendFn.mockResolvedValue(
      detail({
        status: 'SUSPENDED',
        suspendedAt: at,
        suspendReason: 'Phát tán quiz lừa đảo',
      }),
    );
    render(<SystemAccount />);
    await user.click(
      await screen.findByRole('button', { name: k('account.suspend') }),
    );
    const dialog = await screen.findByRole('dialog');
    const confirm = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent === k('account.suspend'),
    ) as HTMLButtonElement;

    await user.click(confirm);
    expect(screen.getByText(k('account.reasonRequired'))).toBeInTheDocument();
    expect(suspendFn).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText(k('account.reason')),
      '  Phát tán quiz lừa đảo  ',
    );
    await user.click(confirm);
    await waitFor(() =>
      expect(suspendFn).toHaveBeenCalledWith(HA_ID, 'Phát tán quiz lừa đảo'),
    );
    expect(
      await screen.findByText(
        tr(system, 'account.suspendedText', {
          reason: 'Phát tán quiz lừa đảo',
        }),
      ),
    ).toBeInTheDocument();
    expect(btn('account.unsuspend')).toBeInTheDocument();
  });

  it('tài khoản đang khoá thì có nút Mở khoá', async () => {
    const user = userEvent.setup();
    accountFn.mockResolvedValue(
      detail({ status: 'SUSPENDED', suspendedAt: at, suspendReason: 'Spam' }),
    );
    unsuspendFn.mockResolvedValue(detail());
    render(<SystemAccount />);
    await user.click(
      await screen.findByRole('button', { name: k('account.unsuspend') }),
    );
    await waitFor(() => expect(unsuspendFn).toHaveBeenCalledWith(HA_ID));
    expect(
      await screen.findByRole('button', { name: k('account.suspend') }),
    ).toBeInTheDocument();
  });

  it('ẩn nút khoá với quản trị nền tảng', async () => {
    accountFn.mockResolvedValue(detail({ isPlatformAdmin: true }));
    render(<SystemAccount />);
    expect(await screen.findByText(k('account.adminNote'))).toBeInTheDocument();
    expect(btn('account.suspend')).not.toBeInTheDocument();
  });

  it('tài khoản đã xoá thì không khoá, không mở khoá', async () => {
    accountFn.mockResolvedValue(detail({ status: 'DELETED' }));
    render(<SystemAccount />);
    expect(
      await screen.findByText(k('account.deletedTitle')),
    ).toBeInTheDocument();
    expect(btn('account.suspend')).not.toBeInTheDocument();
    expect(btn('account.unsuspend')).not.toBeInTheDocument();
  });

  it('hiện gói cá nhân và mức đã dùng; gán gói chỉ chọn được gói cá nhân đang bán (RB-125, DR-36)', async () => {
    const user = userEvent.setup();
    const base = { active: true, kind: 'PERSONAL' };
    plansFn.mockResolvedValue([
      { ...base, id: 'pro', name: 'Cá nhân Pro' },
      { ...base, id: 'old', name: 'Pro cũ', active: false },
      { ...base, id: 'std', name: 'Tiêu chuẩn', kind: 'ORGANIZATION' },
    ]);
    assignFn.mockResolvedValue({});
    render(<SystemAccount />);
    const plan = await screen.findByRole('region', { name: 'Gói cá nhân' });
    expect(within(plan).getByText('Gói Miễn phí')).toBeInTheDocument();
    expect(within(plan).getByText('31/50')).toBeInTheDocument();
    // Hạn mức 0 và chưa dùng: nói gói không có, không hiện thanh đầy như đã hết.
    expect(within(plan).getByText('Không có')).toBeInTheDocument();
    expect(
      within(plan).getByRole('progressbar', { name: 'Lượt AI tháng này' }),
    ).toHaveAttribute('aria-valuenow', '0');
    expect(within(plan).getByText(k('account.planNone'))).toBeInTheDocument();
    await user.click(within(plan).getByRole('button', { name: 'Gán gói' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Cá nhân Pro' });
    expect(
      within(dialog)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Chọn gói', 'Cá nhân Pro']);
    await user.selectOptions(within(dialog).getByLabelText('Gói'), 'pro');
    await user.click(within(dialog).getByLabelText('Không hết hạn'));
    await user.type(within(dialog).getByLabelText('Ghi chú'), 'CSC-2026-02');
    await user.click(within(dialog).getByRole('button', { name: 'Gán gói' }));
    await waitFor(() =>
      expect(assignFn).toHaveBeenCalledWith(
        HA_ID,
        expect.objectContaining({
          planId: 'pro',
          expiresAt: null,
          note: 'CSC-2026-02',
        }),
      ),
    );
    await waitFor(() => expect(accountFn).toHaveBeenCalledTimes(2));
  });

  it('gói đã hết ân hạn: nói rõ đã về gói mặc định', async () => {
    accountFn.mockResolvedValue(
      detail({
        personal: {
          ...FREE,
          plan: {
            ...FREE.plan,
            state: 'READ_ONLY',
            assignedPlanName: 'Cá nhân Pro',
            expiresAt: '2026-11-20T05:00:00.000Z',
          },
        },
      }),
    );
    render(<SystemAccount />);
    expect(await screen.findByText('Đã hết hạn')).toBeInTheDocument();
    expect(
      screen.getByText(/Gói Cá nhân Pro hết hạn ngày/),
    ).toBeInTheDocument();
  });

  it('khoá các lớp cần lý do, không khoá tài khoản; đang khoá thì có nút mở (RB-124)', async () => {
    const user = userEvent.setup();
    lockClassesFn.mockResolvedValue(
      detail({
        personal: {
          ...FREE,
          space: { suspendedAt: at, suspendReason: 'Thu tiền người học' },
        },
      }),
    );
    unlockClassesFn.mockResolvedValue(detail());
    render(<SystemAccount />);
    await user.click(
      await screen.findByRole('button', { name: 'Khoá các lớp' }),
    );
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', {
      name: 'Khoá các lớp',
    });
    await user.click(confirm);
    expect(lockClassesFn).not.toHaveBeenCalled();
    await user.type(
      within(dialog).getByLabelText(k('account.reason')),
      'Thu tiền người học',
    );
    await user.click(confirm);
    await waitFor(() =>
      expect(lockClassesFn).toHaveBeenCalledWith(HA_ID, 'Thu tiền người học'),
    );
    expect(suspendFn).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/Các lớp của tài khoản bị khoá từ/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mở khoá các lớp' }));
    await waitFor(() => expect(unlockClassesFn).toHaveBeenCalledWith(HA_ID));
  });

  it('tài khoản quản trị tổ chức không có phần gói; chưa tạo lớp thì không có nút khoá lớp', async () => {
    accountFn.mockResolvedValue(detail({ personal: null }));
    const { unmount } = render(<SystemAccount />);
    await screen.findByText(k('account.memberships'));
    expect(screen.queryByRole('region', { name: 'Gói cá nhân' })).toBeNull();
    unmount();
    accountFn.mockResolvedValue(detail({ personal: { ...FREE, space: null } }));
    render(<SystemAccount />);
    await screen.findByRole('region', { name: 'Gói cá nhân' });
    expect(screen.queryByRole('button', { name: 'Khoá các lớp' })).toBeNull();
  });
});
