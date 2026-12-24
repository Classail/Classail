'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from '@classail/web-core/router';
import {
  EMAIL_OTP_LENGTH,
  authErrorMessage as authError,
  cleanEmailCode,
  isOAuthProviderEnabled,
  isSupabaseConfigured,
  resendVerificationEmail,
  resetPasswordForEmail,
  getSupabase,
  signInWithOAuth,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  updatePassword,
  verifyEmailCode,
} from '@classail/web-core/supabase';
import type { MeResponse } from '@classail/contracts';
import { RefreshCw } from 'lucide-react';
import {
  Button,
  IllKeyRing,
  IllMailBoat,
  IllServerError,
  Notice,
  TextField,
  toast,
} from '@classail/ui';
import { devBypassEnabled, setDevAccountId } from '@classail/web-core/api';
import {
  DEV_ACCOUNTS,
  DEV_LOGIN_PASSWORD,
} from '@classail/web-core/dev-accounts';
import { isAdminAccount, useMe, useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { Frame, keepAuthFrame } from './Frame';
import { useIsMobile } from '../../lib/useIsMobile';
import { safeReturnTo } from '@classail/web-core/return-to';
import { ACCOUNT_LIMITS } from '@classail/contracts';
import { captchaPending, useCaptcha } from '@classail/ui/turnstile';
import { tr, useT } from '@classail/web-core/i18n';
import { aAuth } from '@classail/web-core/i18n/messages/a-auth';
import { common } from '@classail/web-core/i18n/messages/common';
import { gPrivacy } from '../../lib/i18n/messages/g-privacy';
import { FEATURES } from '../../lib/features';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emailFormat = () => tr(aAuth, 'error.emailFormat');

/** Không có returnTo thì về trang vào; người dùng tự chọn giao diện vai trò từ đó. */
const home = () => P.enter;

const notConfigured = () => tr(aAuth, 'error.notConfigured');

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

/** Chữ G bốn màu của Google: giữ màu thương hiệu ở mọi chế độ. */
function GoogleMark() {
  return (
    <svg
      viewBox="0 0 48 48"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/** Bốn ô vuông của Microsoft: giữ màu thương hiệu ở mọi chế độ. */
function MicrosoftMark() {
  return (
    <svg
      viewBox="0 0 21 21"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

/**
 * Hai nút SSO dùng chung cho đăng nhập và đăng ký (F65). Nhà cung cấp chưa bật trên Supabase thì bấm chỉ báo đang phát
 * triển, không chuyển trang (SCRUM-388).
 */
function SsoButtons({ returnTo }: { returnTo?: string }) {
  const t = useT(aAuth);
  const [busy, setBusy] = useState(false);
  /** Đang chuyển tới nhà cung cấp này. */
  const [provider, setProvider] = useState<'google' | 'azure' | null>(null);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const start = async (next: 'google' | 'azure') => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const enabled = await isOAuthProviderEnabled(next);
      // Trong lúc chờ, người dùng đã sang trang khác hay đăng nhập bằng email: không kéo họ sang nhà cung cấp nữa.
      if (!mounted.current) return;
      if (!enabled) {
        toast(tr(common, 'inDevelopment'), 'info');
        setBusy(false);
        return;
      }
      setProvider(next);
      await signInWithOAuth(next, returnTo);
    } catch (cause) {
      setError(authError(cause, t('sso.failed')));
      setProvider(null);
      setBusy(false);
    }
  };
  return (
    <>
      <div className="auth-sso">
        <Button
          type="button"
          variant="secondary"
          full
          disabled={busy}
          onClick={() => void start('google')}
        >
          <GoogleMark />
          {provider === 'google' ? t('sso.googleRedirect') : t('sso.google')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          full
          disabled={busy}
          onClick={() => void start('azure')}
        >
          <MicrosoftMark />
          {provider === 'azure'
            ? t('sso.microsoftRedirect')
            : t('sso.microsoft')}
        </Button>
      </div>
      {error && <Notice tone="danger" title={error} />}
      <p className="auth-or">{t('sso.or')}</p>
    </>
  );
}

/** C-04 Đăng nhập: quay về đúng đường dẫn sau đăng nhập (returnTo). */
export function LoginPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const returnTo = safeReturnTo(sp.get('returnTo'));
  const load = useSession((s) => s.load);
  const waking = useSession((s) => s.waking);
  // Phiên vừa bị kết thúc vì tài khoản bị khoá (RB-118): hiện câu máy chủ trả thay vì màn lỗi.
  const notice = useSession((s) => s.notice);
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
      const { notice: ended, error: failed } = useSession.getState();
      setError(ended || failed || tr(aAuth, 'login.loadFailed'));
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
          <Link
            to={returnTo ? P.registerFor(returnTo) : P.register}
            onClick={keepAuthFrame}
          >
            {t('login.signUp')}
          </Link>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('login.title')}</h1>
        <SsoButtons returnTo={returnTo ?? undefined} />
        {notice && !error ? (
          <Notice tone="danger" title={notice} />
        ) : (
          returnTo && <Notice tone="info" title={t('login.returnNotice')} />
        )}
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
          <Link className="sm tap-link" to={P.forgot}>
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
  const [sp] = useSearchParams();
  // Đến từ nút Chơi quiz công khai (RB-129): xác minh email xong thì về đúng trang đó.
  const returnTo = safeReturnTo(sp.get('returnTo')) ?? undefined;
  const [f, setF] = useState({ email: '', password: '', name: '' });
  const [err, setErr] = useState({ email: '', password: '', name: '' });
  const [submitting, setSubmitting] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);
  const tp = useT(gPrivacy);
  const mobile = useIsMobile();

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
      nav(P.verifyEmail(email, returnTo));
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

  // Gợi ý đăng ký tổ chức (A-01): desktop ở cuối form cạnh liên kết Đăng nhập; mobile ngay dưới nút Tạo tài khoản,
  // trong phần cuộn, vì thanh đáy chỉ giữ liên kết Đăng nhập (C-02 mobile).
  const orgHint = FEATURES.organizations && (
    <p className="sm muted" style={{ textAlign: 'center' }}>
      {t('register.orgBefore')}{' '}
      <Link to={P.orgCreate}>{t('register.orgLink')}</Link>.
    </p>
  );

  return (
    <Frame
      art
      title={t('register.title')}
      brand
      footer={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="sm" style={{ textAlign: 'center' }}>
            {t('register.haveAccount')}{' '}
            <Link to={P.login(returnTo)} onClick={keepAuthFrame}>
              {t('register.signIn')}
            </Link>
          </p>
          {!mobile && orgHint}
        </div>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">{t('register.heading')}</h1>
        <SsoButtons returnTo={returnTo} />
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
        <p className="sm muted">
          {tp('register.before')}{' '}
          <Link to="/terms">{tp('register.terms')}</Link> {tp('register.and')}{' '}
          <Link to="/privacy">{tp('register.privacy')}</Link>.
        </p>
        {mobile && orgHint}
      </form>
    </Frame>
  );
}

/** Nhận phiên Supabase sau khi người dùng xác thực ở Google hoặc Microsoft (F65). */
export function OAuthCallbackPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const returnTo = safeReturnTo(sp.get('returnTo'));
  const callbackError = sp.get('error_description') ?? sp.get('error');
  const load = useSession((s) => s.load);
  const started = useRef(false);
  const [error, setError] = useState('');
  const t = useT(aAuth);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let active = true;
    const complete = async () => {
      try {
        if (callbackError) throw new Error(t('callback.failed'));
        const supabase = getSupabase();
        if (!supabase) throw new Error(notConfigured());
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) throw new Error(t('callback.failed'));

        const me = await load();
        if (!me) {
          const state = useSession.getState();
          if (state.errorCode === 'REGULAR_ACCOUNT_ONLY') {
            await state.signOut('local');
            throw new Error(t('callback.adminOnly'));
          }
          const message = state.error;
          throw new Error(message || t('callback.failed'));
        }
        if (isAdminAccount(me)) {
          await signOut('local');
          throw new Error(t('callback.adminOnly'));
        }
        nav(returnTo ?? landingFor(me), { replace: true });
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : t('callback.failed'),
          );
        }
      }
    };
    void complete();
    return () => {
      active = false;
      started.current = false;
    };
  }, [callbackError, load, nav, returnTo, t]);

  return (
    <Frame art title={t('callback.title')} brand>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 className="h3">{t('callback.title')}</h1>
        {error ? (
          <Notice tone="danger" title={error}>
            <Button full to={P.login(returnTo ?? undefined)}>
              {t('callback.backToLogin')}
            </Button>
          </Notice>
        ) : (
          <Notice tone="info" title={t('callback.waiting')} />
        )}
      </section>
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
  const returnTo = safeReturnTo(sp.get('returnTo')) ?? undefined;
  const [left, restartCountdown] = useCountdown(RESEND_SECONDS);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [verifying, setVerifying] = useState(false);
  const captcha = useCaptcha();
  const t = useT(aAuth);

  const links = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={returnTo ? P.registerFor(returnTo) : P.register}>
        {t('verify.changeEmail')}
      </Link>{' '}
      · <Link to={P.login(returnTo)}>{t('verify.signIn')}</Link>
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
      nav(profile ? (returnTo ?? landingFor(profile)) : P.login(returnTo), {
        replace: true,
      });
    } finally {
      setVerifying(false);
    }
  };

  // Đã bấm liên kết trong email (có thể ở máy khác): liên kết xác minh xong thì mở trang đăng nhập.
  const confirm = () =>
    nav(me ? (returnTo ?? home()) : P.login(returnTo), { replace: true });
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
  // Điện thoại (C-08 · 360, chốt 16/12/2026): nút Đổi mật khẩu trải ngang ở thanh đáy, trên liên kết quay lại.
  const phone = useIsMobile(768);
  const formId = useId();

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
        <>
          {phone && (
            <Button type="submit" form={formId} full disabled={submitting}>
              {submitting ? t('reset.submitting') : t('reset.submit')}
            </Button>
          )}
          <p className="sm" style={{ textAlign: 'center' }}>
            <Link to={P.login()} className="tap-link">
              {t('reset.back')}
            </Link>
          </p>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className={phone ? 'h2' : 'h3'}>{t('reset.heading')}</h1>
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
        {!phone && (
          <Button type="submit" full disabled={submitting}>
            {submitting ? t('reset.submitting') : t('reset.submit')}
          </Button>
        )}
      </form>
    </Frame>
  );
}
