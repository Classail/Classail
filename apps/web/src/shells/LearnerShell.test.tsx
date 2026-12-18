import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { tr, useLocale } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { GuestShell } from './LearnerShell';

let mobile = false;

jest.mock('@classail/web-core/router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => jest.fn(),
  usePathname: () => '/room/1',
}));

jest.mock('../lib/useIsMobile', () => ({ useIsMobile: () => mobile }));

const guestMark = () =>
  screen.queryByRole('img', {
    name: tr(aUi, 'roleMark', { role: tr(aUi, 'role.guest') }),
  });

// Đầu trang khách Phòng Live (chốt 14/12/2026): điện thoại không có ô vai trò, chỉ logo thuyền, tên quiz, nhãn trạng
// thái; desktop giữ ô vai trò.
describe('GuestShell: ô vai trò của khách', () => {
  beforeEach(() => act(() => useLocale.setState({ locale: 'vi' })));

  it('điện thoại: không có ô vai trò, có tên quiz', () => {
    mobile = true;
    render(<GuestShell title="Ôn tập C++ cơ bản">nội dung</GuestShell>);
    expect(guestMark()).toBeNull();
    expect(screen.getByText('Ôn tập C++ cơ bản')).toBeTruthy();
  });

  it('desktop: vẫn có ô vai trò Khách', () => {
    mobile = false;
    render(<GuestShell title="Ôn tập C++ cơ bản">nội dung</GuestShell>);
    expect(guestMark()).not.toBeNull();
  });
});
