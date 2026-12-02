'use client';

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from '@/lib/router';
import {
  EMAIL_OTP_LENGTH,
  cleanEmailCode,
  isSupabaseConfigured,
  resendVerificationEmail,
  resetPasswordForEmail,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
  verifyEmailCode,
} from '@/lib/supabase';
import type { MeResponse } from '@aquora/contracts';
import { RefreshCw } from 'lucide-react';
import {
  Button,
  IllKeyRing,
  IllMailBoat,
  IllServerError,
  Notice,
  TextField,
  toast,
} from '../../ui';
import { devBypassEnabled, setDevAccountId } from '@/lib/api';
import { DEV_ACCOUNTS, DEV_LOGIN_PASSWORD } from '@/lib/devAccounts';
import { useMe, useSession } from '@/lib/session';
import { P } from '../../routes';
import { Frame, safeReturnTo } from './Frame';
import { ACCOUNT_LIMITS } from '@aquora/contracts';
import { captchaPending, useCaptcha } from './Turnstile';
import { tr, useT } from '../../lib/i18n';
import { aAuth } from '../../lib/i18n/messages/a-auth';
import { common } from '../../lib/i18n/messages/common';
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

/**
 * Lỗi khi nhập mã email. Supabase trả cùng một lỗi `otp_expired` ("Token has expired or is invalid")
 * cho mã sai và mã hết hạn, nên một câu nói cả hai và gợi ý gửi lại mã.
 */
function codeError(err: unknown) {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (
    code === 'otp_expired' ||
    msg.includes('expired') ||
    msg.includes('invalid')
  )
    return tr(aAuth, 'code.invalid');
  return authError(err, tr(aAuth, 'code.failed'));
}

/** Trang sau đăng nhập khi không có returnTo: người chỉ là Người học thì về trang học, còn lại về trang vào. */
function landingFor(me: MeResponse) {
  return me.memberships.length > 0 &&
    me.memberships.every((m) => m.role === 'LEARNER')
    ? P.learnerHome
    : home();
}

/** Đếm ngược tới lúc được gửi lại email; `restart` đặt lại từ đầu. */
function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, () => setLeft(seconds)] as const;
}

/** Ô nhập mã trong email: bàn phím số trên điện thoại, trình duyệt gợi ý mã từ hộp thư, dán "123 456" vẫn nhận. */
function CodeField({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (code: string) => void;
}) {
  const t = useT(aAuth);
  return (
    <TextField
      label={t('code.label')}
      hint={t('code.hint', { n: EMAIL_OTP_LENGTH })}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      placeholder={'0'.repeat(EMAIL_OTP_LENGTH)}
      value={value}
      error={error}
      onChange={(e) => onChange(cleanEmailCode(e.target.value))}
      style={{
        fontSize: 24,
        letterSpacing: '0.4em',
        textAlign: 'center',
        fontVariantNumeric: 'tabular-nums',
      }}
    />
  );
}

/** C-04 Đăng nhập: quay về đúng đường dẫn sau đăng nhập (returnTo). */
export function LoginPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const returnTo = safeReturnTo(sp.get('returnTo'));
  const load = useSession((s) => s.load);
  const waking = useSession((s) => s.waking);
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
      // Lỗi cụ thể từ phiên (ví dụ máy chủ chưa phản hồi sau khi đã thử lại), không có thì câu chung.
      setError(useSession.getState().error || tr(aAuth, 'login.loadFailed'));
      return false;
    }
    nav(returnTo ?? landingFor(me), { replace: true });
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
      art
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
      art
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

/**
 * C-03 Xác minh email [SCRUM-230]: nhập mã trong email là cách chính (đúng mã thì đăng nhập luôn);
 * liên kết trong email vẫn dùng được, kể cả mở ở máy khác. Gửi lại sau đếm ngược.
 */
export function VerifyEmailPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const me = useMe();
  const load = useSession((s) => s.load);
  const [failed, setFailed] = useState(false);
  const email = sp.get('email') ?? me?.email ?? 'ban@hcmus.edu.vn';
  const [left, restartCountdown] = useCountdown(RESEND_SECONDS);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [verifying, setVerifying] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);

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
    setCode('');
    setCodeErr('');
    toast(tr(aAuth, 'verify.resent'));
    restartCountdown();
  };

  /** Đúng mã: Supabase đánh dấu email đã xác minh và tạo phiên; tải hồ sơ rồi vào app như khi đăng nhập. */
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeErr('');
    if (code.length !== EMAIL_OTP_LENGTH) {
      setCodeErr(t('code.incomplete', { n: EMAIL_OTP_LENGTH }));
      return;
    }
    if (!isSupabaseConfigured()) {
      toast(notConfigured(), 'danger');
      return;
    }
    setVerifying(true);
    try {
      await verifyEmailCode(email, code, 'email');
    } catch (err: unknown) {
      setCodeErr(codeError(err));
      setVerifying(false);
      return;
    }
    try {
      const profile = await load();
      toast(tr(aAuth, 'verify.verified'));
      nav(profile ? landingFor(profile) : P.login(), { replace: true });
    } finally {
      setVerifying(false);
    }
  };

  // Đã bấm liên kết trong email (có thể ở máy khác): liên kết xác minh xong thì mở trang đăng nhập.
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
          <IllServerError size={128} />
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
          padding: '16px 0 0',
          textAlign: 'center',
        }}
      >
        <IllMailBoat size={120} />
        <h1 className="h3">{t('verify.heading')}</h1>
        <p className="muted">
          {t('verify.sentBefore', { n: EMAIL_OTP_LENGTH })}
          <br />
          <span className="md" style={{ color: 'var(--foreground)' }}>
            {email}
          </span>
          {t('verify.sentAfter')}
        </p>
      </div>
      <form
        onSubmit={verify}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <CodeField
          value={code}
          error={codeErr}
          onChange={(v) => {
            setCode(v);
            if (codeErr) setCodeErr('');
          }}
        />
        <Button type="submit" full disabled={verifying}>
          {verifying ? t('verify.verifying') : t('verify.verify')}
        </Button>
      </form>
      {left <= 0 && captcha.widget}
      <Button variant="secondary" full disabled={left > 0} onClick={resend}>
        {t('verify.resend')}
      </Button>
      {left > 0 && (
        <p className="cap muted num" style={{ textAlign: 'center' }}>
          {t('verify.resendIn', { time: mm })}
        </p>
      )}
      <Button variant="ghost" full onClick={confirm}>
        {t('verify.done')}
      </Button>
    </Frame>
  );
}

