'use client';

import { useEffect, useRef, useState } from 'react';
import { LogIn } from 'lucide-react';
import {
  LTI_VENDOR_LABELS,
  type LtiLaunchOpenResult,
  type LtiLaunchPreview,
} from '@classail/contracts';
import { Button } from '@classail/ui';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useNavigate } from '@classail/web-core/router';
import { useSession } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { gLti } from '../../lib/i18n/messages/g-lti';
import { ltiLaunchCode } from '../../lib/lms';
import { P } from '../../routes';
import { LogoMark } from '../../shells';

/** Khung các màn mở bài từ LMS: logo và một thẻ giữa trang; điện thoại thì thẻ trải hết bề ngang. */
export function LtiFrame({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="aq lti-page">
      <header>
        <LogoMark wordmark />
      </header>
      <main>
        <div className="card lti-card">
          <h1 className="h2">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}

type View =
  | { step: 'opening'; platform?: string }
  | { step: 'confirm'; preview: LtiLaunchPreview }
  | { step: 'mismatch'; message: string }
  | { step: 'failed'; message: string; expired: boolean };

/**
 * Mở bài từ LMS tự khai báo (RB-137, AC-71). LMS không được tin về danh tính: người mở đăng nhập Classail bằng tài khoản
 * của mình, lần đầu xác nhận nối, các lần sau vào thẳng. `code` là mã `#l=…` của lần mở này.
 */
export function LmsLaunch({ code }: { code: string }) {
  const t = useT(gLti);
  const nav = useNavigate();
  const me = useSession((s) => s.me);
  const status = useSession((s) => s.status);
  const signOut = useSession((s) => s.signOut);
  const [view, setView] = useState<View>({ step: 'opening' });
  const [busy, setBusy] = useState(false);
  /** Tài khoản đã xem trước lần mở này: effect chạy lại (Strict Mode) không mở bài hai lần. */
  const seen = useRef<string | null>(null);

  const fail = (e: unknown) => {
    const message = errorMessage(e, t('launch.failed'));
    if (isApiError(e, 'LTI_ACCOUNT_MISMATCH')) {
      setView({ step: 'mismatch', message });
      return;
    }
    const expired = isApiError(e, 'NOT_FOUND');
    if (expired) ltiLaunchCode.clear();
    setView({ step: 'failed', message, expired });
  };
  const open = async (confirm: boolean) => {
    const r = await api<LtiLaunchOpenResult>('/lti/launches/open', {
      method: 'POST',
      body: { launch: code, confirm },
    });
    ltiLaunchCode.clear();
    useSession.getState().setMode(r.mode);
    nav(r.path, { replace: true });
  };
  const start = async () => {
    setView({ step: 'opening' });
    try {
      const preview = await api<LtiLaunchPreview>('/lti/launches/preview', {
        method: 'POST',
        body: { launch: code },
      });
      if (preview.needsConfirm) {
        setView({ step: 'confirm', preview });
        return;
      }
      setView({ step: 'opening', platform: preview.platformName });
      await open(false);
    } catch (e) {
      fail(e);
    }
  };
  const accept = async () => {
    setBusy(true);
    try {
      await open(true);
    } catch (e) {
      setBusy(false);
      fail(e);
    }
  };
  /** Mã vẫn giữ trong tab, đăng nhập xong quay lại đúng lần mở này. */
  const switchAccount = async () => {
    await signOut('local');
    nav(P.login(P.ltiLaunch));
  };

  const startRef = useRef(start);
  startRef.current = start;
  const meId = me?.id;
  useEffect(() => {
    if (status !== 'ready' || !meId || seen.current === meId) return;
    seen.current = meId;
    void startRef.current();
  }, [status, meId]);

  if (status === 'anonymous')
    return (
      <LtiFrame title={t('launch.selfLogin.title')}>
        <p>{t('launch.selfLogin.text')}</p>
        <div className="lti-actions">
          <Button full icon={LogIn} to={P.login(P.ltiLaunch)}>
            {t('launch.selfLogin.login')}
          </Button>
          <Button full variant="secondary" to={P.registerFor(P.ltiLaunch)}>
            {t('launch.selfLogin.register')}
          </Button>
        </div>
        <p className="sm muted">{t('launch.selfLogin.hint')}</p>
      </LtiFrame>
    );
  if (status === 'error')
    return (
      <LtiFrame title={t('launch.failed')}>
        <p>{t('launch.loadFailed')}</p>
        <div className="lti-actions">
          <Button full onClick={() => void useSession.getState().load()}>
            {t('launch.retry')}
          </Button>
        </div>
      </LtiFrame>
    );
  if (view.step === 'confirm') {
    const { preview } = view;
    const teacher = preview.mode === 'teacher';
    const lms =
      preview.vendor === 'OTHER' ? 'LMS' : LTI_VENDOR_LABELS[preview.vendor];
    return (
      <LtiFrame title={t('launch.confirm.title')}>
        <dl className="lti-pair">
          <div>
            <dt className="sm muted">
              {t('launch.confirm.onLms', { platform: preview.platformName })}
            </dt>
            <dd>{preview.lmsUserName ?? t('launch.confirm.noName')}</dd>
            {preview.contextTitle && (
              <dd className="sm muted">
                {t('launch.confirm.course', { course: preview.contextTitle })}
              </dd>
            )}
          </div>
          <div>
            <dt className="sm muted">{t('launch.confirm.onClassail')}</dt>
            <dd>{me?.email}</dd>
            <dd className="sm muted">{me?.name}</dd>
          </div>
        </dl>
        <p>
          {t(teacher ? 'launch.confirm.textTeacher' : 'launch.confirm.text', {
            lms,
          })}
        </p>
        <div className="lti-actions">
          <Button full disabled={busy} onClick={() => void accept()}>
            {busy
              ? t('launch.confirm.opening')
              : t(teacher ? 'launch.confirm.yesTeacher' : 'launch.confirm.yes')}
          </Button>
          <Button
            full
            variant="secondary"
            disabled={busy}
            onClick={() => void switchAccount()}
          >
            {t('launch.otherAccount')}
          </Button>
        </div>
        <p className="sm muted">{t('launch.confirm.hint', { lms })}</p>
      </LtiFrame>
    );
  }
  if (view.step === 'mismatch')
    return (
      <LtiFrame title={t('launch.mismatch.title')}>
        <dl className="lti-pair">
          <div>
            <dt className="sm muted">{t('launch.mismatch.signedIn')}</dt>
            <dd>{me?.email}</dd>
          </div>
        </dl>
        <p role="alert">{view.message}</p>
        <div className="lti-actions">
          <Button full icon={LogIn} onClick={() => void switchAccount()}>
            {t('launch.mismatch.login')}
          </Button>
          <Button full variant="ghost" to={P.enter}>
            {t('launch.mismatch.home')}
          </Button>
        </div>
        <p className="sm muted">{t('launch.mismatch.hint')}</p>
      </LtiFrame>
    );
  if (view.step === 'failed')
    return (
      <LtiFrame title={t('launch.failed')}>
        <p role="alert">{view.message}</p>
        <div className="lti-actions">
          {!view.expired && (
            <>
              <Button full onClick={() => void start()}>
                {t('launch.retry')}
              </Button>
              <Button
                full
                variant="secondary"
                onClick={() => void switchAccount()}
              >
                {t('launch.otherAccount')}
              </Button>
            </>
          )}
          <Button full variant="ghost" to={P.enter}>
            {t('launch.mismatch.home')}
          </Button>
        </div>
      </LtiFrame>
    );
  return (
    <LtiFrame
      title={
        view.platform
          ? t('launch.openingFrom', { platform: view.platform })
          : t('launch.opening')
      }
    />
  );
}
