'use client';

import { useEffect, useState } from 'react';
import { Link } from '@classail/web-core/router';
import { useIsMobile } from '../../lib/useIsMobile';
import { P } from '../../routes';
import { PublicShell } from '../../shells';
import { BrandLockup, IllClassroom } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { gPrivacy } from '../../lib/i18n/messages/g-privacy';
import { gHelp } from '../../lib/i18n/messages/g-help';
import { AppVersion } from '../../components/AppVersion';
import { AuthSeason } from './AuthSeason';

/** Bấm đổi qua lại đăng nhập ↔ đăng ký xong thì trang mới mở trong khoảng này giữ khung đứng yên. */
const AUTH_SWITCH_MS = 3000;
/**
 * Khung trượt xuống trong 600ms. Qua mốc này bỏ class `auth-in`, để re-render sau đó (thông báo lỗi, đang gửi, CAPTCHA
 * tải chậm) không trượt lại.
 */
const AUTH_ENTER_MS = 1000;

/**
 * true sau khi người dùng bấm liên kết cuối form để đổi qua lại đăng nhập ↔ đăng ký (`keepAuthFrame`), trong
 * `AUTH_SWITCH_MS`. Biến của module nên tải lại trang thì về false: khung trượt xuống lại.
 */
let keepFrame = false;
let keepFrameTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Gắn vào `onClick` của liên kết đổi qua lại đăng nhập ↔ đăng ký: trang mới hiện ngay, khung không trượt lại. Bấm kèm
 * phím bổ trợ (mở tab mới) thì bỏ qua.
 */
export function keepAuthFrame(e: React.MouseEvent) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  keepFrame = true;
  clearTimeout(keepFrameTimer);
  keepFrameTimer = setTimeout(() => {
    keepFrame = false;
  }, AUTH_SWITCH_MS);
}

/**
 * true trong lúc khung trượt xuống; sau đó false để re-render không trượt lại. Mở từ liên kết đổi qua lại đăng nhập ↔
 * đăng ký (`keepAuthFrame`) thì false ngay từ đầu, và cờ chỉ dùng một lần.
 */
function useEntering(on: boolean) {
  const [entering, setEntering] = useState(() => on && !keepFrame);
  useEffect(() => {
    if (!on) return;
    keepFrame = false;
    const id = setTimeout(() => setEntering(false), AUTH_ENTER_MS);
    return () => clearTimeout(id);
  }, [on]);
  return entering;
}

/**
 * Khung cho trang chung một cột (đăng ký, đăng nhập, lỗi…): mobile theo artboard 360
 * (thanh tiêu đề 52 + nội dung + hành động đáy), desktop là thẻ ở giữa `PublicShell`.
 * Đăng nhập, đăng ký (`art`) trên desktop chia đôi toàn màn: minh hoạ trái 50%, form phải 50% (C-02, C-04 web).
 * Đăng nhập, đăng ký trên mobile có chân trang pháp lý ở cuối phần cuộn, như bản máy tính.
 * Vào trang đăng nhập, đăng ký thì cả khung (desktop là lưới chia đôi, mobile là cả màn) trượt xuống một khối từ phía
 * trên cửa sổ (CSS `auth-in` trong app.css).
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
  /** Tên trang trên thanh tiêu đề mobile (chuỗi, hoặc `Wordmark` ở trang chỉ mang tên Classail). */
  title: React.ReactNode;
  /** Hiện khối "Classail · Quiz cho lớp học" (trang vào tài khoản). */
  brand?: boolean;
  children: React.ReactNode;
  /** Hành động cố định ở đáy (mobile) hoặc cuối thẻ (desktop). */
  footer?: React.ReactNode;
  /** Căn giữa nội dung theo chiều dọc (trang trạng thái). */
  center?: boolean;
  width?: number;
  /**
   * Desktop: chia đôi toàn màn, không có thanh đầu trang; trái là khối minh hoạ lớp học, phải là form không bọc thẻ
   * (đăng nhập, đăng ký). Mobile: thêm chân trang pháp lý ở cuối nội dung.
   */
  art?: boolean;
}) {
  const mobile = useIsMobile();
  const entering = useEntering(!!art);
  if (mobile) {
    return (
      <div
        className={`aq m page-bg${entering ? ' auth-in' : ''}`}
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
          {/* Đăng nhập, đăng ký: chân trang pháp lý ở cuối phần cuộn, trên thanh hành động đáy (C-02, C-04 mobile). */}
          {art && <AuthFoot style={{ marginTop: 'auto' }} />}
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
  if (art) {
    return (
      <div className={`aq page-bg auth-split${entering ? ' auth-in' : ''}`}>
        <AuthArt />
        <div className="auth-pane">
          <AuthSeason />
          <main className="auth-form">
            {brand && <BrandBlock />}
            {children}
            {footer && <div className="auth-alt">{footer}</div>}
          </main>
          <AuthFoot />
        </div>
      </div>
    );
  }
  return (
    <PublicShell width={width}>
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
    </PublicShell>
  );
}

/**
 * Cột trái trang đăng nhập, đăng ký: khối xanh biển cao bằng màn, đứng yên khi cột phải cuộn; lời giới thiệu ở trên,
 * lớp học có máy chiếu dồn xuống đáy. Chỉ để trang trí nên ẩn với trình đọc màn hình.
 */
function AuthArt() {
  const t = useT(aShell);
  return (
    <div className="auth-art ill-on-deep" aria-hidden="true">
      <p className="auth-art-title">{t('authArtTitle')}</p>
      <p className="auth-art-text">{t('authArtText')}</p>
      <IllClassroom size={560} />
    </div>
  );
}

/**
 * Chân trang pháp lý của đăng nhập, đăng ký: desktop ở đáy cột phải (thay chân trang của `PublicShell`, trang này không
 * có thanh đầu), mobile ở cuối phần cuộn.
 */
function AuthFoot({ style }: { style?: React.CSSProperties }) {
  const tp = useT(gPrivacy);
  const th = useT(gHelp);
  return (
    <footer className="auth-foot" style={style}>
      <Link to="/terms">{tp('footer.terms')}</Link>
      <Link to="/privacy">{tp('footer.privacy')}</Link>
      <Link to={P.help()}>{th('footer')}</Link>
      <AppVersion />
    </footer>
  );
}

function BrandBlock() {
  const t = useT(aShell);
  return (
    <Link
      to={P.enter}
      className="auth-brand"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '8px 0',
        textDecoration: 'none',
      }}
    >
      <BrandLockup size={36} />
      <span className="sm muted">{t('tagline')}</span>
    </Link>
  );
}
