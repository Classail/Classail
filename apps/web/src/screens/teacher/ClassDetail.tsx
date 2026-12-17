'use client';

import { useMemo, useState } from 'react';
import type {
  ClassDetail as ClassDetailView,
  ClassMemberView,
  Paginated,
  QuizSummary,
  RotateCodeResponse,
  LiveForm,
} from '@classail/contracts';
import { STUDENT_ID_PATTERN, validateLiveForm } from '@classail/contracts';
import FormEditor from '../live/FormEditor';
import { Link, useNavigate, useParams } from '@classail/web-core/router';
import {
  ArchiveRestore,
  Link2,
  Mail,
  Pencil,
  QrCode,
  RefreshCw,
  Upload,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { refreshTeacherClasses, TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  IllNoMembers,
  QrCard,
  SkelTable,
  StatusBadge,
  TextField,
  toast,
  type BadgeKind,
} from '@classail/ui';
import { P, BASE_URL } from '../../routes';
import { FEATURES } from '../../lib/features';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { Forbidden } from './Gate';
import { dayShort, dmy } from './format';
import {
  addClassMember,
  classQueryKey,
  getClass,
  getClassAssignments,
  getClassMembers,
  isClassForbidden,
  removeMember,
  resendActivation,
  resendAllActivations,
  ts,
} from './classApi';
import { ClassGradebook } from './ClassGradebook';
import { ImportStudentsDialog } from './ImportStudentsDialog';
import { common, useT } from '@classail/web-core/i18n';
import { eClass } from '../../lib/i18n/messages/e-class';

/** Khoá mục điều hướng của TeacherShell, không phải chữ hiển thị. */
const NAV = 'classes' as const;

type Act = {
  id: string;
  title: string;
  /** Khoá chữ loại hoạt động, dịch lúc vẽ. */
  kind: 'detail.kindAssignment';
  at: number;
  badge: BadgeKind;
  to: string;
};

/** Lớp, danh sách người học và hoạt động của lớp (hiện chỉ có bài giao, xem loadClass). */
async function loadClass(classId: string) {
  const [cls, members, assignments] = await Promise.all([
    getClass(classId),
    getClassMembers(classId),
    getClassAssignments(classId),
  ]);
  return { cls, members, assignments };
}

/** Quiz đã xuất bản của tôi để giao cho lớp (bản sửa luôn là nháp nên không lọt vào). */
async function loadPublished() {
  const page = await api<Paginated<QuizSummary>>('/quizzes', {
    query: { status: 'PUBLISHED', pageSize: 100 },
  });
  return page.data;
}

/** T-12 Chi tiết lớp: mã tham gia, QR, roster, hoạt động, lưu trữ. */
export default function ClassDetail() {
  const { classId = '' } = useParams();
  const nav = useNavigate();
  const q = useApiQuery(classQueryKey(classId), () => loadClass(classId), {
    enabled: !!classId,
  });
  const quizzes = useApiQuery('published-quizzes', loadPublished);
  const published = quizzes.data ?? [];

  const [qr, setQr] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [removing, setRemoving] = useState<ClassMemberView | null>(null);
  const [archive, setArchive] = useState(false);
  /** Tên đang sửa trong hộp Đổi tên lớp; null là hộp đóng. */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameErr, setRenameErr] = useState('');
  const [picker, setPicker] = useState(false);
  const [importing, setImporting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState({
    studentId: '',
    name: '',
    email: '',
  });
  const [addErr, setAddErr] = useState<{
    studentId?: string;
    name?: string;
    email?: string;
    general?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [formDraft, setFormDraft] = useState<LiveForm | null>(null);
  const t = useT(eClass);
  const tc = useT(common);

  const assignments = q.data?.assignments;
  const acts = useMemo<Act[]>(
    () =>
      (assignments ?? []).map((x) => ({
        id: x.id,
        title: x.title,
        kind: 'detail.kindAssignment',
        at: ts(x.openedAt),
        badge: x.status === 'OPEN' ? 'assign-open' : 'assign-closed',
        to: x.status === 'OPEN' ? P.assignment(x.id) : P.report(x.id),
      })),
    [assignments],
  );

  if (q.error && isClassForbidden(q.error))
    return <Forbidden error={q.error} kind="class" />;

  if (q.state === 'loading')
    return (
      <TeacherShell active={NAV} title={t('detail.title')}>
        <SkelTable
          heads={[
            t('detail.roster.name'),
            t('detail.roster.email'),
            t('detail.roster.joined'),
            '',
          ]}
          rows={4}
        />
      </TeacherShell>
    );
  if (q.state === 'error' || !q.data)
    return (
      <TeacherShell active={NAV} title={t('detail.title')}>
        <ErrorState title={t('detail.loadFailed')} onRetry={q.retry} />
      </TeacherShell>
    );

  const data = q.data;
  const { cls, members } = data;
  /** Sửa dữ liệu đang hiện sau khi ghi thành công, không tải lại cả trang. */
  const patch = (fn: (d: typeof data) => typeof data) =>
    q.setData((d) => fn(d ?? data));
  const setCls = (next: Partial<ClassDetailView>) =>
    patch((d) => ({ ...d, cls: { ...d.cls, ...next } }));
  /** Danh sách lớp vừa đổi (nhập, loại người học): làm mới ngầm mọi khung theo khoá lớp, gồm Bảng điểm. */
  const rosterChanged = () => invalidateApiQueries(classQueryKey(cls.id));

  /** Chạy một thao tác ghi; lỗi hiện toast, lớp không còn quyền thì tải lại để sang trang Không có quyền. */
  const run = async (fn: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(errorMessage(e, fallback), 'danger');
      void q.reload();
    } finally {
      setBusy(false);
    }
  };

  const handleResendOne = (member: ClassMemberView) => {
    void run(async () => {
      await resendActivation(cls.id, member.accountId);
      toast(
        t('detail.resendOneDone', { name: member.name, email: member.email }),
      );
    }, t('detail.resendFailed'));
  };

  const handleResendAll = () => {
    void run(async () => {
      const res = await resendAllActivations(cls.id);
      toast(t('detail.resendAllDone', { count: res.resentCount }));
    }, t('detail.resendFailed'));
  };

  const openAddStudent = () => {
    setAddForm({ studentId: '', name: '', email: '' });
    setAddErr({});
    setAdding(true);
  };

  /** Thêm một sinh viên bằng form (POST /classes/{id}/members, RB-106). */
  const submitAddStudent = async () => {
    if (busy) return;
    const studentId = addForm.studentId.trim();
    const name = addForm.name.trim();
    const email = addForm.email.trim().toLowerCase();
    const nextErr: { studentId?: string; name?: string; email?: string } = {};
    if (!STUDENT_ID_PATTERN.test(studentId))
      nextErr.studentId = t('detail.addStudent.studentIdError');
    if (!name) nextErr.name = t('detail.addStudent.nameRequired');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      nextErr.email = t('detail.addStudent.emailError');
    if (nextErr.studentId || nextErr.name || nextErr.email) {
      setAddErr(nextErr);
      return;
    }
    setBusy(true);
    setAddErr({});
    try {
      const res = await addClassMember(cls.id, { studentId, name, email });
      setAdding(false);
      void rosterChanged();
      refreshTeacherClasses();
      toast(
        t(
          res.accountCreated
            ? 'detail.addStudent.doneNew'
            : 'detail.addStudent.doneExisting',
          { name: res.member.name },
        ),
      );
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe.studentId || fe.name || fe.email) {
        setAddErr({
          studentId: fe.studentId,
          name: fe.name,
          email: fe.email,
        });
      } else if (isApiError(e, 'STUDENT_ID_CONFLICT')) {
        setAddErr({
          studentId: errorMessage(e, t('detail.addStudent.failed')),
        });
      } else if (isApiError(e, 'CLASS_MEMBER_EXISTS')) {
        setAddErr({ email: errorMessage(e, t('detail.addStudent.failed')) });
      } else {
        setAddErr({ general: errorMessage(e, t('detail.addStudent.failed')) });
      }
    } finally {
      setBusy(false);
    }
  };

  const openRename = () => {
    setRenameErr('');
    setRenaming(cls.name);
  };

  /** Đổi tên lớp (PATCH /classes/{id}); lỗi của ô tên hiện ngay dưới ô, lỗi khác hiện toast. */
  const submitRename = async () => {
    if (busy || renaming === null) return;
    const name = renaming.trim();
    if (!name) {
      setRenameErr(t('list.nameRequired'));
      return;
    }
    if (name === cls.name) {
      setRenaming(null);
      return;
    }
    setBusy(true);
    try {
      const next = await api<ClassDetailView>(`/classes/${cls.id}`, {
        method: 'PATCH',
        body: { name },
      });
      setCls(next);
      setRenaming(null);
      refreshTeacherClasses();
      toast(t('detail.rename.done'));
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe.name) setRenameErr(fe.name);
      else {
        toast(errorMessage(e, t('detail.rename.failed')), 'danger');
        void q.reload();
      }
    } finally {
      setBusy(false);
    }
  };

  /** Mở lại lớp đã lưu trữ (POST /classes/{id}/unarchive): lớp nhận thành viên và hoạt động mới như trước (RB-24). */
  const handleUnarchive = () => {
    void run(async () => {
      const next = await api<ClassDetailView>(`/classes/${cls.id}/unarchive`, {
        method: 'POST',
      });
      setCls(next);
      refreshTeacherClasses();
      toast(t('detail.unarchive.done'));
    }, t('detail.unarchive.failed'));
  };

  const link = `${BASE_URL}${P.joinClass(cls.code)}`;
  const shortLink = link.replace(/^https?:\/\//, '');
  const copy = () => {
    void navigator.clipboard?.writeText(link);
    toast(t('detail.linkCopied'));
  };
  const sub = cls.archived
    ? t('detail.subArchived', { date: dmy(ts(cls.createdAt)) })
    : t(
        cls.memberCount === 1 ? 'detail.subActiveOne' : 'detail.subActiveMany',
        { date: dmy(ts(cls.createdAt)), count: cls.memberCount },
      );

  const head = (actions?: React.ReactNode) => ({
    title: cls.name,
    sub,
    actions,
  });

  return (
    <TeacherShell
      active={NAV}
      {...head(
        cls.archived ? undefined : (
          <div style={{ display: 'flex', gap: 8 }}>
            {FEATURES.paperExams && (
              <>
                <Button variant="secondary" to={P.paperExams(cls.id)}>
                  {t('detail.paperExams')}
                </Button>
                <Button variant="secondary" to={P.essayExams(cls.id)}>
                  {t('detail.essayExams')}
                </Button>
              </>
            )}
            <Button variant="secondary" to={P.classTools(cls.id)}>
              {t('detail.tools')}
            </Button>
            {FEATURES.tournaments && (
              <Button variant="secondary" to={P.tournaments(cls.id)}>
                {t('detail.tournaments')}
              </Button>
            )}
            <Button
              variant="secondary"
              icon={Upload}
              onClick={() => setImporting(true)}
            >
              {t('detail.importStudents')}
            </Button>
            <Button
              onClick={() => setPicker(true)}
              disabled={published.length === 0}
            >
              {t('detail.assign')}
            </Button>
          </div>
        ),
      )}
    >
      <ClassGradebook classId={classId} />
      <Card style={{ padding: 20, marginBottom: 20 }}>
        <h2 className="h3">{t('detail.form.title')}</h2>
        <p className="sm muted">{t('detail.form.hint')}</p>
        {formDraft === null ? (
          <>
            <p>
              {cls.liveForm
                ? t(
                    cls.liveForm.fields.length === 1
                      ? 'detail.form.fieldsSavedOne'
                      : 'detail.form.fieldsSavedMany',
                    { count: cls.liveForm.fields.length },
                  )
                : t('detail.form.none')}
            </p>
            {!cls.archived && (
              <Button
                variant="secondary"
                onClick={() =>
                  setFormDraft(structuredClone(cls.liveForm ?? { fields: [] }))
                }
              >
                {t('detail.form.edit')}
              </Button>
            )}
          </>
        ) : (
          <>
            <FormEditor value={formDraft} onChange={setFormDraft} />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <Button
                variant="secondary"
                disabled={busy || validateLiveForm(formDraft).length > 0}
                onClick={() =>
                  void run(async () => {
                    const saved = await api<ClassDetailView>(
                      `/classes/${classId}/live-form`,
                      { method: 'PATCH', body: { form: formDraft } },
                    );
                    setCls(saved);
                    setFormDraft(null);
                    toast(t('detail.form.saved'));
                  }, t('detail.form.saveFailed'))
                }
              >
                {t('detail.form.save')}
              </Button>
              <Button variant="secondary" onClick={() => setFormDraft(null)}>
                {t('detail.form.cancel')}
              </Button>
            </div>
          </>
        )}
      </Card>
      {cls.archived ? (
        <Card style={{ padding: '20px 24px' }}>
          <span className="label muted">{t('detail.code.label')}</span>
          <p className="sm muted" style={{ marginTop: 6 }}>
            {t('detail.code.archivedText')}
          </p>
        </Card>
      ) : (
        <Card
          style={{
            padding: '20px 24px',
            display: 'flex',
            gap: 28,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              flex: 1,
              minWidth: 280,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span className="label muted">{t('detail.code.label')}</span>
            <div
              className="num"
              style={{
                fontSize: 32,
                lineHeight: '40px',
                fontWeight: 600,
                letterSpacing: '.06em',
              }}
            >
              {cls.code}
            </div>
            <p className="sm muted">{t('detail.code.help')}</p>
            <span className="sm md num muted">{shortLink}</span>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              alignItems: 'stretch',
            }}
          >
            <Button
              variant="secondary"
              icon={QrCode}
              onClick={() => setQr(true)}
            >
              {t('detail.code.showQr')}
            </Button>
            <Button variant="secondary" icon={Link2} onClick={copy}>
              {t('detail.code.copyLink')}
            </Button>
            <Button
              variant="secondary"
              icon={RefreshCw}
              onClick={() => setRotate(true)}
            >
              {t('detail.code.rotate')}
            </Button>
          </div>
        </Card>
      )}

      <div
        style={{
          display: 'flex',
          gap: 24,
          alignItems: 'flex-start',
          flexWrap: 'wrap',
        }}
        className={qr ? 'blur-pii' : undefined}
      >
        <Card style={{ flex: '1 1 420px', minWidth: 0, overflow: 'hidden' }}>
          {members.length === 0 ? (
            <EmptyState
              illustration={<IllNoMembers size={120} />}
              icon={Users}
              title={t('detail.roster.emptyTitle')}
              text={t('detail.roster.emptyText')}
              action={
                cls.archived ? undefined : (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      variant="secondary"
                      icon={QrCode}
                      onClick={() => setQr(true)}
                    >
                      {t('detail.code.showQr')}
                    </Button>
                    <Button
                      variant="secondary"
                      icon={UserPlus}
                      onClick={openAddStudent}
                    >
                      {t('detail.addStudent.button')}
                    </Button>
                    <Button
                      variant="secondary"
                      icon={Upload}
                      onClick={() => setImporting(true)}
                    >
                      {t('detail.importStudents')}
                    </Button>
                  </div>
                )
              }
            />
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border)',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="label">
                    {t('detail.roster.count', { count: members.length })}
                  </span>
                  <span className="cap muted">
                    {t('detail.roster.removeNote')}
                  </span>
                </div>
                {!cls.archived && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {members.some((m) => m.status === 'INACTIVE') && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Mail}
                        disabled={busy}
                        onClick={handleResendAll}
                      >
                        {t('detail.roster.resendAll')}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={UserPlus}
                      onClick={openAddStudent}
                    >
                      {t('detail.addStudent.button')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Upload}
                      onClick={() => setImporting(true)}
                    >
                      {t('detail.importStudents')}
                    </Button>
                  </div>
                )}
              </div>
              <div style={{ maxHeight: 420, overflow: 'auto' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('detail.roster.name')}</th>
                      <th>{t('detail.roster.studentId')}</th>
                      <th>{t('detail.roster.email')}</th>
                      <th>{t('detail.roster.status')}</th>
                      <th>{t('detail.roster.joined')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.accountId}>
                        <td className="md">
                          <Link to={P.classLearner(cls.id, m.accountId)}>
                            {m.name}
                          </Link>
                        </td>
                        <td className="num">{m.studentId || '—'}</td>
                        <td className="muted">{m.email}</td>
                        <td>
                          {m.status === 'INACTIVE' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: 12,
                                fontWeight: 500,
                                color: 'var(--warning)',
                                backgroundColor: 'var(--warning-bg)',
                              }}
                            >
                              {t('detail.roster.inactive')}
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: 12,
                                fontWeight: 500,
                                color: 'var(--success)',
                                backgroundColor: 'var(--success-bg)',
                              }}
                            >
                              {t('detail.roster.active')}
                            </span>
                          )}
                        </td>
                        <td className="muted">
                          {t('detail.roster.joinedOn', {
                            date: dmy(ts(m.joinedAt)),
                          })}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {!cls.archived && (
                            <div
                              style={{
                                display: 'inline-flex',
                                gap: 6,
                                alignItems: 'center',
                              }}
                            >
                              {m.status === 'INACTIVE' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={Mail}
                                  disabled={busy}
                                  onClick={() => handleResendOne(m)}
                                >
                                  {t('detail.roster.resendOne')}
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="danger-flat"
                                icon={UserX}
                                onClick={() => setRemoving(m)}
                              >
                                {t('detail.roster.remove')}
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
        <Card
          style={{ flex: '0 1 360px', minWidth: 280, padding: '16px 20px' }}
        >
          <span className="label">{t('detail.acts.title')}</span>
          {acts.length === 0 ? (
            <p className="sm muted" style={{ marginTop: 8 }}>
              {t('detail.acts.empty')}
            </p>
          ) : (
            <ul>
              {acts.map((a) => (
                <li
                  key={a.id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'center',
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <Link
                    to={a.to}
                    className="md"
                    style={{
                      flex: 1,
                      color: 'var(--text)',
                      textDecoration: 'none',
                    }}
                  >
                    {a.title}
                  </Link>
                  <span className="sm muted">
                    {t(a.kind)} · {dayShort(a.at)}
                  </span>
                  <StatusBadge kind={a.badge} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {cls.archived ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <span className="sm muted">{t('detail.unarchive.note')}</span>
          <Button
            variant="secondary"
            icon={ArchiveRestore}
            disabled={busy}
            onClick={handleUnarchive}
          >
            {t('detail.unarchive.button')}
          </Button>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <Button variant="ghost" icon={Pencil} onClick={openRename}>
            {t('detail.rename.button')}
          </Button>
          <Button
            variant="ghost"
            style={{ color: 'var(--danger)' }}
            onClick={() => setArchive(true)}
          >
            {t('detail.archive.button')}
          </Button>
        </div>
      )}

      {qr && (
        <Dialog
          title={t('detail.qr.title')}
          blur
          width={520}
          onClose={() => setQr(false)}
          actions={
            <>
              <Button variant="secondary" icon={Link2} onClick={copy}>
                {t('detail.code.copyLink')}
              </Button>
              <Button onClick={() => setQr(false)}>{tc('action.close')}</Button>
            </>
          }
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 16,
              textAlign: 'center',
            }}
          >
            <p className="sm muted" style={{ marginTop: -8 }}>
              {cls.name}
            </p>
            <QrCard
              value={link}
              size={220}
              label={t('detail.qr.label', { name: cls.name })}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="label muted">{t('detail.qr.orEnter')}</span>
              <span
                className="num"
                style={{
                  fontSize: 40,
                  lineHeight: '48px',
                  fontWeight: 600,
                  letterSpacing: '.06em',
                }}
              >
                {cls.code}
              </span>
            </div>
            <p className="sm muted" style={{ maxWidth: 380 }}>
              {t('detail.qr.help')}
            </p>
          </div>
        </Dialog>
      )}
      {rotate && (
        <Dialog
          title={t('detail.rotate.title')}
          onClose={() => setRotate(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRotate(false)}>
                {tc('action.cancel')}
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { code } = await api<RotateCodeResponse>(
                      `/classes/${cls.id}/rotate-code`,
                      { method: 'POST' },
                    );
                    setCls({ code });
                    setRotate(false);
                    toast(t('detail.rotate.done', { code }));
                  }, t('detail.rotate.failed'))
                }
              >
                {t('detail.code.rotate')}
              </Button>
            </>
          }
        >
          {t('detail.rotate.text')}
        </Dialog>
      )}
      {removing && (
        <Dialog
          title={t('detail.remove.title', { name: removing.name })}
          onClose={() => setRemoving(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const id = removing.accountId;
                    await removeMember(cls.id, id);
                    patch((d) => ({
                      ...d,
                      cls: {
                        ...d.cls,
                        memberCount: Math.max(0, d.cls.memberCount - 1),
                      },
                      members: d.members.filter((m) => m.accountId !== id),
                    }));
                    void rosterChanged();
                    setRemoving(null);
                    toast(t('detail.remove.done'));
                  }, t('detail.remove.failed'))
                }
              >
                {t('detail.roster.remove')}
              </Button>
            </>
          }
        >
          {t('detail.remove.text')}
        </Dialog>
      )}
      {renaming !== null && (
        <Dialog
          title={t('detail.rename.title')}
          onClose={() => setRenaming(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRenaming(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void submitRename()} disabled={busy}>
                {t('detail.rename.save')}
              </Button>
            </>
          }
        >
          <TextField
            label={t('list.nameLabel')}
            value={renaming}
            placeholder={t('list.namePlaceholder')}
            error={renameErr || undefined}
            hint={t('detail.rename.hint')}
            maxLength={80}
            autoFocus
            onChange={(e) => {
              setRenaming(e.target.value);
              setRenameErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void submitRename()}
          />
        </Dialog>
      )}
      {archive && (
        <Dialog
          title={t('detail.archive.title')}
          onClose={() => setArchive(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setArchive(false)}>
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const next = await api<ClassDetailView>(
                      `/classes/${cls.id}/archive`,
                      { method: 'POST' },
                    );
                    setCls(next);
                    setArchive(false);
                    refreshTeacherClasses();
                    toast(t('detail.archive.done'));
                  }, t('detail.archive.failed'))
                }
              >
                {t('detail.archive.button')}
              </Button>
            </>
          }
        >
          {t('detail.archive.text')}
        </Dialog>
      )}
      {picker && (
        <Dialog
          title={t('detail.picker.title')}
          onClose={() => setPicker(false)}
          actions={
            <Button variant="ghost" onClick={() => setPicker(false)}>
              {tc('action.cancel')}
            </Button>
          }
        >
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {published.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() =>
                    nav(`${P.quizHost(x.id)}?mode=assign&class=${cls.id}`)
                  }
                >
                  <span>{x.title}</span>
                  <span className="muted num">
                    {t(
                      x.questionCount === 1
                        ? 'detail.picker.questionOne'
                        : 'detail.picker.questionMany',
                      { count: x.questionCount },
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {adding && (
        <Dialog
          title={t('detail.addStudent.title')}
          onClose={() => !busy && setAdding(false)}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setAdding(false)}
              >
                {tc('action.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => void submitAddStudent()}>
                {busy
                  ? t('detail.addStudent.submitting')
                  : t('detail.addStudent.submit')}
              </Button>
            </>
          }
        >
          <p className="sm muted" style={{ marginBottom: 16 }}>
            {t('detail.addStudent.hint')}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <TextField
              label={t('detail.addStudent.studentId')}
              inputMode="numeric"
              maxLength={8}
              placeholder={t('detail.addStudent.studentIdPlaceholder')}
              value={addForm.studentId}
              error={addErr.studentId}
              onChange={(e) => {
                setAddForm((f) => ({ ...f, studentId: e.target.value }));
                if (addErr.studentId || addErr.general)
                  setAddErr((er) => ({
                    ...er,
                    studentId: undefined,
                    general: undefined,
                  }));
              }}
            />
            <TextField
              label={t('detail.addStudent.name')}
              maxLength={120}
              placeholder={t('detail.addStudent.namePlaceholder')}
              value={addForm.name}
              error={addErr.name}
              onChange={(e) => {
                setAddForm((f) => ({ ...f, name: e.target.value }));
                if (addErr.name || addErr.general)
                  setAddErr((er) => ({
                    ...er,
                    name: undefined,
                    general: undefined,
                  }));
              }}
            />
            <TextField
              label={t('detail.addStudent.email')}
              type="email"
              placeholder={t('detail.addStudent.emailPlaceholder')}
              value={addForm.email}
              error={addErr.email}
              onChange={(e) => {
                setAddForm((f) => ({ ...f, email: e.target.value }));
                if (addErr.email || addErr.general)
                  setAddErr((er) => ({
                    ...er,
                    email: undefined,
                    general: undefined,
                  }));
              }}
            />
            {addErr.general && (
              <p className="sm" style={{ color: 'var(--danger)' }} role="alert">
                {addErr.general}
              </p>
            )}
          </div>
        </Dialog>
      )}
      {importing && (
        <ImportStudentsDialog
          classId={cls.id}
          className={cls.name}
          onClose={() => setImporting(false)}
          onSuccess={() => void rosterChanged()}
        />
      )}
    </TeacherShell>
  );
}
