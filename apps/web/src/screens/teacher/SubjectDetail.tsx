'use client';

import { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Pencil,
  Play,
  Plus,
  Send,
  Users,
  X,
} from 'lucide-react';
import type {
  AssignmentDetail,
  ClassSummary,
  CreateAssignmentRequest,
  QuizSummary,
  SubjectDetail as SubjectDetailView,
} from '@classail/contracts';
import { isAcademicYear } from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { P } from '../../routes';
import { api, errorMessage, fieldErrors } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { PageShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  IllNotFound,
  SelectField,
  SkelCards,
  TextField,
  toast,
} from '@classail/ui';
import { Gate } from './Gate';
import { DueDateField } from '../../components/DueDate';
import { isDueUnsupported, NO_DUE, parseDue } from '../../lib/dueDate';
import { AssignmentSettingsFields } from './AssignmentSettingsFields';
import {
  DEFAULT_ASSIGNMENT_SETTINGS,
  toAssignmentSettings,
} from './assignmentSettings';
import { quizApi } from './quizApi';
import { subjectApi } from './subjectApi';
import { liveApi } from '../live/api';
import { usePlan, usePlanDialog } from '../../lib/plan';
import { common, useT } from '@classail/web-core/i18n';
import { eSubject } from '../../lib/i18n/messages/e-subject';
import { usePageName } from '@/lib/pageTitle';

type DialogKind =
  'edit' | 'class' | 'class-existing' | 'quiz' | 'assign' | 'live' | null;

type Loaded = {
  subject: SubjectDetailView;
  quizzes: QuizSummary[];
  unclassified: ClassSummary[];
};

/** Học kỳ; nhãn dịch lúc vẽ theo khoá `term.<giá trị>`. */
const TERMS = ['HK1', 'HK2', 'HK3'] as const;

