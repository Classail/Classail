'use client';

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from '@/lib/router';
import {
  isSupabaseConfigured,
  resendVerificationEmail,
  resetPasswordForEmail,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
} from '@/lib/supabase';
import { Mail, MailX, RefreshCw } from 'lucide-react';
import { Button, Ic, Notice, TextField, toast } from '../../ui';
import { devBypassEnabled, setDevAccountId } from '@/lib/api';
import { DEV_ACCOUNTS, DEV_LOGIN_PASSWORD } from '@/lib/devAccounts';
import { useMe, useSession } from '@/lib/session';
import { P } from '../../routes';
import { Frame, StatusIcon, safeReturnTo } from './Frame';
import { ACCOUNT_LIMITS } from '@aquora/contracts';
import { captchaPending, useCaptcha } from './Turnstile';
import { tr, useT } from '../../lib/i18n';
import { aAuth } from '../../lib/i18n/messages/a-auth';
import { gPrivacy } from '../../lib/i18n/messages/g-privacy';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emailFormat = () => tr(aAuth, 'error.emailFormat');

/** Không có returnTo thì về trang vào; người dùng tự chọn giao diện vai trò từ đó. */
const home = () => P.enter;

const notConfigured = () => tr(aAuth, 'error.notConfigured');

/** Lỗi Supabase Auth (tiếng Anh) sang câu cho người dùng theo ngôn ngữ đang chọn. */
function authError(err: unknown, fallback: string) {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (msg.includes('email not confirmed'))
    return tr(aAuth, 'error.emailNotConfirmed');
  if (
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_grant')
  )
    return tr(aAuth, 'error.invalidCredentials');
  if (msg.includes('already registered') || msg.includes('user already exists'))
    return tr(aAuth, 'error.alreadyRegistered');
  if (msg.includes('rate limit') || msg.includes('too many'))
    return tr(aAuth, 'error.rateLimited');
  if (msg.includes('password')) return tr(aAuth, 'error.weakPassword');
  if (msg.includes('fetch')) return tr(aAuth, 'error.network');
  return fallback;
}

