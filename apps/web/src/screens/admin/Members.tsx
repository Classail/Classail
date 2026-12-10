'use client';

import { useEffect, useState } from 'react';
import { Navigate } from '@aquora/web-core/router';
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
import {
  api,
  errorMessage,
  isApiError,
  type QueryParams,
} from '@aquora/web-core/api';
import { useApiQuery } from '@aquora/web-core/query';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  ErrorState,
  Ic,
  IllNoMembers,
  OfflineBanner,
  Radio,
  SkelTable,
  Stat,
  StatusBadge,
  toast,
  type BadgeKind,
} from '@aquora/ui';
import { P } from '../../routes';
import { InviteDialog } from './InviteDialog';
import { PlanBanner } from './PlanBanner';
import { common, useT } from '@aquora/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';
import {
  fmtDate,
  orgRoleLabel,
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
const HEAD_KEYS = [
  'members.head.name',
  'members.head.email',
  'members.head.role',
  'members.head.status',
] as const;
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
  const t = useT(cAdmin);
  const tc = useT(common);
  const HEADS = [...HEAD_KEYS.map((k) => t(k)), ''];

  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  // Mở hộp thoại Mời ngay trên trang, không đổi route, để danh sách và bộ lọc không tải lại (A-03).
  const [inviteOpen, setInviteOpen] = useState(invite);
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
  // Thành viên tổ chức không phải Quản trị: báo cần vai trò Quản trị tổ chức (RB-43).
  if (!isAdmin) return <Navigate to={P.forbiddenNeed('admin')} replace />;
  if (
    !orgId ||
    isApiError(summary.error, 'ADMIN_ACCOUNT_ONLY', 'ORGANIZATION_NOT_FOUND')
  )
    return <Navigate to={P.forbiddenGeneric} replace />;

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
    <Button icon={Plus} onClick={() => setInviteOpen(true)} disabled={offline}>
      {t('members.invite')}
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
      toast(t('members.roleSaved'));
      return true;
    } catch (e) {
      toast(errorMessage(e, t('members.roleSaveFailed')), 'danger');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onRole = (m: MemberView, role: OrgRole) => {
    if (role === m.role) return;
    if (isLastAdmin(m)) {
      toast(t('members.needAdmin'), 'warning');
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
      toast(
        m.status === 'DECLINED' ? t('members.reinvited') : t('members.resent'),
      );
    } catch (e) {
      toast(errorMessage(e, t('members.resendFailed')), 'danger');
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
      toast(t('members.removed', { name: m.name }));
      setRemoveFor(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e, t('members.removeFailed')), 'danger');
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
        title={t('members.loadErrorTitle')}
        text={
          (summary.error ?? list.error)?.message ?? t('members.loadErrorText')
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
          illustration={<IllNoMembers size={120} />}
          icon={Users}
          title={t('members.emptyTitle')}
          text={t('members.emptyText')}
          action={
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => setInviteOpen(true)}
            >
              {t('members.invite')}
            </Button>
          }
        />
      </Card>
    );
  else
    body = (
      <>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat
            label={t('members.statMembers')}
            value={counts.JOINED}
            sub={t('members.statMembersSub')}
          />
          <Stat
            label={t('members.statPending')}
            value={counts.PENDING}
            sub={t('members.statPendingSub')}
            color="var(--info)"
          />
          <Stat
            label={t('members.statInactive')}
            value={counts.INACTIVE}
            sub={t('members.statInactiveSub')}
            color="var(--warning)"
          />
          <Stat label={t('members.statDeclined')} value={counts.DECLINED} />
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
              placeholder={t('members.searchPlaceholder')}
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
            aria-label={t('members.filterLabel')}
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
                {f === 'all' ? t('members.all') : orgRoleLabel(f)}
              </Chip>
            ))}
          </div>
        </div>
        <Card style={{ overflowX: 'auto' }}>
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
                      aria-label={t('members.roleOf', { name: m.name })}
                      value={m.role}
                      disabled={offline || busy || m.role === 'ADMIN'}
                      title={
                        m.role === 'ADMIN' ? t('members.adminFixed') : undefined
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
                          {orgRoleLabel(r)}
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
                        {t('members.expiredOn', {
                          date: fmtDate(m.expiresAt),
                        })}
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
                          {t('members.resend')}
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
                          {t('members.reinvite')}
                        </Button>
                      )}
                      <span data-menu>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={MoreHorizontal}
                          aria-label={t('members.moreActions', {
                            name: m.name,
                          })}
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
                    {t('members.noMatch')}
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
              {t('members.pageInfo', { page, pages, total })}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronLeft}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t('members.prevPage')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronRight}
                disabled={page >= pages}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
              >
                {t('members.nextPage')}
              </Button>
            </div>
          </div>
        )}
        <p className="sm muted">{t('members.roleNote')}</p>
      </>
    );

  return (
    <TeacherShell
      role="admin"
      active="members"
      title={t('members.title')}
      sub={`${org?.name ?? membership?.orgName ?? ''} · Enterprise${org?.domain ? ` · ${org.domain}` : ''}`}
      actions={inviteBtn}
      banner={
        offline ? <OfflineBanner sub={t('members.offlineSub')} /> : undefined
      }
    >
      <PlanBanner orgId={orgId} />
      {body}

      {menu && menuMember && (
        <div
          role="menu"
          aria-label={t('members.actions')}
          data-menu
          style={{
            position: 'fixed',
            left: Math.max(8, menu.x - 230),
            top: menu.up ? menu.y - 8 : menu.y + 4,
            transform: menu.up ? 'translateY(-100%)' : undefined,
            zIndex: 40,
            width: 230,
            padding: 6,
            background: 'var(--surface)',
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
              menuMember.role === 'ADMIN' ? t('members.adminFixed') : undefined
            }
            onClick={() => {
              setRoleFor(menuMember);
              setMenu(null);
            }}
          >
            <Ic i={Pencil} size={18} />
            {t('members.changeRole')}
          </button>
          <button
            type="button"
            role="menuitem"
            className="navitem"
            disabled={offline || busy || isLastAdmin(menuMember)}
            title={isLastAdmin(menuMember) ? t('members.needAdmin') : undefined}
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
            {t('members.remove')}
          </button>
          {isLastAdmin(menuMember) && (
            <p className="cap muted" style={{ padding: '4px 14px 6px' }}>
              {t('members.lastAdmin')}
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
          title={t('members.removeTitle', { name: removeFor.name })}
          onClose={() => setRemoveFor(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRemoveFor(null)}>
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy || offline}
                onClick={() => void remove(removeFor)}
              >
                {t('members.remove')}
              </Button>
            </>
          }
        >
          {t('members.removeText')}
        </Dialog>
      )}
      {inviteOpen && (
        <InviteDialog
          orgId={orgId}
          onSent={refresh}
          onClose={invite ? undefined : () => setInviteOpen(false)}
        />
      )}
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
  const t = useT(cAdmin);
  const tc = useT(common);
  const blocked = lastAdmin && role !== 'ADMIN';
  return (
    <Dialog
      title={t('members.roleTitle', { name: member.name })}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button
            disabled={blocked || saving || role === member.role}
            onClick={() => onSave(role)}
          >
            {t('members.saveRole')}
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
          label={orgRoleLabel(r)}
          sub={t(`members.roleSub.${r}`)}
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
          {t('members.lastAdminBlocked')}
        </p>
      )}
      <p className="sm muted" style={{ marginTop: 8 }}>
        {t('members.roleDialogNote')}
      </p>
    </Dialog>
  );
}
