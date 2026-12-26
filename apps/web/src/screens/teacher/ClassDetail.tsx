'use client';

import { useState } from 'react';
import type {
  AssignmentSummary,
  ClassDetail as ClassDetailView,
  ClassKind,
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
  ChevronRight,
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
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Ic,
  IllNoMembers,
  Notice,
  QrCard,
  Radio,
  SkelTable,
  StatusBadge,
  TextField,
  toast,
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
import { ProChip } from '../../components/ProChip';
import { refreshPlan, usePlan, usePlanDialog } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { useIsMobile } from '../../lib/useIsMobile';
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
import { ePlan } from '../../lib/i18n/messages/e-plan';

/** Khoá mục điều hướng của TeacherShell, không phải chữ hiển thị. */
const NAV = 'classes' as const;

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

/**
 * T-12 Chi tiết lớp: mã tham gia, QR, bài của lớp, người học, lưu trữ. Bảng điểm, nhập danh sách, live lớp theo gói của
 * chủ lớp (RB-134): thiếu thì gom ở mục Mở thêm với Cá nhân Pro thay vì ẩn hẳn.
 */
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
  /** Tên và tên gọi đang sửa trong hộp Đổi tên; null là hộp đóng. */
  const [renaming, setRenaming] = useState<{
    name: string;
    kind: ClassKind;
  } | null>(null);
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
  const tp = useT(ePlan);
  const tc = useT(common);
  const { plan, allows, readOnly } = usePlan();
  const introduce = usePlanDialog((x) => x.open);
  const openSettings = useSettingsDialog((x) => x.open);
  const mobile = useIsMobile(768);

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
  const { cls, members, assignments } = data;
  const kind = cls.kind ?? 'CLASS';
  const noun = t(`noun.${kind}`);
  const canGrade = allows('GRADEBOOK', cls);
  const gradesReadOnly = readOnly('GRADEBOOK', cls);
  const canImport = allows('ROSTER_IMPORT', cls);
  const canLive = allows('CLASS_LIVE', cls);
  /** Tính năng Pro chưa có ở lớp này, theo thứ tự hay cần. */
  const locked: ('GRADEBOOK' | 'ROSTER_IMPORT' | 'CLASS_LIVE')[] = [
    ...(canGrade || gradesReadOnly ? [] : (['GRADEBOOK'] as const)),
    ...(canImport ? [] : (['ROSTER_IMPORT'] as const)),
    ...(canLive ? [] : (['CLASS_LIVE'] as const)),
  ];
  // Lớp cũ của tổ chức tính theo hạn mức của tổ chức (RB-135), không theo gói cá nhân.
  const learnersFull =
    !cls.orgName &&
    !cls.archived &&
    !!plan &&
    plan.used.learners >= plan.limits.maxLearners;
  /** Sửa dữ liệu đang hiện sau khi ghi thành công, không tải lại cả trang. */
  const patch = (fn: (d: typeof data) => typeof data) =>
    q.setData((d) => fn(d ?? data));
  const setCls = (next: Partial<ClassDetailView>) =>
    patch((d) => ({ ...d, cls: { ...d.cls, ...next } }));
  /** Danh sách lớp vừa đổi (nhập, loại người học): làm mới ngầm mọi khung theo khoá lớp, gồm Bảng điểm. */
  const rosterChanged = () => {
    void refreshPlan();
    return invalidateApiQueries(classQueryKey(cls.id));
  };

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
    setRenaming({ name: cls.name, kind });
  };

  /** Đổi tên, tên gọi Lớp học hay Nhóm học (PATCH /classes/{id}); lỗi của ô tên hiện ngay dưới ô, lỗi khác hiện toast. */
  const submitRename = async () => {
    if (busy || renaming === null) return;
    const name = renaming.name.trim();
    if (!name) {
      setRenameErr(t('list.nameRequired'));
      return;
    }
    if (name === cls.name && renaming.kind === kind) {
      setRenaming(null);
      return;
    }
    setBusy(true);
    try {
      const next = await api<ClassDetailView>(`/classes/${cls.id}`, {
        method: 'PATCH',
        body: { name, kind: renaming.kind },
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
      void refreshPlan();
      toast(t('detail.unarchive.done'));
    }, t('detail.unarchive.failed'));
  };

  const link = `${BASE_URL}${P.joinClass(cls.code)}`;
  const copy = () => {
    void navigator.clipboard?.writeText(link);
    toast(t('detail.linkCopied'));
  };
  const sub = t(cls.archived ? 'detail.subArchived' : 'detail.subActive', {
    kind: t(`kind.${kind}`),
    date: dmy(ts(cls.createdAt)),
    count: cls.memberCount,
  });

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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="ghost" icon={Pencil} onClick={openRename}>
              {t('detail.rename.button')}
            </Button>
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
              onClick={() => setPicker(true)}
              disabled={published.length === 0}
            >
              {t('detail.assign', { noun })}
            </Button>
          </div>
        ),
      )}
    >
      {learnersFull && plan && (
        <Notice
          tone="warning"
          icon={Users}
          title={tp('limit.full', {
            max: plan.limits.maxLearners,
            plan: plan.name,
          })}
        >
          {tp('limit.fullText')}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => openSettings('plan')}
          >
            {tp('see')}
          </button>
        </Notice>
      )}
      {(canGrade || gradesReadOnly) && (
        <ClassGradebook classId={classId} readOnly={gradesReadOnly} />
      )}
      {cls.archived ? (
        <Card style={{ padding: '20px 24px' }}>
          <h2 className="h2">{t('detail.code.label')}</h2>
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
              minWidth: 260,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <h2 className="h2">{t('detail.code.label')}</h2>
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
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'center',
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
              variant="ghost"
              icon={RefreshCw}
              onClick={() => setRotate(true)}
            >
              {t('detail.code.rotate')}
            </Button>
          </div>
        </Card>
      )}

      <ClassWork assignments={assignments} noun={noun} />
      <div className={qr ? 'blur-pii' : undefined}>
        <Card style={{ padding: 20 }}>
          <div className="section-head">
            <div>
              <h2 className="h2">
                {t('detail.roster.count', { count: members.length })}
              </h2>
              {members.length > 0 && (
                <p className="sm muted">{t('detail.roster.removeNote')}</p>
              )}
            </div>
            {!cls.archived && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
                {canImport && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={UserPlus}
                    onClick={openAddStudent}
                  >
                    {t('detail.addStudent.button')}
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
                  {t('detail.importStudents')}
                  {!canImport && <ProChip />}
                </Button>
              </div>
            )}
          </div>
          {members.length === 0 ? (
            <EmptyState
              illustration={<IllNoMembers size={120} />}
              icon={Users}
              title={t('detail.roster.emptyTitle')}
              text={t(
                canImport
                  ? 'detail.roster.emptyText'
                  : 'detail.roster.emptyTextCode',
              )}
              action={
                cls.archived ? undefined : (
                  <Button
                    variant="secondary"
                    icon={QrCode}
                    onClick={() => setQr(true)}
                  >
                    {t('detail.code.showQr')}
                  </Button>
                )
              }
            />
          ) : (
            <Roster
              cls={cls}
              members={members}
              noun={noun}
              mobile={mobile}
              withStudentId={canImport || members.some((m) => !!m.studentId)}
              busy={busy}
              onResend={handleResendOne}
              onRemove={setRemoving}
            />
          )}
        </Card>
      </div>
      {canLive && (
        <Card style={{ padding: 20 }}>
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
                    setFormDraft(
                      structuredClone(cls.liveForm ?? { fields: [] }),
                    )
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
      )}
      {locked.length > 0 && !cls.archived && (
        <section aria-labelledby="class-pro">
          <h2 id="class-pro" className="h2" style={{ marginBottom: 8 }}>
            {t('pro.title')}
          </h2>
          <ul className="pro-list">
            {locked.map((feature) => (
              <li key={feature}>
                <button type="button" onClick={() => introduce(feature)}>
                  <span>
                    <span className="pro-list-name">
                      {t(`pro.${feature}.title`)} <ProChip />
                    </span>
                    <span className="sm muted">{t(`pro.${feature}.text`)}</span>
                  </span>
                  <Ic i={ChevronRight} size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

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
            {t('detail.unarchive.button', { noun })}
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
          <Button
            variant="ghost"
            style={{ color: 'var(--danger)' }}
            onClick={() => setArchive(true)}
          >
            {t('detail.archive.button', { noun })}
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
          title={t('detail.remove.title', { name: removing.name, noun })}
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
                    toast(t('detail.remove.done', { noun }));
                  }, t('detail.remove.failed'))
                }
              >
                {t('detail.roster.remove', { noun })}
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
          <KindField
            value={renaming.kind}
            onChange={(next) => setRenaming({ ...renaming, kind: next })}
          />
          <TextField
            label={t('list.nameLabel')}
            value={renaming.name}
            placeholder={t('list.namePlaceholder')}
            error={renameErr || undefined}
            hint={t('detail.rename.hint')}
            maxLength={80}
            autoFocus
            onChange={(e) => {
              setRenaming({ ...renaming, name: e.target.value });
              setRenameErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void submitRename()}
          />
        </Dialog>
      )}
      {archive && (
        <Dialog
          title={t('detail.archive.title', { noun })}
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
                    void refreshPlan();
                    toast(t('detail.archive.done', { noun }));
                  }, t('detail.archive.failed'))
                }
              >
                {t('detail.archive.button', { noun })}
              </Button>
            </>
          }
        >
          {t('detail.archive.text')}
        </Dialog>
      )}
      {picker && (
        <Dialog
          title={t('detail.picker.title', { noun })}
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

/** Bài đã giao cho lớp, mới nhất trước: đang mở kèm số người đã nộp, đã đóng kèm ngày đóng. */
function ClassWork({
  assignments,
  noun,
}: {
  assignments: AssignmentSummary[];
  noun: string;
}) {
  const t = useT(eClass);
  return (
    <Card style={{ padding: 20 }}>
      <h2 className="h2">{t('detail.acts.title', { noun })}</h2>
      {assignments.length === 0 ? (
        <p className="sm muted" style={{ marginTop: 8 }}>
          {t('detail.acts.empty', { noun })}
        </p>
      ) : (
        <ul className="class-rows">
          {assignments.map((a) => {
            const open = a.status === 'OPEN';
            return (
              <li key={a.id}>
                <span>
                  <Link
                    to={open ? P.assignment(a.id) : P.report(a.id)}
                    className="md"
                  >
                    {a.title}
                  </Link>
                  <span className="sm muted">
                    {open
                      ? t('detail.acts.openSub', {
                          date: dayShort(ts(a.openedAt)),
                          done: a.submittedCount,
                          total: a.recipientCount,
                        })
                      : t('detail.acts.closedSub', {
                          date: dayShort(ts(a.closedAt ?? a.openedAt)),
                        })}
                  </span>
                </span>
                <StatusBadge kind={open ? 'assign-open' : 'assign-closed'} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Danh sách người học: bảng trên máy tính, từng dòng gọn trên điện thoại. */
function Roster({
  cls,
  members,
  noun,
  mobile,
  withStudentId,
  busy,
  onResend,
  onRemove,
}: {
  cls: ClassDetailView;
  members: ClassMemberView[];
  noun: string;
  mobile: boolean;
  withStudentId: boolean;
  busy: boolean;
  onResend: (member: ClassMemberView) => void;
  onRemove: (member: ClassMemberView) => void;
}) {
  const t = useT(eClass);
  const name = (m: ClassMemberView) => (
    <Link to={P.classLearner(cls.id, m.accountId)} className="md">
      {m.name}
    </Link>
  );
  const inactive = (m: ClassMemberView) =>
    m.status === 'INACTIVE' && (
      <Badge tone="warning">{t('detail.roster.inactive')}</Badge>
    );
  const actions = (m: ClassMemberView) =>
    !cls.archived && (
      <span className="roster-actions">
        {m.status === 'INACTIVE' && (
          <Button
            size="sm"
            variant="ghost"
            icon={Mail}
            iconOnly={mobile}
            aria-label={
              mobile
                ? t('detail.roster.resendAria', { name: m.name })
                : undefined
            }
            disabled={busy}
            onClick={() => onResend(m)}
          >
            {mobile ? null : t('detail.roster.resendOne')}
          </Button>
        )}
        <Button
          size="sm"
          variant="danger-flat"
          icon={UserX}
          iconOnly={mobile}
          aria-label={
            mobile
              ? t('detail.roster.removeAria', { name: m.name, noun })
              : undefined
          }
          onClick={() => onRemove(m)}
        >
          {mobile ? null : t('detail.roster.remove', { noun })}
        </Button>
      </span>
    );
  if (mobile)
    return (
      <ul className="class-rows">
        {members.map((m) => (
          <li key={m.accountId}>
            <span>
              {name(m)}
              <span className="sm muted">
                {withStudentId && m.studentId ? `${m.studentId}, ` : ''}
                {m.email}
              </span>
              {inactive(m)}
            </span>
            {actions(m)}
          </li>
        ))}
      </ul>
    );
  return (
    <div style={{ maxHeight: 446, overflow: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">{t('detail.roster.name')}</th>
            {withStudentId && (
              <th scope="col">{t('detail.roster.studentId')}</th>
            )}
            <th scope="col">{t('detail.roster.email')}</th>
            <th scope="col">{t('detail.roster.joined')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.accountId}>
              <td>
                <span className="roster-name">
                  {name(m)}
                  {inactive(m)}
                </span>
              </td>
              {withStudentId && <td className="num">{m.studentId || '—'}</td>}
              <td className="muted">{m.email}</td>
              <td className="muted">
                {t('detail.roster.joinedOn', { date: dmy(ts(m.joinedAt)) })}
              </td>
              <td style={{ textAlign: 'right' }}>{actions(m)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Chọn tên gọi Lớp học hay Nhóm học; chỉ đổi chữ trên giao diện (RB-127). */
function KindField({
  value,
  onChange,
}: {
  value: ClassKind;
  onChange: (kind: ClassKind) => void;
}) {
  const t = useT(eClass);
  return (
    <fieldset className="kind-field">
      <legend className="label">{t('kind.legend')}</legend>
      {(['GROUP', 'CLASS'] as const).map((kind) => (
        <Radio
          key={kind}
          name="class-kind"
          label={t(`kind.${kind}`)}
          sub={t(`kind.${kind}Hint`)}
          checked={value === kind}
          onChange={() => onChange(kind)}
        />
      ))}
      <p className="sm muted">{t('kind.hint')}</p>
    </fieldset>
  );
}