/** C-04 Đăng nhập: quay về đúng đường dẫn sau đăng nhập (returnTo). */
export function LoginPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const returnTo = safeReturnTo(sp.get('returnTo'));
  const load = useSession((s) => s.load);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);

  /** Sau khi có phiên: tải hồ sơ từ /me rồi về trang đang mở dở. */
  const finish = async () => {
    const me = await load();
    if (!me) {
      setError(tr(aAuth, 'login.loadFailed'));
      return false;
    }
    const defaultHome =
      me.memberships.length > 0 &&
      me.memberships.every((m) => m.role === 'LEARNER')
        ? P.learnerHome
        : home();
    nav(returnTo ?? defaultHome, { replace: true });
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setEmailError(emailFormat());
      return;
    }
    if (!isSupabaseConfigured()) {
      setError(
        devBypassEnabled() ? tr(aAuth, 'login.noSupabaseDev') : notConfigured(),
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
      setError(authError(err, tr(aAuth, 'error.invalidCredentials')));
    } finally {
      setSubmitting(false);
    }
  };

  /** Đăng nhập nhanh bằng tài khoản seed qua Supabase (chỉ khi đặt NEXT_PUBLIC_DEV_LOGIN_PASSWORD). */
  const quickLogin = async (devEmail: string) => {
    setError('');
    setEmailError('');
    if (!isSupabaseConfigured()) {
      setError(notConfigured());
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
      setError(authError(err, tr(aAuth, 'login.devAccountMissing')));
    } finally {
      setSubmitting(false);
    }
  };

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

  return (
    <Frame
      title={t('login.title')}
      brand
      footer={
        <p className="sm" style={{ textAlign: 'center' }}>
          {t('login.noAccount')}{' '}
          <Link to={P.register}>{t('login.signUp')}</Link>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('login.title')}</h1>
        {returnTo && <Notice tone="info" title={t('login.returnNotice')} />}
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
          <Link className="sm" to={P.forgot}>
            {t('login.forgot')}
          </Link>
        </div>
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? t('login.submitting') : t('login.submit')}
        </Button>
      </form>
      {(devBypassEnabled() || DEV_LOGIN_PASSWORD) && (
        <section
          aria-label={t('login.devAccounts')}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <Notice tone="warning" title={t('login.devTitle')}>
            {devBypassEnabled()
              ? t('login.devText')
              : t('login.devTextPassword')}
          </Notice>
          {DEV_ACCOUNTS.map((a) => (
            <Button
              key={a.id}
              variant="secondary"
              full
              disabled={submitting}
              onClick={() =>
                void (devBypassEnabled() ? devLogin(a.id) : quickLogin(a.email))
              }
            >
              {/* Màn hẹp: cắt bớt ghi chú thay vì đẩy trang tràn ngang; rê chuột xem đủ. */}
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
    </Frame>
  );
}

/** C-02 Đăng ký [SCRUM-20]: không chọn vai trò (BR-01, BR-TEA-01, Q04, RB-31); một tài khoản dùng chung cho mọi lớp và tổ chức. */
export function RegisterPage() {
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '', name: '' });
  const [err, setErr] = useState({ email: '', password: '', name: '' });
  const [submitting, setSubmitting] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);
  const tp = useT(gPrivacy);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { email: '', password: '', name: '' };
    const email = f.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) next.email = emailFormat();
    if (f.password.length < 8) next.password = t('error.passwordShort');
    if (!f.name.trim() || f.name.trim().length > ACCOUNT_LIMITS.nameMaxLength)
      next.name = t('error.nameInvalid', {
        max: ACCOUNT_LIMITS.nameMaxLength,
      });
    setErr(next);
    if (next.email || next.password || next.name) return;

    if (!isSupabaseConfigured()) {
      toast(notConfigured(), 'danger');
      return;
    }
    if (!captcha.ready) {
      toast(captchaPending(), 'danger');
      return;
    }
    setSubmitting(true);
    try {
      await signUpWithPassword(f.name, email, f.password, captcha.token);
      nav(P.verifyEmail(email));
    } catch (e) {
      captcha.reset();
      const msg = authError(e, tr(aAuth, 'register.failed'));
      if (msg === tr(aAuth, 'error.alreadyRegistered'))
        setErr({ ...next, email: msg });
      else toast(msg, 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Frame
      title={t('register.title')}
      brand
      footer={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="sm" style={{ textAlign: 'center' }}>
            {t('register.haveAccount')}{' '}
            <Link to={P.login()}>{t('register.signIn')}</Link>
          </p>
          <p className="sm muted" style={{ textAlign: 'center' }}>
            {t('register.orgBefore')}{' '}
            <Link to={P.orgCreate}>{t('register.orgLink')}</Link>.
          </p>
        </div>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('register.heading')}</h1>
        <TextField
          label={t('field.email')}
          type="email"
          autoComplete="email"
          placeholder={t('emailPlaceholder')}
          value={f.email}
          error={err.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <TextField
          label={t('field.password')}
          type="password"
          autoComplete="new-password"
          hint={t('field.passwordHint')}
          value={f.password}
          error={err.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
        <TextField
          label={t('field.name')}
          autoComplete="name"
          placeholder={t('field.namePlaceholder')}
          value={f.name}
          error={err.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? t('register.submitting') : t('register.submit')}
        </Button>
        <p className="sm muted">{t('register.note')}</p>
        <p className="sm muted">
          {tp('register.before')}{' '}
          <Link to="/terms">{tp('register.terms')}</Link> {tp('register.and')}{' '}
          <Link to="/privacy">{tp('register.privacy')}</Link>.
        </p>
      </form>
    </Frame>
  );
}

const RESEND_SECONDS = 45;

/** C-03 Xác minh email: chờ xác minh, gửi lại sau đếm ngược; nút mô phỏng việc bấm liên kết trong email. */
export function VerifyEmailPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const me = useMe();
  const [failed, setFailed] = useState(false);
  const email = sp.get('email') ?? me?.email ?? 'ban@hcmus.edu.vn';
  const [left, setLeft] = useState(RESEND_SECONDS);
  const captcha = useCaptcha();
  const t = useT(aAuth);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const links = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={P.register}>{t('verify.changeEmail')}</Link> ·{' '}
      <Link to={P.login()}>{t('verify.signIn')}</Link>
    </p>
  );

  const resend = async () => {
    if (!isSupabaseConfigured()) {
      toast(notConfigured(), 'danger');
      return;
    }
    if (!captcha.ready) {
      toast(captchaPending(), 'danger');
      return;
    }
    try {
      await resendVerificationEmail(email, captcha.token);
    } catch (err: unknown) {
      captcha.reset();
      setFailed(true);
      toast(authError(err, tr(aAuth, 'verify.sendFailed')), 'danger');
      return;
    }
    captcha.reset();
    setFailed(false);
    toast(tr(aAuth, 'verify.resent'));
    setLeft(RESEND_SECONDS);
  };
  // Liên kết trong email xác minh xong thì mở trang đăng nhập; nút này cho người đã bấm liên kết ở máy khác.
  const confirm = () => nav(me ? home() : P.login(), { replace: true });
  const mm = `00:${String(left).padStart(2, '0')}`;

  if (failed)
    return (
      <Frame title={t('verify.title')} center footer={links}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            textAlign: 'center',
          }}
        >
          <StatusIcon tone="danger">
            <Ic i={MailX} size={28} />
          </StatusIcon>
          <h1 className="h3">{t('verify.failedHeading')}</h1>
          <p className="muted">{t('verify.failedText', { email })}</p>
        </div>
        {captcha.widget}
        <Button full icon={RefreshCw} onClick={resend}>
          {t('verify.resend')}
        </Button>
      </Frame>
    );

  return (
    <Frame title={t('verify.title')} brand footer={links}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          padding: '16px 0',
          textAlign: 'center',
        }}
      >
        <StatusIcon>
          <Ic i={Mail} size={28} />
        </StatusIcon>
        <h1 className="h3">{t('verify.heading')}</h1>
        <p className="muted">
          {t('verify.sentBefore')}
          <br />
          <span className="md" style={{ color: 'var(--foreground)' }}>
            {email}
          </span>
          {t('verify.sentAfter')}
        </p>
      </div>
      {left <= 0 && captcha.widget}
      <Button variant="secondary" full disabled={left > 0} onClick={resend}>
        {t('verify.resend')}
      </Button>
      {left > 0 && (
        <p className="cap muted num" style={{ textAlign: 'center' }}>
          {t('verify.resendIn', { time: mm })}
        </p>
      )}
      <Button full onClick={confirm}>
        {t('verify.done')}
      </Button>
    </Frame>
  );
}

