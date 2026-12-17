'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@classail/web-core/router';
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
} from '@classail/contracts';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { Button, Dialog, Ic, SelectField, TextArea, toast } from '@classail/ui';
import { P } from '../../routes';
import { orgRoleLabel, useDebounced, useOnline } from './hooks';
import { common, useT } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';

/** Mỗi lần mời tối đa 50 email (InviteDto). */
const MAX_EMAILS = 50;

const KIND: Record<
  InviteOutcome,
  { icon: LucideIcon; color: string; bg: string }
> = {
  TH1: {
    icon: Mail,
    color: 'var(--info)',
    bg: 'var(--info-bg)',
  },
  TH2: {
    icon: UserPlus,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
  },
  INVALID: {
    icon: TriangleAlert,
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
  },
  BUSY: {
    icon: TriangleAlert,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
  },
  ADMIN: {
    icon: TriangleAlert,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
  },
  SKIP: {
    icon: Info,
    color: 'var(--muted-foreground)',
    bg: 'var(--neutral-bg)',
  },
  FAILED: {
    icon: TriangleAlert,
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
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
  onClose,
}: {
  orgId: string;
  onSent?: () => void;
  /** Đóng tại chỗ (mở từ trang Thành viên); bỏ trống thì về trang Thành viên (mở thẳng /org/invite). */
  onClose?: () => void;
}) {
  const nav = useNavigate();
  const online = useOnline();
  const t = useT(cAdmin);
  const tc = useT(common);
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
  const close = useCallback(
    () => (onClose ? onClose() : nav(P.orgMembers)),
    [nav, onClose],
  );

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
          message: errorMessage(e, t('invite.previewFailed')),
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
    ? t('invite.tooMany', { max: MAX_EMAILS })
    : hasInvalid
      ? t('invite.invalidAt', { n: firstInvalid })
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
      // Email lỗi riêng lẻ (FAILED) chưa được gửi: báo số lượng để quản trị viên gửi lại.
      const failed = res.items.filter((i) => i.outcome === 'FAILED').length;
      if (failed > 0)
        toast(t('invite.failedSome', { count: failed }), 'warning');
      if (res.sent === 0) {
        if (failed === 0) toast(t('invite.nothingToSend'), 'warning');
      } else
        toast(
          res.sent === 1
            ? t('invite.sentOne')
            : t('invite.sentMany', { count: res.sent }),
        );
      onSent?.();
      close();
    } catch (e) {
      if (isApiError(e, 'AUTH_NOT_CONFIGURED'))
        toast(t('invite.authNotConfigured'), 'danger');
      else toast(errorMessage(e, t('invite.sendFailed')), 'danger');
      // Có thể một phần đã gửi: xem trước lại để hiện đúng trạng thái từng email.
      setTick((n) => n + 1);
      onSent?.();
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      title={t('invite.title')}
      width={560}
      onClose={close}
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            {tc('action.cancel')}
          </Button>
          <Button icon={Send} disabled={!canSend} onClick={() => void send()}>
            {sendable.length > 0 && !hasInvalid
              ? t('invite.sendCount', { count: sendable.length })
              : t('invite.send')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <TextArea
          label={t('invite.emailsLabel')}
          value={text}
          rows={3}
          placeholder={'ten@hcmus.edu.vn\nten.khac@hcmus.edu.vn'}
          error={inputError}
          onChange={(e) => setText(e.target.value)}
        />
        <SelectField
          label={t('invite.roleLabel')}
          value={role}
          hint={t('invite.roleHint')}
          onChange={(e) => setRole(e.target.value as OrgRole)}
          options={(['TEACHER', 'LEARNER', 'ADMIN'] as OrgRole[]).map((r) => ({
            value: r,
            label: orgRoleLabel(r),
          }))}
        />
        {!online && (
          <p className="sm" style={{ color: 'var(--warning)' }} role="status">
            {t('invite.offline')}
          </p>
        )}
        {rows.length > 0 && (
          <div>
            <span className="label">
              {t('invite.preview', { count: rows.length })}
            </span>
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
                      <span className="muted">
                        {t(`invite.kind.${r.outcome}.note`)}
                      </span>
                    </span>
                    <span
                      className="badge"
                      style={{ color: k.color, background: k.bg }}
                    >
                      {t(`invite.kind.${r.outcome}.tag`)}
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
