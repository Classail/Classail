'use client';

import { Link } from '@/lib/router';
import { useIsMobile } from '../../mock/demo';
import { P } from '../../routes';
import { PublicShell } from '../../shells';
import { BoatMark, IllClassroom, Wordmark } from '../../ui';
import { useT } from '../../lib/i18n';
import { aShell } from '../../lib/i18n/messages/a-shell';

/**
 * Khung cho trang chung một cột (đăng ký, đăng nhập, lỗi…): mobile theo artboard 360
 * (thanh tiêu đề 52 + nội dung + hành động đáy), desktop là thẻ ở giữa trên nền chấm bi.
 */
export function Frame({
  title,
  brand,
  children,
  footer,
  center,
  width = 440,
  art,
}: {
  /** Tên trang trên thanh tiêu đề mobile (chuỗi, hoặc `Wordmark` ở trang chỉ mang tên Aquora). */
  title: React.ReactNode;
  /** Hiện khối "Aquora · Quiz cho lớp học" (trang vào tài khoản). */
  brand?: boolean;
  children: React.ReactNode;
  /** Hành động cố định ở đáy (mobile) hoặc cuối thẻ (desktop). */
  footer?: React.ReactNode;
  /** Căn giữa nội dung theo chiều dọc (trang trạng thái). */
  center?: boolean;
  width?: number;
  /** Desktop: hiện tấm minh hoạ lớp học bên trái thẻ (đăng nhập, đăng ký). Mobile bỏ qua. */
  art?: boolean;
}) {
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <div
        className="aq m page-bg"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <header
          style={{
            height: 52,
            flex: 'none',
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg)',
          }}
        >
          <span className="sm md">{title}</span>
        </header>
        <main
          style={{
            flex: 1,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            justifyContent: center ? 'center' : undefined,
          }}
        >
          {brand && <BrandBlock />}
          {children}
        </main>
        {footer && (
          <footer
            style={{
              padding: '12px 16px 20px',
              background: 'var(--background)',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {footer}
          </footer>
        )}
      </div>
    );
  }
  const card = (
    <div
      className="card"
      style={{
        padding: 32,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      {brand && <BrandBlock />}
      {children}
      {footer && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {footer}
        </div>
      )}
    </div>
  );
  if (!art) return <PublicShell width={width}>{card}</PublicShell>;
  return (
    <PublicShell width={width + 560}>
      <div className="auth-split">
        <AuthArt />
        {card}
      </div>
    </PublicShell>
  );
}

/** Tấm minh hoạ bên trái trang đăng nhập, đăng ký: lớp học có máy chiếu trên khối xanh biển. */
function AuthArt() {
  const t = useT(aShell);
  return (
    <div className="auth-art ill-on-deep" aria-hidden="true">
      <p className="auth-art-title">{t('authArtTitle')}</p>
      <p className="auth-art-text">{t('authArtText')}</p>
      <IllClassroom size={460} />
    </div>
  );
}

function BrandBlock() {
  const t = useT(aShell);
  return (
    <Link
      to={P.enter}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '8px 0',
        textDecoration: 'none',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <BoatMark size={36} />
        <Wordmark size={22} />
      </span>
      <span className="sm muted">{t('tagline')}</span>
    </Link>
  );
}

/** Origin giả định khi chạy trên máy chủ (không có `window`); chỉ dùng để so khớp, không đi ra ngoài. */
const SERVER_ORIGIN = 'http://localhost';

/** Hai ký tự đầu là `/` rồi `/` hoặc `\`: trình duyệt hiểu là URL không scheme, sang tên miền khác. */
const PROTOCOL_RELATIVE = /^\/[/\\]/;

/** Ký tự điều khiển (kể cả tab, xuống dòng) bị trình phân tích URL bỏ đi, nên `/\t/evil.com` thành `//evil.com`. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/**
 * SCRUM-284: chỉ nhận `returnTo` là đường dẫn tương đối cùng origin, trả về `pathname + search + hash`.
 * Từ chối `//evil.com`, `/\evil.com`, scheme (`https:`, `javascript:`…), ký tự điều khiển, khoảng trắng đầu,
 * và đường dẫn mà sau khi chuẩn hoá lại thành `//…` (như `/.//evil.com`).
 */
export function safeReturnTo(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/')) return null;
  if (PROTOCOL_RELATIVE.test(raw) || CONTROL_CHARS.test(raw)) return null;
  const origin =
    typeof window !== 'undefined' ? window.location.origin : SERVER_ORIGIN;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname + url.search + url.hash;
  if (PROTOCOL_RELATIVE.test(path)) return null;
  return path;
}
