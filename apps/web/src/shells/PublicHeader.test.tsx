import type { AnchorHTMLAttributes } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeResponse, Mode } from '@classail/contracts';
import { useSession } from '@classail/web-core/session';
import { useLocale } from '@classail/web-core/i18n';
import { useSettingsDialog } from '../lib/settingsDialog';
import { PublicHeader } from './PublicHeader';

// Một đầu trang cho mọi tài khoản thường (RB-149): năm tab, không chia theo vai trò. Khách và quản trị tổ chức chỉ có
// Trang chủ, Cộng đồng.
let phone = false;
let path = '/';

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...rest} />
  ),
  useNavigate: () => jest.fn(),
}));
jest.mock('next/navigation', () => ({ usePathname: () => path }));
jest.mock('../lib/useIsMobile', () => ({ useIsMobile: () => phone }));

const me = {
  name: 'Trần Minh Anh',
  email: 'anh.tm@hcmus.edu.vn',
  modes: ['teacher', 'learner'],
  memberships: [],
} as unknown as MeResponse;

const signIn = (mode: Mode) =>
  act(() => useSession.setState({ me, status: 'ready', mode, unread: 0 }));

beforeEach(() => {
  phone = false;
  path = '/';
  act(() => {
    useLocale.setState({ locale: 'vi' });
    useSession.setState({ me: null, status: 'anonymous', mode: 'teacher' });
  });
});

const href = (name: string) =>
  screen.getByRole('link', { name }).getAttribute('href');

describe('PublicHeader: máy tính', () => {
  it.each(['learner' as const, 'teacher' as const])(
    'đã đăng nhập (giao diện cũ %s): cùng năm tab, không gắn vai trò',
    (mode) => {
      signIn(mode);
      render(<PublicHeader />);
      const tabs = within(
        screen.getByRole('navigation', { name: 'Điều hướng' }),
      ).getAllByRole('link');
      expect(tabs.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
        ['Trang chủ', '/'],
        ['Cộng đồng', '/explore'],
        ['Nhóm', '/groups'],
        ['Quiz', '/quizzes'],
        ['Hoạt động', '/activities'],
      ]);
      expect(screen.queryByRole('link', { name: 'Vào làm việc' })).toBeNull();
      const account = screen.getByRole('button', {
        name: 'Tài khoản: Trần Minh Anh',
      });
      expect(within(account).getByText('Trần Minh Anh')).toBeTruthy();
    },
  );

  it('menu tài khoản không còn mục đổi giao diện', async () => {
    signIn('teacher');
    render(<PublicHeader />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Tài khoản: Trần Minh Anh' }),
    );
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([
      'Cài đặt',
      'Trợ giúp',
      'Đăng xuất',
    ]);
  });

  it('quản trị tổ chức: hai tab và nút Vào làm việc', () => {
    act(() =>
      useSession.setState({
        me: {
          ...me,
          modes: ['admin'],
          memberships: [{ role: 'ADMIN' }],
        } as unknown as MeResponse,
        status: 'ready',
        mode: 'admin',
      }),
    );
    render(<PublicHeader />);
    expect(href('Vào làm việc')).toBe('/org/members');
    expect(screen.queryByRole('link', { name: 'Nhóm' })).toBeNull();
  });

  it('khách: hai tab, Đăng nhập, Đăng ký', () => {
    render(<PublicHeader />);
    expect(href('Trang chủ')).toBe('/');
    expect(href('Cộng đồng')).toBe('/explore');
    expect(href('Đăng nhập')).toBe('/login');
    expect(href('Đăng ký')).toBe('/register');
    expect(screen.queryByRole('link', { name: 'Vào làm việc' })).toBeNull();
  });

  it.each([
    ['/', 'Trang chủ'],
    ['/explore', 'Cộng đồng'],
    ['/practice/q1', 'Cộng đồng'],
    ['/learn', 'Trang chủ'],
    ['/groups/new', 'Nhóm'],
    ['/groups/0d000000-0000-4000-8000-000000000001', 'Nhóm'],
    ['/quizzes', 'Quiz'],
    ['/activities', 'Hoạt động'],
    ['/help', null],
  ])('trang %s đánh dấu tab %s', (at, tab) => {
    path = at;
    signIn('teacher');
    render(<PublicHeader />);
    const marked = screen
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current'))
      .map((a) => a.textContent);
    expect(marked).toEqual(tab ? [tab] : []);
  });

  it('đang tải phiên: chưa hiện nút của khách', () => {
    act(() => useSession.setState({ status: 'loading' }));
    render(<PublicHeader />);
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cộng đồng' })).toBeTruthy();
  });
});

describe('PublicHeader: điện thoại', () => {
  const openMenu = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
    return within(await screen.findByRole('dialog', { name: 'Menu' }));
  };

  beforeEach(() => {
    phone = true;
  });

  it('khách: các mục và Đăng nhập, Đăng ký nằm trong ☰', async () => {
    render(<PublicHeader />);
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
    const menu = await openMenu();
    for (const name of [
      'Trang chủ',
      'Cộng đồng',
      'Trợ giúp',
      'Đăng nhập',
      'Đăng ký',
    ])
      expect(menu.getByRole('link', { name })).toBeTruthy();
  });

  it('đã đăng nhập: ☰ có năm mục, Trợ giúp, Cài đặt, Đăng xuất và tên tài khoản', async () => {
    signIn('learner');
    render(<PublicHeader title="Nhóm" />);
    const menu = await openMenu();
    expect(menu.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Trang chủ',
      'Cộng đồng',
      'Nhóm',
      'Quiz',
      'Hoạt động',
      'Trợ giúp',
    ]);
    expect(menu.getByRole('button', { name: 'Cài đặt' })).toBeTruthy();
    expect(menu.getByRole('button', { name: 'Đăng xuất' })).toBeTruthy();
    expect(menu.getByText('anh.tm@hcmus.edu.vn')).toBeTruthy();
  });

  it('chọn Trợ giúp thì ☰ đóng, kể cả khi đang ở trang Trợ giúp', async () => {
    path = '/help';
    signIn('teacher');
    render(<PublicHeader />);
    const menu = await openMenu();
    await userEvent.click(menu.getByRole('link', { name: 'Trợ giúp' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
  });

  it('chọn Cài đặt thì ☰ đóng và hộp Cài đặt mở', async () => {
    signIn('teacher');
    render(<PublicHeader />);
    const menu = await openMenu();
    await userEvent.click(menu.getByRole('button', { name: 'Cài đặt' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
    expect(useSettingsDialog.getState().section).not.toBeNull();
    act(() => useSettingsDialog.setState({ section: null }));
  });
});
