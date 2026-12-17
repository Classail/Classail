import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlatformOrgListItem } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import SystemOrgs from './SystemOrgs';

const orgsFn = jest.fn();
const plansFn = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    children,
    ...rest
  }: {
    to: string;
    children: ReactNode;
    'aria-label'?: string;
  }) => (
    <a href={to} aria-label={rest['aria-label']}>
      {children}
    </a>
  ),
  useNavigate: () => jest.fn(),
}));

jest.mock('./api', () => ({
  systemApi: {
    orgs: (...a: unknown[]) => orgsFn(...a),
    plans: (...a: unknown[]) => plansFn(...a),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));

const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PLAN_ID = 'a0000000-0000-4000-8000-000000000002';

const org = (over: Partial<PlatformOrgListItem> = {}): PlatformOrgListItem => ({
  id: ORG_ID,
  name: 'Khoa CNTT HCMUS',
  domain: 'hcmus.edu.vn',
  planName: 'Tiêu chuẩn',
  planState: 'EXPIRING',
  planExpiresAt: '2026-12-10T00:00:00.000Z',
  memberCount: 42,
  maxMembers: 200,
  adminNames: ['Nguyễn Thị Hà'],
  status: 'SUSPENDED',
  createdAt: '2026-11-01T00:00:00.000Z',
  ...over,
});

beforeEach(() => {
  orgsFn.mockReset();
  plansFn.mockReset();
  orgsFn.mockResolvedValue({
    data: [org()],
    meta: { page: 1, pageSize: 20, total: 1 },
  });
  plansFn.mockResolvedValue([
    {
      id: PLAN_ID,
      code: 'standard',
      name: 'Tiêu chuẩn',
      description: null,
      limits: {
        maxMembers: 200,
        maxClasses: 50,
        maxConcurrentLive: 5,
        aiCallsPerMonth: 2000,
      },
      priceNote: null,
      active: true,
      orgCount: 1,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    },
  ]);
});

describe('SystemOrgs (F68)', () => {
  it('bảng có tên dẫn sang chi tiết, gói, trạng thái gói, số thành viên, quản trị viên, trạng thái khoá', async () => {
    render(<SystemOrgs />);
    const link = await screen.findByRole('link', {
      name: 'Xem tổ chức Khoa CNTT HCMUS',
    });
    expect(link).toHaveAttribute('href', `/system/organizations/${ORG_ID}`);
    const row = link.closest('tr') as HTMLElement;
    expect(within(row).getByText('hcmus.edu.vn')).toBeInTheDocument();
    expect(within(row).getByText('Sắp hết hạn')).toBeInTheDocument();
    expect(within(row).getByText('42/200')).toBeInTheDocument();
    expect(within(row).getByText('Nguyễn Thị Hà')).toBeInTheDocument();
    expect(within(row).getByText('Đang khoá')).toBeInTheDocument();
    expect(screen.getByText('1 tổ chức')).toBeInTheDocument();
    expect(orgsFn).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      q: undefined,
      planId: undefined,
      status: undefined,
      planState: undefined,
    });
  });

  it('tìm và lọc theo gói, trạng thái khoá, trạng thái gói gửi đúng tham số, về trang 1', async () => {
    const user = userEvent.setup();
    render(<SystemOrgs />);
    await screen.findByText('Khoa CNTT HCMUS');
    await screen.findByRole('option', { name: 'Tiêu chuẩn' });

    await user.type(screen.getByLabelText('Tìm tổ chức'), '  hcmus ');
    await user.selectOptions(screen.getByLabelText('Gói'), PLAN_ID);
    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'SUSPENDED');
    await user.selectOptions(screen.getByLabelText('Trạng thái gói'), 'GRACE');
    await user.click(screen.getByRole('button', { name: 'Lọc' }));

    expect(orgsFn).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 20,
      q: 'hcmus',
      planId: PLAN_ID,
      status: 'SUSPENDED',
      planState: 'GRACE',
    });
  });

  it('phân trang sang trang sau', async () => {
    const user = userEvent.setup();
    orgsFn.mockResolvedValue({
      data: [org()],
      meta: { page: 1, pageSize: 20, total: 45 },
    });
    render(<SystemOrgs />);
    await screen.findByText('Trang 1/3');
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(orgsFn).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    );
  });

  it('không có kết quả thì báo rỗng; không tải được danh mục gói vẫn lọc được', async () => {
    orgsFn.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 20, total: 0 },
    });
    plansFn.mockRejectedValue(new ApiError(501, 'NOT_IMPLEMENTED', 'Chưa có'));
    render(<SystemOrgs />);
    expect(
      await screen.findByText('Không có tổ chức nào khớp'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Gói')).toBeInTheDocument();
  });

  it('người không phải quản trị nền tảng thấy trang không có quyền', async () => {
    orgsFn.mockRejectedValue(
      new ApiError(403, 'PLATFORM_ADMIN_ONLY', 'Chỉ quản trị nền tảng.'),
    );
    render(<SystemOrgs />);
    expect(
      await screen.findByText('Chỉ quản trị nền tảng mới vào được trang này'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });
});
