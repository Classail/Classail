import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlanView, PlatformOrgDetail } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import SystemOrg from './SystemOrg';

const orgFn = jest.fn();
const plansFn = jest.fn();
const suspendFn = jest.fn();
const unsuspendFn = jest.fn();
const assignFn = jest.fn();

const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PLAN_ID = 'a0000000-0000-4000-8000-000000000002';
const OLD_PLAN_ID = 'a0000000-0000-4000-8000-000000000009';

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  useParams: () => ({ orgId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }),
}));

jest.mock('./api', () => ({
  systemApi: {
    org: (...a: unknown[]) => orgFn(...a),
    plans: (...a: unknown[]) => plansFn(...a),
    suspendOrg: (...a: unknown[]) => suspendFn(...a),
    unsuspendOrg: (...a: unknown[]) => unsuspendFn(...a),
    assignPlan: (...a: unknown[]) => assignFn(...a),
  },
}));

// Khung trang cần phiên đăng nhập và thanh bên; test chỉ cần nội dung bên trong.
jest.mock('../../components/AdminShell', () => ({
  AdminShell: ({
    children,
    actions,
    title,
  }: {
    children: ReactNode;
    actions?: ReactNode;
    title: string;
  }) => (
    <main>
      <h1>{title}</h1>
      {actions}
      {children}
    </main>
  ),
}));

