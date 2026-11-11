'use client';

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from '@/lib/router';
import {
  isMockMode,
  isSupabaseConfigured,
  resendVerificationEmail,
  resetPasswordForEmail,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
} from '@/lib/supabase';
import { Mail, MailX, RefreshCw } from 'lucide-react';
import { Button, Ic, Notice, TextField, toast } from '../../ui';
import { useDemo } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import { P } from '../../routes';
import { Frame, StatusIcon, safeReturnTo } from './Frame';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_FORMAT = 'Email chưa đúng định dạng, ví dụ ban@truong.edu.vn.';

/** Không có returnTo thì về trang vào; người dùng tự chọn giao diện vai trò từ đó. */
const home = () => P.enter;

/** C-04 Đăng nhập: quay về đúng đường dẫn sau đăng nhập (returnTo). */
export function LoginPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const returnTo = safeReturnTo(sp.get('returnTo'));
  const login = useStore((s) => s.login);
  const loginFromAuth = useStore((s) => s.loginFromAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setEmailError(EMAIL_FORMAT);
      return;
    }

    setSubmitting(true);
    try {
      if (!isMockMode() && isSupabaseConfigured()) {
        try {
          const { user } = await signInWithPassword(cleanEmail, password);
          loginFromAuth(
            user.id,
            user.email ?? cleanEmail,
            String(user.user_metadata?.name ?? ''),
          );
          nav(returnTo ?? home(), { replace: true });
          return;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.toLowerCase().includes('email not confirmed')) {
            setError(
              'Email chưa được xác minh. Vui lòng kiểm tra hộp thư email của bạn.',
            );
            return;
          }
          if (
            msg.toLowerCase().includes('invalid login credentials') ||
            msg.toLowerCase().includes('invalid_grant')
          ) {
            // Thử kiểm tra tài khoản demo nếu đang dùng mật khẩu thử
            if (login(cleanEmail, password) !== 'invalid') {
              nav(returnTo ?? home(), { replace: true });
              return;
            }
            setError(
              'Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.',
            );
            return;
          }
          if (login(cleanEmail, password) !== 'invalid') {
            nav(returnTo ?? home(), { replace: true });
            return;
          }
          setError(
            msg ||
              'Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.',
          );
          return;
        }
      }

      if (login(cleanEmail, password) === 'invalid') {
        setError(
          'Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.',
        );
        return;
      }
      nav(returnTo ?? home(), { replace: true });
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
        <Button type="submit" full disabled={submitting}>
          {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
        <p className="cap muted">
          Tài khoản dùng thử: <b>ha.nt@hcmus.edu.vn</b> (Giáo viên),{' '}
          <b>vinh.lq@hcmus.edu.vn</b> (Quản trị) hoặc{' '}
          <b>minh.tran@hcmus.edu.vn</b> (Người học). Mật khẩu bất kỳ từ 8 ký tự.
        </p>
      </form>
    </Frame>
  );
}

/** C-02 Đăng ký [SCRUM-20]: không chọn vai trò (BR-01, BR-TEA-01, Q04, RB-31); một tài khoản dùng chung cho mọi lớp và tổ chức. */
export function RegisterPage() {
  const nav = useNavigate();
  const register = useStore((s) => s.register);
  const accounts = useStore((s) => s.accounts);
  const [f, setF] = useState({ email: '', password: '', name: '' });
  const [err, setErr] = useState({ email: '', password: '', name: '' });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { email: '', password: '', name: '' };
    const email = f.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) next.email = EMAIL_FORMAT;
    else if (accounts.some((a) => a.email === email))
      next.email =
        'Email này đã có tài khoản. Đăng nhập hoặc đặt lại mật khẩu.';
    if (f.password.length < 8) next.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    if (!f.name.trim() || f.name.trim().length > 40)
      next.name = 'Nhập tên hiển thị, tối đa 40 ký tự.';
    setErr(next);
    if (next.email || next.password || next.name) return;

    setSubmitting(true);
    try {
      if (!isMockMode() && isSupabaseConfigured()) {
        try {
          await signUpWithPassword(f.name, email, f.password);
        } catch (supabaseErr: unknown) {
          const msg = supabaseErr instanceof Error ? supabaseErr.message : '';
          if (
            msg.toLowerCase().includes('already registered') ||
            msg.toLowerCase().includes('user already exists')
          ) {
            setErr({
              ...next,
              email:
                'Email này đã có tài khoản. Đăng nhập hoặc đặt lại mật khẩu.',
            });
            return;
          }
          toast(msg || 'Không thể tạo tài khoản qua Supabase.', 'danger');
        }
      }

      register(f.name, email, f.password);
      nav(P.verifyEmail(email));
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
          placeholder="ban@truong.edu.vn"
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
  const verifyEmail = useStore((s) => s.verifyEmail);
  const force = useDemo((s) => s.force);
  const offline = useDemo((s) => s.offline);
  const email = sp.get('email') ?? me?.email ?? 'ban@truong.edu.vn';
  const [left, setLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const failed = force === 'error' || offline;

  const links = (
    <p className="sm" style={{ textAlign: 'center' }}>
      <Link to={P.register}>Đổi email</Link> ·{' '}
      <Link to={P.login()}>Đăng nhập</Link>
    </p>
  );

  const resend = async () => {
    if (failed) {
      toast('Chưa gửi được email. Kiểm tra mạng rồi thử lại.', 'danger');
      return;
    }
    if (!isMockMode() && isSupabaseConfigured()) {
      try {
        await resendVerificationEmail(email);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        toast(msg || 'Chưa gửi được email xác minh.', 'danger');
        return;
      }
    }
    toast('Đã gửi lại email xác minh');
    setLeft(RESEND_SECONDS);
  };
  const confirm = () => {
    if (me) {
      verifyEmail();
      toast('Đã xác minh email');
      nav(home(), { replace: true });
    } else nav(P.login());
  };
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
      <p className="cap muted" style={{ textAlign: 'center' }}>
        Bản demo không gửi email thật.{' '}
        <Link to={P.email('verify')}>Xem email mẫu</Link>
      </p>
    </Frame>
  );
}

/** C-05 Quên mật khẩu: nhập email, nhận liên kết đặt lại có hiệu lực 30 phút. */
export function ForgotPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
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

    setSubmitting(true);
    try {
      if (!isMockMode() && isSupabaseConfigured()) {
        try {
          await resetPasswordForEmail(cleanEmail);
        } catch (err: unknown) {
          // Tuân thủ NFR-06: Không log mật khẩu/token ra console
          const msg = err instanceof Error ? err.message : '';
          toast(msg || 'Chưa gửi được liên kết đặt lại mật khẩu.', 'danger');
          return;
        }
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
        <Button to={P.reset} full>
          Mở liên kết đặt lại (demo)
        </Button>
        <p className="cap muted" style={{ textAlign: 'center' }}>
          Bản demo không gửi email thật.{' '}
          <Link to={P.email('reset')}>Xem email mẫu</Link>
        </p>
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
          placeholder="ban@truong.edu.vn"
          value={email}
          error={error}
          onChange={(e) => setEmail(e.target.value)}
        />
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
      if (!isMockMode() && isSupabaseConfigured()) {
        try {
          await updatePassword(f.password);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : '';
          toast(msg || 'Không thể cập nhật mật khẩu mới.', 'danger');
          return;
        }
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