/** C-05 Quên mật khẩu: nhập email, nhận liên kết đặt lại có hiệu lực 30 phút. */
export function ForgotPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);
  const back = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={P.login()}>{t('forgot.back')}</Link>
    </p>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError(emailFormat());
      return;
    }
    setError('');
    if (!captcha.ready) {
      setError(captchaPending());
      return;
    }

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured()) {
        toast(notConfigured(), 'danger');
        return;
      }
      try {
        await resetPasswordForEmail(cleanEmail, captcha.token);
      } catch (err: unknown) {
        captcha.reset();
        // NFR-06: không ghi mật khẩu hay token ra console.
        toast(authError(err, tr(aAuth, 'forgot.sendFailed')), 'danger');
        return;
      }
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (sent)
    return (
      <Frame title={t('forgot.title')} brand footer={back}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            padding: '16px 0',
            textAlign: 'center',
          }}
        >
          <StatusIcon>
            <Ic i={Mail} size={28} />
          </StatusIcon>
          <h1 className="h3">{t('forgot.sentHeading')}</h1>
          <p className="muted">
            {t('forgot.sentText', { email: email.trim() })}
          </p>
        </div>
      </Frame>
    );

  return (
    <Frame title={t('forgot.title')} brand footer={back}>
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('forgot.heading')}</h1>
        <p className="muted">{t('forgot.intro')}</p>
        <TextField
          label={t('field.email')}
          type="email"
          placeholder={t('emailPlaceholder')}
          value={email}
          error={error}
          onChange={(e) => setEmail(e.target.value)}
        />
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? t('forgot.submitting') : t('forgot.submit')}
        </Button>
      </form>
    </Frame>
  );
}

/** C-05 (bước 2) Đặt mật khẩu mới sau khi bấm liên kết trong email. */
export function ResetPasswordPage() {
  const nav = useNavigate();
  const [f, setF] = useState({ password: '', again: '' });
  const [err, setErr] = useState({ password: '', again: '' });
  const [submitting, setSubmitting] = useState(false);
  const t = useT(aAuth);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { password: '', again: '' };
    if (f.password.length < 8) next.password = t('error.passwordShort');
    if (f.again !== f.password) next.again = t('error.passwordMismatch');
    setErr(next);
    if (next.password || next.again) return;

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured()) {
        toast(notConfigured(), 'danger');
        return;
      }
      try {
        await updatePassword(f.password);
      } catch (err: unknown) {
        toast(authError(err, tr(aAuth, 'reset.expired')), 'danger');
        return;
      }

      toast(tr(aAuth, 'reset.done'));
      nav(P.login(), { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Frame
      title={t('reset.title')}
      brand
      footer={
        <p className="sm" style={{ textAlign: 'center' }}>
          <Link to={P.login()}>{t('reset.back')}</Link>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('reset.heading')}</h1>
        <TextField
          label={t('field.newPassword')}
          type="password"
          autoComplete="new-password"
          hint={t('field.passwordHint')}
          value={f.password}
          error={err.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
        <TextField
          label={t('field.passwordAgain')}
          type="password"
          autoComplete="new-password"
          value={f.again}
          error={err.again}
          onChange={(e) => setF({ ...f, again: e.target.value })}
        />
        <Button type="submit" full disabled={submitting}>
          {submitting ? t('reset.submitting') : t('reset.submit')}
        </Button>
      </form>
    </Frame>
  );
}
