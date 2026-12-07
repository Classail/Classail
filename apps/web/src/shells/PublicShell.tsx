'use client';

import { Link } from '@aquora/web-core/router';
import { LogoMark } from './parts';
import { WorkspaceLinks } from './WorkspaceLinks';
import { AccountMenu } from './AccountMenu';
import { ThemeSwitch } from '@aquora/ui';
import { LanguageSwitch } from '@aquora/ui';
import { P } from '../routes';
import { useMe } from '@aquora/web-core/session';
import { useT } from '@aquora/web-core/i18n';
import { aShell } from '@aquora/web-core/i18n/messages/a-shell';
import { gPrivacy } from '../lib/i18n/messages/g-privacy';
import { gHelp } from '../lib/i18n/messages/g-help';

/** Trang chung (đăng nhập, lỗi, email): nền cát trắng, header viền cát, footer kẻ nét đứt, một cột ở giữa. */
export function PublicShell({
  children,
  width = 440,
  nav = true,
  top = false,
  className = '',
}: {
  children: React.ReactNode;
  width?: number;
  nav?: boolean;
  /** Canh nội dung lên trên thay vì giữa trang (trang dài hoặc đổi tab làm chiều cao thay đổi). */
  top?: boolean;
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
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            color: 'var(--ink)',
          }}
        >
          <LogoMark wordmark={20} />
        </Link>
        {nav && (
          <span
            className="public-header-nav"
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            {/* Đã đăng nhập: ngôn ngữ, giao diện đổi trong Cài đặt (menu tài khoản); khách chưa đăng nhập đổi ở đây. */}
            {me ? (
              <>
                <WorkspaceLinks size="sm" />
                <AccountMenu compact />
              </>
            ) : (
              <>
                <LanguageSwitch compact />
                <ThemeSwitch compact />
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
        style={{
          padding: '16px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '8px 20px',
          borderTop: '1.5px dashed var(--border)',
        }}
      >
        <Link to="/terms">{tp('footer.terms')}</Link>
        <Link to="/privacy">{tp('footer.privacy')}</Link>
        <Link to={P.help()}>{th('footer')}</Link>
      </footer>
    </div>
  );
}
