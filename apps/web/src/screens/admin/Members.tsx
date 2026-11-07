'use client';

import { useEffect, useMemo, useState } from 'react';
import { Navigate } from '@/lib/router';
import {
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  UserMinus,
  Users,
} from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  Ic,
  OfflineBanner,
  Radio,
  SkelTable,
  Stat,
  StatusBadge,
  toast,
  type BadgeKind,
} from '../../ui';
import { useDemo, useMockQuery } from '../../mock/demo';
import { useStore } from '../../mock/store';
import {
  ORG_ROLE_LABEL,
  type MemberStatus,
  type OrgMember,
  type OrgRole,
} from '../../mock/types';
import { P } from '../../routes';
import { InviteDialog } from './InviteDialog';
import { fmtDate, useAdminOrg } from './hooks';

const STATUS_BADGE: Record<MemberStatus, BadgeKind> = {
  joined: 'member-joined',
  pending: 'member-pending',
  inactive: 'member-inactive',
  declined: 'member-declined',
};
/** RB-44: Quản trị là tài khoản riêng, không đổi qua lại với Giảng viên/Người học. */
const roleChoices = (r: OrgRole): OrgRole[] =>
  r === 'admin' ? ['admin'] : ['teacher', 'learner'];
const ROLE_SUB: Record<OrgRole, string> = {
  admin: 'Tài khoản quản trị riêng: chỉ mời và quản lý thành viên.',
  teacher:
    'Phân nhóm trong tổ chức; vẫn soạn quiz và tổ chức live như mọi tài khoản thường.',
  learner: 'Phân nhóm trong tổ chức.',
};
const HEADS = ['Tên', 'Email', 'Vai trò', 'Trạng thái', ''];

type Filter = 'all' | OrgRole;
type Menu = { id: string; x: number; y: number; up: boolean };

