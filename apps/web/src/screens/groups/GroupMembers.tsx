'use client';

import {
  Ellipsis,
  FileText,
  Mail,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Shuffle,
  Upload,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import type { ClassDetail, ClassMemberView } from '@classail/contracts';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  IllNoMembers,
  Menu,
  MenuButton,
  MenuItem,
  SkelTable,
  toast,
} from '@classail/ui';
import { Link, useNavigate } from '@classail/web-core/router';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { common, useT } from '@classail/web-core/i18n';
import { AccountAvatar } from '../../components/AccountAvatar';
import { ProChip } from '../../components/ProChip';
import { SearchBox } from '../../components/SearchBox';
import { foldText } from '../../lib/foldText';
import { refreshPlan, usePlan, usePlanDialog } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { useIsMobile } from '../../lib/useIsMobile';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';
import {
  classQueryKey,
  getClassMembers,
  removeMember,
  resendActivation,
  resendAllActivations,
  setMemberRole,
  ts,
} from '../teacher/classApi';
import { dmy } from '../teacher/format';
import { Gate } from '../teacher/Gate';
import { ImportStudentsDialog } from '../teacher/ImportStudentsDialog';
import { AddMemberDialog } from './AddMemberDialog';
import { managerRole, type GroupRole } from './data';
import { RoleChip } from './GroupRow';
import { JoinCode, JoinQrDialog } from './JoinCode';
import { JoinRequests } from './JoinRequests';
import { useAction } from './useAction';

type Row = Pick<
  ClassMemberView,
  'accountId' | 'name' | 'email' | 'joinedAt' | 'avatar'
> & {
  role: GroupRole;
  /** null: dòng của Chủ nhóm, không có menu. */
  member: ClassMemberView | null;
};

/**
 * Tab Thành viên của Chủ nhóm và Admin (NH-10): mã tham gia, danh sách có tìm kiếm, thêm và loại người; Chủ nhóm đặt và
 * thôi Admin (RB-142). API không trả Chủ nhóm trong danh sách nên dòng đó lấy từ `cls.owner`, thiếu thì là tài khoản đang
 * mở trang.
 */