/** F10 — kho quiz và các lớp theo học kỳ của một môn. */
export default function SubjectDetail() {
  const { subjectId = '' } = useParams();
  const nav = useNavigate();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [semester, setSemester] = useState<'HK1' | 'HK2' | 'HK3'>('HK1');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [academicYearError, setAcademicYearError] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [existingClassId, setExistingClassId] = useState('');
  const [selectedQuiz, setSelectedQuiz] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [due, setDue] = useState(NO_DUE);
  const [assignSettings, setAssignSettings] = useState(
    DEFAULT_ASSIGNMENT_SETTINGS,
  );
  const [showAssignErrors, setShowAssignErrors] = useState(false);
  const { allows } = usePlan();
  const introduce = usePlanDialog((x) => x.open);
  const t = useT(eSubject);
  const tc = useT(common);
  const terms = TERMS.map((value) => ({
    value,
    label: t(`term.${value}`),
  }));

  const q = useApiQuery<Loaded>(
    ['subject', subjectId],
    async () => {
      const [subject, quizzes, unclassified] = await Promise.all([
        subjectApi.get(subjectId),
        quizApi.list(),
        subjectApi.unclassifiedClasses(),
      ]);
      return { subject, quizzes, unclassified };
    },
    { enabled: Boolean(subjectId) },
  );
  const subject = q.data?.subject;
  usePageName(subject?.name);
  const classes = useMemo(() => {
    if (!subject) return [];
    return [
      ...subject.terms.flatMap((term) => term.classes),
      ...(q.data?.unclassified ?? []),
    ];
  }, [subject, q.data?.unclassified]);
  const availableQuizzes = (q.data?.quizzes ?? []).filter(
    (quiz) => !subject?.quizzes.some((item) => item.id === quiz.id),
  );

  // Môn cũ của tổ chức theo gói của tổ chức, môn khác theo gói cá nhân (RB-134, RB-135).
  const canEdit = allows('SUBJECTS', subject);
  /** Chạy `action`, hoặc giới thiệu gói khi gói chưa có môn học. */
  const guarded = (action: () => void) => () =>
    canEdit ? action() : introduce('SUBJECTS');
  const liveClasses = classes.filter((item) => allows('CLASS_LIVE', item));
  const antiCheatAllowed = allows(
    'ANTI_CHEAT',
    classes.find((item) => item.id === selectedClass),
  );

  const open = (kind: Exclude<DialogKind, null>) => {
    if (kind === 'live' && liveClasses.length === 0) {
      introduce('CLASS_LIVE');
      return;
    }
    setError('');
    setAcademicYearError('');
    setDialog(kind);
    if (kind === 'edit' && subject) {
      setCode(subject.code);
      setName(subject.name);
    }
    if (kind === 'class') {
      setClassName('');
      setSemester('HK1');
      setCopyFrom('');
    }
    if (kind === 'quiz') setSelectedQuiz(availableQuizzes[0]?.id ?? '');
    if (kind === 'assign' || kind === 'live') {
      setSelectedQuiz(subject?.quizzes[0]?.id ?? '');
      setSelectedClass(
        (kind === 'live' ? liveClasses : classes).find((c) => !c.archived)
          ?.id ?? '',
      );
      setAssignSettings(DEFAULT_ASSIGNMENT_SETTINGS);
      setDue(NO_DUE);
      setShowAssignErrors(false);
    }
  };

  const openExistingClass = (classId: string) => {
    setError('');
    setAcademicYearError('');
    setExistingClassId(classId);
    setSemester('HK1');
    setDialog('class-existing');
  };

  const saveSubject = async () => {
    if (!subject || busy) return;
    setBusy(true);
    try {
      await subjectApi.update(subject.id, {
        code: code.trim().toUpperCase(),
        name: name.trim(),
      });
      toast(t('detail.saved'));
      setDialog(null);
      await q.reload();
    } catch (cause) {
      const errors = fieldErrors(cause);
      setError(
        errors.code ??
          errors.name ??
          errorMessage(cause, t('detail.saveFailed')),
      );
    } finally {
      setBusy(false);
    }
  };

  const archiveSubject = async () => {
    if (!subject || busy) return;
    setBusy(true);
    try {
      await subjectApi.update(subject.id, { archived: !subject.archived });
      toast(subject.archived ? t('detail.unarchived') : t('detail.archived'));
      await q.reload();
    } catch (cause) {
      toast(errorMessage(cause, t('detail.archiveFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const createClass = async () => {
    if (!subject || busy || !className.trim()) {
      setError(t('detail.classNameRequired'));
      return;
    }
    if (!isAcademicYear(academicYear.trim())) {
      setAcademicYearError(t('detail.academicYearInvalid'));
      return;
    }
    setBusy(true);
    try {
      await subjectApi.createClass(subject.id, {
        name: className.trim(),
        semester,
        academicYear: academicYear.trim(),
        ...(copyFrom ? { copyLiveFormFromClassId: copyFrom } : {}),
      });
      toast(t('detail.classCreated'));
      setDialog(null);
      await q.reload();
    } catch (cause) {
      setError(errorMessage(cause, t('detail.classCreateFailed')));
    } finally {
      setBusy(false);
    }
  };

  const addQuiz = async () => {
    if (!subject || busy || !selectedQuiz) {
      setError(t('detail.quizRequired'));
      return;
    }
    setBusy(true);
    try {
      await subjectApi.addQuizzes(subject.id, { quizIds: [selectedQuiz] });
      toast(t('detail.quizAdded'));
      setDialog(null);
      await q.reload();
    } catch (cause) {
      setError(errorMessage(cause, t('detail.quizAddFailed')));
    } finally {
      setBusy(false);
    }
  };

  const assignExistingClass = async () => {
    if (!subject || !existingClassId || busy) return;
    if (!isAcademicYear(academicYear.trim())) {
      setAcademicYearError(t('detail.academicYearInvalid'));
      return;
    }
    setBusy(true);
    try {
      await subjectApi.assignClass(subject.id, existingClassId, {
        semester,
        academicYear: academicYear.trim(),
      });
      toast(t('detail.classAssigned'));
      setDialog(null);
      await q.reload();
    } catch (cause) {
      setError(errorMessage(cause, t('detail.classAssignFailed')));
    } finally {
      setBusy(false);
    }
  };

  const removeQuiz = async (quizId: string) => {
    if (!subject || busy) return;
    setBusy(true);
    try {
      await subjectApi.removeQuiz(subject.id, quizId);
      toast(t('detail.quizRemoved'));
      await q.reload();
    } catch (cause) {
      toast(errorMessage(cause, t('detail.quizRemoveFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const createAssignment = async () => {
    if (!selectedQuiz || !selectedClass || busy) {
      setError(t('detail.pickBoth'));
      return;
    }
    const settings = toAssignmentSettings({
      ...assignSettings,
      antiCheatOn: assignSettings.antiCheatOn && antiCheatAllowed,
    });
    const parsedDue = parseDue(due);
    if (!settings || 'error' in parsedDue) {
      setShowAssignErrors(true);
      return;
    }
    setBusy(true);
    try {
      const body: CreateAssignmentRequest = {
        quizId: selectedQuiz,
        classId: selectedClass,
        ...settings,
        ...(parsedDue.dueAt ? { dueAt: parsedDue.dueAt } : {}),
      };
      const assignment = await api<AssignmentDetail>('/assignments', {
        method: 'POST',
        body,
      });
      toast(t('detail.assigned'));
      nav(P.assignment(assignment.id));
    } catch (cause) {
      if (isDueUnsupported(cause)) toast(tc('inDevelopment'), 'info');
      else setError(errorMessage(cause, t('detail.assignFailed')));
    } finally {
      setBusy(false);
    }
  };

  const createLive = async () => {
    if (!selectedQuiz || !selectedClass || busy) {
      setError(t('detail.pickBoth'));
      return;
    }
    setBusy(true);
    try {
      const session = await liveApi.create({
        quizId: selectedQuiz,
        kind: 'CLASS',
        classId: selectedClass,
        advanceMode: 'TEACHER',
        questionDuration: 30,
      });
      nav(P.host(session.id));
    } catch (cause) {
      setError(errorMessage(cause, t('detail.liveFailed')));
    } finally {
      setBusy(false);
    }
  };

  if (!subject && q.state === 'ready') return null;

  return (
    <PageShell
      parent="subjects"
      title={t('detail.title')}
      name={subject ? `${subject.code} · ${subject.name}` : undefined}
      sub={
        subject
          ? t('detail.sub', {
              classes: subject.classCount,
              quizzes: subject.quizCount,
            })
          : undefined
      }
      actions={
        subject && (
          <>
            <Button
              variant="ghost"
              icon={Pencil}
              onClick={guarded(() => open('edit'))}
            >
              {tc('action.edit')}
            </Button>
            <Button
              variant="secondary"
              icon={Archive}
              onClick={guarded(() => void archiveSubject())}
              disabled={busy}
            >
              {subject.archived ? t('detail.unarchive') : t('detail.archive')}
            </Button>
          </>
        )
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('detail.loadFailed') }}
        loading={<SkelCards n={3} />}
        empty={
          <Card>
            <EmptyState
              icon={BookOpen}
              illustration={<IllNotFound size={140} />}
              title={t('detail.notFoundTitle')}
              text={t('detail.notFoundText')}
            />
          </Card>
        }
      >
        {subject && (
          <>
            <div
              style={{
                display: 'grid',
                // Hai cột khi đủ rộng, một cột trên điện thoại (cột 300px cố định làm tràn ở 375px).
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
                gap: 18,
                alignItems: 'start',
              }}
            >
              <Card style={{ padding: 20 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h2 className="h2">{t('detail.termsTitle')}</h2>
                    <p className="sm muted">{t('detail.termsHint')}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Plus}
                    onClick={guarded(() => open('class'))}
                    disabled={subject.archived}
                  >
                    {t('detail.createClass')}
                  </Button>
                </div>
                {subject.terms.length === 0 &&
                q.data?.unclassified.length === 0 ? (
                  <p className="sm muted">{t('detail.noClasses')}</p>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 14,
                    }}
                  >
                    {subject.terms.map((term) => (
                      <section key={`${term.academicYear}-${term.semester}`}>
                        <div className="label" style={{ marginBottom: 6 }}>
                          {term.academicYear ?? t('detail.noYear')} ·{' '}
                          {term.semester ?? t('detail.noSemester')}
                        </div>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns:
                              'repeat(auto-fill, minmax(210px, 1fr))',
                            gap: 8,
                          }}
                        >
                          {term.classes.map((item) => (
                            <ClassRow key={item.id} item={item} />
                          ))}
                        </div>
                      </section>
                    ))}
                    {(q.data?.unclassified.length ?? 0) > 0 && (
                      <section>
                        <div className="label" style={{ marginBottom: 6 }}>
                          {t('detail.unclassified')}
                        </div>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns:
                              'repeat(auto-fill, minmax(210px, 1fr))',
                            gap: 8,
                          }}
                        >
                          {q.data?.unclassified.map((item) => (
                            <ClassRow
                              key={item.id}
                              item={item}
                              action={
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={subject.archived}
                                  onClick={guarded(() =>
                                    openExistingClass(item.id),
                                  )}
                                >
                                  {t('detail.addToSubject')}
                                </Button>
                              }
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </Card>

              <Card style={{ padding: 20 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h2 className="h2">{t('detail.bankTitle')}</h2>
                    <p className="sm muted">{t('detail.bankHint')}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Plus}
                    onClick={guarded(() => open('quiz'))}
                    disabled={subject.archived || availableQuizzes.length === 0}
                  >
                    {t('detail.addQuiz')}
                  </Button>
                </div>
                {subject.quizzes.length === 0 ? (
                  <p className="sm muted">{t('detail.bankEmpty')}</p>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    {subject.quizzes.map((quiz) => (
                      <div
                        key={quiz.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '10px 0',
                          borderBottom: '2px solid var(--line)',
                        }}
                      >
                        <BookOpen size={18} color="var(--primary)" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            className="md"
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {quiz.title}
                          </div>
                          <div className="sm muted">
                            {t(
                              quiz.questionCount === 1
                                ? 'detail.questionOne'
                                : 'detail.questionMany',
                              { count: quiz.questionCount },
                            )}{' '}
                            ·{' '}
                            {quiz.status === 'PUBLISHED'
                              ? t('detail.published')
                              : t('detail.draft')}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={X}
                          aria-label={t('detail.removeQuiz', {
                            title: quiz.title,
                          })}
                          disabled={subject.archived}
                          onClick={guarded(() => void removeQuiz(quiz.id))}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <Card style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h2 className="h2">{t('detail.useTitle')}</h2>
                  <p className="sm muted">{t('detail.useHint')}</p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    icon={Send}
                    onClick={() => open('assign')}
                    disabled={
                      subject.archived ||
                      classes.length === 0 ||
                      subject.quizzes.length === 0
                    }
                  >
                    {t('detail.assign')}
                  </Button>
                  <Button
                    variant="secondary"
                    icon={Play}
                    onClick={() => open('live')}
                    disabled={
                      subject.archived ||
                      classes.length === 0 ||
                      subject.quizzes.length === 0
                    }
                  >
                    {t('detail.live')}
                  </Button>
                </div>
              </div>
            </Card>
          </>
        )}
      </Gate>

      {dialog === 'edit' && subject && (
        <Dialog
          title={t('detail.editTitle')}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void saveSubject()} disabled={busy}>
                {tc('action.saveChanges')}
              </Button>
            </>
          }
        >
          <TextField
            label={t('list.codeLabel')}
            value={code}
            error={error}
            onChange={(event) => {
              setCode(event.target.value);
              setError('');
            }}
          />
          <TextField
            label={t('list.nameLabel')}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
          />
        </Dialog>
      )}
      {dialog === 'class' && subject && (
        <Dialog
          title={t('detail.createClassTitle')}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void createClass()} disabled={busy}>
                {t('detail.createClass')}
              </Button>
            </>
          }
        >
          <TextField
            label={t('detail.classNameLabel')}
            value={className}
            placeholder={t('detail.classNamePlaceholder')}
            error={error}
            onChange={(event) => {
              setClassName(event.target.value);
              setError('');
            }}
          />
          <div
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}
          >
            <SelectField
              label={t('detail.semester')}
              value={semester}
              options={terms}
              onChange={(event) =>
                setSemester(event.target.value as typeof semester)
              }
            />
            <TextField
              label={t('detail.academicYear')}
              value={academicYear}
              placeholder="2026-2027"
              error={academicYearError}
              onChange={(event) => {
                setAcademicYear(event.target.value);
                setAcademicYearError('');
              }}
            />
          </div>
          <SelectField
            label={t('detail.copyForm')}
            value={copyFrom}
            options={[
              { value: '', label: t('detail.noCopy') },
              ...classes
                .filter((item) => item.subjectId === subject.id)
                .map((item) => ({ value: item.id, label: item.name })),
            ]}
            onChange={(event) => setCopyFrom(event.target.value)}
          />
        </Dialog>
      )}
      {dialog === 'class-existing' && subject && (
        <Dialog
          title={t('detail.assignClassTitle')}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {tc('action.cancel')}
              </Button>
              <Button
                onClick={() => void assignExistingClass()}
                disabled={busy}
              >
                {t('detail.addToSubject')}
              </Button>
            </>
          }
        >
          <SelectField
            label={t('detail.semester')}
            value={semester}
            options={terms}
            error={error}
            onChange={(event) =>
              setSemester(event.target.value as typeof semester)
            }
          />
          <TextField
            label={t('detail.academicYear')}
            value={academicYear}
            placeholder="2026-2027"
            error={academicYearError}
            onChange={(event) => {
              setAcademicYear(event.target.value);
              setAcademicYearError('');
            }}
          />
        </Dialog>
      )}
      {dialog === 'quiz' && (
        <Dialog
          title={t('detail.addQuizTitle')}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void addQuiz()} disabled={busy}>
                {t('detail.addQuiz')}
              </Button>
            </>
          }
        >
          <SelectField
            label={t('detail.quiz')}
            value={selectedQuiz}
            options={availableQuizzes.map((quiz) => ({
              value: quiz.id,
              label: quiz.title,
            }))}
            error={error}
            onChange={(event) => setSelectedQuiz(event.target.value)}
          />
        </Dialog>
      )}
      {(dialog === 'assign' || dialog === 'live') && subject && (
        <Dialog
          title={
            dialog === 'assign'
              ? t('detail.assignTitle')
              : t('detail.liveTitle')
          }
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {tc('action.cancel')}
              </Button>
              <Button
                onClick={() =>
                  void (dialog === 'assign' ? createAssignment() : createLive())
                }
                disabled={busy}
              >
                {dialog === 'assign' ? t('detail.assign') : t('detail.live')}
              </Button>
            </>
          }
        >
          <SelectField
            label={t('detail.class')}
            value={selectedClass}
            options={(dialog === 'live' ? liveClasses : classes)
              .filter((item) => !item.archived)
              .map((item) => ({
                value: item.id,
                label: `${item.name}${item.academicYear ? ` · ${item.academicYear}` : ''}`,
              }))}
            error={error}
            onChange={(event) => setSelectedClass(event.target.value)}
          />
          <SelectField
            label={t('detail.bankQuiz')}
            value={selectedQuiz}
            options={subject.quizzes.map((quiz) => ({
              value: quiz.id,
              label: quiz.title,
            }))}
            onChange={(event) => setSelectedQuiz(event.target.value)}
          />
          {dialog === 'assign' && (
            <div style={{ marginTop: 16, display: 'grid', gap: 16 }}>
              <DueDateField
                value={due}
                onChange={setDue}
                showError={showAssignErrors}
              />
              <AssignmentSettingsFields
                dueSet={!!due.date}
                value={assignSettings}
                onChange={setAssignSettings}
                antiCheatAllowed={antiCheatAllowed}
                showErrors={showAssignErrors}
              />
            </div>
          )}
        </Dialog>
      )}
    </PageShell>
  );
}

function ClassRow({
  item,
  action,
}: {
  item: ClassSummary;
  action?: React.ReactNode;
}) {
  const t = useT(eSubject);
  return (
    <div
      className="card"
      style={{
        padding: 12,
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
      }}
    >
      <Users size={18} color="var(--primary)" />
      <a
        href={P.group(item.id)}
        style={{
          flex: '1 1 140px',
          minWidth: 0,
          textDecoration: 'none',
          color: 'var(--ink)',
        }}
      >
        <span className="md">{item.name}</span>
        <span className="sm muted" style={{ display: 'block' }}>
          {t(
            item.memberCount === 1
              ? 'detail.classRowOne'
              : 'detail.classRowMany',
            { count: item.memberCount, code: item.code },
          )}
        </span>
      </a>
      {action}
    </div>
  );
}