/** A-02 Thành viên tổ chức. Với `invite` mở thêm hộp thoại A-03 (Mời thành viên). */
export function MembersPage({ invite = false }: { invite?: boolean }) {
  const { org, orgMembers, isAdmin, noOrg, joinedAdmins } = useAdminOrg();
  const changeRole = useStore((s) => s.changeMemberRole);
  const removeMember = useStore((s) => s.removeMember);
  const resend = useStore((s) => s.resendInvite);
  const offline = useDemo((s) => s.offline);
  const q = useMockQuery(orgMembers, { isEmpty: (d) => d.length === 0 });

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [menu, setMenu] = useState<Menu | null>(null);
  const [roleFor, setRoleFor] = useState<OrgMember | null>(null);
  const [removeFor, setRemoveFor] = useState<OrgMember | null>(null);

  useEffect(() => {
    if (!menu) return;
    const off = () => setMenu(null);
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-menu]')) off();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', off, true);
    window.addEventListener('resize', off);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', off, true);
      window.removeEventListener('resize', off);
    };
  }, [menu]);

  const counts = useMemo(() => {
    const c = { joined: 0, pending: 0, inactive: 0, declined: 0 };
    orgMembers.forEach((m) => c[m.status]++);
    return c;
  }, [orgMembers]);

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return orgMembers.filter(
      (m) =>
        (filter === 'all' || m.role === filter) &&
        (!t ||
          m.name.toLowerCase().includes(t) ||
          m.email.toLowerCase().includes(t)),
    );
  }, [orgMembers, search, filter]);

  if (noOrg) return <Navigate to={P.orgCreate} replace />;
  if (!isAdmin || !org) return <Navigate to={P.forbidden} replace />;

  const isLastAdmin = (m: OrgMember) =>
    m.role === 'admin' && m.status === 'joined' && joinedAdmins.length <= 1;
  const expired = (m: OrgMember) =>
    m.status !== 'joined' &&
    m.status !== 'declined' &&
    m.expiresAt < Date.now();

  const inviteBtn = (
    <Button icon={Plus} to={P.orgInvite} disabled={offline}>
      Mời thành viên
    </Button>
  );

  const onRole = (m: OrgMember, role: OrgRole) => {
    if (role === m.role) return;
    if (isLastAdmin(m)) {
      toast('Tổ chức cần ít nhất một quản trị viên.', 'warning');
      return;
    }
    changeRole(m.id, role);
    toast('Đã lưu vai trò');
  };

  const openMenu = (e: React.MouseEvent<HTMLElement>, m: OrgMember) => {
    if (menu?.id === m.id) return setMenu(null);
    const r = e.currentTarget.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < 170;
    setMenu({ id: m.id, x: r.right, y: up ? r.top : r.bottom, up });
  };

  const menuMember = menu
    ? orgMembers.find((m) => m.id === menu.id)
    : undefined;

  let body: React.ReactNode;
  if (q.state === 'loading') body = <SkelTable heads={HEADS} rows={4} />;
  else if (q.state === 'error')
    body = (
      <ErrorState
        title="Không tải được danh sách thành viên"
        text="Máy chủ không phản hồi. Dữ liệu của bạn không bị mất; kiểm tra mạng rồi bấm Thử lại."
        onRetry={q.retry}
      />
    );
  else if (q.state === 'empty')
    body = (
      <Card>
        <EmptyState
          icon={Users}
          title="Chưa có thành viên nào"
          text="Mời đồng nghiệp và người học bằng email. Email đã có tài khoản nhận lời mời; email chưa có sẽ được tạo tài khoản và kích hoạt."
          action={
            <Button icon={Plus} to={P.orgInvite}>
              Mời thành viên
            </Button>
          }
        />
      </Card>
    );
  else
    body = (
      <>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat label="Thành viên" value={counts.joined} sub="đã tham gia" />
          <Stat
            label="Chờ chấp nhận"
            value={counts.pending}
            sub="đã có tài khoản (TH1)"
            color="var(--info)"
          />
          <Stat
            label="Chưa kích hoạt"
            value={counts.inactive}
            sub="tài khoản do tổ chức tạo (TH2)"
            color="var(--warning)"
          />
          <Stat label="Đã từ chối" value={counts.declined} />
        </div>
        <div
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <label
            htmlFor="member-search"
            style={{ position: 'relative', flex: '1 1 240px', maxWidth: 360 }}
          >
            <span
              style={{
                position: 'absolute',
                left: 12,
                top: 12,
                color: 'var(--muted-foreground)',
                display: 'inline-flex',
              }}
            >
              <Ic i={Search} size={18} />
            </span>
            <input
              id="member-search"
              className="input"
              type="text"
              placeholder="Tìm theo tên hoặc email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 38 }}
            />
          </label>
          <div
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            role="group"
            aria-label="Lọc theo vai trò"
          >
            <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
              Tất cả
            </Chip>
            <Chip
              active={filter === 'teacher'}
              onClick={() => setFilter('teacher')}
            >
              Giảng viên
            </Chip>
            <Chip
              active={filter === 'learner'}
              onClick={() => setFilter('learner')}
            >
              Người học
            </Chip>
            <Chip
              active={filter === 'admin'}
              onClick={() => setFilter('admin')}
            >
              Quản trị
            </Chip>
          </div>
        </div>
        <Card style={{ overflow: 'hidden' }}>
          <table className="table">
            <thead>
              <tr>
                {HEADS.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td className="md">{m.name}</td>
                  <td className="muted">{m.email}</td>
                  <td>
                    <select
                      className="input"
                      aria-label={`Vai trò của ${m.name}`}
                      value={m.role}
                      disabled={offline || m.role === 'admin'}
                      title={
                        m.role === 'admin'
                          ? 'Quản trị là tài khoản riêng, không đổi vai trò.'
                          : undefined
                      }
                      onChange={(e) => onRole(m, e.target.value as OrgRole)}
                      style={{
                        height: 36,
                        width: 150,
                        fontSize: 14,
                        padding: '0 10px',
                      }}
                    >
                      {roleChoices(m.role).map((r) => (
                        <option key={r} value={r}>
                          {ORG_ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <StatusBadge kind={STATUS_BADGE[m.status]} />
                    {expired(m) && (
                      <span
                        className="cap"
                        style={{
                          display: 'block',
                          color: 'var(--warning)',
                          marginTop: 2,
                        }}
                      >
                        Hết hạn {fmtDate(m.expiresAt)}
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div
                      style={{
                        display: 'flex',
                        gap: 4,
                        justifyContent: 'flex-end',
                        alignItems: 'center',
                      }}
                    >
                      {(m.status === 'pending' || m.status === 'inactive') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Send}
                          disabled={offline}
                          onClick={() => {
                            resend(m.id);
                            toast('Đã gửi lại lời mời');
                          }}
                        >
                          Gửi lại
                        </Button>
                      )}
                      {m.status === 'declined' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Send}
                          disabled={offline}
                          onClick={() => {
                            resend(m.id);
                            toast('Đã mời lại');
                          }}
                        >
                          Mời lại
                        </Button>
                      )}
                      <span data-menu>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={MoreHorizontal}
                          aria-label={`Thêm hành động cho ${m.name}`}
                          aria-haspopup="menu"
                          aria-expanded={menu?.id === m.id}
                          onClick={(e) => openMenu(e, m)}
                        />
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={HEADS.length}
                    className="muted"
                    style={{ textAlign: 'center', height: 80 }}
                  >
                    Không có thành viên phù hợp. Thử đổi từ khoá hoặc bộ lọc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <p className="sm muted">
          Vai trò chỉ dùng để phân nhóm trong tổ chức. Mọi tài khoản, trong hay
          ngoài tổ chức, đều soạn quiz, tổ chức live, giao bài và làm bài.
        </p>
      </>
    );

  return (
    <TeacherShell
      role="admin"
      active="Thành viên"
      title="Thành viên"
      sub={`${org.name} · Enterprise${org.domain ? ` · ${org.domain}` : ''}`}
      actions={inviteBtn}
      banner={
        offline ? (
          <OfflineBanner sub="Chưa thể mời hay đổi vai trò. Dữ liệu đang xem là bản đã tải." />
        ) : undefined
      }
    >
      {body}

      {menu && menuMember && (
        <div
          role="menu"
          aria-label="Hành động"
          data-menu
          style={{
            position: 'fixed',
            left: Math.max(8, menu.x - 230),
            top: menu.up ? menu.y - 8 : menu.y + 4,
            transform: menu.up ? 'translateY(-100%)' : undefined,
            zIndex: 40,
            width: 230,
            padding: 6,
            background: '#FFFFFF',
            border: '3px solid var(--ink)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-sm)',
            textAlign: 'left',
          }}
        >
          <button
            type="button"
            role="menuitem"
            className="navitem"
            disabled={offline || menuMember.role === 'admin'}
            style={{
              width: '100%',
              background: 'transparent',
              cursor: 'pointer',
            }}
            title={
              menuMember.role === 'admin'
                ? 'Quản trị là tài khoản riêng, không đổi vai trò.'
                : undefined
            }
            onClick={() => {
              setRoleFor(menuMember);
              setMenu(null);
            }}
          >
            <Ic i={Pencil} size={18} />
            Đổi vai trò
          </button>
          <button
            type="button"
            role="menuitem"
            className="navitem"
            disabled={offline || isLastAdmin(menuMember)}
            title={
              isLastAdmin(menuMember)
                ? 'Tổ chức cần ít nhất một quản trị viên.'
                : undefined
            }
            style={{
              width: '100%',
              background: 'transparent',
              cursor: isLastAdmin(menuMember) ? 'not-allowed' : 'pointer',
              color: isLastAdmin(menuMember)
                ? 'var(--muted-foreground)'
                : 'var(--danger)',
            }}
            onClick={() => {
              setRemoveFor(menuMember);
              setMenu(null);
            }}
          >
            <Ic i={UserMinus} size={18} />
            Loại khỏi tổ chức
          </button>
          {isLastAdmin(menuMember) && (
            <p className="cap muted" style={{ padding: '4px 14px 6px' }}>
              Quản trị viên cuối cùng không thể bị loại.
            </p>
          )}
        </div>
      )}

      {roleFor && (
        <RoleDialog
          member={roleFor}
          lastAdmin={isLastAdmin(roleFor)}
          onClose={() => setRoleFor(null)}
          onSave={(role) => {
            changeRole(roleFor.id, role);
            toast('Đã lưu vai trò');
            setRoleFor(null);
          }}
        />
      )}
      {removeFor && (
        <Dialog
          title={`Loại ${removeFor.name} khỏi tổ chức?`}
          onClose={() => setRemoveFor(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRemoveFor(null)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  removeMember(removeFor.id);
                  toast(`Đã loại ${removeFor.name} khỏi tổ chức`);
                  setRemoveFor(null);
                }}
              >
                Loại khỏi tổ chức
              </Button>
            </>
          }
        >
          Quiz, lớp và kết quả do bạn ấy tạo vẫn được giữ; chỉ gỡ vai trò trong
          tổ chức. Bạn ấy có thể được mời lại sau.
        </Dialog>
      )}
      {invite && <InviteDialog />}
    </TeacherShell>
  );
}

function RoleDialog({
  member,
  lastAdmin,
  onClose,
  onSave,
}: {
  member: OrgMember;
  lastAdmin: boolean;
  onClose: () => void;
  onSave: (r: OrgRole) => void;
}) {
  const [role, setRole] = useState<OrgRole>(member.role);
  const blocked = lastAdmin && role !== 'admin';
  return (
    <Dialog
      title={`Đổi vai trò của ${member.name}`}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Huỷ
          </Button>
          <Button
            disabled={blocked || role === member.role}
            onClick={() => onSave(role)}
          >
            Lưu vai trò
          </Button>
        </>
      }
    >
      <p className="sm muted" style={{ marginTop: -8, marginBottom: 8 }}>
        {member.email}
      </p>
      {roleChoices(member.role).map((r) => (
        <Radio
          key={r}
          name="role"
          label={ORG_ROLE_LABEL[r]}
          sub={ROLE_SUB[r]}
          checked={role === r}
          onChange={() => setRole(r)}
        />
      ))}
      {blocked && (
        <p
          className="sm"
          style={{ color: 'var(--warning)', marginTop: 8 }}
          role="alert"
        >
          Tổ chức cần ít nhất một quản trị viên. Chọn người khác làm quản trị
          trước khi đổi vai trò này.
        </p>
      )}
      <p className="sm muted" style={{ marginTop: 8 }}>
        Giảng viên và Người học chỉ dùng để phân nhóm; đổi qua lại không đổi
        quyền với quiz, lớp hay kết quả của họ. Quản trị là tài khoản riêng:
        muốn đổi thì loại khỏi tổ chức rồi mời tài khoản khác.
      </p>
    </Dialog>
  );
}
