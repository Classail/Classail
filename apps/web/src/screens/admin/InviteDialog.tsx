'use client';

import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router';
import {
  Info,
  Mail,
  Send,
  TriangleAlert,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Button, Dialog, Ic, SelectField, TextArea, toast } from '../../ui';
import { useDemo } from '../../mock/demo';
import { inviteConflict, useStore } from '../../mock/store';
import { ORG_ROLE_LABEL, type OrgRole } from '../../mock/types';
import { P } from '../../routes';
import { useAdminOrg } from './hooks';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Kind = 'th1' | 'th2' | 'invalid' | 'skip' | 'busy' | 'admin';
type Row = { email: string; kind: Kind };

const KIND: Record<
  Kind,
  { icon: LucideIcon; color: string; bg: string; note: string; tag: string }
> = {
  th1: {
    icon: Mail,
    color: 'var(--info)',
    bg: 'var(--info-bg)',
    note: 'Đã có tài khoản · nhận email và thông báo trong app',
    tag: 'TH1 · Mời',
  },
  th2: {
    icon: UserPlus,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    note: 'Chưa có tài khoản · tạo tài khoản, gửi liên kết kích hoạt',
    tag: 'TH2 · Tạo',
  },
  invalid: {
    icon: TriangleAlert,
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
    note: 'Chưa đúng định dạng email',
    tag: 'Sai',
  },
  busy: {
    icon: TriangleAlert,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    note: 'Tài khoản này đang dùng để dạy hoặc học. Quản trị cần email riêng',
    tag: 'Không mời',
  },
  admin: {
    icon: TriangleAlert,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    note: 'Đây là tài khoản quản trị, không mời làm Giảng viên hay Người học',
    tag: 'Không mời',
  },
  skip: {
    icon: Info,
    color: 'var(--muted-foreground)',
    bg: '#F3EFFA',
    note: 'Đã là thành viên hoặc đang có lời mời, sẽ bỏ qua',
    tag: 'Bỏ qua',
  },
};

/** A-03 Mời thành viên: dán nhiều email, chọn vai trò, xem trước TH1/TH2 trước khi gửi. */
export function InviteDialog() {
  const nav = useNavigate();
  const { orgMembers } = useAdminOrg();
  const accounts = useStore((s) => s.accounts);
  const classes = useStore((s) => s.classes);
  const assignments = useStore((s) => s.assignments);
  const lives = useStore((s) => s.lives);
  const db = useMemo(
    () => ({ classes, assignments, lives }),
    [classes, assignments, lives],
  );
  const invite = useStore((s) => s.invite);
  const offline = useDemo((s) => s.offline);
  const [text, setText] = useState('');
  const [role, setRole] = useState<OrgRole>('teacher');
  const close = useCallback(() => nav(P.orgMembers), [nav]);

  const { rows, firstInvalid } = useMemo(() => {
    const seen = new Set<string>();
    const out: Row[] = [];
    let bad = -1;
    const now = Date.now();
    text
      .split(/[\s,;]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .forEach((email) => {
        if (seen.has(email)) return;
        seen.add(email);
        if (!EMAIL_RE.test(email)) {
          if (bad < 0) bad = out.length + 1;
          out.push({ email, kind: 'invalid' });
          return;
        }
        const dup = orgMembers.some(
          (m) =>
            m.email === email &&
            (m.status === 'joined' ||
              (m.status !== 'declined' && m.expiresAt > now)),
        );
        if (dup) {
          out.push({ email, kind: 'skip' });
          return;
        }
        const acc = accounts.find((a) => a.email === email);
        out.push({
          email,
          kind: inviteConflict(db, acc, role) ?? (acc ? 'th1' : 'th2'),
        });
      });
    return { rows: out, firstInvalid: bad };
  }, [text, orgMembers, accounts, db, role]);

  const sendable = rows.filter((r) => r.kind === 'th1' || r.kind === 'th2');
  const hasInvalid = firstInvalid > 0;
  const canSend = sendable.length > 0 && !hasInvalid && !offline;

  const send = () => {
    if (!canSend) return;
    const res = invite(
      sendable.map((r) => r.email),
      role,
    );
    toast(res.sent === 1 ? 'Đã gửi lời mời' : `Đã gửi ${res.sent} lời mời`);
    nav(P.orgMembers);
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
          <Button icon={Send} disabled={!canSend} onClick={send}>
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
          placeholder={'ten@truong.edu.vn\nten.khac@truong.edu.vn'}
          error={
            hasInvalid
              ? `Email thứ ${firstInvalid} chưa đúng định dạng. Sửa rồi gửi lại.`
              : undefined
          }
          onChange={(e) => setText(e.target.value)}
        />
        <SelectField
          label="Vai trò trong tổ chức"
          value={role}
          hint="Giảng viên và Người học đổi qua lại được. Quản trị là tài khoản riêng."
          onChange={(e) => setRole(e.target.value as OrgRole)}
          options={(['teacher', 'learner', 'admin'] as OrgRole[]).map((r) => ({
            value: r,
            label: ORG_ROLE_LABEL[r],
          }))}
        />
        {offline && (
          <p className="sm" style={{ color: 'var(--warning)' }} role="status">
            Đang mất kết nối. Chờ kết nối lại rồi gửi lời mời.
          </p>
        )}
        {rows.length > 0 && (
          <div>
            <span className="label">Xem trước · {rows.length} email</span>
            <ul>
              {rows.map((r) => {
                const k = KIND[r.kind];
                return (
                  <li
                    key={r.email}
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