function detail(over: Partial<PlatformOrgDetail> = {}): PlatformOrgDetail {
  return {
    id: ORG_ID,
    name: 'Khoa CNTT HCMUS',
    domain: 'hcmus.edu.vn',
    planName: 'Tiêu chuẩn',
    planState: 'ACTIVE',
    planExpiresAt: null,
    memberCount: 42,
    maxMembers: 200,
    adminNames: ['Nguyễn Thị Hà'],
    status: 'ACTIVE',
    createdAt: '2026-11-01T00:00:00.000Z',
    suspendedAt: null,
    suspendReason: null,
    membersByRole: { ADMIN: 1, TEACHER: 5, LEARNER: 36 },
    classCount: 4,
    subjectCount: 2,
    activity30d: { liveSessions: 3, assignments: 6, attempts: 120 },
    usage: {
      planId: PLAN_ID,
      planName: 'Tiêu chuẩn',
      state: 'ACTIVE',
      expiresAt: null,
      graceEndsAt: null,
      limits: {
        maxMembers: 200,
        maxClasses: 50,
        maxConcurrentLive: 5,
        aiCallsPerMonth: 2000,
      },
      used: {
        members: 42,
        classes: 4,
        concurrentLive: 1,
        aiCallsThisMonth: 10,
      },
    },
    subscriptions: [
      {
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        planId: PLAN_ID,
        planName: 'Tiêu chuẩn',
        startsAt: '2026-11-01T00:00:00.000Z',
        expiresAt: null,
        note: 'HĐ 11/2026-HCMUS',
        createdByName: null,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ],
    auditLogs: [
      {
        id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        actorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        action: 'org.plan_assign',
        targetId: ORG_ID,
        orgId: ORG_ID,
        at: '2026-11-02T00:00:00.000Z',
      },
    ],
    ...over,
  };
}

const plan = (over: Partial<PlanView>): PlanView => ({
  id: PLAN_ID,
  code: 'standard',
  kind: 'ORGANIZATION',
  features: [],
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
  ...over,
});

beforeEach(() => {
  for (const fn of [orgFn, plansFn, suspendFn, unsuspendFn, assignFn])
    fn.mockReset();
  orgFn.mockResolvedValue(detail());
  plansFn.mockResolvedValue([
    plan({}),
    plan({ id: OLD_PLAN_ID, code: 'legacy', name: 'Gói cũ', active: false }),
    plan({
      id: 'a0000000-0000-4000-8000-000000000012',
      code: 'personal-pro',
      name: 'Cá nhân Pro',
      kind: 'PERSONAL',
    }),
  ]);
});

describe('SystemOrg (F68)', () => {
  it('hiện số đếm, gói và mức đã dùng, lịch sử gói, thao tác gần đây; không có danh sách thành viên', async () => {
    render(<SystemOrg />);
    expect(
      await screen.findByRole('heading', { name: 'Khoa CNTT HCMUS', level: 1 }),
    ).toBeInTheDocument();
    expect(orgFn).toHaveBeenCalledWith(ORG_ID);

    const counts = screen.getByRole('region', { name: 'Số đếm' });
    expect(within(counts).getByText('Giảng viên')).toBeInTheDocument();
    expect(within(counts).getByText('36')).toBeInTheDocument();
    const activity = screen.getByRole('region', { name: 'Hoạt động 30 ngày' });
    expect(within(activity).getByText('120')).toBeInTheDocument();

    const planCard = screen.getByRole('region', { name: 'Gói dịch vụ' });
    expect(within(planCard).getByText('42/200')).toBeInTheDocument();
    expect(within(planCard).getByText('10/2000')).toBeInTheDocument();

    const history = screen.getByRole('region', { name: 'Lịch sử gói' });
    expect(within(history).getByText('HĐ 11/2026-HCMUS')).toBeInTheDocument();
    const audit = screen.getByRole('region', { name: 'Thao tác gần đây' });
    expect(within(audit).getByText('org.plan_assign')).toBeInTheDocument();
  });

  it('tạm khoá cần lý do, gửi lý do đã bỏ khoảng trắng rồi hiện trạng thái khoá', async () => {
    const user = userEvent.setup();
    suspendFn.mockResolvedValue(
      detail({
        status: 'SUSPENDED',
        suspendedAt: '2026-12-07T03:00:00.000Z',
        suspendReason: 'Phát tán quiz lừa đảo',
      }),
    );
    render(<SystemOrg />);
    await user.click(await screen.findByRole('button', { name: 'Tạm khoá' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Tạm khoá' }));
    expect(within(dialog).getByText('Ghi lý do khoá.')).toBeInTheDocument();
    expect(suspendFn).not.toHaveBeenCalled();

    await user.type(
      within(dialog).getByLabelText('Lý do'),
      '  Phát tán quiz lừa đảo ',
    );
    expect(within(dialog).getByLabelText('Lý do')).toHaveAttribute(
      'maxlength',
      '500',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Tạm khoá' }));
    expect(suspendFn).toHaveBeenCalledWith(ORG_ID, 'Phát tán quiz lừa đảo');
    expect(
      await screen.findByText('Tổ chức đang bị tạm khoá'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở khoá' })).toBeInTheDocument();
  });

  it('mở khoá tổ chức đang khoá', async () => {
    const user = userEvent.setup();
    orgFn.mockResolvedValue(
      detail({
        status: 'SUSPENDED',
        suspendedAt: '2026-12-07T03:00:00.000Z',
        suspendReason: 'Vi phạm',
      }),
    );
    unsuspendFn.mockResolvedValue(detail());
    render(<SystemOrg />);
    expect(
      await screen.findByText('Tổ chức đang bị tạm khoá'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mở khoá' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Mở khoá' }));
    expect(unsuspendFn).toHaveBeenCalledWith(ORG_ID);
    expect(
      await screen.findByRole('button', { name: 'Tạm khoá' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Tổ chức đang bị tạm khoá'),
    ).not.toBeInTheDocument();
  });

  it('gán gói: chỉ gói đang bán, kiểm ngày, không hết hạn gửi expiresAt null rồi tải lại', async () => {
    const user = userEvent.setup();
    assignFn.mockResolvedValue({});
    render(<SystemOrg />);
    await user.click(await screen.findByRole('button', { name: 'Gán gói' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Tiêu chuẩn' });
    expect(
      within(dialog).queryByRole('option', { name: 'Gói cũ' }),
    ).not.toBeInTheDocument();

    // Chưa chọn gói, chưa có ngày hết hạn.
    await user.click(within(dialog).getByRole('button', { name: 'Gán gói' }));
    expect(within(dialog).getByText('Chọn gói.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Chọn ngày hết hạn hoặc bật Không hết hạn.'),
    ).toBeInTheDocument();
    expect(assignFn).not.toHaveBeenCalled();

    // Gói cá nhân không gán cho tổ chức (DR-36).
    expect(
      within(dialog).queryByRole('option', { name: 'Cá nhân Pro' }),
    ).toBeNull();
    await user.selectOptions(within(dialog).getByLabelText('Gói'), PLAN_ID);
    const starts = within(dialog).getByLabelText('Ngày bắt đầu');
    await user.clear(starts);
    await user.type(starts, '2026-12-08');
    await user.click(within(dialog).getByLabelText('Không hết hạn'));
    await user.type(
      within(dialog).getByLabelText('Ghi chú'),
      'HĐ 12/2026-HCMUS',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Gán gói' }));
    expect(assignFn).toHaveBeenCalledWith(ORG_ID, {
      planId: PLAN_ID,
      startsAt: new Date('2026-12-08T00:00:00').toISOString(),
      expiresAt: null,
      note: 'HĐ 12/2026-HCMUS',
    });
    // Tải lại chi tiết sau khi gán, đóng hộp thoại.
    await waitFor(() => expect(orgFn).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ngày hết hạn không sau ngày bắt đầu thì báo lỗi', async () => {
    const user = userEvent.setup();
    render(<SystemOrg />);
    await user.click(await screen.findByRole('button', { name: 'Gán gói' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Tiêu chuẩn' });
    await user.selectOptions(within(dialog).getByLabelText('Gói'), PLAN_ID);
    const starts = within(dialog).getByLabelText('Ngày bắt đầu');
    await user.clear(starts);
    await user.type(starts, '2026-12-08');
    await user.type(
      within(dialog).getByLabelText('Ngày hết hạn'),
      '2026-12-08',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Gán gói' }));
    expect(
      within(dialog).getByText('Ngày hết hạn phải sau ngày bắt đầu.'),
    ).toBeInTheDocument();
    expect(assignFn).not.toHaveBeenCalled();
  });

  it('tổ chức không tồn tại thì báo không tìm thấy', async () => {
    orgFn.mockRejectedValue(
      new ApiError(404, 'ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.'),
    );
    render(<SystemOrg />);
    expect(
      await screen.findByText('Không tìm thấy tổ chức'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Tạm khoá' }),
    ).not.toBeInTheDocument();
  });
});
