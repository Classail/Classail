'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router';
import {
  Info,
  Mail,
  Send,
  TriangleAlert,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import type {
  InviteOutcome,
  InviteRequest,
  InviteResponse,
  OrgRole,
} from '@aquora/contracts';
import { api, errorMessage, isApiError } from '@/lib/api';
import { Button, Dialog, Ic, SelectField, TextArea, toast } from '../../ui';
import { P } from '../../routes';
import { ORG_ROLE_LABEL, useDebounced, useOnline } from './hooks';

/** Mỗi lần mời tối đa 50 email (InviteDto). */
const MAX_EMAILS = 50;

const KIND: Record<
  InviteOutcome,
  { icon: LucideIcon; color: string; bg: string; note: string; tag: string }
> = {
  TH1: {
    icon: Mail,
    color: 'var(--info)',
    bg: 'var(--info-bg)',
    note: 'Đã có tài khoản · nhận email và thông báo trong app',
    tag: 'TH1 · Mời',
  },
  TH2: {
    icon: UserPlus,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    note: 'Chưa có tài khoản · tạo tài khoản, gửi liên kết kích hoạt',
    tag: 'TH2 · Tạo',
  },
  INVALID: {
    icon: TriangleAlert,
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
    note: 'Chưa đúng định dạng email',
    tag: 'Sai',
  },
  BUSY: {
    icon: TriangleAlert,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    note: 'Tài khoản này đang dùng để dạy hoặc học. Quản trị cần email riêng',
    tag: 'Không mời',
  },
  ADMIN: {
    icon: TriangleAlert,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    note: 'Đây là tài khoản quản trị, không mời làm Giảng viên hay Người học',
    tag: 'Không mời',
  },
  SKIP: {
    icon: Info,
    color: 'var(--muted-foreground)',
    bg: 'var(--neutral-bg)',
    note: 'Đã là thành viên hoặc đang có lời mời, sẽ bỏ qua',
    tag: 'Bỏ qua',
  },
};

/** Tách ô nhập thành danh sách email (chữ thường, bỏ trùng), giữ thứ tự để báo "email thứ N". */
function parseEmails(text: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const email = raw.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

/**
 * A-03 Mời thành viên: dán nhiều email, chọn vai trò, xem trước TH1/TH2 trước khi gửi. Phân loại từng email
 * (TH1, TH2, bỏ qua, xung đột vai trò RB-44, sai định dạng) do API làm qua POST …/invitations/preview.
 */
export function InviteDialog({
  orgId,
  onSent,
}: {
  orgId: string;
  onSent?: () => void;
}) {
  const nav = useNavigate();
  const online = useOnline();
  const [text, setText] = useState('');
  const [role, setRole] = useState<OrgRole>('TEACHER');
  const [sending, setSending] = useState(false);
  // Tăng để xem trước lại (sau khi gửi lỗi giữa chừng).
  const [tick, setTick] = useState(0);
  const [preview, setPreview] = useState<{
    key: string;
    res: InviteResponse;
  } | null>(null);
  const [previewError, setPreviewError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const close = useCallback(() => nav(P.orgMembers), [nav]);

  const emails = useMemo(() => parseEmails(text), [text]);
  const tooMany = emails.length > MAX_EMAILS;
  const reqKey = JSON.stringify([emails, role, tick]);
  const debouncedKey = useDebounced(reqKey, 350);

  useEffect(() => {
    const [list, r] = JSON.parse(debouncedKey) as [string[], OrgRole];
    if (list.length === 0 || list.length > MAX_EMAILS) return;
    let alive = true;
    const body: InviteRequest = { emails: list, role: r };
    api<InviteResponse>(`/organizations/${orgId}/invitations/preview`, {
      method: 'POST',
      body,
    })
      .then((res) => {
        if (!alive) return;
        setPreview({ key: debouncedKey, res });
        setPreviewError(null);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setPreviewError({
          key: debouncedKey,
          message: errorMessage(e, 'Chưa xem trước được danh sách email.'),
        });
      });
    return () => {
      alive = false;
    };
  }, [debouncedKey, orgId]);

  // Kết quả xem trước khớp đúng ô nhập và vai trò hiện tại thì mới cho gửi.
  const fresh = preview?.key === reqKey;
  const rows = emails.length > 0 && !tooMany ? (preview?.res.items ?? []) : [];
  const firstInvalid = fresh
    ? rows.findIndex((r) => r.outcome === 'INVALID') + 1
    : 0;
  const sendable = fresh
    ? rows.filter((r) => r.outcome === 'TH1' || r.outcome === 'TH2')
    : [];
  const hasInvalid = firstInvalid > 0;
  const canSend = sendable.length > 0 && !hasInvalid && online && !sending;
  const loadError =
    previewError?.key === reqKey && emails.length > 0
      ? previewError.message
      : undefined;
  const inputError = tooMany
    ? `Mỗi lần mời tối đa ${MAX_EMAILS} email. Bớt email rồi gửi lại.`
    : hasInvalid
      ? `Email thứ ${firstInvalid} chưa đúng định dạng. Sửa rồi gửi lại.`
      : loadError;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const body: InviteRequest = {
        emails: sendable.map((r) => r.email),
        role,
      };
      const res = await api<InviteResponse>(
        `/organizations/${orgId}/invitations`,
        { method: 'POST', body },
      );
      if (res.sent === 0)
        toast('Không có email nào cần mời. Danh sách đã thay đổi.', 'warning');
      else
        toast(res.sent === 1 ? 'Đã gửi lời mời' : `Đã gửi ${res.sent} lời mời`);
      onSent?.();
      nav(P.orgMembers);
    } catch (e) {
      if (isApiError(e, 'AUTH_NOT_CONFIGURED'))
        toast(
          'Máy chủ chưa cấu hình dịch vụ đăng nhập nên chưa tạo được tài khoản cho email mới (TH2). Chỉ mời được email đã có tài khoản.',
          'danger',
        );
      else toast(errorMessage(e, 'Chưa gửi được lời mời.'), 'danger');
      // Có thể một phần đã gửi: xem trước lại để hiện đúng trạng thái từng email.
      setTick((n) => n + 1);
      onSent?.();
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      title="Mời thành viên"
      width={560}
      onClose={close}
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            Huỷ
          </Button>
          <Button icon={Send} disabled={!canSend} onClick={() => void send()}>
            {sendable.length > 0 && !hasInvalid
              ? `Gửi lời mời (${sendable.length})`
              : 'Gửi lời mời'}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <TextArea
          label="Email (mỗi dòng một email)"
          value={text}
          rows={3}
          placeholder={'ten@hcmus.edu.vn\nten.khac@hcmus.edu.vn'}
          error={inputError}
          onChange={(e) => setText(e.target.value)}
        />
        <SelectField
          label="Vai trò trong tổ chức"
          value={role}
          hint="Giảng viên và Người học đổi qua lại được. Quản trị là tài khoản riêng."
          onChange={(e) => setRole(e.target.value as OrgRole)}
          options={(['TEACHER', 'LEARNER', 'ADMIN'] as OrgRole[]).map((r) => ({
            value: r,
            label: ORG_ROLE_LABEL[r],
          }))}
        />
        {!online && (
          <p className="sm" style={{ color: 'var(--warning)' }} role="status">
            Đang mất kết nối. Chờ kết nối lại rồi gửi lời mời.
          </p>
        )}
        {rows.length > 0 && (
          <div>
            <span className="label">Xem trước · {rows.length} email</span>
            <ul>
              {rows.map((r, i) => {
                const k = KIND[r.outcome];
                return (
                  <li
                    key={`${i}-${r.email}`}
                    style={{
                      display: 'flex',
                      gap: 12,
                      alignItems: 'center',
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span style={{ color: k.color, display: 'inline-flex' }}>
                      <Ic i={k.icon} size={18} />
                    </span>
                    <span className="sm" style={{ flex: 1, minWidth: 0 }}>
                      <span
                        className="md"
                        style={{ display: 'block', overflowWrap: 'anywhere' }}
                      >
                        {r.email}
                      </span>
                      <span className="muted">{k.note}</span>
                    </span>
                    <span
                      className="badge"
                      style={{ color: k.color, background: k.bg }}
                    >
                      {k.tag}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}
