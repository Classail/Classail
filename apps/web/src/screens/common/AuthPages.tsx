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
import { DEV_ACCOUNTS } from '@/lib/devAccounts';
import { useMe, useSession } from '@/lib/session';
import { P } from '../../routes';
import { Frame, StatusIcon, safeReturnTo } from './Frame';
import { ACCOUNT_LIMITS } from '@aquora/contracts';
import { CAPTCHA_PENDING, useCaptcha } from './Turnstile';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_FORMAT = 'Email chưa đúng định dạng, ví dụ ban@hcmus.edu.vn.';

/** Không có returnTo thì về trang vào; người dùng tự chọn giao diện vai trò từ đó. */
const home = () => P.enter;

const NOT_CONFIGURED =
  'Đăng nhập chưa được cấu hình: thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.';

/** Lỗi Supabase Auth (tiếng Anh) sang câu tiếng Việt cho người dùng. */
function authError(err: unknown, fallback: string) {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (msg.includes('email not confirmed'))
    return 'Email chưa được xác minh. Mở liên kết trong email rồi đăng nhập lại.';
  if (
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_grant')
  )
    return 'Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.';
  if (msg.includes('already registered') || msg.includes('user already exists'))
    return 'Email này đã có tài khoản. Đăng nhập hoặc đặt lại mật khẩu.';
  if (msg.includes('rate limit') || msg.includes('too many'))
    return 'Bạn thao tác quá nhanh. Đợi một phút rồi thử lại.';
  if (msg.includes('password'))
    return 'Mật khẩu chưa hợp lệ: cần ít nhất 8 ký tự.';
  if (msg.includes('fetch')) return 'Không kết nối được máy chủ đăng nhập.';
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

  /** Sau khi có phiên: tải hồ sơ từ /me rồi về trang đang mở dở. */
  const finish = async () => {
    const me = await load();
    if (!me) {
      setError('Không tải được tài khoản. Kiểm tra máy chủ rồi thử lại.');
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
      setEmailError(EMAIL_FORMAT);
      return;
    }
    if (!isSupabaseConfigured()) {
      setError(
        devBypassEnabled()
          ? 'Máy này chạy không có Supabase: chọn một tài khoản mẫu bên dưới.'
          : NOT_CONFIGURED,
      );
      return;
    }
    if (!captcha.ready) {
      setError(CAPTCHA_PENDING);
      return;
    }
    setSubmitting(true);
    try {
      await signInWithPassword(cleanEmail, password, captcha.token);
      await finish();
    } catch (err) {
      captcha.reset();
      setError(
        authError(
          err,
          'Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.',
        ),
      );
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
        setError(
          'Không tìm thấy tài khoản mẫu. Chạy pnpm nx run api:db-seed trên database của máy rồi thử lại.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Frame
      title="Đăng nhập"
      brand
      footer={
        <p className="sm" style={{ textAlign: 'center' }}>
          Chưa có tài khoản? <Link to={P.register}>Đăng ký</Link>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">Đăng nhập</h1>
        {returnTo && (
          <Notice
            tone="info"
            title="Sau khi đăng nhập bạn sẽ quay về trang bạn đang mở."
          />
        )}
        <TextField
          label="Email"
          type="email"
          autoComplete="username"
          value={email}
          error={emailError}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          value={password}
          error={error}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Link className="sm" to={P.forgot}>
            Quên mật khẩu?
          </Link>
        </div>
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>
      {devBypassEnabled() && (
        <section
          aria-label="Tài khoản mẫu"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <Notice
            tone="warning"
            title="Chế độ phát triển: đăng nhập bằng tài khoản mẫu"
          >
            Chỉ có khi bật NEXT_PUBLIC_AUTH_DEV_BYPASS và API bật
            AUTH_DEV_BYPASS.
          </Notice>
          {DEV_ACCOUNTS.map((a) => (
            <Button
              key={a.id}
              variant="secondary"
              full
              disabled={submitting}
              onClick={() => void devLogin(a.id)}
            >
              {a.name} · {a.note}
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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { email: '', password: '', name: '' };
    const email = f.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) next.email = EMAIL_FORMAT;
    if (f.password.length < 8) next.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    if (!f.name.trim() || f.name.trim().length > ACCOUNT_LIMITS.nameMaxLength)
      next.name = `Nhập tên hiển thị, tối đa ${ACCOUNT_LIMITS.nameMaxLength} ký tự.`;
    setErr(next);
    if (next.email || next.password || next.name) return;

    if (!isSupabaseConfigured()) {
      toast(NOT_CONFIGURED, 'danger');
      return;
    }
    if (!captcha.ready) {
      toast(CAPTCHA_PENDING, 'danger');
      return;
    }
    setSubmitting(true);
    try {
      await signUpWithPassword(f.name, email, f.password, captcha.token);
      nav(P.verifyEmail(email));
    } catch (e) {
      captcha.reset();
      const msg = authError(e, 'Chưa tạo được tài khoản. Thử lại sau.');
      if (msg.startsWith('Email này')) setErr({ ...next, email: msg });
      else toast(msg, 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Frame
      title="Đăng ký"
      brand
      footer={
        <p className="sm" style={{ textAlign: 'center' }}>
          Đã có tài khoản? <Link to={P.login()}>Đăng nhập</Link>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">Tạo tài khoản</h1>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="ban@hcmus.edu.vn"
          value={f.email}
          error={err.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <TextField
          label="Mật khẩu"
          type="password"
          autoComplete="new-password"
          hint="Ít nhất 8 ký tự."
          value={f.password}
          error={err.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
        <TextField
          label="Tên hiển thị"
          autoComplete="name"
          placeholder="Tên hiện với lớp và bảng xếp hạng"
          value={f.name}
          error={err.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </Button>
        <p className="sm muted">
          Một tài khoản dùng chung cho mọi lớp và tổ chức (BR-01, Q04). Không
          cần chọn vai trò; bạn có thể tự do soạn quiz, tổ chức live và làm bài.
          Vai trò (Quản trị, Giảng viên, Người học) chỉ do Quản trị viên chỉ
          định khi tham gia Tổ chức (RB-31).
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
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const links = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={P.register}>Đổi email</Link> ·{' '}
      <Link to={P.login()}>Đăng nhập</Link>
    </p>
  );

  const resend = async () => {
    if (!isSupabaseConfigured()) {
      toast(NOT_CONFIGURED, 'danger');
      return;
    }
    if (!captcha.ready) {
      toast(CAPTCHA_PENDING, 'danger');
      return;
    }
    try {
      await resendVerificationEmail(email, captcha.token);
    } catch (err: unknown) {
      captcha.reset();
      setFailed(true);
      toast(authError(err, 'Chưa gửi được email xác minh.'), 'danger');
      return;
    }
    captcha.reset();
    setFailed(false);
    toast('Đã gửi lại email xác minh');
    setLeft(RESEND_SECONDS);
  };
  // Liên kết trong email xác minh xong thì mở trang đăng nhập; nút này cho người đã bấm liên kết ở máy khác.
  const confirm = () => nav(me ? home() : P.login(), { replace: true });
  const mm = `00:${String(left).padStart(2, '0')}`;

  if (failed)
    return (
      <Frame title="Xác minh email" center footer={links}>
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
          <h1 className="h3">Chưa gửi được email</h1>
          <p className="muted">
            Không gửi được liên kết xác minh đến {email}. Kiểm tra địa chỉ rồi
            thử lại.
          </p>
        </div>
        {captcha.widget}
        <Button full icon={RefreshCw} onClick={resend}>
          Gửi lại email
        </Button>
      </Frame>
    );

  return (
    <Frame title="Xác minh email" brand footer={links}>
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
        <h1 className="h3">Kiểm tra hộp thư</h1>
        <p className="muted">
          Đã gửi liên kết xác minh đến
          <br />
          <span className="md" style={{ color: 'var(--foreground)' }}>
            {email}
          </span>
          . Bấm liên kết để bắt đầu dùng Aquora.
        </p>
      </div>
      {left <= 0 && captcha.widget}
      <Button variant="secondary" full disabled={left > 0} onClick={resend}>
        Gửi lại email
      </Button>
      {left > 0 && (
        <p className="cap muted num" style={{ textAlign: 'center' }}>
          Gửi lại được sau {mm}
        </p>
      )}
      <Button full onClick={confirm}>
        Tôi đã xác minh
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
  const back = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={P.login()}>Quay lại đăng nhập</Link>
    </p>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError(EMAIL_FORMAT);
      return;
    }
    setError('');
    if (!captcha.ready) {
      setError(CAPTCHA_PENDING);
      return;
    }

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured()) {
        toast(NOT_CONFIGURED, 'danger');
        return;
      }
      try {
        await resetPasswordForEmail(cleanEmail, captcha.token);
      } catch (err: unknown) {
        captcha.reset();
        // NFR-06: không ghi mật khẩu hay token ra console.
        toast(
          authError(err, 'Chưa gửi được liên kết đặt lại mật khẩu.'),
          'danger',
        );
        return;
      }
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (sent)
    return (
      <Frame title="Quên mật khẩu" brand footer={back}>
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
          <h1 className="h3">Đã gửi liên kết</h1>
          <p className="muted">
            Nếu {email.trim()} đã đăng ký, bạn sẽ nhận liên kết đặt lại mật khẩu
            có hiệu lực 30 phút.
          </p>
        </div>
      </Frame>
    );

  return (
    <Frame title="Quên mật khẩu" brand footer={back}>
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">Đặt lại mật khẩu</h1>
        <p className="muted">
          Nhập email đã đăng ký. Chúng tôi gửi liên kết đặt lại có hiệu lực 30
          phút.
        </p>
        <TextField
          label="Email"
          type="email"
          placeholder="ban@hcmus.edu.vn"
          value={email}
          error={error}
          onChange={(e) => setEmail(e.target.value)}
        />
        {captcha.widget}
        <Button type="submit" full disabled={submitting}>
          {submitting ? 'Đang gửi…' : 'Gửi liên kết đặt lại'}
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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { password: '', again: '' };
    if (f.password.length < 8) next.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    if (f.again !== f.password) next.again = 'Hai mật khẩu chưa giống nhau.';
    setErr(next);
    if (next.password || next.again) return;

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured()) {
        toast(NOT_CONFIGURED, 'danger');
        return;
      }
      try {
        await updatePassword(f.password);
      } catch (err: unknown) {
        toast(
          authError(
            err,
            'Liên kết đặt lại đã hết hạn hoặc không hợp lệ. Gửi lại liên kết mới.',
          ),
          'danger',
        );
        return;
      }

      toast('Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.');
      nav(P.login(), { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Frame
      title="Đặt lại mật khẩu"
      brand
      footer={
        <p className="sm" style={{ textAlign: 'center' }}>
          <Link to={P.login()}>Quay lại đăng nhập</Link>
        </p>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <h1 className="h3">Chọn mật khẩu mới</h1>
        <TextField
          label="Mật khẩu mới"
          type="password"
          autoComplete="new-password"
          hint="Ít nhất 8 ký tự."
          value={f.password}
          error={err.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
        <TextField
          label="Nhập lại mật khẩu"
          type="password"
          autoComplete="new-password"
          value={f.again}
          error={err.again}
          onChange={(e) => setF({ ...f, again: e.target.value })}
        />
        <Button type="submit" full disabled={submitting}>
          {submitting ? 'Đang đổi mật khẩu…' : 'Đổi mật khẩu'}
        </Button>
      </form>
    </Frame>
  );
}
