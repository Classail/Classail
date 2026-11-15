'use client';

import { useEffect, useState } from 'react';
import { Navigate } from '@/lib/router';
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  UserMinus,
  Users,
} from 'lucide-react';
import type {
  MemberStatus,
  MemberView,
  OrganizationView,
  OrgRole,
  Paginated,
  UpdateMemberRequest,
} from '@aquora/contracts';
import { api, errorMessage, isApiError, type QueryParams } from '@/lib/api';
import { useApiQuery } from '@/lib/query';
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
import { P } from '../../routes';
import { InviteDialog } from './InviteDialog';
import {
  fmtDate,
  ORG_ROLE_LABEL,
  useAdminOrg,
  useDebounced,
  useOnline,
} from './hooks';

const STATUS_BADGE: Record<MemberStatus, BadgeKind> = {
  JOINED: 'member-joined',
  PENDING: 'member-pending',
  INACTIVE: 'member-inactive',
  DECLINED: 'member-declined',
};
/** RB-44: Quản trị là tài khoản riêng, không đổi qua lại với Giảng viên/Người học. */
const roleChoices = (r: OrgRole): OrgRole[] =>
  r === 'ADMIN' ? ['ADMIN'] : ['TEACHER', 'LEARNER'];
const ROLE_SUB: Record<OrgRole, string> = {
  ADMIN: 'Tài khoản quản trị riêng: chỉ mời và quản lý thành viên.',
  TEACHER:
    'Phân nhóm trong tổ chức; vẫn soạn quiz và tổ chức live như mọi tài khoản thường.',
  LEARNER: 'Phân nhóm trong tổ chức.',
};
const HEADS = ['Tên', 'Email', 'Vai trò', 'Trạng thái', ''];
const PAGE_SIZE = 20;

type Filter = 'all' | OrgRole;
type Menu = { id: string; x: number; y: number; up: boolean };
type Summary = {
  org: OrganizationView;
  counts: Record<MemberStatus, number>;
  /** Số quản trị viên đã tham gia, để khoá thao tác với quản trị viên cuối cùng (RB-44). */
  joinedAdmins: number;
};

