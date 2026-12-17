import { render, screen } from '@testing-library/react';
import { RequireAuth } from './Guards';

// Màn đồng ý điều khoản của trang quản trị (RB-62): tiêu đề theo việc đã từng đồng ý hay chưa.

let me: { mustAcceptTerms: boolean; termsAcceptedVersion: string | null };

jest.mock('@classail/web-core/session', () => ({
  useSession: (select: (s: Record<string, unknown>) => unknown) =>
    select({ status: 'ready', error: '', waking: false, load: jest.fn() }),
  useMe: () => me,
}));

jest.mock('@classail/web-core/router', () => ({
  Navigate: () => null,
  useLocation: () => ({ pathname: '/', search: '' }),
}));

describe('RequireAuth: màn đồng ý điều khoản', () => {
  it('tài khoản chưa từng đồng ý thấy tiêu đề đồng ý lần đầu', () => {
    me = { mustAcceptTerms: true, termsAcceptedVersion: null };
    render(<RequireAuth>nội dung</RequireAuth>);
    expect(
      screen.getByRole('heading', { name: 'Đồng ý điều khoản sử dụng' }),
    ).toBeTruthy();
    expect(screen.queryByText('Điều khoản đã được cập nhật')).toBeNull();
    expect(screen.queryByText('nội dung')).toBeNull();
  });

  it('tài khoản đã đồng ý bản cũ thấy tiêu đề điều khoản đã cập nhật', () => {
    me = { mustAcceptTerms: true, termsAcceptedVersion: '0.9' };
    render(<RequireAuth>nội dung</RequireAuth>);
    expect(
      screen.getByRole('heading', { name: 'Điều khoản đã được cập nhật' }),
    ).toBeTruthy();
  });

  it('đã đồng ý bản hiện hành thì hiện nội dung trang', () => {
    me = { mustAcceptTerms: false, termsAcceptedVersion: '1.0' };
    render(<RequireAuth>nội dung</RequireAuth>);
    expect(screen.getByText('nội dung')).toBeTruthy();
  });
});
