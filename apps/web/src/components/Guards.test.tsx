import { render, screen } from '@testing-library/react';
import { RequireTermsAccepted } from './Guards';

// RB-62: tài khoản chưa đồng ý điều khoản bị chặn ở mọi trang, kể cả trang khách; trừ trang điều khoản, chính sách.

let pathname = '/join';
let me: {
  id: string;
  mustAcceptTerms: boolean;
  termsAcceptedVersion: string | null;
} | null = {
  id: 'acc-1',
  mustAcceptTerms: true,
  termsAcceptedVersion: null,
};

jest.mock('@classail/web-core/router', () => ({
  Navigate: () => null,
  useLocation: () => ({ pathname, search: '' }),
}));
jest.mock('@classail/web-core/session', () => ({
  useMe: () => me,
  useSession: (pick: (s: { load: () => Promise<null> }) => unknown) =>
    pick({ load: async () => null }),
  isAdminAccount: () => false,
  canTeachClasses: () => false,
}));
jest.mock('@classail/web-core/api', () => ({
  api: jest.fn(),
  errorMessage: () => '',
}));

const Child = () => <p>Trang tham gia live</p>;

describe('RequireTermsAccepted (RB-62)', () => {
  it('đã đăng nhập mà chưa đồng ý: trang khách như /join hiện trang điều khoản thay vì nội dung', () => {
    pathname = '/join';
    me = { id: 'acc-1', mustAcceptTerms: true, termsAcceptedVersion: null };
    render(
      <RequireTermsAccepted>
        <Child />
      </RequireTermsAccepted>,
    );
    expect(screen.queryByText('Trang tham gia live')).toBeNull();
    expect(screen.getByRole('button')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Đồng ý điều khoản sử dụng' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /điều khoản/i })).toHaveAttribute(
      'href',
      '/terms',
    );
  });

  it.each(['/terms', '/privacy', '/help/teacher'])(
    '%s vẫn đọc được khi chưa đồng ý',
    (path) => {
      pathname = path;
      me = { id: 'acc-1', mustAcceptTerms: true, termsAcceptedVersion: null };
      render(
        <RequireTermsAccepted>
          <Child />
        </RequireTermsAccepted>,
      );
      expect(screen.getByText('Trang tham gia live')).toBeInTheDocument();
    },
  );

  it('đã từng đồng ý phiên bản cũ: nêu rõ điều khoản đã cập nhật', () => {
    pathname = '/join';
    me = {
      id: 'acc-1',
      mustAcceptTerms: true,
      termsAcceptedVersion: '2026-01',
    };
    render(
      <RequireTermsAccepted>
        <Child />
      </RequireTermsAccepted>,
    );
    expect(
      screen.getByRole('heading', { name: 'Điều khoản đã được cập nhật' }),
    ).toBeInTheDocument();
  });

  it('khách chưa đăng nhập và tài khoản đã đồng ý không bị chặn', () => {
    pathname = '/join';
    me = null;
    const { unmount } = render(
      <RequireTermsAccepted>
        <Child />
      </RequireTermsAccepted>,
    );
    expect(screen.getByText('Trang tham gia live')).toBeInTheDocument();
    unmount();
    me = {
      id: 'acc-1',
      mustAcceptTerms: false,
      termsAcceptedVersion: '2026-01',
    };
    render(
      <RequireTermsAccepted>
        <Child />
      </RequireTermsAccepted>,
    );
    expect(screen.getByText('Trang tham gia live')).toBeInTheDocument();
  });
});
