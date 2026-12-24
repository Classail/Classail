import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlanView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { system } from '../../messages/system';
import SystemPlans from './SystemPlans';

const plansFn = jest.fn();
const createPlanFn = jest.fn();
const updatePlanFn = jest.fn();

jest.mock('./api', () => ({
  systemApi: {
    plans: (...a: unknown[]) => plansFn(...a),
    createPlan: (...a: unknown[]) => createPlanFn(...a),
    updatePlan: (...a: unknown[]) => updatePlanFn(...a),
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

const at = '2026-12-07T01:00:00.000Z';

function plan(over: Partial<PlanView> = {}): PlanView {
  return {
    id: 'a0000000-0000-4000-8000-000000000002',
    code: 'standard',
    kind: 'ORGANIZATION',
    features: [],
    name: 'Tiêu chuẩn',
    description: 'Một khoa hoặc bộ môn.',
    limits: {
      maxMembers: 200,
      maxClasses: 50,
      maxConcurrentLive: 5,
      aiCallsPerMonth: 2000,
    },
    priceNote: null,
    active: true,
    orgCount: 3,
    createdAt: at,
    updatedAt: at,
    ...over,
  };
}

const RETIRED = plan({
  id: 'a0000000-0000-4000-8000-000000000009',
  code: 'csc-cu',
  name: 'Gói cũ khoa CNTT',
  description: null,
  priceNote: '1.000.000 đ/năm',
  active: false,
  orgCount: 0,
});

const t = (key: Parameters<typeof tr<typeof system.vi>>[1]) => tr(system, key);

beforeEach(() => {
  plansFn.mockReset().mockResolvedValue([plan(), RETIRED]);
  createPlanFn.mockReset();
  updatePlanFn.mockReset();
});

describe('SystemPlans', () => {
  it('hiện danh mục gói: hạn mức, số tổ chức đang dùng, đang bán hay ngừng bán', async () => {
    render(<SystemPlans />);
    const row = (await screen.findByText('Tiêu chuẩn')).closest('tr')!;
    expect(within(row).getByText('standard')).toBeTruthy();
    expect(within(row).getByText('50 lớp')).toBeTruthy();
    expect(within(row).getByText('3')).toBeTruthy();
    expect(within(row).getByText(t('plans.active'))).toBeTruthy();
    const retired = screen.getByText('Gói cũ khoa CNTT').closest('tr')!;
    expect(within(retired).getByText(t('plans.inactive'))).toBeTruthy();
    expect(within(retired).getByText('1.000.000 đ/năm')).toBeTruthy();
  });

  it('tạo gói: kiểm mã gói trên máy trước khi gửi, rồi gửi đủ hạn mức', async () => {
    const user = userEvent.setup();
    const created = plan({
      id: 'p-new',
      code: 'csc-khoa',
      name: 'Khoa CNTT',
      orgCount: 0,
    });
    createPlanFn.mockResolvedValue(created);
    render(<SystemPlans />);
    await screen.findByText('Tiêu chuẩn');
    await user.click(
      screen.getAllByRole('button', { name: t('plans.create') })[0],
    );
    const dialog = screen.getByRole('dialog', {
      name: t('plans.dialog.createTitle'),
    });

    await user.type(
      within(dialog).getByLabelText(t('plans.dialog.code')),
      'CSC Khoa',
    );
    await user.type(
      within(dialog).getByLabelText(t('plans.dialog.name')),
      'Khoa CNTT',
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: t('plans.dialog.createSubmit'),
      }),
    );
    expect(
      within(dialog).getByText(t('plans.dialog.codeInvalid')),
    ).toBeTruthy();
    expect(createPlanFn).not.toHaveBeenCalled();

    const code = within(dialog).getByLabelText(t('plans.dialog.code'));
    await user.clear(code);
    await user.type(code, 'csc-khoa');
    const classes = within(dialog).getByLabelText(t('plans.dialog.maxClasses'));
    await user.clear(classes);
    await user.type(classes, '60');
    await user.click(
      within(dialog).getByRole('button', {
        name: t('plans.dialog.createSubmit'),
      }),
    );
    expect(createPlanFn).toHaveBeenCalledWith({
      code: 'csc-khoa',
      name: 'Khoa CNTT',
      description: null,
      limits: {
        maxMembers: 200,
        maxClasses: 60,
        maxConcurrentLive: 5,
        aiCallsPerMonth: 2000,
      },
      priceNote: null,
    });
    expect(await screen.findByText('Khoa CNTT')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mã gói trùng thì báo ngay dưới ô mã gói', async () => {
    const user = userEvent.setup();
    createPlanFn.mockRejectedValue(
      new ApiError(409, 'PLAN_CODE_EXISTS', 'Mã gói "standard" đã có.'),
    );
    render(<SystemPlans />);
    await screen.findByText('Tiêu chuẩn');
    await user.click(
      screen.getAllByRole('button', { name: t('plans.create') })[0],
    );
    const dialog = screen.getByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(t('plans.dialog.code')),
      'standard',
    );
    await user.type(
      within(dialog).getByLabelText(t('plans.dialog.name')),
      'Tiêu chuẩn 2',
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: t('plans.dialog.createSubmit'),
      }),
    );
    expect(
      await within(dialog).findByText(t('plans.dialog.codeExists')),
    ).toBeTruthy();
  });

  it('sửa gói: không sửa mã, tắt Đang bán thì gửi active false', async () => {
    const user = userEvent.setup();
    updatePlanFn.mockResolvedValue(plan({ active: false }));
    render(<SystemPlans />);
    await screen.findByText('Tiêu chuẩn');
    await user.click(
      screen.getByRole('button', {
        name: tr(system, 'plans.editOf', { name: 'Tiêu chuẩn' }),
      }),
    );
    const dialog = screen.getByRole('dialog');
    const code = within(dialog).getByLabelText(
      t('plans.dialog.code'),
    ) as HTMLInputElement;
    expect(code.readOnly).toBe(true);
    expect(code.value).toBe('standard');

    await user.click(
      within(dialog).getByRole('switch', { name: t('plans.dialog.active') }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: t('plans.dialog.save') }),
    );
    expect(updatePlanFn).toHaveBeenCalledWith(
      'a0000000-0000-4000-8000-000000000002',
      expect.objectContaining({ active: false, name: 'Tiêu chuẩn' }),
    );
    const row = (await screen.findByText('Tiêu chuẩn')).closest('tr')!;
    expect(within(row).getByText(t('plans.inactive'))).toBeTruthy();
  });

  it('người không phải quản trị nền tảng thấy trang cấm, không có nút tạo gói', async () => {
    plansFn.mockRejectedValue(
      new ApiError(403, 'PLATFORM_ADMIN_ONLY', 'Chỉ quản trị nền tảng.'),
    );
    render(<SystemPlans />);
    expect(await screen.findByText(t('plans.forbidden.title'))).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: t('plans.create') }),
    ).toBeNull();
  });
});
