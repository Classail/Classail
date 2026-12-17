'use client';

import { useEffect, useState } from 'react';
import { Button, Notice, TextField } from '@classail/ui';
import { captchaPending, useCaptcha } from '@classail/ui/turnstile';
import { devBypassEnabled, setDevAccountId } from '@classail/web-core/api';
import {
  DEV_ACCOUNTS,
  DEV_LOGIN_PASSWORD,
} from '@classail/web-core/dev-accounts';
import { tr, useT } from '@classail/web-core/i18n';
import { aAuth } from '@classail/web-core/i18n/messages/a-auth';
import { common } from '@classail/web-core/i18n/messages/common';
import { safeReturnTo } from '@classail/web-core/return-to';
import { useNavigate, useSearchParams } from '@classail/web-core/router';
import { useSession } from '@classail/web-core/session';
import {
  authErrorMessage,
  isSupabaseConfigured,
  signInWithPassword,
} from '@classail/web-core/supabase';
import { CenterFrame } from '../components/CenterFrame';
import { admin } from '../messages/admin';
import { P, WEB } from '../routes';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Tài khoản mẫu hiện ở đây: quản trị nền tảng, và quản trị tổ chức để thử trang không có quyền (họ làm việc ở web). */
const DEV_EMAILS: readonly string[] = [
  'vanhanh@hcmus.edu.vn',
  'vinh.lq@hcmus.edu.vn',
];
const devAccounts = DEV_ACCOUNTS.filter((a) => DEV_EMAILS.includes(a.email));

/**
 * Đăng nhập trang quản trị: email và mật khẩu Supabase như web (cùng tài khoản, cùng CAPTCHA), không có đăng ký.
 * Quên mật khẩu, đăng ký sang web. Đã đăng nhập thì về trang đang mở dở hoặc trang đầu theo quyền; tài khoản không
 * có quyền quản trị thấy trang giải thích ở đó (RequireAnyAdmin).
 */
export function LoginPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const returnTo = safeReturnTo(sp.get('returnTo'));
  const status = useSession((s) => s.status);
  const load = useSession((s) => s.load);
  const waking = useSession((s) => s.waking);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);
  const ta = useT(admin);
  const target = returnTo ?? P.home;

  // Mở /login khi đã có phiên (bấm lại liên kết cũ): về thẳng trang quản trị.
  useEffect(() => {
    if (status === 'ready' && !submitting) nav(target, { replace: true });
  }, [status, submitting, nav, target]);

  /** Sau khi có phiên: tải hồ sơ từ /me rồi về trang đang mở dở. */
  const finish = async () => {
    const me = await load();
    if (!me) {
      setError(useSession.getState().error || tr(aAuth, 'login.loadFailed'));
      return false;
    }
    nav(target, { replace: true });
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setEmailError(tr(aAuth, 'error.emailFormat'));
      return;
    }
    if (!isSupabaseConfigured()) {
      setError(
        devBypassEnabled()
          ? tr(aAuth, 'login.noSupabaseDev')
          : tr(aAuth, 'error.notConfigured'),
      );
      return;
    }
    if (!captcha.ready) {
      setError(captchaPending());
      return;
    }
    setSubmitting(true);
    try {
      await signInWithPassword(cleanEmail, password, captcha.token);
      await finish();
    } catch (err) {
      captcha.reset();
      setError(authErrorMessage(err, tr(aAuth, 'error.invalidCredentials')));
    } finally {
      setSubmitting(false);
    }
  };

  /** Đăng nhập nhanh bằng tài khoản seed qua Supabase (chỉ khi đặt NEXT_PUBLIC_DEV_LOGIN_PASSWORD). */
  const quickLogin = async (devEmail: string) => {
    setError('');
    setEmailError('');
    if (!isSupabaseConfigured()) {
      setError(tr(aAuth, 'error.notConfigured'));
      return;
    }
    if (!captcha.ready) {
      setError(captchaPending());
      return;
    }
    setEmail(devEmail);
    setSubmitting(true);
    try {
      await signInWithPassword(devEmail, DEV_LOGIN_PASSWORD, captcha.token);
      await finish();
    } catch (err) {
      captcha.reset();
      setError(authErrorMessage(err, tr(aAuth, 'login.devAccountMissing')));
    } finally {
      setSubmitting(false);
    }
  };

  /** Máy dev không có Supabase (AUTH_DEV_BYPASS): chọn tài khoản mẫu, API nhận qua header. */
  const devLogin = async (id: string) => {
    setError('');
    setSubmitting(true);
    setDevAccountId(id);
    try {
      if (!(await finish())) {
        setDevAccountId(null);
        setError(tr(aAuth, 'login.devAccountMissing'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const showDev = devBypassEnabled() || DEV_LOGIN_PASSWORD !== '';

  return (
    <CenterFrame
      footer={
        <p className="sm muted" style={{ textAlign: 'center' }}>
          {ta('login.notAdminHint')} <a href={WEB.home}>{ta('login.toWeb')}</a>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1 className="h3">{ta('login.title')}</h1>
          <p className="sm muted">{ta('login.sub')}</p>
        </div>
        {returnTo && <Notice tone="info" title={t('login.returnNotice')} />}
        {waking && (
          <Notice tone="info" title={tr(common, 'error.serverWaking')} />
        )}
        <TextField
          label={t('field.email')}
          type="email"
          autoComplete="username"
          value={email}
          error={emailError}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label={t('field.password')}
          type="password"
          autoComplete="current-password"
          value={password}
          error={error}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <a className="sm" href={WEB.forgot}>
            {t('login.forgot')}
          </a>
        </div>
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? t('login.submitting') : t('login.submit')}
        </Button>
      </form>
      {showDev && (
        <section
          aria-label={t('login.devAccounts')}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <Notice tone="warning" title={t('login.devTitle')}>
            {devBypassEnabled()
              ? t('login.devText')
              : t('login.devTextPassword')}
          </Notice>
          {devAccounts.map((a) => (
            <Button
              key={a.id}
              variant="secondary"
              full
              disabled={submitting}
              onClick={() =>
                void (devBypassEnabled() ? devLogin(a.id) : quickLogin(a.email))
              }
            >
              <span
                title={`${a.name} · ${a.note}`}
                style={{
                  minWidth: 0,
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {a.name} · {a.note}
              </span>
            </Button>
          ))}
        </section>
      )}
    </CenterFrame>
  );
}
