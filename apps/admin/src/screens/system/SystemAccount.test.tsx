import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlatformAccountDetail } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { system } from '../../messages/system';
import SystemAccount from './SystemAccount';

const accountFn = jest.fn();
const suspendFn = jest.fn();
const unsuspendFn = jest.fn();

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
});
