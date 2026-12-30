import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@classail/web-core/api';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { plan } from '../../test/plan';
import GroupNew from './GroupNew';

const apiMock = jest.fn();
const nav = jest.fn();
let me: { id: string; plan: ReturnType<typeof plan> };
let owned: unknown[] = [];
let createError: ApiError | null = null;

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...rest} />
  ),
  useNavigate: () => nav,
}));
jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: { getState: () => ({ me }), setState: jest.fn() },
}));
jest.mock('@classail/web-core/api', () => ({
  ...jest.requireActual('@classail/web-core/api'),
  api: (...a: unknown[]) => apiMock(...a),
}));
jest.mock('../../shells', () => ({
  PageShell: ({
    actions,
    children,
  }: {
    actions?: ReactNode;
    children: ReactNode;
  }) => (
    <main>
      {actions}
      {children}
    </main>
  ),
}));

const cls = (id: string, over = {}) => ({
  id,
  archived: false,
  orgName: null,
  ...over,
});
/** Máy chủ đã có Cộng đồng của nhóm. */
let community = false;
const created = () =>
  apiMock.mock.calls.filter(([, o]) => o?.method === 'POST').map(([, o]) => o);

beforeEach(() => {
  me = { id: `acc-${Math.random()}`, plan: plan('FREE') };
  owned = [cls('1'), cls('2')];
  createError = null;
  community = false;
  nav.mockReset();
  apiMock.mockReset();
  useSettingsDialog.setState({ section: null });
  apiMock.mockImplementation(
    async (path: string, opts?: { method?: string }) => {
      if (opts?.method === 'POST') {
        if (createError) throw createError;
        return { id: 'new' };
      }
      if (path === '/me') return me;
      if (path === '/public-classes' && !community)
        throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy');
      return {
        data: owned,
        meta: { page: 1, pageSize: 100, total: owned.length },
      };
    },
  );
});

const nameBox = () => screen.getByLabelText('Tên nhóm');
const submit = () => screen.getByRole('button', { name: 'Tạo nhóm' });

describe('Tạo nhóm (RB-125, RB-127)', () => {
  it('chỉ loại Lớp học và Riêng tư chọn được; tạo xong mở nhóm', async () => {
    const user = userEvent.setup();
    render(<GroupNew />);
    expect(screen.getByRole('radio', { name: /Lớp học/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Câu lạc bộ/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Nhóm tự học/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Riêng tư/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Công khai/ })).toBeDisabled();

    await user.type(nameBox(), ' CSC10004 · Nhóm 2 ');
    await user.click(submit());
    await waitFor(() => expect(nav).toHaveBeenCalledWith('/groups/new'));
    expect(created()).toEqual([
      { method: 'POST', body: { name: 'CSC10004 · Nhóm 2', kind: 'CLASS' } },
    ]);
  });

  it('máy chủ có Cộng đồng: viết mô tả và chọn Công khai (RB-144)', async () => {
    community = true;
    const user = userEvent.setup();
    render(<GroupNew />);
    await user.type(await screen.findByLabelText('Mô tả'), 'Ôn giữa kỳ ');
    await user.click(screen.getByRole('radio', { name: /Công khai/ }));
    await user.type(nameBox(), 'CSC10001');
    await user.click(submit());
    await waitFor(() => expect(nav).toHaveBeenCalledWith('/groups/new'));
    expect(created()).toEqual([
      {
        method: 'POST',
        body: {
          name: 'CSC10001',
          kind: 'CLASS',
          description: 'Ôn giữa kỳ',
          privacy: 'PUBLIC',
        },
      },
    ]);
  });

  it('bỏ trống tên thì báo ở ô tên, không gọi API', async () => {
    const user = userEvent.setup();
    render(<GroupNew />);
    await user.click(submit());
    expect(screen.getByText(/Nhập tên nhóm/)).toBeInTheDocument();
    expect(created()).toEqual([]);
  });

  it('đủ số nhóm của gói: báo ngay và khoá nút; mở được phần Gói', async () => {
    owned = [cls('1'), cls('2'), cls('3')];
    const user = userEvent.setup();
    render(<GroupNew />);
    expect(
      await screen.findByText(/mức tối đa của gói Miễn phí/),
    ).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Xem gói Pro' }));
    expect(useSettingsDialog.getState().section).toBe('plan');
  });

  it('nhóm đã lưu trữ và lớp của tổ chức không tính vào gói', async () => {
    owned = [
      cls('1'),
      cls('2'),
      cls('3', { archived: true }),
      cls('4', { orgName: 'Khoa CNTT' }),
    ];
    render(<GroupNew />);
    expect(
      await screen.findByText('Gói Miễn phí: đã dùng 2/3 nhóm.'),
    ).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it('máy chủ từ chối vì hết hạn mức: hiện cùng thông báo', async () => {
    createError = new ApiError(403, 'PLAN_LIMIT_REACHED', 'x');
    const user = userEvent.setup();
    render(<GroupNew />);
    await user.type(nameBox(), 'CSC10009');
    await user.click(submit());
    expect(
      await screen.findByText(/mức tối đa của gói Miễn phí/),
    ).toBeInTheDocument();
    expect(nav).not.toHaveBeenCalled();
  });
});
