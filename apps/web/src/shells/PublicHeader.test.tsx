import type { AnchorHTMLAttributes } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeResponse, Mode } from '@classail/contracts';
import { useSession } from '@classail/web-core/session';
import { useLocale } from '@classail/web-core/i18n';
import { PublicHeader } from './PublicHeader';

// Trang ngoài khu làm việc (SCRUM-412, màn MG-03, MG-12): tab Trang chủ, Cộng đồng; một nút Vào làm việc thay cho hai
// nút Giảng viên, Người học.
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
  it.each([
    ['learner' as const, '/learn'],
    ['teacher' as const, '/quizzes'],
  ])(
    'đã đăng nhập, dùng gần nhất %s: một nút Vào làm việc mở %s',
    (mode, to) => {
      signIn(mode);
      render(<PublicHeader />);
      expect(href('Vào làm việc')).toBe(to);
      expect(screen.queryByRole('link', { name: 'Giảng viên' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Người học' })).toBeNull();
      // Trang ngoài không gắn vai trò cho tài khoản, chỉ hiện tên cạnh ảnh đại diện.
      const account = screen.getByRole('button', {
        name: 'Tài khoản: Trần Minh Anh',
      });
      expect(within(account).getByText('Trần Minh Anh')).toBeTruthy();
    },
  );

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
    ['/help', null],
  ])('trang %s đánh dấu tab %s', (at, tab) => {
    path = at;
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

  it('đã đăng nhập: ☰ có Vào làm việc và menu tài khoản', async () => {
    signIn('learner');
    render(<PublicHeader />);
    const menu = await openMenu();
    expect(
      menu.getByRole('link', { name: 'Vào làm việc' }).getAttribute('href'),
    ).toBe('/learn');
    expect(
      menu.getByRole('button', { name: 'Tài khoản: Trần Minh Anh' }),
    ).toBeTruthy();
    expect(menu.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
  });

  it('chọn Trợ giúp trong menu tài khoản thì ☰ đóng, kể cả khi đang ở trang Trợ giúp', async () => {
    path = '/help';
    signIn('teacher');
    render(<PublicHeader />);
    const menu = await openMenu();
    await userEvent.click(
      menu.getByRole('button', { name: 'Tài khoản: Trần Minh Anh' }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Trợ giúp' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
  });
});
