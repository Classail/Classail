'use client';

import { useState } from 'react';
import { useNavigate, useParams } from '@/lib/router';
import { TriangleAlert } from 'lucide-react';
import { LearnerShell, LogoMark } from '../../shells';
import {
  Button,
  EmptyState,
  ErrorState,
  Notice,
  Skel,
  TextField,
  toast,
} from '../../ui';
import type {
  ActivateRequest,
  ActivationView,
  InvitationView,
  ResendActivationResponse,
} from '@aquora/contracts';
import { api, errorMessage, fieldErrors, isApiError } from '@/lib/api';
import { useApiQuery } from '@/lib/query';
import { isSupabaseConfigured, signInWithPassword } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { P } from '../../routes';

/** I-02 Kích hoạt tài khoản (TH2): email cố định, đặt tên hiển thị và mật khẩu, rồi sang I-01 hoặc vào lớp. Route mở. */
export function ActivatePage() {
  const { token = '' } = useParams();
  const nav = useNavigate();
  const load = useSession((s) => s.load);
  const q = useApiQuery(
    ['activation', token],
    () =>
      api<ActivationView>(`/activations/${encodeURIComponent(token)}`, {
        auth: false,
      }),
    { enabled: !!token },
  );
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; password?: string }>(
    {},
  );

  // Trạng thái gửi lại email kích hoạt (F12)
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [resendError, setResendError] = useState('');
  const [resendSuccess, setResendSuccess] = useState('');

  const activation = q.data;
  // Liên kết không tồn tại hoặc đã dùng (INVITATION_NOT_FOUND) cũng coi như hết hiệu lực.
  const invalid =
    q.state === 'error' && isApiError(q.error, 'INVITATION_NOT_FOUND');
  const expired = invalid || (!!activation && activation.expired);

  const handleResend = async () => {
    const targetEmail = (activation?.email ?? resendEmail).trim();
    if (!targetEmail) {
      setResendError('Vui lòng nhập địa chỉ email của bạn.');
      return;
    }
    setResending(true);
    setResendError('');
    setResendSuccess('');
    try {
      if (token && !invalid) {
        await api<ResendActivationResponse>(
          `/activations/${encodeURIComponent(token)}/resend`,
          { method: 'POST', auth: false },
        );
      } else {
        await api<ResendActivationResponse>('/activations/resend', {
          method: 'POST',
          body: { email: targetEmail },
          auth: false,
        });
      }
      setResendDone(true);
      setResendSuccess(
        'Đã gửi lại email kích hoạt mới. Vui lòng kiểm tra hộp thư của bạn.',
      );
      toast('Đã gửi lại email kích hoạt');
    } catch (err) {
      if (isApiError(err, 'RATE_LIMITED')) {
        setResendError(
          'Bạn đã yêu cầu gửi lại quá số lần cho phép trong một giờ (tối đa 3 lần). Vui lòng thử lại sau.',
        );
      } else if (isApiError(err, 'INVITATION_ALREADY_ANSWERED')) {
        setResendError('Tài khoản này đã được kích hoạt. Vui lòng đăng nhập.');
      } else if (isApiError(err, 'INVITATION_NOT_FOUND')) {
        setResendError('Không tìm thấy thông tin kích hoạt cho email này.');
      } else {
        setResendError(
          errorMessage(
            err,
            'Không thể gửi lại email kích hoạt. Vui lòng thử lại sau.',
          ),
        );
      }
    } finally {
      setResending(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activation || saving) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Nhập tên hiển thị.';
    if (password.length < 8) next.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    setErrors(next);
    if (next.name || next.password) return;
    const body: ActivateRequest = { name: name.trim(), password };
    setSaving(true);
    try {
      const inv = await api<InvitationView>(
        `/activations/${encodeURIComponent(token)}`,
        { method: 'POST', body, auth: false },
      );
      toast('Đã kích hoạt tài khoản');

      // Tự động đăng nhập nếu có cấu hình Supabase
      if (isSupabaseConfigured()) {
        try {
          await signInWithPassword(activation.email, password);
          await load();
          if (inv.role === 'LEARNER') {
            nav(P.learnerHome, { replace: true });
            return;
          }
        } catch {
          // Bỏ qua lỗi tự đăng nhập, chuyển sang điều hướng thông thường
        }
      }

      // Người học chuyển thẳng đến trang chủ người học; vai trò khác đến I-01
      if (inv.role === 'LEARNER') {
        nav(P.learnerHome, { replace: true });
      } else {
        nav(P.invitation(inv.memberId), { replace: true });
      }
    } catch (err) {
      if (isApiError(err, 'ACTIVATION_EXPIRED', 'INVITATION_NOT_FOUND'))
        q.retry();
      else if (isApiError(err, 'VALIDATION_FAILED')) {
        const f = fieldErrors(err);
        setErrors({
          name: f.name,
          password: f.password ?? (f.name ? undefined : errorMessage(err)),
        });
      } else
        setErrors({
          password: errorMessage(
            err,
            'Chưa kích hoạt được. Hỏi quản trị viên gửi lại lời mời.',
          ),
        });
    } finally {
      setSaving(false);
    }
  };

  let body: React.ReactNode;
  let footer: React.ReactNode;
  if (q.state === 'loading') {
    body = (
      <div
        aria-busy="true"
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <Skel w="50%" />
        <Skel />
        <Skel w="80%" />
      </div>
    );
  } else if (expired) {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <EmptyState
          icon={TriangleAlert}
          title={
            invalid
              ? 'Liên kết kích hoạt không còn hiệu lực hoặc đã dùng'
              : 'Liên kết kích hoạt đã hết hạn'
          }
          text={
            invalid
              ? 'Liên kết sai hoặc đã được sử dụng để kích hoạt tài khoản. Nếu đã kích hoạt, hãy đăng nhập; nếu chưa, bạn có thể gửi lại email kích hoạt bên dưới.'
              : `Liên kết có hiệu lực 7 ngày. Bạn có thể yêu cầu gửi lại email kích hoạt mới${activation ? ` cho ${activation.email}` : ''}.`
          }
        />

        {resendDone && (
          <Notice tone="success" title="Đã gửi email kích hoạt">
            {resendSuccess}
          </Notice>
        )}

        {resendError && (
          <Notice tone="danger" title="Không thể gửi lại">
            {resendError}
          </Notice>
        )}

        {invalid && !resendDone && (
          <TextField
            label="Email của bạn"
            placeholder="nhap.email@hcmus.edu.vn"
            type="email"
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
          />
        )}

        {!resendDone && (
          <Button
            full
            variant="primary"
            onClick={() => void handleResend()}
            disabled={resending}
          >
            {resending ? 'Đang gửi...' : 'Gửi lại email kích hoạt'}
          </Button>
        )}
      </div>
    );
    footer = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          width: '100%',
        }}
      >
        <Button full variant="secondary" to={P.login()}>
          Đến trang đăng nhập
        </Button>
        <Button full variant="ghost" to={P.enter}>
          Về trang chủ
        </Button>
      </div>
    );
  } else if (q.state === 'error' || !activation) {
    body = <ErrorState bare onRetry={q.retry} title="Chưa tải được lời mời" />;
  } else {
    body = (
      <form
        id="activate-form"
        onSubmit={(e) => void submit(e)}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <TextField label="Email" readOnly value={activation.email} />
        <TextField
          label="Tên hiển thị"
          placeholder="Tên hiện với lớp và bảng xếp hạng"
          value={name}
          error={errors.name}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Mật khẩu"
          type="password"
          value={password}
          error={errors.password}
          hint="Ít nhất 8 ký tự."
          autoComplete="new-password"
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="cap muted">
          Sau khi kích hoạt, bạn chọn chấp nhận hoặc từ chối lời mời vào tổ
          chức.
        </p>
      </form>
    );
    footer = (
      <Button full type="submit" form="activate-form" disabled={saving}>
        Kích hoạt và tiếp tục
      </Button>
    );
  }

  return (
    <LearnerShell
      role="invite"
      sidebar={false}
      tabs={false}
      noBell
      title="Kích hoạt"
      footer={footer}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <LogoMark />
        <span className="h3">Aquora</span>
      </div>
      {!expired && q.state === 'ready' && (
        <>
          <h1 className="h3">Kích hoạt tài khoản</h1>
          <p className="sm muted">
            {activation?.orgName ?? 'Tổ chức'} đã tạo tài khoản cho bạn. Đặt tên
            và mật khẩu để bắt đầu.
          </p>
        </>
      )}
      {body}
    </LearnerShell>
  );
}
