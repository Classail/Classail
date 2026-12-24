import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OverviewTrendPoint, SystemOverview } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import SystemOverviewScreen from './SystemOverview';

const overviewFn = jest.fn();
const trendsFn = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    children,
    ...rest
  }: {
    to: string;
    children: ReactNode;
  } & Record<string, unknown>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => jest.fn(),
}));

jest.mock('./api', () => ({
  systemApi: {
    overview: (...a: unknown[]) => overviewFn(...a),
    trends: (...a: unknown[]) => trendsFn(...a),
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

const OVERVIEW: SystemOverview = {
  totals: {
    accounts: 1200,
    organizations: 3,
    publicQuizzes: 40,
    privateQuizzes: 260,
    liveSessions: 85,
    attempts: 3100,
  },
  activeAccounts: { last7Days: 310, last30Days: 720 },
  newThisWeek: { accounts: 25, organizations: 1 },
  pending: { moderation: 2, reports: 4 },
  plans: { expiring: 1, grace: 2, readOnly: 3 },
  personal: { classOwners: 64, pro: 9 },
  aiBudget: { monthCostUsd: 42, budgetUsd: 50, ratio: 0.84, warn: true },
  services: { database: 'UP', redis: 'DISABLED', version: 'abcdef1' },
  generatedAt: '2026-12-07T05:00:00.000Z',
};

const point = (date: string, n: number): OverviewTrendPoint => ({
  date,
  newAccounts: n,
  newOrganizations: 0,
  liveSessions: n * 2,
  attempts: n * 3,
  activeAccounts: n * 4,
});

beforeEach(() => {
  overviewFn.mockReset().mockResolvedValue(OVERVIEW);
  trendsFn
    .mockReset()
    .mockImplementation((days: number) =>
      Promise.resolve(
        Array.from({ length: days }, (_, i) =>
          point(`2026-12-${String(i + 1).padStart(2, '0')}`, i),
        ),
      ),
    );
});

describe('SystemOverview (F67)', () => {
  it('hiện số đếm, hàng chờ, gói, ngân sách AI và dịch vụ', async () => {
    render(<SystemOverviewScreen />);
    const totals = await screen.findByRole('region', {
      name: 'Số liệu toàn nền tảng',
    });
    expect(within(totals).getByText('Tài khoản')).toBeInTheDocument();
    expect(within(totals).getByText('+25 từ thứ Hai')).toBeInTheDocument();
    expect(within(totals).getByText('310')).toBeInTheDocument();
    expect(
      within(totals).getByText('Tài khoản có lớp').parentElement,
    ).toHaveTextContent('64');
    expect(
      within(totals).getByText('Đang dùng Pro').parentElement,
    ).toHaveTextContent('9');

    const pending = screen.getByRole('region', { name: 'Việc đang chờ' });
    expect(within(pending).getByText('Quiz chờ duyệt')).toBeInTheDocument();
    expect(
      within(pending).getByRole('link', { name: /Mở hàng chờ/ }),
    ).toHaveAttribute('href', '/platform');

    const plans = screen.getByRole('region', { name: 'Gói của tổ chức' });
    expect(
      within(plans).getByRole('link', { name: 'Xem tổ chức: Đang ân hạn' }),
    ).toHaveAttribute('href', '/system/organizations?planState=GRACE');
    expect(
      within(plans).getByRole('link', { name: 'Xem tổ chức: Chỉ đọc' }),
    ).toHaveTextContent('3');

    const ai = screen.getByRole('region', { name: 'Ngân sách AI tháng này' });
    expect(within(ai).getByRole('meter')).toHaveAttribute(
      'aria-valuenow',
      '84',
    );
    expect(within(ai).getByText(/Đã chạm/)).toBeInTheDocument();

    const services = screen.getByRole('region', { name: 'Dịch vụ' });
    expect(within(services).getByText('Đang chạy')).toBeInTheDocument();
    expect(within(services).getByText('Không dùng')).toBeInTheDocument();
    expect(within(services).getByText('abcdef1')).toBeInTheDocument();
  });

  it('chưa đặt ngân sách AI thì không có thanh mức dùng, không cảnh báo', async () => {
    overviewFn.mockResolvedValue({
      ...OVERVIEW,
      aiBudget: { monthCostUsd: 3, budgetUsd: null, ratio: null, warn: false },
    });
    render(<SystemOverviewScreen />);
    const ai = await screen.findByRole('region', {
      name: 'Ngân sách AI tháng này',
    });
    expect(within(ai).queryByRole('meter')).toBeNull();
    expect(within(ai).getByText(/Chưa đặt ngân sách/)).toBeInTheDocument();
  });

  it('biểu đồ xu hướng mặc định 30 ngày, đổi sang 7 ngày thì gọi lại API', async () => {
    const user = userEvent.setup();
    render(<SystemOverviewScreen />);
    expect(
      await screen.findByRole('img', {
        name: /Tài khoản mới, 30 ngày gần nhất: Tổng 435/,
      }),
    ).toBeInTheDocument();
    expect(trendsFn).toHaveBeenCalledWith(30);

    await user.click(screen.getByRole('button', { name: '7 ngày' }));
    expect(
      await screen.findByRole('img', {
        name: /Tài khoản mới, 7 ngày gần nhất: Tổng 21/,
      }),
    ).toBeInTheDocument();
    expect(trendsFn).toHaveBeenLastCalledWith(7);
    expect(screen.getByRole('button', { name: '7 ngày' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('quản trị tổ chức gọi được tới đây thì thấy báo không có quyền', async () => {
    overviewFn.mockRejectedValue(
      new ApiError(403, 'PLATFORM_ADMIN_ONLY', 'Không có quyền'),
    );
    render(<SystemOverviewScreen />);
    expect(
      await screen.findByText('Chỉ quản trị nền tảng mới vào được trang này'),
    ).toBeInTheDocument();
  });

  it('lỗi tải thì có nút thử lại', async () => {
    overviewFn.mockRejectedValueOnce(new ApiError(500, 'INTERNAL', 'Lỗi'));
    render(<SystemOverviewScreen />);
    expect(
      await screen.findByText('Không tải được số liệu tổng quan'),
    ).toBeInTheDocument();
  });
});
