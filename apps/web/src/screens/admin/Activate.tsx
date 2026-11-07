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
import { useMockQuery } from '../../mock/demo';
import { useStore } from '../../mock/store';
import { P } from '../../routes';

/** I-02 Kích hoạt tài khoản (TH2): email cố định, đặt tên hiển thị và mật khẩu, rồi sang I-01. */
export function ActivatePage() {
  const { token = '' } = useParams();
  const nav = useNavigate();
  const member = useStore((s) => s.members.find((m) => m.token === token));
  const org = useStore((s) => s.orgs.find((o) => o.id === member?.orgId));
  const activate = useStore((s) => s.activateAccount);
  const q = useMockQuery(member);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; password?: string }>(
    {},
  );

  const expired = !member || member.expiresAt < Date.now();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Nhập tên hiển thị.';
    if (password.length < 8) next.password = 'Mật khẩu cần ít nhất 8 ký tự.';
    setErrors(next);
    if (next.name || next.password) return;
    const memberId = member.id;
    if (activate(token, name, password) === 'ok') {
      toast('Đã kích hoạt tài khoản');
      nav(P.invitation(memberId), { replace: true });
    } else {
      setErrors({
        password: 'Chưa kích hoạt được. Hỏi quản trị viên gửi lại lời mời.',
      });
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
  } else if (q.state === 'error') {
    body = <ErrorState bare onRetry={q.retry} title="Chưa tải được lời mời" />;
  } else if (expired) {
    body = (
      <EmptyState
        icon={TriangleAlert}
        title="Liên kết kích hoạt đã hết hạn"
        text={`Liên kết có hiệu lực 7 ngày. Hỏi quản trị viên ${org?.name ?? 'tổ chức'} gửi lại lời mời${member ? ` cho ${member.email}` : ''}.`}
      />
    );
    footer = (
      <Button full variant="secondary" to={P.enter}>
        Về trang vào
      </Button>
    );
  } else {
    body = (
      <form
        id="activate-form"
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <TextField label="Email" readOnly value={member.email} />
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
      <Button full type="submit" form="activate-form">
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
            {org?.name ?? 'Tổ chức'} đã tạo tài khoản cho bạn. Đặt tên và mật
            khẩu để bắt đầu.
          </p>
        </>
      )}
      {body}
    </LearnerShell>
  );
}
