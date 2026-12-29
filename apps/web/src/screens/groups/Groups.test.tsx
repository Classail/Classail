import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import { plan } from '../../test/plan';
import Groups from './Groups';

// Người vừa dạy vừa học thấy cả hai loại nhóm trong một trang (RB-149).
const apiMock = jest.fn();
const nav = jest.fn();
let me: { id: string; plan: ReturnType<typeof plan> };
let owned: unknown[] = [];
let learning: unknown[] = [];

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...rest} />
  ),
  useNavigate: () => nav,
}));
jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => false }));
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

const listOf = (data: unknown[]) => ({
  data,
  meta: { page: 1, pageSize: 100, total: data.length },
});
const cls = (id: string, over = {}) => ({
  id,
  name: `CSC10004 · ${id}`,
  archived: false,
  memberCount: 18,
  createdAt: '2026-12-10T10:00:00.000Z',
  orgName: null,
  ...over,
});

beforeEach(() => {
  me = { id: `acc-${Math.random()}`, plan: plan('FREE') };
  owned = [
    cls('Đã đóng', { archived: true }),
    cls('Nhóm 1'),
    cls('Của khoa', { orgName: 'Khoa CNTT' }),
  ];
  learning = [
    { id: 'k', name: 'CSC10009 · Nhóm 3', memberCount: 40, archived: false },
  ];
  apiMock.mockImplementation(async (path: string) => {
    if (path === '/classes') return listOf(owned);
    if (path === '/me/classes') return learning;
    if (path === '/me/assignments')
      return [
        { id: 'b1', classId: 'k', status: 'OPEN', attemptStatus: null },
        { id: 'b2', classId: 'k', status: 'OPEN', attemptStatus: 'SUBMITTED' },
      ];
    if (path === '/assignments')
      return listOf([{ id: 'a1', classId: 'Nhóm 1', status: 'OPEN' }]);
    return listOf([]);
  });
});

const region = async (name: string) =>
  within(await screen.findByRole('region', { name }));

describe('Nhóm', () => {
  it('nhóm mình quản lý và nhóm mình tham gia, mỗi nhóm có vai trò và số bài', async () => {
    render(<Groups />);
    const managed = await region('Bạn quản lý');
    const mine = managed.getByRole('link', { name: /CSC10004 · Nhóm 1/ });
    expect(mine).toHaveAttribute('href', '/groups/Nhóm 1');
    expect(mine).toHaveTextContent('1 bài đang mở');
    expect(mine).toHaveTextContent('Chủ nhóm');

    const joined = await region('Bạn tham gia');
    const other = joined.getByRole('link', { name: /CSC10009 · Nhóm 3/ });
    expect(other).toHaveAttribute('href', '/groups/k');
    // Bài đã nộp không còn là việc cần làm.
    expect(other).toHaveTextContent('1 bài cần làm');
    expect(other).toHaveTextContent('Thành viên');
  });

  it('nhóm đã lưu trữ xếp cuối; hạn mức không tính nhóm lưu trữ và lớp của tổ chức', async () => {
    render(<Groups />);
    const managed = await region('Bạn quản lý');
    const links = managed.getAllByRole('link');
    expect(links[links.length - 1]).toHaveTextContent('Đã đóng');
    expect(managed.getByText('1/3')).toBeInTheDocument();
  });

  it('chưa có nhóm nào: nói rõ cách bắt đầu ở từng phần', async () => {
    owned = [];
    learning = [];
    render(<Groups />);
    expect(
      await screen.findByText('Bạn chưa quản lý nhóm nào'),
    ).toBeInTheDocument();
    expect(screen.getByText('Bạn chưa tham gia nhóm nào')).toBeInTheDocument();
  });

  it('nhóm mình là Admin nằm ở phần quản lý, không tính vào hạn mức gói của mình', async () => {
    owned = [
      cls('Nhóm 1'),
      cls('Thực hành', { myRole: 'ADMIN', openAssignmentCount: 2 }),
    ];
    render(<Groups />);
    const managed = await region('Bạn quản lý');
    expect(managed.getByText('Admin')).toBeInTheDocument();
    expect(managed.getByText('2 bài đang mở')).toBeInTheDocument();
    expect(managed.getByText('1/3')).toBeInTheDocument();
  });
});
