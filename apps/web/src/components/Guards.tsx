'use client';

import { useEffect } from 'react';
import type { Mode } from '@classail/contracts';
import { Navigate, useLocation } from '@classail/web-core/router';
import {
  canTeachClasses,
  isAdminAccount,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { P } from '@/routes';
import { ErrorState, SkelCards } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { common } from '@classail/web-core/i18n/messages/common';
import { api, errorMessage } from '@classail/web-core/api';
import { LEGAL_TERMS_VERSION } from '@classail/contracts';
import { useState } from 'react';
import { Button, Card } from '@classail/ui';
import { gPrivacy } from '@/lib/i18n/messages/g-privacy';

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

/** Cần đăng nhập: chưa đăng nhập thì sang C-04, sau đó quay về đúng đường dẫn (returnTo). */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const status = useSession((s) => s.status);
  const error = useSession((s) => s.error);
  const load = useSession((s) => s.load);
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
  if (status === 'anonymous')
    return <Navigate to={P.login(loc.pathname + loc.search)} replace />;
  return <>{children}</>;
}

/** Đường dẫn vẫn đọc được khi chưa đồng ý điều khoản: trang điều khoản, chính sách và trợ giúp (không gọi API). */
const PATHS_WITHOUT_TERMS = ['/terms', '/privacy', '/help'];

const readableWithoutTerms = (pathname: string) =>
  PATHS_WITHOUT_TERMS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

/**
 * Tài khoản chưa đồng ý điều khoản (RB-62): API từ chối mọi request có phiên đăng nhập, kể cả route mở
 * (403 TERMS_NOT_ACCEPTED), nên chặn ở mọi trang chứ không chỉ trang cần đăng nhập: người đã đăng nhập vào trang
 * tham gia live hay quiz công khai cũng thấy trang điều khoản thay vì lỗi 403 không lối ra. Chỉ trừ trang điều khoản,
 * chính sách, trợ giúp để đọc trước khi đồng ý. Đặt ở Providers; khách chưa đăng nhập không bị ảnh hưởng. Hồ sơ tải
 * trước khi điều khoản đổi phiên bản vẫn bị chặn: session.ts đánh dấu lại khi API trả TERMS_NOT_ACCEPTED.
 */
export function RequireTermsAccepted({
  children,
}: {
  children: React.ReactNode;
}) {
  const me = useMe();
  const loc = useLocation();
  if (me?.mustAcceptTerms && !readableWithoutTerms(loc.pathname))
    return <TermsAcceptance />;
  return <>{children}</>;
}

function TermsAcceptance() {
  const me = useMe();
  const load = useSession((s) => s.load);
  const t = useT(gPrivacy);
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
          {t(
            me?.termsAcceptedVersion
              ? 'consent.updatedTitle'
              : 'consent.newTitle',
          )}
        </h1>
        <p>{t('consent.body', { version: LEGAL_TERMS_VERSION })}</p>
        <p style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <a href="/terms">{t('consent.terms')}</a>
          <a href="/privacy">{t('consent.privacy')}</a>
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
 * Nhóm màn thuộc một giao diện (Giáo viên, Người học, Quản trị). Tài khoản không có giao diện đó
 * sang C-06; có thì chuyển sang giao diện đó. Tài khoản chưa thuộc tổ chức nào vào Quản trị thì sang A-01.
 * Dùng bên trong RequireAuth.
 */
export function RequireMode({
  mode,
  children,
}: {
  mode: Mode;
  children: React.ReactNode;
}) {
  const me = useMe();
  const current = useSession((s) => s.mode);
  const setMode = useSession((s) => s.setMode);
  const allowed = !!me && me.modes.includes(mode);
  useEffect(() => {
    if (allowed && current !== mode) setMode(mode);
  }, [allowed, current, mode, setMode]);
  if (mode === 'admin' && me && me.memberships.length === 0)
    return <Navigate to={P.orgCreate} replace />;
  if (!allowed)
    return (
      <Navigate
        to={isAdminAccount(me) ? P.forbiddenRole : P.forbiddenNeed(mode)}
        replace
      />
    );
  return <>{children}</>;
}

/**
 * Soạn quiz, Hoạt động, báo cáo và host live: mọi tài khoản thường đều có (chế độ soạn quiz, `modesFor` ở API),
 * kể cả Người học trong tổ chức và tài khoản cá nhân. Khác RequireMode, không đổi giao diện đang dùng: người học mở
 * Hoạt động của quiz cá nhân vẫn ở giao diện Người học, lần đăng nhập sau không bị mở sang giao diện khác.
 * Tài khoản quản trị tổ chức (RB-43) sang C-06. Dùng bên trong RequireAuth.
 */
export function RequireAuthor({ children }: { children: React.ReactNode }) {
  const me = useMe();
  if (!me || !me.modes.includes('teacher'))
    return (
      <Navigate
        to={isAdminAccount(me) ? P.forbiddenRole : P.forbiddenNeed('teacher')}
        replace
      />
    );
  return <>{children}</>;
}

/** Lớp và giao bài chỉ có trong tổ chức: cần vai trò Giảng viên ở một tổ chức. Dùng trong RequireMode teacher. */
export function RequireOrgTeacher({ children }: { children: React.ReactNode }) {
  const me = useMe();
  if (!canTeachClasses(me))
    return <Navigate to={P.forbiddenNeed('teacher')} replace />;
  return <>{children}</>;
}

/**
 * Giải đấu chỉ dành cho thành viên tổ chức (BR-31, RB-111): quản trị, giảng viên hay người học của ít nhất một tổ chức.
 * Tài khoản chưa thuộc tổ chức nào sang C-06. Dùng bên trong RequireAuth.
 */
export function RequireOrgMember({ children }: { children: React.ReactNode }) {
  const me = useMe();
  if (!me || me.memberships.length === 0)
    return <Navigate to={P.forbiddenOrg} replace />;
  return <>{children}</>;
}

/**
 * Trang soạn, xuất bản, tổ chức của một quiz. Quyền chủ sở hữu do API kiểm (RB-19): màn nhận lỗi
 * NOT_OWNER hoặc QUIZ_NOT_FOUND thì tự sang trang Không có quyền, nên ở đây chỉ giữ chỗ.
 */
export function RequireQuizOwner({
  children,
}: {
  quizId: string;
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