export function GroupMembers({
  cls,
  onChange,
  onFail,
}: {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
  onFail: () => void;
}) {
  const me = useMe();
  const nav = useNavigate();
  const phone = useIsMobile(768);
  const t = useT(eGroups);
  const tk = useT(eClass);
  const tc = useT(common);
  const isOwner = managerRole(cls) === 'owner';
  const { plan, allows } = usePlan();
  const introduce = usePlanDialog((s) => s.open);
  const openSettings = useSettingsDialog((s) => s.open);
  const [term, setTerm] = useState('');
  const [qr, setQr] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<ClassMemberView | null>(null);
  const [changing, setChanging] = useState<ClassMemberView | null>(null);
  const q = useApiQuery([...classQueryKey(cls.id), 'members'], () =>
    getClassMembers(cls.id),
  );
  const { busy, run } = useAction(onFail);
  const canImport = allows('ROSTER_IMPORT', cls);
  const members = q.data ?? [];
  /** Nhóm bị ẩn không nhận người mới bằng cách nào (RB-148). */
  const canGrow = !cls.archived && !cls.hiddenAt;
  // Máy chủ trả hạn mức từ khi có vai trò Admin.
  const adminLimit = cls.adminLimit;
  const adminCount =
    cls.adminCount ?? members.filter((m) => m.role === 'ADMIN').length;
  const adminsFull = adminLimit !== undefined && adminCount >= adminLimit;
  /** Gói Miễn phí: nâng gói thì có thêm suất Admin. Đủ suất của Pro thì chỉ còn cách thôi bớt. */
  const canUpgrade = !allows('CLASS_LIVE', cls);

  /** Danh sách vừa đổi: làm mới ngầm mọi khung theo khoá lớp, gồm số thành viên ở đầu trang và Bảng điểm. */
  const rosterChanged = () => {
    void refreshPlan();
    void invalidateApiQueries(classQueryKey(cls.id));
  };
  const resendOne = (m: ClassMemberView) =>
    void run(async () => {
      await resendActivation(cls.id, m.accountId);
      toast(tk('detail.resendOneDone', { name: m.name, email: m.email }));
    }, tk('detail.resendFailed'));
  const resendAll = () =>
    void run(async () => {
      const res = await resendAllActivations(cls.id);
      toast(tk('detail.resendAllDone', { count: res.resentCount }));
    }, tk('detail.resendFailed'));
  const askRole = (m: ClassMemberView) => {
    if (m.role === 'ADMIN' || !adminsFull) setChanging(m);
    else if (canUpgrade) openSettings('plan');
    else toast(t('memberList.adminFull', { max: adminLimit }), 'info');
  };
  const changeRole = (m: ClassMemberView) =>
    void run(async () => {
      const role = m.role === 'ADMIN' ? 'MEMBER' : 'ADMIN';
      const saved = await setMemberRole(cls.id, m.accountId, role);
      q.setData((cur) =>
        (cur ?? members).map((x) =>
          x.accountId === m.accountId ? { ...x, ...saved, role } : x,
        ),
      );
      rosterChanged();
      setChanging(null);
      toast(
        t(
          role === 'ADMIN' ? 'memberList.madeAdmin' : 'memberList.unmadeAdmin',
          { name: m.name },
        ),
      );
    }, t('memberList.roleFailed'));
  const remove = (m: ClassMemberView) =>
    void run(async () => {
      await removeMember(cls.id, m.accountId);
      q.setData((cur) =>
        (cur ?? members).filter((x) => x.accountId !== m.accountId),
      );
      rosterChanged();
      setRemoving(null);
      toast(tk('detail.remove.done'));
    }, tk('detail.remove.failed'));

  const wanted = foldText(term);
  const owner = cls.owner ?? (isOwner ? me : null);
  const byRole = (role: 'admin' | 'member'): Row[] =>
    members
      .filter((m) => (m.role === 'ADMIN') === (role === 'admin'))
      .map((m) => ({ ...m, role, member: m }));
  const rows: Row[] = [
    ...(owner
      ? [
          {
            accountId: 'owner',
            name: owner.name,
            email: owner.email,
            joinedAt: cls.createdAt,
            avatar: owner.avatar,
            role: 'owner' as const,
            member: null,
          },
        ]
      : []),
    ...byRole('admin'),
    ...byRole('member'),
  ].filter(
    (r) =>
      !wanted ||
      foldText(`${r.name} ${r.email} ${r.member?.studentId ?? ''}`).includes(
        wanted,
      ),
  );

  const person = (r: Row) => (
    <span className="member-cell">
      <AccountAvatar
        avatar={r.avatar}
        name={r.name}
        size={phone ? 40 : undefined}
      />
      <span className="row-text">
        {r.member ? (
          <Link to={P.classLearner(cls.id, r.accountId)} className="md">
            {r.name}
          </Link>
        ) : (
          <span className="md">{r.name}</span>
        )}
        <span className="sm muted">
          {r.member?.studentId ? `${r.member.studentId}, ` : ''}
          {r.email}
        </span>
        {r.member?.status === 'INACTIVE' && (
          <span>
            <Badge tone="warning">{tk('detail.roster.inactive')}</Badge>
          </span>
        )}
      </span>
    </span>
  );
  /** Admin không đụng tới Admin khác; tự rời nhóm bằng nút ở đầu trang (RB-142). */
  const canEdit = (m: ClassMemberView) =>
    !cls.archived && (isOwner || m.role !== 'ADMIN');
  const menu = ({ member: m }: Row) =>
    m && (
      <Menu
        isNonModal
        trigger={
          <MenuButton
            variant="quiet"
            size={phone ? 'md' : 'sm'}
            icon={Ellipsis}
            iconOnly
            aria-label={t('memberList.menu', { name: m.name })}
          />
        }
      >
        <MenuItem
          id="result"
          icon={FileText}
          onAction={() => nav(P.classLearner(cls.id, m.accountId))}
        >
          {t('memberList.result')}
        </MenuItem>
        {isOwner &&
          !cls.archived &&
          adminLimit !== undefined &&
          m.status !== 'INACTIVE' && (
            <MenuItem
              id="role"
              icon={m.role === 'ADMIN' ? ShieldOff : ShieldCheck}
              textValue={t(
                m.role === 'ADMIN'
                  ? 'memberList.unmakeAdmin'
                  : 'memberList.makeAdmin',
              )}
              onAction={() => askRole(m)}
            >
              {m.role === 'ADMIN' ? (
                t('memberList.unmakeAdmin')
              ) : (
                <>
                  {t('memberList.makeAdmin')}{' '}
                  {adminsFull && canUpgrade && <ProChip />}
                </>
              )}
            </MenuItem>
          )}
        {m.status === 'INACTIVE' && !cls.archived && (
          <MenuItem id="resend" icon={Mail} onAction={() => resendOne(m)}>
            {tk('detail.roster.resendOne')}
          </MenuItem>
        )}
        {canEdit(m) && (
          <MenuItem
            id="remove"
            icon={UserX}
            tone="danger"
            onAction={() => setRemoving(m)}
          >
            {tk('detail.roster.remove')}
          </MenuItem>
        )}
      </Menu>
    );
  const heads = [
    t('memberList.col.name'),
    t('memberList.col.role'),
    t('memberList.col.joined'),
    '',
  ];

  return (
    <div className="gcols">
      <div className="group-people">
        {!cls.archived && !!cls.pendingRequestCount && (
          <JoinRequests cls={cls} onChange={onChange} />
        )}
        <section
          aria-labelledby="group-members"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div>
            <h2 id="group-members" className="h2">
              {t('memberList.title')}
            </h2>
            {members.length > 0 && (
              <p className="sm muted">
                {adminLimit !== undefined &&
                  `${
                    isOwner && plan && !cls.orgName
                      ? t('memberList.adminsOfPlan', {
                          plan: plan.name,
                          used: adminCount,
                          max: adminLimit,
                        })
                      : t('memberList.admins', {
                          used: adminCount,
                          max: adminLimit,
                        })
                  } `}
                {tk('detail.roster.removeNote')}
              </p>
            )}
          </div>
          <div className="gtools">
            <SearchBox
              value={term}
              onChange={setTerm}
              label={t('memberList.search')}
            />
            {!cls.archived && (
              <>
                {canImport && canGrow && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={UserPlus}
                    onClick={() => setAdding(true)}
                  >
                    {t('memberList.add')}
                  </Button>
                )}
                {canGrow && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Upload}
                    onClick={() => {
                      if (canImport) setImporting(true);
                      else if (isOwner) introduce('ROSTER_IMPORT');
                      else toast(t('page.ownerPlan'), 'info');
                    }}
                  >
                    {tk('detail.importStudents')}
                    {!canImport && <ProChip />}
                  </Button>
                )}
                {members.some((m) => m.status === 'INACTIVE') && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Mail}
                    disabled={busy}
                    onClick={resendAll}
                  >
                    {tk('detail.roster.resendAll')}
                  </Button>
                )}
                {members.length > 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Shuffle}
                    to={P.classTools(cls.id)}
                  >
                    {tk('detail.tools')}
                  </Button>
                )}
              </>
            )}
          </div>
          {/* Chiếu mã QR lên màn lớp thì làm mờ tên, email phía sau hộp thoại. */}
          <div className={qr ? 'blur-pii' : undefined}>
            <Gate
              state={q.state}
              retry={q.retry}
              apiError={q.error}
              error={{ title: t('memberList.loadFailed') }}
              loading={<SkelTable heads={heads} rows={4} />}
            >
              {members.length === 0 ? (
                <EmptyState
                  illustration={<IllNoMembers size={120} />}
                  icon={Users}
                  title={tk('detail.roster.emptyTitle')}
                  text={
                    cls.archived
                      ? tk('detail.code.archivedText')
                      : cls.hiddenAt
                        ? t('hidden.codeText')
                        : tk(
                            canImport
                              ? 'detail.roster.emptyText'
                              : 'detail.roster.emptyTextCode',
                          )
                  }
                  action={
                    !canGrow ? undefined : (
                      <Button
                        variant="secondary"
                        icon={QrCode}
                        onClick={() => setQr(true)}
                      >
                        {tk('detail.code.showQr')}
                      </Button>
                    )
                  }
                />
              ) : rows.length === 0 ? (
                <p className="muted">{t('memberList.noMatch')}</p>
              ) : phone ? (
                <ul className="class-rows">
                  {rows.map((r) => (
                    <li key={r.accountId}>
                      {person(r)}
                      {r.role !== 'member' && <RoleChip role={r.role} />}
                      {menu(r)}
                    </li>
                  ))}
                </ul>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      {heads.map((h, i) => (
                        <th key={i} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.accountId}>
                        <td>{person(r)}</td>
                        <td>
                          <RoleChip role={r.role} />
                        </td>
                        <td className="muted">{dmy(ts(r.joinedAt))}</td>
                        <td style={{ textAlign: 'right' }}>{menu(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Gate>
          </div>
        </section>
      </div>
      {!cls.archived && (
        <aside className="gside">
          <JoinCode
            onFail={onFail}
            cls={cls}
            onChange={onChange}
            onShowQr={() => setQr(true)}
          />
        </aside>
      )}

      {qr && <JoinQrDialog cls={cls} onClose={() => setQr(false)} />}
      {adding && (
        <AddMemberDialog
          classId={cls.id}
          onClose={() => setAdding(false)}
          onAdded={rosterChanged}
        />
      )}
      {importing && (
        <ImportStudentsDialog
          classId={cls.id}
          className={cls.name}
          onClose={() => setImporting(false)}
          onSuccess={rosterChanged}
        />
      )}
      {changing && (
        <Dialog
          title={t(
            changing.role === 'ADMIN'
              ? 'memberList.unmakeAdminTitle'
              : 'memberList.makeAdminTitle',
            { name: changing.name },
          )}
          onClose={() => setChanging(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setChanging(null)}>
                {tc('action.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => changeRole(changing)}>
                {t(
                  changing.role === 'ADMIN'
                    ? 'memberList.unmakeAdmin'
                    : 'memberList.makeAdmin',
                )}
              </Button>
            </>
          }
        >
          {t(
            changing.role === 'ADMIN'
              ? 'memberList.unmakeAdminText'
              : 'memberList.makeAdminText',
          )}
        </Dialog>
      )}
      {removing && (
        <Dialog
          title={tk('detail.remove.title', { name: removing.name })}
          onClose={() => setRemoving(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => remove(removing)}
              >
                {tk('detail.roster.remove')}
              </Button>
            </>
          }
        >
          {tk('detail.remove.text')}
        </Dialog>
      )}
    </div>
  );
}
