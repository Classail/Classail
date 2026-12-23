import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { tr } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { gHelp } from '../../lib/i18n/messages/g-help';
import { gPrivacy } from '../../lib/i18n/messages/g-privacy';
import { P } from '../../routes';
import { Frame, keepAuthFrame } from './Frame';

let mobile = false;

jest.mock('../../lib/version', () => ({ APP_VERSION_LABEL: '0.0.1' }));

jest.mock('@classail/web-core/router', () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

jest.mock('../../lib/useIsMobile', () => ({ useIsMobile: () => mobile }));

// PublicShell thật đọc phiên và dựng thanh đầu trang; ở đây chỉ cần biết trang có nằm trong nó hay không.
jest.mock('../../shells', () => ({
  PublicShell: ({ children }: { children: ReactNode }) => (
    <div data-testid="public-shell">
      <header>thanh đầu trang</header>
      {children}
    </div>
  ),
}));

function renderAuth(art: boolean) {
  return render(
    <Frame
      art={art}
      brand
      title="Đăng nhập"
      footer={<a href="/register">Đăng ký</a>}
    >
      <h1>Đăng nhập</h1>
    </Frame>,
  );
}

beforeEach(() => {
  mobile = false;
});

describe('Frame: đăng nhập, đăng ký trên desktop chia đôi toàn màn', () => {
  it('không bọc trong PublicShell, không có thẻ quanh form', () => {
    const { container } = renderAuth(true);
    expect(screen.queryByTestId('public-shell')).not.toBeInTheDocument();
    expect(screen.queryByText('thanh đầu trang')).not.toBeInTheDocument();
    expect(container.querySelector('.card')).toBeNull();
    expect(container.querySelector('.auth-split')).not.toBeNull();
  });

  it('cột phải: logo về Trang vào, form, liên kết sang trang kia nằm trong main', () => {
    renderAuth(true);
    const main = screen.getByRole('main');
    const links = within(main).getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', P.enter);
    expect(links[0]).toHaveTextContent(tr(aShell, 'tagline'));
    expect(
      within(main).getByRole('heading', { level: 1, name: 'Đăng nhập' }),
    ).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: 'Đăng ký' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('đáy cột phải có Điều khoản, Quyền riêng tư, Trợ giúp', () => {
    renderAuth(true);
    const foot = screen.getByRole('contentinfo');
    expect(
      within(foot)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      [tr(gPrivacy, 'footer.terms'), '/terms'],
      [tr(gPrivacy, 'footer.privacy'), '/privacy'],
      [tr(gHelp, 'footer'), P.help()],
    ]);
  });

  it('cột trái chỉ để trang trí: ẩn với trình đọc màn hình', () => {
    const { container } = renderAuth(true);
    const art = container.querySelector('.auth-art');
    expect(art).toHaveAttribute('aria-hidden', 'true');
    expect(art).toHaveTextContent(tr(aShell, 'authArtTitle'));
  });
});

describe('Frame: phiên bản ở chân trang đăng nhập, đăng ký', () => {
  it.each([false, true])('mobile = %s: hiện một lần trong chân trang', (m) => {
    mobile = m;
    const { container } = renderAuth(true);
    const text = tr(gHelp, 'version', { version: '0.0.1' });
    expect(screen.getAllByText(text)).toHaveLength(1);
    expect(container.querySelector('.auth-foot')).toHaveTextContent(text);
  });
});

describe('Frame: các khung khác giữ nguyên', () => {
  it('desktop không có art: thẻ giữa PublicShell', () => {
    const { container } = renderAuth(false);
    expect(screen.getByTestId('public-shell')).toBeInTheDocument();
    expect(container.querySelector('.card')).not.toBeNull();
    expect(container.querySelector('.auth-split')).toBeNull();
  });

  it('mobile có art: khung mobile, không có minh hoạ', () => {
    mobile = true;
    const { container } = renderAuth(true);
    expect(container.querySelector('.aq.m')).not.toBeNull();
    expect(container.querySelector('.auth-split')).toBeNull();
    expect(container.querySelector('.auth-art')).toBeNull();
    expect(screen.queryByTestId('public-shell')).not.toBeInTheDocument();
  });

  it('mobile có art: chân trang pháp lý ở cuối nội dung, trên thanh nút đáy', () => {
    mobile = true;
    const { container } = renderAuth(true);
    const main = screen.getByRole('main');
    const foot = main.querySelector('footer.auth-foot');
    expect(foot).not.toBeNull();
    expect(main.lastElementChild).toBe(foot);
    expect(
      within(foot as HTMLElement)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      [tr(gPrivacy, 'footer.terms'), '/terms'],
      [tr(gPrivacy, 'footer.privacy'), '/privacy'],
      [tr(gHelp, 'footer'), P.help()],
    ]);
    // Thanh nút đáy (footer của trang) vẫn đứng sau main, chỉ chứa hành động.
    expect(main.nextElementSibling).toHaveTextContent('Đăng ký');
    expect(container.querySelectorAll('.auth-foot')).toHaveLength(1);
  });

  it('mobile không có art (lỗi, quên mật khẩu…) không thêm chân trang pháp lý', () => {
    mobile = true;
    const { container } = renderAuth(false);
    expect(container.querySelector('.auth-foot')).toBeNull();
  });

  it('nền bốn mùa chỉ ở cột form desktop, nằm trong khung, không ở khối xanh', () => {
    const { container } = renderAuth(true);
    const season = container.querySelector('.auth-season');
    expect(season?.parentElement).toHaveClass('auth-pane');
    expect(container.querySelector('.auth-art .auth-season')).toBeNull();
  });

  it('mobile và trang không có art không có nền bốn mùa', () => {
    expect(
      renderAuth(false).container.querySelector('.auth-season'),
    ).toBeNull();
    mobile = true;
    expect(renderAuth(true).container.querySelector('.auth-season')).toBeNull();
  });
});

describe('Frame: khung trượt xuống khi vào trang đăng nhập, đăng ký', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  /** Phần tử đang trượt (`auth-in`). Chỉ có một: cả khung đi cùng nhau, không khối nào chạy riêng. */
  const sliding = (c: HTMLElement) => c.querySelectorAll('.auth-in');

  it('desktop: cả lưới chia đôi trượt, bỏ sau một giây để re-render không trượt lại', () => {
    const { container } = renderAuth(true);
    const root = container.querySelector('.auth-split');
    expect(root).toHaveClass('auth-in');
    expect(sliding(container)).toHaveLength(1);
    act(() => jest.advanceTimersByTime(1000));
    expect(root).not.toHaveClass('auth-in');
    expect(sliding(container)).toHaveLength(0);
  });

  it('mobile: cả màn (đầu trang, nội dung, thanh nút đáy) trượt cùng nhau', () => {
    mobile = true;
    const { container } = renderAuth(true);
    const root = container.querySelector('.aq.m');
    expect(root).toHaveClass('auth-in');
    expect(sliding(container)).toHaveLength(1);
    expect(root).toContainElement(screen.getByRole('banner'));
    expect(root).toContainElement(screen.getByRole('main'));
    // Thanh nút đáy và chân trang pháp lý trong nội dung.
    for (const foot of screen.getAllByRole('contentinfo'))
      expect(root).toContainElement(foot);
  });

  it('trang không có art (lỗi, quên mật khẩu…) không trượt', () => {
    const { container } = renderAuth(false);
    expect(sliding(container)).toHaveLength(0);
  });

  /** Bấm một liên kết có gắn `keepAuthFrame` (như liên kết cuối form đăng nhập, đăng ký). */
  function clickSwitch(init?: MouseEventInit) {
    const { unmount } = render(
      <a href="/register" onClick={keepAuthFrame}>
        Đăng ký
      </a>,
    );
    fireEvent.click(screen.getByText('Đăng ký'), init);
    unmount();
  }

  it('đổi qua lại đăng nhập ↔ đăng ký: khung đứng yên, hiện ngay', () => {
    clickSwitch();
    const { container, unmount } = renderAuth(true);
    expect(container.querySelector('.auth-split')).not.toBeNull();
    expect(sliding(container)).toHaveLength(0);
    unmount();

    // Cờ chỉ dùng một lần: vào trang lần sau (từ chỗ khác, tải lại) khung lại trượt xuống.
    const again = renderAuth(true);
    expect(sliding(again.container)).toHaveLength(1);
  });

  it('đổi qua lại trên mobile: cả màn đứng yên', () => {
    mobile = true;
    clickSwitch();
    const { container } = renderAuth(true);
    expect(container.querySelector('.aq.m')).not.toBeNull();
    expect(sliding(container)).toHaveLength(0);
  });

  it('bấm kèm phím bổ trợ (mở tab mới) hoặc quá 3 giây thì khung vẫn trượt xuống', () => {
    clickSwitch({ metaKey: true });
    const first = renderAuth(true);
    expect(sliding(first.container)).toHaveLength(1);
    first.unmount();

    clickSwitch();
    act(() => jest.advanceTimersByTime(3000));
    const late = renderAuth(true);
    expect(sliding(late.container)).toHaveLength(1);
  });
});