/**
 * C-05 Quên mật khẩu [SCRUM-230]: nhập email, nhận email có mã và liên kết đặt lại; bước sau nhập mã,
 * đúng mã thì có phiên khôi phục và sang trang đặt mật khẩu mới. Liên kết trong email vẫn dùng được.
 */
export function ForgotPage() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [left, restartCountdown] = useCountdown(RESEND_SECONDS);
  const captcha = useCaptcha();
  const t = useT(aAuth);
  const cleanEmail = email.trim().toLowerCase();
  const back = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={P.login()}>{t('forgot.back')}</Link>
    </p>
  );

  /** Gửi (hoặc gửi lại) email đặt lại; trả về true khi đã gửi. */
  const send = async () => {
    if (!isSupabaseConfigured()) {
      toast(notConfigured(), 'danger');
      return false;
    }
    try {
      await resetPasswordForEmail(cleanEmail, captcha.token);
    } catch (err: unknown) {
      // NFR-06: không ghi mật khẩu hay token ra console.
      toast(authError(err, tr(aAuth, 'forgot.sendFailed')), 'danger');
      return false;
    } finally {
      captcha.reset();
    }
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      if (await send()) {
        setSent(true);
        restartCountdown();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    if (!captcha.ready) {
      toast(captchaPending(), 'danger');
      return;
    }
    if (await send()) {
      setCode('');
      setCodeErr('');
      toast(tr(aAuth, 'forgot.resent'));
      restartCountdown();
    }
  };

  /** Đúng mã: Supabase tạo phiên khôi phục (như khi bấm liên kết), trang đặt mật khẩu mới dùng phiên này. */
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeErr('');
    if (code.length !== EMAIL_OTP_LENGTH) {
      setCodeErr(t('code.incomplete', { n: EMAIL_OTP_LENGTH }));
      return;
    }
    if (!isSupabaseConfigured()) {
      toast(notConfigured(), 'danger');
      return;
    }
    setVerifying(true);
    try {
      await verifyEmailCode(cleanEmail, code, 'recovery');
    } catch (err: unknown) {
      setCodeErr(codeError(err));
      setVerifying(false);
      return;
    }
    setVerifying(false);
    nav(P.reset, { replace: true });
  };

  const changeEmail = () => {
    setSent(false);
    setCode('');
    setCodeErr('');
  };

  if (sent) {
    const mm = `00:${String(left).padStart(2, '0')}`;
    return (
      <Frame title={t('forgot.title')} brand footer={back}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            padding: '16px 0 0',
            textAlign: 'center',
          }}
        >
          <IllMailBoat size={120} />
          <h1 className="h3">{t('forgot.sentHeading')}</h1>
          <p className="muted">
            {t('forgot.sentText', { email: cleanEmail, n: EMAIL_OTP_LENGTH })}
          </p>
        </div>
        <form
          onSubmit={verify}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <CodeField
            value={code}
            error={codeErr}
            onChange={(v) => {
              setCode(v);
              if (codeErr) setCodeErr('');
            }}
          />
          <Button type="submit" full disabled={verifying}>
            {verifying ? t('forgot.verifying') : t('forgot.verify')}
          </Button>
        </form>
        {left <= 0 && captcha.widget}
        <Button variant="secondary" full disabled={left > 0} onClick={resend}>
          {t('forgot.resend')}
        </Button>
        {left > 0 && (
          <p className="cap muted num" style={{ textAlign: 'center' }}>
            {t('verify.resendIn', { time: mm })}
          </p>
        )}
        <Button variant="ghost" full onClick={changeEmail}>
          {t('forgot.changeEmail')}
        </Button>
      </Frame>
    );
  }

  return (
    <Frame title={t('forgot.title')} brand footer={back}>
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <IllKeyRing size={104} />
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

/** C-05 (bước 2) Đặt mật khẩu mới sau khi bấm liên kết hoặc nhập đúng mã trong email (đã có phiên khôi phục). */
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
