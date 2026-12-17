import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import type { ClassSummary } from '@classail/contracts';
import { ClassNavGroup, clearTeacherClasses } from './TeacherClassNav';

const apiFn = jest.fn();
let me: { id: string } | null = null;

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useLocation: () => ({ pathname: '/teacher' }),
}));

jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
}));

jest.mock('@classail/web-core/api', () => ({
  api: (...args: unknown[]) => apiFn(...args),
}));

const page = (classes: Partial<ClassSummary>[]) => ({
  data: classes,
  meta: { page: 1, pageSize: 100, total: classes.length },
});

describe('ClassNavGroup: danh sách lớp ở thanh bên theo tài khoản (SCRUM-289)', () => {
  beforeEach(() => {
    clearTeacherClasses();
    apiFn.mockReset();
  });

  it('đăng xuất rồi tài khoản khác vào: không hiện lớp đã giữ của tài khoản trước', async () => {
    me = { id: 'acc-ha' };
    apiFn.mockResolvedValue(
      page([{ id: 'class-ha', name: 'CSC10004 · Nhóm 1', archived: false }]),
    );
    const first = render(<ClassNavGroup collapsed={false} allActive={false} />);
    expect(await screen.findByText('CSC10004 · Nhóm 1')).toBeInTheDocument();
    first.unmount();

    // Đăng xuất: thanh bên không còn lớp của người vừa thoát.
    me = null;
    const signedOut = render(
      <ClassNavGroup collapsed={false} allActive={false} />,
    );
    expect(screen.queryByText('CSC10004 · Nhóm 1')).not.toBeInTheDocument();
    signedOut.unmount();

    // Tài khoản khác đăng nhập, danh sách của họ chưa tải xong.
    me = { id: 'acc-binh' };
    apiFn.mockReturnValue(new Promise(() => undefined));
    render(<ClassNavGroup collapsed={false} allActive={false} />);
    expect(screen.queryByText('CSC10004 · Nhóm 1')).not.toBeInTheDocument();
  });

  it('cùng tài khoản thì hiện ngay bản đã giữ trong lúc tải lại', async () => {
    me = { id: 'acc-ha' };
    apiFn.mockResolvedValueOnce(
      page([{ id: 'class-ha', name: 'CSC10004 · Nhóm 2', archived: false }]),
    );
    const first = render(<ClassNavGroup collapsed={false} allActive={false} />);
    expect(await screen.findByText('CSC10004 · Nhóm 2')).toBeInTheDocument();
    first.unmount();

    // Vào lại trang: danh sách mới chưa tải xong nhưng bản đã giữ hiện ngay, không nhấp nháy.
    apiFn.mockReturnValueOnce(new Promise(() => undefined));
    render(<ClassNavGroup collapsed={false} allActive={false} />);
    expect(screen.getByText('CSC10004 · Nhóm 2')).toBeInTheDocument();
  });
});
