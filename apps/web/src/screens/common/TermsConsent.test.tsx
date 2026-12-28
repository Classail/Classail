import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { api } from '@classail/web-core/api';
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import { TermsConsent } from './TermsConsent';

// RB-62, chốt 28/12/2026: toàn văn nằm ngay ở màn đồng ý, cuộn hết mới bấm được nút.

const load = jest.fn(async () => null);
const signOut = jest.fn(async () => undefined);
const navigate = jest.fn();

jest.mock('@classail/web-core/router', () => ({
  useNavigate: () => navigate,
}));
jest.mock('@classail/web-core/session', () => ({
  useMe: () => ({
    email: 'trang.lt@hcmus.edu.vn',
    termsAcceptedVersion: '1.0',
  }),
  useSession: (pick: (s: object) => unknown) => pick({ load, signOut }),
}));
jest.mock('@classail/web-core/api', () => ({
  api: jest.fn(async () => undefined),
  errorMessage: (_: unknown, fallback: string) => fallback,
}));

/** jsdom không có bố cục: đặt chiều cao khung và nội dung cho mọi phần tử. */
function layout(clientHeight: number, scrollHeight: number) {
  for (const [name, value] of Object.entries({ clientHeight, scrollHeight }))
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      value,
    });
}
const accept = () =>
  screen.getByRole('button', { name: 'Tôi đã đọc và đồng ý' });
const doc = () => screen.getByRole('region');
const scrollTo = (top: number) => {
  doc().scrollTop = top;
  fireEvent.scroll(doc());
};

describe('TermsConsent', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    delete proto['clientHeight'];
    delete proto['scrollHeight'];
  });

  it('có sẵn toàn văn Điều khoản và Chính sách, không có liên kết sang trang khác', () => {
    layout(400, 2000);
    render(<TermsConsent />);
    expect(
      screen.getByRole('heading', { name: 'Điều khoản sử dụng' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Chính sách quyền riêng tư' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('nút bị khoá tới khi cuộn hết; đã mở thì cuộn ngược lên vẫn bấm được', async () => {
    layout(400, 2000);
    render(<TermsConsent />);
    expect(accept()).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Cuộn đến cuối');

    scrollTo(1500);
    expect(accept()).toBeDisabled();
    scrollTo(1599.5);
    expect(accept()).toBeEnabled();
    scrollTo(0);
    expect(accept()).toBeEnabled();

    fireEvent.click(accept());
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(api).toHaveBeenCalledWith('/me/terms-acceptance', {
      method: 'POST',
      body: { termsVersion: LEGAL_TERMS_VERSION },
    });
  });

  it('màn đủ cao để thấy hết văn bản thì nút mở ngay', () => {
    layout(2000, 2000);
    render(<TermsConsent />);
    expect(accept()).toBeEnabled();
  });

  it('máy chủ lỗi thì báo lỗi và bấm lại được', async () => {
    jest.mocked(api).mockRejectedValueOnce(new Error('500'));
    layout(2000, 2000);
    render(<TermsConsent />);
    fireEvent.click(accept());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể ghi nhận đồng ý.',
    );
    expect(accept()).toBeEnabled();
    expect(load).not.toHaveBeenCalled();
  });

  it('Đăng xuất: bỏ phiên trên máy này rồi về trang đăng nhập', async () => {
    layout(400, 2000);
    render(<TermsConsent />);
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/login', { replace: true }),
    );
    expect(signOut).toHaveBeenCalledWith('local');
  });
});
