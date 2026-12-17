'use client';

import { useState } from 'react';
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import { api, errorMessage } from '@classail/web-core/api';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { common } from '@classail/web-core/i18n/messages/common';
import { Navigate, useLocation } from '@classail/web-core/router';
import { useMe, useSession } from '@classail/web-core/session';
import { Button, Card, ErrorState, SkelCards } from '@classail/ui';
import { isPlatformAdmin } from '../lib/access';
import { admin } from '../messages/admin';
import { P, WEB } from '../routes';
import { NoAccess } from './NoAccess';

function SessionLoading() {
  const waking = useSession((s) => s.waking);
  const t = useT(common);
  return (
    <div
      className="aq page-bg"
      style={{ minHeight: '100vh', padding: 28 }}
      aria-busy="true"
    >
      {/* Máy chủ đang khởi động (session.ts thử lại /me): nói rõ để người dùng chờ thay vì tải lại trang. */}
      {waking && (
        <p role="status" className="sm" style={{ marginBottom: 16 }}>
          {t('error.serverWaking')}
        </p>
      )}
      <SkelCards n={3} />
    </div>
  );
}

/**
 * Cần đăng nhập: chưa đăng nhập thì sang trang đăng nhập của trang quản trị rồi quay về đúng đường dẫn. Phiên
 * Supabase lưu theo địa chỉ nên đã đăng nhập ở web vẫn phải đăng nhập lại ở đây (ADR-0009 mục 3).
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const status = useSession((s) => s.status);
  const error = useSession((s) => s.error);
  const load = useSession((s) => s.load);
  const me = useMe();
  const loc = useLocation();
  const t = useT(aShell);
  if (status === 'loading') return <SessionLoading />;
  if (status === 'error')
    return (
      <div className="aq page-bg" style={{ minHeight: '100vh', padding: 28 }}>
        <ErrorState
          title={t('session.loadFailedTitle')}
          text={error}
          onRetry={() => void load()}
        />
      </div>
    );
  if (status === 'anonymous') {
    // Trang đầu không cần returnTo: sau đăng nhập vẫn về trang đầu.
    const here = loc.pathname + loc.search;
    return (
      <Navigate to={P.login(here === P.home ? undefined : here)} replace />
    );
  }
  if (me?.mustAcceptTerms)
    return <TermsAcceptance firstTime={!me.termsAcceptedVersion} />;
  return <>{children}</>;
}

/**
 * Đồng ý điều khoản (RB-62, RB-102): đồng ý ngay ở đây như ở web; trang điều khoản nằm ở web. Tài khoản chưa từng đồng ý
 * (`termsAcceptedVersion` null) thấy tiêu đề đồng ý lần đầu; đã đồng ý bản cũ thì thấy tiêu đề điều khoản đã cập nhật.
 */
function TermsAcceptance({ firstTime }: { firstTime: boolean }) {
  const load = useSession((s) => s.load);
  const t = useT(admin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <main
      className="aq page-bg"
      style={{
        minHeight: '100vh',
        padding: 28,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <Card style={{ maxWidth: 720, padding: 28 }}>
        <h1 className="h2">
          {t(firstTime ? 'consent.newTitle' : 'consent.updatedTitle')}
        </h1>
        <p>{t('consent.body', { version: LEGAL_TERMS_VERSION })}</p>
        <p style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <a href={WEB.terms} target="_blank" rel="noreferrer">
            {t('consent.terms')}
          </a>
          <a href={WEB.privacy} target="_blank" rel="noreferrer">
            {t('consent.privacy')}
          </a>
        </p>
        {error && <p role="alert">{error}</p>}
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await api('/me/terms-acceptance', {
                method: 'POST',
                body: { termsVersion: LEGAL_TERMS_VERSION },
              });
              await load();
            } catch (e) {
              setError(errorMessage(e, t('consent.failed')));
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('consent.accept')}
        </Button>
      </Card>
    </main>
  );
}

/**
 * Cả trang quản trị: cần cờ quản trị nền tảng (RB-98). Tài khoản khác, kể cả Quản trị tổ chức, thấy trang giải thích
 * kèm lối đổi tài khoản, không bị chuyển hướng im lặng. Dùng bên trong RequireAuth.
 */
export function RequirePlatformAdmin({
  children,
}: {
  children: React.ReactNode;
}) {
  const me = useMe();
  if (!isPlatformAdmin(me)) return <NoAccess />;
  return <>{children}</>;
}
