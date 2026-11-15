'use client';

import { useState } from 'react';
import { useNavigate, useParams } from '@/lib/router';
import { TriangleAlert } from 'lucide-react';
import { LearnerShell, LogoMark } from '../../shells';
import {
  Button,
  EmptyState,
  ErrorState,
  Skel,
  TextField,
  toast,
} from '../../ui';
import type {
  ActivateRequest,
  ActivationView,
  InvitationView,
} from '@aquora/contracts';
import { api, errorMessage, fieldErrors, isApiError } from '@/lib/api';
import { useApiQuery } from '@/lib/query';
import { P } from '../../routes';

/** I-02 Kích hoạt tài khoản (TH2): email cố định, đặt tên hiển thị và mật khẩu, rồi sang I-01. Route mở. */
export function ActivatePage() {
  const { token = '' } = useParams();
  const nav = useNavigate();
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

  const activation = q.data;
  // Liên kết không tồn tại hoặc đã dùng (INVITATION_NOT_FOUND) cũng coi như hết hiệu lực.
  const invalid =
    q.state === 'error' && isApiError(q.error, 'INVITATION_NOT_FOUND');
  const expired = invalid || (!!activation && activation.expired);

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
      // I-01 cần đăng nhập: chưa đăng nhập thì sang C-04 rồi quay lại lời mời.
      nav(P.invitation(inv.memberId), { replace: true });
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
      <EmptyState
        icon={TriangleAlert}
        title={
          invalid
            ? 'Liên kết kích hoạt không còn hiệu lực'
            : 'Liên kết kích hoạt đã hết hạn'
        }
        text={
          invalid
            ? 'Liên kết sai hoặc đã được dùng. Nếu đã kích hoạt, hãy đăng nhập; nếu chưa, hỏi quản trị viên gửi lại lời mời.'
            : `Liên kết có hiệu lực 7 ngày. Hỏi quản trị viên ${activation?.orgName ?? 'tổ chức'} gửi lại lời mời${activation ? ` cho ${activation.email}` : ''}.`
        }
      />
    );
    footer = (
      <Button full variant="secondary" to={P.enter}>
        Về trang vào
      </Button>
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
