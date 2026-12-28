'use client';

import {
  Ellipsis,
  FileText,
  Mail,
  QrCode,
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
import { refreshTeacherClasses } from '../../shells';
import { AccountAvatar } from '../../components/AccountAvatar';
import { ProChip } from '../../components/ProChip';
import { SearchBox } from '../../components/SearchBox';
import { foldText } from '../../lib/foldText';
import { refreshPlan, usePlan, usePlanDialog } from '../../lib/plan';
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
  ts,
} from '../teacher/classApi';
import { dmy } from '../teacher/format';
import { Gate } from '../teacher/Gate';
import { ImportStudentsDialog } from '../teacher/ImportStudentsDialog';
import { AddMemberDialog } from './AddMemberDialog';
import { RoleChip } from './GroupRow';
import { JoinCode, JoinQrDialog } from './JoinCode';
import { useAction } from './useAction';

type Row = Pick<
  ClassMemberView,
  'accountId' | 'name' | 'email' | 'joinedAt' | 'avatar'
> & {
  /** null: dòng của chính Chủ nhóm, không có menu. */
  member: ClassMemberView | null;
};

/**
 * Tab Thành viên của Chủ nhóm (NH-10): mã tham gia, danh sách có tìm kiếm, thêm và loại người. API chỉ trả người học nên
 * dòng Chủ nhóm lấy từ tài khoản đang mở trang.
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
  const { allows } = usePlan();
  const introduce = usePlanDialog((s) => s.open);
  const [term, setTerm] = useState('');
  const [qr, setQr] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<ClassMemberView | null>(null);
  const q = useApiQuery([...classQueryKey(cls.id), 'members'], () =>
    getClassMembers(cls.id),
  );
  const { busy, run } = useAction(onFail);
  const canImport = allows('ROSTER_IMPORT', cls);
  const members = q.data ?? [];

  /** Danh sách vừa đổi: làm mới ngầm mọi khung theo khoá lớp, gồm số thành viên ở đầu trang và Bảng điểm. */
  const rosterChanged = () => {
    void refreshPlan();
    refreshTeacherClasses();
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
  const rows: Row[] = [
    ...(me
      ? [
          {
            accountId: me.id,
            name: me.name,
            email: me.email,
            joinedAt: cls.createdAt,
            avatar: me.avatar,
            member: null,
          },
        ]
      : []),
    ...members.map((m) => ({ ...m, member: m })),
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
        {m.status === 'INACTIVE' && !cls.archived && (
          <MenuItem id="resend" icon={Mail} onAction={() => resendOne(m)}>
            {tk('detail.roster.resendOne')}
          </MenuItem>
        )}
        {!cls.archived && (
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
      <section
        aria-labelledby="group-members"
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div>
          <h2 id="group-members" className="h2">
            {t('memberList.title')}
          </h2>
          {members.length > 0 && (
            <p className="sm muted">{tk('detail.roster.removeNote')}</p>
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
              {canImport && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={UserPlus}
                  onClick={() => setAdding(true)}
                >
                  {t('memberList.add')}
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                icon={Upload}
                onClick={() =>
                  canImport ? setImporting(true) : introduce('ROSTER_IMPORT')
                }
              >
                {tk('detail.importStudents')}
                {!canImport && <ProChip />}
              </Button>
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
                    : tk(
                        canImport
                          ? 'detail.roster.emptyText'
                          : 'detail.roster.emptyTextCode',
                      )
                }
                action={
                  cls.archived ? undefined : (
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
                    {r.member ? menu(r) : <RoleChip role="owner" />}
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
                        <RoleChip role={r.member ? 'member' : 'owner'} />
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
      {!cls.archived && (
        <JoinCode
          onFail={onFail}
          cls={cls}
          onChange={onChange}
          onShowQr={() => setQr(true)}
        />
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
