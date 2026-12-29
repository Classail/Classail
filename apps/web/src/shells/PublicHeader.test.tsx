import type { AnchorHTMLAttributes } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeResponse } from '@classail/contracts';
import { useSession } from '@classail/web-core/session';
import { useLocale } from '@classail/web-core/i18n';
import { useFeedbackDialog } from '../lib/feedback';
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

const signIn = () =>
  act(() => useSession.setState({ me, status: 'ready', unread: 0 }));

beforeEach(() => {
  phone = false;
  path = '/';
  act(() => {
    useLocale.setState({ locale: 'vi' });
    useSession.setState({ me: null, status: 'anonymous' });
  });
});

const href = (name: string) =>
  screen.getByRole('link', { name }).getAttribute('href');

describe('PublicHeader: máy tính', () => {
  it('đã đăng nhập: năm tab, không gắn vai trò', () => {
    signIn();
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
  });

  it('menu tài khoản không còn mục đổi giao diện', async () => {
    signIn();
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
    ['/explore/0d000000-0000-4000-8000-000000000001', 'Cộng đồng'],
    ['/explore/quizzes', 'Quiz'],
    ['/practice/q1', 'Quiz'],
    ['/play/q1', 'Quiz'],
    ['/learn', 'Trang chủ'],
    ['/learn/grades', 'Trang chủ'],
    ['/learn/assignments/a1/result', 'Trang chủ'],
    ['/learn/join-class', 'Nhóm'],
    ['/groups/new', 'Nhóm'],
    ['/groups/0d000000-0000-4000-8000-000000000001', 'Nhóm'],
    ['/quizzes', 'Quiz'],
    ['/quizzes/q1/publish', 'Quiz'],
    ['/activities', 'Hoạt động'],
    ['/activities/a1/report', 'Hoạt động'],
    ['/teacher/assignments/a1', 'Hoạt động'],
    ['/teacher/subjects', 'Nhóm'],
    ['/teacher/games', 'Quiz'],
    ['/tournaments', 'Nhóm'],
    ['/help', null],
  ])('trang %s đánh dấu tab %s', (at, tab) => {
    path = at;
    signIn();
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
    signIn();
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
    signIn();
    render(<PublicHeader />);
    const menu = await openMenu();
    await userEvent.click(menu.getByRole('link', { name: 'Trợ giúp' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
  });

  it('chọn Cài đặt thì ☰ đóng và hộp Cài đặt mở', async () => {
    signIn();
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

describe('Góp ý, báo lỗi trong menu', () => {
  const NAME = 'Góp ý, báo lỗi';
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://abc@o1.ingest.sentry.io/1';
  });
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    act(() => useFeedbackDialog.setState({ opening: null }));
  });

  it('máy tính: có trong menu tài khoản, bấm thì mở hộp', async () => {
    signIn();
    render(<PublicHeader />);
    await userEvent.click(
      screen.getByRole('button', { name: /Trần Minh Anh/ }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: NAME }));
    expect(useFeedbackDialog.getState().opening).not.toBeNull();
  });

  it('điện thoại: khách cũng có mục này, bấm thì ☰ đóng và hộp mở', async () => {
    phone = true;
    render(<PublicHeader />);
    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
    await userEvent.click(await screen.findByRole('button', { name: NAME }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
    );
    expect(useFeedbackDialog.getState().opening).not.toBeNull();
  });

  it('môi trường không có Sentry và email hỗ trợ: ẩn mục này', async () => {
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    signIn();
    render(<PublicHeader />);
    await userEvent.click(
      screen.getByRole('button', { name: /Trần Minh Anh/ }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Trợ giúp' }),
    ).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: NAME })).toBeNull();
  });
});
