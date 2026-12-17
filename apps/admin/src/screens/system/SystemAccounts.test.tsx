import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlatformAccountListItem } from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { system } from '../../messages/system';
import { P } from '../../routes';
import SystemAccounts from './SystemAccounts';

const accountsFn = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
}));

jest.mock('./api', () => ({
  systemApi: {
    accounts: (...a: unknown[]) => accountsFn(...a),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const ha: PlatformAccountListItem = {
  id: '0b000000-0000-4000-8000-000000000001',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  status: 'ACTIVE',
  isPlatformAdmin: false,
  createdAt: '2026-11-01T01:00:00.000Z',
  lastSignInAt: null,
  memberships: [
    {
      orgId: '0a000000-0000-4000-8000-000000000001',
      orgName: 'ĐH Khoa học Tự nhiên',
      role: 'TEACHER',
    },
  ],
};

const page = (data: PlatformAccountListItem[], total = data.length) => ({
  data,
  meta: { page: 1, pageSize: 20, total },
});

const k = (key: Parameters<typeof tr<typeof system.vi>>[1]) => tr(system, key);

beforeEach(() => {
  accountsFn.mockReset();
  accountsFn.mockResolvedValue(page([ha]));
});

describe('SystemAccounts (F70)', () => {
  it('hiện bảng tài khoản: tên dẫn tới chi tiết, trạng thái, tổ chức và vai trò', async () => {
    render(<SystemAccounts />);
    const link = await screen.findByRole('link', { name: 'Nguyễn Thu Hà' });
    expect(link).toHaveAttribute('href', P.systemAccount(ha.id));
    expect(screen.getByText('ha.nt@hcmus.edu.vn')).toBeInTheDocument();
    expect(
      screen.getByText(k('accountStatus.ACTIVE'), { selector: '.badge' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`ĐH Khoa học Tự nhiên (${k('orgRole.TEACHER')})`),
    ).toBeInTheDocument();
    expect(screen.getByText(k('accounts.never'))).toBeInTheDocument();
    expect(accountsFn).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      q: undefined,
      status: undefined,
    });
  });

  it('từ khoá dưới 2 ký tự thì báo tại chỗ, không gọi API', async () => {
    const user = userEvent.setup();
    render(<SystemAccounts />);
    await screen.findByText('Nguyễn Thu Hà');
    await user.type(screen.getByLabelText(k('accounts.search')), 'h');
    await user.click(screen.getByRole('button', { name: k('accounts.apply') }));
    expect(screen.getByText(k('accounts.searchShort'))).toBeInTheDocument();
    expect(accountsFn).toHaveBeenCalledTimes(1);
  });

  it('tìm theo từ khoá và lọc trạng thái thì gọi API từ trang 1', async () => {
    const user = userEvent.setup();
    render(<SystemAccounts />);
    await screen.findByText('Nguyễn Thu Hà');
    await user.type(screen.getByLabelText(k('accounts.search')), ' ha.nt ');
    await user.click(screen.getByRole('button', { name: k('accounts.apply') }));
    await waitFor(() =>
      expect(accountsFn).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 20,
        q: 'ha.nt',
        status: undefined,
      }),
    );
    await user.selectOptions(
      screen.getByLabelText(k('accounts.status')),
      'SUSPENDED',
    );
    await waitFor(() =>
      expect(accountsFn).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 20,
        q: 'ha.nt',
        status: 'SUSPENDED',
      }),
    );
  });

  it('nhiều trang thì bấm Sau để tải trang 2', async () => {
    const user = userEvent.setup();
    accountsFn.mockResolvedValue(page([ha], 45));
    render(<SystemAccounts />);
    await screen.findByText('Nguyễn Thu Hà');
    expect(
      screen.getByText(tr(system, 'accounts.page', { page: 1, pages: 3 })),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: k('accounts.next') }));
    await waitFor(() =>
      expect(accountsFn).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
      ),
    );
  });

  it('không có kết quả thì hiện trạng thái rỗng', async () => {
    accountsFn.mockResolvedValue(page([]));
    render(<SystemAccounts />);
    expect(await screen.findByText(k('accounts.empty'))).toBeInTheDocument();
  });
});