/** A-02 Thành viên tổ chức. Với `invite` mở thêm hộp thoại A-03 (Mời thành viên). */
export function MembersPage({ invite = false }: { invite?: boolean }) {
  const { org: membership, orgId, isAdmin, noOrg } = useAdminOrg();
  const offline = !useOnline();

  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [roleFor, setRoleFor] = useState<MemberView | null>(null);
  const [removeFor, setRemoveFor] = useState<MemberView | null>(null);
  const [busy, setBusy] = useState(false);

  const base = `/organizations/${orgId}`;
  // Thông tin tổ chức và số lượng theo trạng thái (thẻ thống kê); không phụ thuộc bộ lọc.
  const summary = useApiQuery<Summary>(
    ['org-summary', orgId],
    async () => {
      const count = (query: QueryParams) =>
        api<Paginated<MemberView>>(`${base}/members`, {
          query: { ...query, pageSize: 1 },
        }).then((p) => p.meta.total);
      const [org, joined, pending, inactive, declined, joinedAdmins] =
        await Promise.all([
          api<OrganizationView>(base),
          count({ status: 'JOINED' }),
          count({ status: 'PENDING' }),
          count({ status: 'INACTIVE' }),
          count({ status: 'DECLINED' }),
          count({ status: 'JOINED', role: 'ADMIN' }),
        ]);
      return {
        org,
        counts: {
          JOINED: joined,
          PENDING: pending,
          INACTIVE: inactive,
          DECLINED: declined,
        },
        joinedAdmins,
      };
    },
    {
      enabled: !!orgId,
      isEmpty: (d) => Object.values(d.counts).every((n) => n === 0),
    },
  );
  // Một trang thành viên theo vai trò và từ khoá; lọc, tìm, phân trang ở máy chủ.
  const list = useApiQuery(
    ['org-members', orgId, filter, q, page],
    () =>
      api<Paginated<MemberView>>(`${base}/members`, {
        query: {
          role: filter === 'all' ? undefined : filter,
          q: q || undefined,
          page,
          pageSize: PAGE_SIZE,
        },
      }),
    { enabled: !!orgId },
  );
  // Giữ trang cũ trong lúc tải trang mới (gõ tìm kiếm, đổi bộ lọc) để bảng không nháy.
  const [stale, setStale] = useState<Paginated<MemberView>>();
  useEffect(() => {
    if (list.data) setStale(list.data);
  }, [list.data]);
  const pageData = list.data ?? stale;

  // Loại người cuối cùng của trang: lùi về trang trước.
  useEffect(() => {
    if (list.data && list.data.data.length === 0 && page > 1)
      setPage((p) => p - 1);
  }, [list.data, page]);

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

  if (noOrg) return <Navigate to={P.orgCreate} replace />;
  if (
    !isAdmin ||
    !orgId ||
    isApiError(summary.error, 'ADMIN_ACCOUNT_ONLY', 'ORGANIZATION_NOT_FOUND')
  )
    return <Navigate to={P.forbidden} replace />;

  const org = summary.data?.org;
  const counts = summary.data?.counts ?? {
    JOINED: 0,
    PENDING: 0,
    INACTIVE: 0,
    DECLINED: 0,
  };
  const rows = pageData?.data ?? [];
  const total = pageData?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const refresh = () => {
    void list.reload();
    void summary.reload();
  };
  const replaceRow = (updated: MemberView) => {
    const cur = list.data;
    if (cur)
      list.setData({
        ...cur,
        data: cur.data.map((x) => (x.id === updated.id ? updated : x)),
      });
  };

  const isLastAdmin = (m: MemberView) =>
    m.role === 'ADMIN' &&
    m.status === 'JOINED' &&
    (summary.data?.joinedAdmins ?? 1) <= 1;

  const inviteBtn = (
    <Button icon={Plus} to={P.orgInvite} disabled={offline}>
      Mời thành viên
    </Button>
  );

  /** Đổi vai trò giữa Giảng viên và Người học (RB-44); trả true khi đã lưu. */
  const saveRole = async (m: MemberView, role: OrgRole) => {
    if (role === m.role || role === 'ADMIN' || busy) return false;
    setBusy(true);
    try {
      const body: UpdateMemberRequest = { role };
      const updated = await api<MemberView>(`${base}/members/${m.id}`, {
        method: 'PATCH',
        body,
      });
      replaceRow(updated);
      if (filter !== 'all') void list.reload();
      toast('Đã lưu vai trò');
      return true;
    } catch (e) {
      toast(errorMessage(e, 'Chưa lưu được vai trò.'), 'danger');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onRole = (m: MemberView, role: OrgRole) => {
    if (role === m.role) return;
    if (isLastAdmin(m)) {
      toast('Tổ chức cần ít nhất một quản trị viên.', 'warning');
      return;
    }
    void saveRole(m, role);
  };

  /** Gửi lại lời mời đang chờ hoặc mời lại người đã từ chối (RB-32). */
  const resend = async (m: MemberView) => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await api<MemberView>(
        `${base}/members/${m.id}/resend-invitation`,
        { method: 'POST' },
      );
      replaceRow(updated);
      void summary.reload();
      toast(m.status === 'DECLINED' ? 'Đã mời lại' : 'Đã gửi lại lời mời');
    } catch (e) {
      toast(errorMessage(e, 'Chưa gửi lại được lời mời.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  /** Loại khỏi tổ chức (RB-34): chỉ gỡ vai trò, không xoá dữ liệu của họ. */
  const remove = async (m: MemberView) => {
    if (busy) return;
    setBusy(true);
    try {
      await api<void>(`${base}/members/${m.id}`, { method: 'DELETE' });
      toast(`Đã loại ${m.name} khỏi tổ chức`);
      setRemoveFor(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e, 'Chưa loại được thành viên.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const openMenu = (e: React.MouseEvent<HTMLElement>, m: MemberView) => {
    if (menu?.id === m.id) return setMenu(null);
    const r = e.currentTarget.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < 170;
    setMenu({ id: m.id, x: r.right, y: up ? r.top : r.bottom, up });
  };

  const menuMember = menu ? rows.find((m) => m.id === menu.id) : undefined;

  let body: React.ReactNode;
  if (summary.state === 'error' || (list.state === 'error' && !pageData))
    body = (
      <ErrorState
        title="Không tải được danh sách thành viên"
        text={
          (summary.error ?? list.error)?.message ??
          'Máy chủ không phản hồi. Dữ liệu của bạn không bị mất; kiểm tra mạng rồi bấm Thử lại.'
        }
        onRetry={() => {
          summary.retry();
          list.retry();
        }}
      />
    );
  else if (summary.state === 'loading' || !pageData)
    body = <SkelTable heads={HEADS} rows={4} />;
  else if (summary.state === 'empty')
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
          <Stat label="Thành viên" value={counts.JOINED} sub="đã tham gia" />
          <Stat
            label="Chờ chấp nhận"
            value={counts.PENDING}
            sub="đã có tài khoản (TH1)"
            color="var(--info)"
          />
          <Stat
            label="Chưa kích hoạt"
            value={counts.INACTIVE}
            sub="tài khoản do tổ chức tạo (TH2)"
            color="var(--warning)"
          />
          <Stat label="Đã từ chối" value={counts.DECLINED} />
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
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ paddingLeft: 38 }}
            />
          </label>
          <div
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            role="group"
            aria-label="Lọc theo vai trò"
          >
            {(['all', 'TEACHER', 'LEARNER', 'ADMIN'] as Filter[]).map((f) => (
              <Chip
                key={f}
                active={filter === f}
                onClick={() => {
                  setFilter(f);
                  setPage(1);
                }}
              >
                {f === 'all' ? 'Tất cả' : ORG_ROLE_LABEL[f]}
              </Chip>
            ))}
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
                      disabled={offline || busy || m.role === 'ADMIN'}
                      title={
                        m.role === 'ADMIN'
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
                    {m.expired && (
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
                      {(m.status === 'PENDING' || m.status === 'INACTIVE') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Send}
                          disabled={offline || busy}
                          onClick={() => void resend(m)}
                        >
                          Gửi lại
                        </Button>
                      )}
                      {m.status === 'DECLINED' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Send}
                          disabled={offline || busy}
                          onClick={() => void resend(m)}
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
        {total > PAGE_SIZE && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span className="sm muted num">
              Trang {page}/{pages} · {total} thành viên
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronLeft}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronRight}
                disabled={page >= pages}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
              >
                Trang sau
              </Button>
            </div>
          </div>
        )}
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
      sub={`${org?.name ?? membership?.orgName ?? ''} · Enterprise${org?.domain ? ` · ${org.domain}` : ''}`}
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
            disabled={offline || busy || menuMember.role === 'ADMIN'}
            style={{
              width: '100%',
              background: 'transparent',
              cursor: 'pointer',
            }}
            title={
              menuMember.role === 'ADMIN'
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
            disabled={offline || busy || isLastAdmin(menuMember)}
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
          saving={busy}
          onSave={async (role) => {
            if (await saveRole(roleFor, role)) setRoleFor(null);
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
                disabled={busy || offline}
                onClick={() => void remove(removeFor)}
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
      {invite && <InviteDialog orgId={orgId} onSent={refresh} />}
    </TeacherShell>
  );
}

function RoleDialog({
  member,
  lastAdmin,
  saving,
  onClose,
  onSave,
}: {
  member: MemberView;
  lastAdmin: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (r: OrgRole) => void;
}) {
  const [role, setRole] = useState<OrgRole>(member.role);
  const blocked = lastAdmin && role !== 'ADMIN';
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
            disabled={blocked || saving || role === member.role}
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
