'use client';

import { Link } from '@/lib/router';
import { LogoMark } from './parts';
import { WorkspaceLinks } from './WorkspaceLinks';
import { ThemeSwitch } from '../components/ThemeSwitch';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { P } from '../routes';
import { useMe } from '../lib/session';
import { useT } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';
import { gPrivacy } from '../lib/i18n/messages/g-privacy';

/** Trang chung (đăng nhập, lỗi, vào bằng PIN, email): nền kem chấm bi, một cột ở giữa, màu vàng. */
export function PublicShell({
  children,
  width = 440,
  nav = true,
  className = '',
}: {
  children: React.ReactNode;
  width?: number;
  nav?: boolean;
  className?: string;
}) {
  const me = useMe();
  const t = useT(aShell);
  const tp = useT(gPrivacy);
  return (
    <div
      className={`aq page-bg ${className}`}
      style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 20px',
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
          <LogoMark />
          <span className="h3" style={{ fontSize: 20 }}>
            Aquora
          </span>
        </Link>
        {nav && (
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <LanguageSwitch compact />
            <ThemeSwitch compact />
            {me ? (
              <WorkspaceLinks size="sm" />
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
          alignItems: 'center',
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
          justifyContent: 'center',
          gap: 20,
          borderTop: '1px solid var(--border)',
        }}
      >
        <Link to="/terms">{tp('footer.terms')}</Link>
        <Link to="/privacy">{tp('footer.privacy')}</Link>
      </footer>
    </div>
  );
}
