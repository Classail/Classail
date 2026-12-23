'use client';

import { Link } from '@classail/web-core/router';
import { LogoMark } from './parts';
import { WorkspaceLinks } from './WorkspaceLinks';
import { AccountMenu } from './AccountMenu';
import { P } from '../routes';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { gPrivacy } from '../lib/i18n/messages/g-privacy';
import { gHelp } from '../lib/i18n/messages/g-help';
import { AppVersion } from '../components/AppVersion';

/** Trang chung (đăng nhập, lỗi, email): nền cát trắng, header viền cát, footer kẻ nét đứt, một cột ở giữa. */
export function PublicShell({
  children,
  width = 440,
  nav = true,
  top = false,
  guestNavOnPhone = true,
  className = '',
}: {
  children: React.ReactNode;
  width?: number;
  nav?: boolean;
  /** Canh nội dung lên trên thay vì giữa trang (trang dài hoặc đổi tab làm chiều cao thay đổi). */
  top?: boolean;
  /**
   * false: trên điện thoại (dưới 768px) khách chỉ thấy logo ở đầu trang, trang tự đặt lối đăng nhập nếu cần (Quiz
   * công khai, Tự chơi, Trợ giúp, Quyền riêng tư · 360, chốt 16/12/2026).
   */
  guestNavOnPhone?: boolean;
  className?: string;
}) {
  const me = useMe();
  const t = useT(aShell);
  const tp = useT(gPrivacy);
  const th = useT(gHelp);
  return (
    <div
      className={`aq page-bg ${className}`}
      style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      <header
        className="public-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 20px',
          background: 'var(--bg)',
          borderBottom: '1.5px solid var(--border)',
        }}
      >
        <Link
          to={P.enter}
          className="tap-link"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            color: 'var(--ink)',
          }}
        >
          <LogoMark wordmark />
        </Link>
        {nav && (
          <span
            className={`public-header-nav${!me && !guestNavOnPhone ? ' public-header-nav-guest' : ''}`}
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            {/* Ngôn ngữ, giao diện: khách theo trình duyệt; người đã đăng nhập đổi trong Cài đặt (RB-96, RB-97). */}
            {me ? (
              <>
                <WorkspaceLinks size="sm" />
                <AccountMenu compact />
              </>
            ) : (
              <>
                <Link className="btn btn-ghost btn-sm" to={P.login()}>
                  {t('public.signIn')}
                </Link>
                <Link className="btn btn-secondary btn-sm" to={P.register}>
                  {t('public.signUp')}
                </Link>
              </>
            )}
          </span>
        )}
      </header>
      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: top ? 'flex-start' : 'center',
          justifyContent: 'center',
          padding: '16px 16px 48px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: width,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {children}
        </div>
      </main>
      <footer
        className="legal-foot"
        style={{
          padding: '16px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          borderTop: '1.5px dashed var(--border)',
        }}
      >
        <Link to="/terms">{tp('footer.terms')}</Link>
        <Link to="/privacy">{tp('footer.privacy')}</Link>
        <Link to={P.help()}>{th('footer')}</Link>
        <AppVersion />
      </footer>
    </div>
  );
}
