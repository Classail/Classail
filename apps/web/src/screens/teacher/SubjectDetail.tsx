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
  QuizSummary,
  SubjectDetail as SubjectDetailView,
} from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
import { P } from '../../routes';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  SelectField,
  SkelCards,
  TextField,
  toast,
} from '../../ui';
import { Gate } from './Gate';
import { quizApi } from './quizApi';
import { subjectApi } from './subjectApi';
import { liveApi } from '../live/api';

type DialogKind =
  'edit' | 'class' | 'class-existing' | 'quiz' | 'assign' | 'live' | null;

type Loaded = {
  subject: SubjectDetailView;
  quizzes: QuizSummary[];
  unclassified: ClassSummary[];
};

const terms = [
  { value: 'HK1', label: 'Học kỳ 1' },
  { value: 'HK2', label: 'Học kỳ 2' },
  { value: 'HK3', label: 'Học kỳ hè' },
];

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
  const [copyFrom, setCopyFrom] = useState('');
  const [existingClassId, setExistingClassId] = useState('');
  const [selectedQuiz, setSelectedQuiz] = useState('');
  const [selectedClass, setSelectedClass] = useState('');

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

  const open = (kind: Exclude<DialogKind, null>) => {
    setError('');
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
      setSelectedClass(classes[0]?.id ?? '');
    }
  };

  const openExistingClass = (classId: string) => {
    setError('');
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
      toast('Đã lưu môn học');
      setDialog(null);
      await q.reload();
    } catch (cause) {
      const errors = fieldErrors(cause);
      setError(
        errors.code ??
          errors.name ??
          errorMessage(cause, 'Chưa lưu được môn học.'),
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
      toast(subject.archived ? 'Đã mở lưu trữ môn' : 'Đã lưu trữ môn');
      await q.reload();
    } catch (cause) {
      toast(
        errorMessage(cause, 'Chưa cập nhật được trạng thái môn.'),
        'danger',
      );
    } finally {
      setBusy(false);
    }
  };

  const createClass = async () => {
    if (!subject || busy || !className.trim()) {
      setError('Nhập tên lớp.');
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
      toast('Đã tạo lớp mới');
      setDialog(null);
      await q.reload();
    } catch (cause) {
      setError(errorMessage(cause, 'Chưa tạo được lớp.'));
    } finally {
      setBusy(false);
    }
  };

  const addQuiz = async () => {
    if (!subject || busy || !selectedQuiz) {
      setError('Chọn một quiz.');
      return;
    }
    setBusy(true);
    try {
      await subjectApi.addQuizzes(subject.id, { quizIds: [selectedQuiz] });
      toast('Đã thêm quiz vào kho môn');
      setDialog(null);
      await q.reload();
    } catch (cause) {
      setError(errorMessage(cause, 'Chưa thêm được quiz.'));
    } finally {
      setBusy(false);
    }
  };

  const assignExistingClass = async () => {
    if (!subject || !existingClassId || busy) return;
    setBusy(true);
    try {
      await subjectApi.assignClass(subject.id, existingClassId, {
        semester,
        academicYear: academicYear.trim(),
      });
      toast('Đã xếp lớp vào môn');
      setDialog(null);
      await q.reload();
    } catch (cause) {
      setError(errorMessage(cause, 'Chưa xếp được lớp vào môn.'));
    } finally {
      setBusy(false);
    }
  };

  const removeQuiz = async (quizId: string) => {
    if (!subject || busy) return;
    setBusy(true);
    try {
      await subjectApi.removeQuiz(subject.id, quizId);
      toast('Đã bỏ quiz khỏi kho môn');
      await q.reload();
    } catch (cause) {
      toast(errorMessage(cause, 'Chưa bỏ được quiz.'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const createAssignment = async () => {
    if (!selectedQuiz || !selectedClass || busy) {
      setError('Chọn quiz và lớp.');
      return;
    }
    setBusy(true);
    try {
      const assignment = await api<AssignmentDetail>('/assignments', {
        method: 'POST',
        body: { quizId: selectedQuiz, classId: selectedClass },
      });
      toast('Đã giao bài cho lớp');
      nav(P.assignment(assignment.id));
    } catch (cause) {
      setError(errorMessage(cause, 'Chưa giao được bài.'));
    } finally {
      setBusy(false);
    }
  };

  const createLive = async () => {
    if (!selectedQuiz || !selectedClass || busy) {
      setError('Chọn quiz và lớp.');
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
      setError(errorMessage(cause, 'Chưa mở được live.'));
    } finally {
      setBusy(false);
    }
  };

  if (!subject && q.state === 'ready') return null;

  return (
    <TeacherShell
      active="Môn học"
      title={subject ? `${subject.code} · ${subject.name}` : 'Môn học'}
      sub={
        subject
          ? `${subject.classCount} lớp · ${subject.quizCount} quiz trong kho`
          : undefined
      }
      actions={
        subject && (
          <>
            <Button variant="ghost" icon={Pencil} onClick={() => open('edit')}>
              Sửa
            </Button>
            <Button
              variant="secondary"
              icon={Archive}
              onClick={() => void archiveSubject()}
              disabled={busy}
            >
              {subject.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'}
            </Button>
          </>
        )
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{ title: 'Không tải được môn học' }}
        loading={<SkelCards n={3} />}
        empty={
          <Card>
            <EmptyState
              icon={BookOpen}
              title="Không tìm thấy môn học"
              text="Môn học có thể đã bị xoá hoặc bạn không có quyền xem."
            />
          </Card>
        }
      >
        {subject && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, .9fr)',
                gap: 18,
                alignItems: 'start',
              }}
            >
              <Card>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'center',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h2 className="h2">Lớp theo học kỳ</h2>
                    <p className="sm muted">
                      Lớp cũ chưa chọn môn nằm ở “Chưa phân loại”.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    icon={Plus}
                    onClick={() => open('class')}
                    disabled={subject.archived}
                  >
                    Tạo lớp
                  </Button>
                </div>
                {subject.terms.length === 0 &&
                q.data?.unclassified.length === 0 ? (
                  <p className="sm muted">Chưa có lớp nào trong môn.</p>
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
                          {term.academicYear ?? 'Chưa có năm học'} ·{' '}
                          {term.semester ?? 'Chưa có học kỳ'}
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
                          Chưa phân loại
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
                                  disabled={subject.archived}
                                  onClick={() => openExistingClass(item.id)}
                                >
                                  Xếp vào môn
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

              <Card>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'center',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h2 className="h2">Kho quiz</h2>
                    <p className="sm muted">
                      Một quiz dùng lại cho nhiều lớp và nhiều môn.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    icon={Plus}
                    onClick={() => open('quiz')}
                    disabled={subject.archived || availableQuizzes.length === 0}
                  >
                    Thêm quiz
                  </Button>
                </div>
                {subject.quizzes.length === 0 ? (
                  <p className="sm muted">Chưa có quiz trong kho môn.</p>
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
                            {quiz.questionCount} câu ·{' '}
                            {quiz.status === 'PUBLISHED'
                              ? 'Đã xuất bản'
                              : 'Bản nháp'}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={X}
                          aria-label={`Bỏ quiz ${quiz.title}`}
                          disabled={subject.archived}
                          onClick={() => void removeQuiz(quiz.id)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <Card>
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
                  <h2 className="h2">Dùng quiz cho lớp</h2>
                  <p className="sm muted">
                    Chọn lớp và quiz trong kho để giao bài hoặc mở live.
                  </p>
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
                    Giao bài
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
                    Mở live
                  </Button>
                </div>
              </div>
            </Card>
          </>
        )}
      </Gate>

      {dialog === 'edit' && subject && (
        <Dialog
          title="Sửa môn học"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Huỷ
              </Button>
              <Button onClick={() => void saveSubject()} disabled={busy}>
                Lưu thay đổi
              </Button>
            </>
          }
        >
          <TextField
            label="Mã môn"
            value={code}
            error={error}
            onChange={(event) => {
              setCode(event.target.value);
              setError('');
            }}
          />
          <TextField
            label="Tên môn"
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
          title="Tạo lớp cho môn"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Huỷ
              </Button>
              <Button onClick={() => void createClass()} disabled={busy}>
                Tạo lớp
              </Button>
            </>
          }
        >
          <TextField
            label="Tên lớp"
            value={className}
            placeholder="Ví dụ: 24CLC03"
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
              label="Học kỳ"
              value={semester}
              options={terms}
              onChange={(event) =>
                setSemester(event.target.value as typeof semester)
              }
            />
            <TextField
              label="Năm học"
              value={academicYear}
              placeholder="2026-2027"
              onChange={(event) => setAcademicYear(event.target.value)}
            />
          </div>
          <SelectField
            label="Chép form live từ lớp cũ"
            value={copyFrom}
            options={[
              { value: '', label: 'Không chép' },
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
          title="Xếp lớp vào môn"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Huỷ
              </Button>
              <Button
                onClick={() => void assignExistingClass()}
                disabled={busy}
              >
                Xếp vào môn
              </Button>
            </>
          }
        >
          <SelectField
            label="Học kỳ"
            value={semester}
            options={terms}
            error={error}
            onChange={(event) =>
              setSemester(event.target.value as typeof semester)
            }
          />
          <TextField
            label="Năm học"
            value={academicYear}
            placeholder="2026-2027"
            onChange={(event) => setAcademicYear(event.target.value)}
          />
        </Dialog>
      )}
      {dialog === 'quiz' && (
        <Dialog
          title="Thêm quiz vào kho môn"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Huỷ
              </Button>
              <Button onClick={() => void addQuiz()} disabled={busy}>
                Thêm quiz
              </Button>
            </>
          }
        >
          <SelectField
            label="Quiz"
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
          title={dialog === 'assign' ? 'Giao bài cho lớp' : 'Mở live cho lớp'}
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                Huỷ
              </Button>
              <Button
                onClick={() =>
                  void (dialog === 'assign' ? createAssignment() : createLive())
                }
                disabled={busy}
              >
                {dialog === 'assign' ? 'Giao bài' : 'Mở live'}
              </Button>
            </>
          }
        >
          <SelectField
            label="Lớp"
            value={selectedClass}
            options={classes
              .filter((item) => !item.archived)
              .map((item) => ({
                value: item.id,
                label: `${item.name}${item.academicYear ? ` · ${item.academicYear}` : ''}`,
              }))}
            error={error}
            onChange={(event) => setSelectedClass(event.target.value)}
          />
          <SelectField
            label="Quiz trong kho môn"
            value={selectedQuiz}
            options={subject.quizzes.map((quiz) => ({
              value: quiz.id,
              label: quiz.title,
            }))}
            onChange={(event) => setSelectedQuiz(event.target.value)}
          />
        </Dialog>
      )}
    </TeacherShell>
  );
}

function ClassRow({
  item,
  action,
}: {
  item: ClassSummary;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="card"
      style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}
    >
      <Users size={18} color="var(--primary)" />
      <a
        href={P.classDetail(item.id)}
        style={{ flex: 1, textDecoration: 'none', color: 'var(--ink)' }}
      >
        <span className="md">{item.name}</span>
        <span className="sm muted" style={{ display: 'block' }}>
          {item.memberCount} người học · {item.code}
        </span>
      </a>
      {action}
    </div>
  );
}
