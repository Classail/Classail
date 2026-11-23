'use client';

import { QuestionTypeEditor } from './QuestionTypeEditor';
import { ImportQuestionsDialog } from './ImportQuestionsDialog';
import { QuestionPreview } from './QuestionPreview';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from '@/lib/router';
import {
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Copy,
  GripVertical,
  Plus,
  TriangleAlert,
} from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Ic,
  Notice,
  SaveIndicator,
  Skel,
  TextArea,
  TextField,
  SelectField,
  toast,
} from '../../ui';
import { P } from '../../routes';
import {
  QUESTION_TYPES,
  type AnyQuestionInput,
  type QuestionType,
  type QuizDetail,
} from '@aquora/contracts';
import {
  networkErrorText,
  errorMessage,
  fieldErrors,
  isApiError,
} from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { dmy, hhmm } from './format';
import {
  QUIZ_FORBIDDEN,
  isQuizForbidden,
  quizApi,
  importIntoQuiz,
  toQuestionInput,
} from './quizApi';
import {
  createQuestion,
  QUESTION_LABELS,
  isBlankQuestion,
  issuesByQuestion,
  questionIssues,
} from './validate';
import { common, tr, useLocale, useT } from '../../lib/i18n';
import { dQuizEditor } from '../../lib/i18n/messages/d-quiz-editor';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

/** Câu hỏi đang soạn: `key` chỉ dùng phía máy khách vì API tạo lại id câu sau mỗi lần lưu. */
type DraftQuestion = AnyQuestionInput & { key: string };
type Draft = {
  title: string;
  description: string;
  questions: DraftQuestion[];
};
type SaveState = 'saved' | 'saving' | 'failed' | 'conflict';

/** Giới hạn của API (SaveQuizDto). */
const MAX_QUESTIONS = 100;

const newKey = () => `k_${Math.random().toString(36).slice(2, 10)}`;
const blank = (type: QuestionType = 'SINGLE_CHOICE'): DraftQuestion => ({
  ...createQuestion(type),
  key: newKey(),
});
const toDraft = (quiz: QuizDetail): Draft => ({
  title: quiz.title,
  description: quiz.description,
  questions: quiz.questions.map((qn) => ({
    ...toQuestionInput(qn),
    key: qn.id,
  })),
});

/** T-02 Soạn quiz (editor): GET /quizzes/{id}, lưu nháp PUT kèm version, bản sửa qua /revision. */
export default function QuizEditorPage() {
  const { quizId = '' } = useParams();
  const q = useApiQuery(['quiz', quizId], () => quizApi.get(quizId), {
    enabled: !!quizId,
  });
  const quiz = q.data;
  const t = useT(dQuizEditor);

  if (isQuizForbidden(q.error)) return <Navigate to={QUIZ_FORBIDDEN} replace />;

  if (q.state === 'loading')
    return (
      <TeacherShell
        active="quiz"
        title={t('loadingTitle')}
        sub={t('loadingSub')}
      >
        <div
          style={{
            display: 'flex',
            gap: 24,
            alignItems: 'stretch',
            flexWrap: 'wrap',
          }}
          aria-busy="true"
        >
          <Card
            style={{
              flex: '0 0 300px',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="skel skel-pulse"
                style={{ height: 44, borderRadius: 12 }}
              />
            ))}
          </Card>
          <Card
            style={{
              flex: 1,
              minWidth: 320,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            }}
          >
            <Skel w={240} />
            <span
              className="skel skel-pulse"
              style={{ height: 46, borderRadius: 16 }}
            />
            <span
              className="skel skel-pulse"
              style={{ height: 96, borderRadius: 16 }}
            />
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className="skel skel-pulse"
                style={{ height: 46, borderRadius: 16 }}
              />
            ))}
          </Card>
        </div>
      </TeacherShell>
    );

  if (q.state === 'error' || !quiz)
    return (
      <TeacherShell
        active="quiz"
        title={t('pageTitle')}
        actions={
          <Button variant="secondary" to={P.quizzes}>
            {t('backToLibrary')}
          </Button>
        }
      >
        <ErrorState
          title={t('openFailed')}
          text={
            q.error && q.error.status !== 0
              ? t('openFailedDetail', { message: q.error.message })
              : t('openFailedNetwork')
          }
          onRetry={q.retry}
        />
      </TeacherShell>
    );

  return <EditorBody key={quiz.id} quiz={quiz} onReload={q.retry} />;
}

function EditorBody({
  quiz,
  onReload,
}: {
  quiz: QuizDetail;
  onReload: () => void;
}) {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const t = useT(dQuizEditor);
  const tc = useT(common);
  const locale = useLocale((s) => s.locale);

  const readOnly = quiz.status === 'PUBLISHED';
  const isRevision = !!quiz.revisionOfId;
  const [draft, setDraft] = useState<Draft>(() => toDraft(quiz));
  const [cur, setCur] = useState(() => {
    const n = Number(sp.get('q'));
    return n >= 1 && n <= quiz.questions.length ? n - 1 : 0;
  });
  const [dirty, setDirty] = useState(false);
  const [save, setSave] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState('');
  /** Lỗi theo trường của lần lưu gần nhất (VALIDATION_FAILED), ví dụ `questions[2].text`. */
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState(() => Date.parse(quiz.updatedAt));
  const [tick, setTick] = useState(0);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newType, setNewType] = useState<QuestionType>('SINGLE_CHOICE');
  const [preview, setPreview] = useState(false);
  const [showImport, setShowImport] = useState(false);
  /** Quiz gốc (khi đang sửa bản sửa) để ghi ngày xuất bản. */
  const [original, setOriginal] = useState<QuizDetail | null>(null);
  /** Bản sửa đang có (khi xem quiz đã xuất bản) để đổi nút Tạo / Mở bản sửa. */
  const [existingRevision, setExistingRevision] = useState(false);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  /** Version máy chủ đang giữ; mỗi lần lưu thành công API tăng version. */
  const versionRef = useRef(quiz.version);
  /** Đếm số lần sửa để biết lần lưu vừa xong có còn là bản mới nhất không. */
  const editGen = useRef(0);
  /** Các lần lưu chạy nối tiếp để không gửi hai PUT cùng một version. */
  const chain = useRef<Promise<void>>(Promise.resolve());
  const stopped = useRef(false);
  /** Đã gặp VERSION_CONFLICT: ngừng tự lưu cho tới khi tải lại. */
  const conflictRef = useRef(false);

  useEffect(() => {
    let alive = true;
    if (quiz.revisionOfId)
      quizApi
        .get(quiz.revisionOfId)
        .then((o) => alive && setOriginal(o))
        .catch(() => undefined);
    else if (quiz.status === 'PUBLISHED')
      quizApi
        .revision(quiz.id)
        .then((r) => alive && setExistingRevision(!!r))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [quiz.id, quiz.revisionOfId, quiz.status]);

  const enqueue = useCallback((job: () => Promise<void>) => {
    const next = chain.current.then(job, job);
    chain.current = next.catch(() => undefined);
    return next;
  }, []);

  /** PUT /quizzes/{id} với nội dung đang soạn và version hiện tại. */
  const persist = useCallback(
    () =>
      quizApi
        .save(quiz.id, {
          title: draftRef.current.title,
          description: draftRef.current.description,
          questions: draftRef.current.questions.map(toQuestionInput),
          version: versionRef.current,
        })
        .then((saved) => {
          versionRef.current = saved.version;
          return saved;
        }),
    [quiz.id],
  );

  // Lưu nháp tự động sau mỗi thay đổi (debounce 700 ms). Lỗi thì báo "Chưa lưu được" và cho Thử lại.
  useEffect(() => {
    if (!dirty || readOnly || showImport || conflictRef.current) return;
    setSave('saving');
    const timer = setTimeout(() => {
      void enqueue(async () => {
        if (stopped.current) return;
        const gen = editGen.current;
        try {
          const saved = await persist();
          setSavedAt(Date.parse(saved.updatedAt));
          setServerErrors({});
          setSaveError('');
          if (editGen.current === gen) {
            setDirty(false);
            setSave('saved');
          }
        } catch (e) {
          if (isApiError(e, 'VERSION_CONFLICT')) {
            conflictRef.current = true;
            setSaveError(e.message);
            setSave('conflict');
            return;
          }
          const fields = fieldErrors(e);
          setServerErrors(fields);
          setSaveError(errorMessage(e, tr(dQuizEditor, 'saveFailed')));
          setSave('failed');
          if (isApiError(e) && e.status !== 0)
            toast(errorMessage(e, tr(dQuizEditor, 'saveFailed')), 'danger');
        }
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [draft, dirty, tick, readOnly, showImport, enqueue, persist]);

  // Rời trang khi còn thay đổi chưa lưu: gửi lần lưu cuối (không chờ kết quả).
  useEffect(
    () => () => {
      if (dirtyRef.current && !stopped.current && !conflictRef.current)
        enqueue(() => persist().then(() => undefined)).catch(() => undefined);
    },
    [enqueue, persist],
  );

  const update = (fn: (d: Draft) => Draft) => {
    if (readOnly) return;
    editGen.current += 1;
    setDraft((d) => fn(d));
    setDirty(true);
  };
  const setQ = (i: number, fn: (qn: DraftQuestion) => DraftQuestion) =>
    update((d) => ({
      ...d,
      questions: d.questions.map((x, k) => (k === i ? fn(x) : x)),
    }));

  const n = draft.questions.length;
  const idx = Math.min(cur, Math.max(0, n - 1));
  const qn = draft.questions[idx];

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= n) return;
    update((d) => {
      const arr = [...d.questions];
      const [it] = arr.splice(from, 1);
      arr.splice(to, 0, it);
      return { ...d, questions: arr };
    });
    setCur(to);
  };
  const add = () => {
    if (n >= MAX_QUESTIONS) {
      toast(t('maxQuestions', { max: MAX_QUESTIONS }), 'danger');
      return;
    }
    update((d) => ({ ...d, questions: [...d.questions, blank(newType)] }));
    setCur(n);
  };
  const remove = () => {
    update((d) => ({
      ...d,
      questions: d.questions.filter((_, k) => k !== idx),
    }));
    setCur(Math.max(0, idx - 1));
    setConfirmDelete(false);
  };
  const duplicate = () => {
    if (n >= MAX_QUESTIONS) {
      toast(t('maxQuestions', { max: MAX_QUESTIONS }), 'danger');
      return;
    }
    update((d) => {
      const arr = [...d.questions];
      arr.splice(idx + 1, 0, {
        ...structuredClone(qn),
        key: newKey(),
      });
      return { ...d, questions: arr };
    });
    setCur(idx + 1);
  };

  // Gợi ý tức thì theo RB-01, RB-02 cộng lỗi theo trường của lần lưu gần nhất từ API.
  const serverByQ = useMemo(
    () => issuesByQuestion(serverErrors),
    [serverErrors],
  );
  const issuesByQ = useMemo(
    () =>
      draft.questions.map((x, i) => [
        ...(serverByQ[i] ?? []),
        ...(isBlankQuestion(x) ? [] : questionIssues(x)),
      ]),
    // `locale`: questionIssues dịch lúc gọi, nên tính lại khi đổi ngôn ngữ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.questions, serverByQ, locale],
  );
  const qServerError = (field: string) =>
    serverErrors[`questions[${idx}].${field}`];

  const originalDate = original?.publishedAt ?? original?.updatedAt;
  const subText = readOnly
    ? t('sub.readOnly')
    : isRevision
      ? t('sub.revision', {
          date: originalDate ? dmy(Date.parse(originalDate)) : '',
        })
      : save === 'failed' || save === 'conflict'
        ? t('sub.notSaved')
        : quiz.questions.length === 0 && n === 0
          ? t('sub.draft')
          : t('sub.autosave');

  const canPublish = !readOnly && save === 'saved' && !dirty && n > 0;

  const createRev = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const rev = await quizApi.createRevision(quiz.id);
      toast(
        tr(
          dQuizEditor,
          existingRevision ? 'revisionOpened' : 'revisionCreated',
        ),
        'info',
      );
      nav(P.quizEdit(rev.id));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizEditor, 'revisionCreateFailed')), 'danger');
      setBusy(false);
    }
  };
  const cancelRevision = async () => {
    if (busy) return;
    setBusy(true);
    stopped.current = true;
    dirtyRef.current = false;
    try {
      // Chờ lần lưu đang chạy xong rồi mới xoá bản sửa (DELETE /quizzes/{id của bản sửa}).
      await enqueue(() => quizApi.remove(quiz.id));
      toast(tr(dQuizEditor, 'revisionCancelled'), 'info');
      nav(P.quizzes);
    } catch (e) {
      stopped.current = false;
      toast(errorMessage(e, tr(dQuizEditor, 'revisionCancelFailed')), 'danger');
      setConfirmCancel(false);
      setBusy(false);
    }
  };
  const reloadAfterConflict = () => {
    stopped.current = true;
    dirtyRef.current = false;
    onReload();
  };

  return (
    <TeacherShell
      active="quiz"
      title={draft.title.trim() || t('untitled')}
      sub={subText}
      actions={
        readOnly ? (
          <Button onClick={createRev} disabled={busy}>
            {existingRevision ? t('openRevision') : t('createRevision')}
          </Button>
        ) : (
          <>
            {save === 'conflict' ? null : save === 'failed' ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setTick((k) => k + 1)}
              >
                {tc('action.retry')}
              </Button>
            ) : (
              <SaveIndicator
                state={save === 'saving' ? 'saving' : 'saved'}
                time={hhmm(savedAt)}
              />
            )}
            <Button
              variant="secondary"
              disabled={busy || save === 'conflict'}
              onClick={() => setShowImport(true)}
            >
              {t('importFromFile')}
            </Button>
            {isRevision && (
              <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
                {t('cancelRevision')}
              </Button>
            )}
            <Button to={P.quizPublish(quiz.id)} disabled={!canPublish}>
              {isRevision ? t('checkRepublish') : t('checkPublish')}
            </Button>
          </>
        )
      }
    >
      {readOnly && (
        <Notice tone="info" title={t('readOnlyNotice.title')}>
          {t('readOnlyNotice.text')}
        </Notice>
      )}
      {isRevision && (
        <Notice tone="info" title={t('revisionNotice.title')}>
          {t('revisionNotice.text')}
        </Notice>
      )}
      {save === 'failed' &&
        (saveError === networkErrorText() ? (
          <Notice tone="warning" title={t('offline.title', { n: idx + 1 })}>
            {t('offline.text')}
          </Notice>
        ) : (
          <Notice tone="warning" title={saveError}>
            {Object.keys(serverErrors).length > 0
              ? t('failed.fixFields')
              : t('failed.retryLater')}
            {t('failed.rest')}
          </Notice>
        ))}
      {save === 'conflict' && (
        <Notice tone="warning" title={saveError}>
          {t('conflict.text')}{' '}
          <Button size="sm" variant="secondary" onClick={reloadAfterConflict}>
            {t('conflict.reload')}
          </Button>
        </Notice>
      )}

      <div
        style={{
          display: 'flex',
          gap: 24,
          alignItems: 'stretch',
          flexWrap: 'wrap',
        }}
      >
        <Card
          as="section"
          style={{
            flex: '0 0 300px',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            alignSelf: 'flex-start',
          }}
        >
          {n === 0 ? (
            <>
              <span className="label">{t('zeroQuestions')}</span>
              <p className="sm muted">{t('firstQuestionHint')}</p>
            </>
          ) : (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="label">
                {n === 1 ? t('questionOne') : t('questionCount', { n })}
              </span>
              {!readOnly && (
                <span className="cap muted">{t('dragToSort')}</span>
              )}
            </div>
          )}
          {n > 0 && (
            <ul
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
              aria-label={t('questionList')}
            >
              {draft.questions.map((x, i) => (
                <li
                  key={x.key}
                  draggable={!readOnly}
                  onDragStart={() => setDragFrom(i)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(i);
                  }}
                  onDragEnd={() => {
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                  onDrop={() => {
                    if (dragFrom !== null) move(dragFrom, i);
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                  style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-start',
                    padding: '8px 10px',
                    borderRadius: 14,
                    border: `2.5px solid ${dragOver === i && dragFrom !== null ? 'var(--primary)' : i === idx ? 'var(--c-primary)' : 'transparent'}`,
                    background: i === idx ? 'var(--accent)' : 'transparent',
                    opacity: dragFrom === i ? 0.5 : 1,
                  }}
                >
                  {!readOnly && (
                    <span
                      style={{
                        color: 'var(--text-muted)',
                        marginTop: 2,
                        cursor: 'grab',
                      }}
                      aria-hidden="true"
                    >
                      <Ic i={GripVertical} size={16} />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCur(i)}
                    aria-current={i === idx ? 'true' : undefined}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      textAlign: 'left',
                      background: 'transparent',
                      border: 0,
                      padding: 0,
                      cursor: 'pointer',
                      color: 'inherit',
                    }}
                  >
                    <span
                      className="sm md"
                      style={{
                        display: 'block',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {t('listItem', {
                        n: i + 1,
                        type: QUESTION_LABELS[x.type ?? 'SINGLE_CHOICE'],
                        text: x.text.trim() || tr(dTeacherShared, 'noContent'),
                      })}
                    </span>
                    {issuesByQ[i].length > 0 && (
                      <span
                        className="hint hint-error"
                        style={{ marginTop: 2 }}
                      >
                        <Ic i={TriangleAlert} size={14} />
                        <span>{issuesByQ[i][0]}</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!readOnly && (
            <SelectField
              label={t('newQuestionType')}
              value={newType}
              onChange={(e) => setNewType(e.target.value as QuestionType)}
              options={QUESTION_TYPES.map((type) => ({
                value: type,
                label: QUESTION_LABELS[type],
              }))}
            />
          )}
          {!readOnly && (
            <Button
              variant={n === 0 ? 'primary' : 'secondary'}
              full
              icon={Plus}
              disabled={n >= MAX_QUESTIONS}
              onClick={add}
            >
              {t('addQuestion')}
            </Button>
          )}
        </Card>

        <Card
          as="section"
          style={{
            flex: '1 1 420px',
            minWidth: 0,
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 16,
            }}
          >
            <TextField
              label={t('titleLabel')}
              value={draft.title}
              readOnly={readOnly}
              maxLength={120}
              error={serverErrors.title}
              placeholder={t('titlePlaceholder')}
              onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
            />
            <TextField
              label={t('descriptionLabel')}
              value={draft.description}
              readOnly={readOnly}
              maxLength={500}
              error={serverErrors.description}
              placeholder={t('descriptionPlaceholder')}
              onChange={(e) =>
                update((d) => ({ ...d, description: e.target.value }))
              }
            />
          </div>

          {!qn ? (
            <EmptyState title={t('empty.title')} text={t('empty.text')} />
          ) : (
            <>
              <hr className="sep" />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <h2 className="h3">
                  {t('questionOf', { n: idx + 1, total: n })}
                </h2>
                {!readOnly && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={ChevronUp}
                      aria-label={t('moveUp')}
                      disabled={idx === 0}
                      onClick={() => move(idx, idx - 1)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={ChevronDown}
                      aria-label={t('moveDown')}
                      disabled={idx === n - 1}
                      onClick={() => move(idx, idx + 1)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Copy}
                      onClick={duplicate}
                    >
                      {t('duplicate')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => setConfirmDelete(true)}
                    >
                      {t('deleteQuestion')}
                    </Button>
                  </div>
                )}
              </div>
              <TextArea
                label={t('questionText')}
                value={qn.text}
                readOnly={readOnly}
                maxLength={500}
                error={qServerError('text')}
                onChange={(e) =>
                  setQ(idx, (x) => ({ ...x, text: e.target.value }))
                }
              />
              <SelectField
                label={t('questionType')}
                value={qn.type ?? 'SINGLE_CHOICE'}
                disabled={readOnly || !isBlankQuestion(qn)}
                hint={!isBlankQuestion(qn) ? t('typeLockedHint') : undefined}
                options={QUESTION_TYPES.map((type) => ({
                  value: type,
                  label: QUESTION_LABELS[type],
                }))}
                onChange={(e) =>
                  setQ(idx, (x) => ({
                    ...createQuestion(e.target.value as QuestionType),
                    key: x.key,
                  }))
                }
              />
              <QuestionTypeEditor
                value={qn}
                readOnly={readOnly}
                onChange={(value) =>
                  setQ(idx, (x) => ({ ...value, key: x.key }))
                }
              />
              {issuesByQ[idx]?.length > 0 && (
                <Notice tone="warning" title={t('needsWork')}>
                  {issuesByQ[idx].join(' ')}
                </Notice>
              )}
              <Button variant="secondary" onClick={() => setPreview((v) => !v)}>
                {preview ? t('closePreview') : t('openPreview')}
              </Button>
              {preview && (
                <QuestionPreview
                  key={`${qn.key}-${JSON.stringify(toQuestionInput(qn))}`}
                  question={qn}
                />
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 'auto',
                }}
              >
                <Button
                  variant="ghost"
                  icon={ChevronLeft}
                  disabled={idx === 0}
                  onClick={() => setCur(idx - 1)}
                >
                  {t('prevQuestion')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={idx >= n - 1}
                  onClick={() => setCur(idx + 1)}
                >
                  {t('nextQuestion')}
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>

      {confirmDelete && (
        <Dialog
          title={t('deleteDialog.title', { n: idx + 1 })}
          onClose={() => setConfirmDelete(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                {tc('action.cancel')}
              </Button>
              <Button variant="danger" onClick={remove}>
                {t('deleteQuestion')}
              </Button>
            </>
          }
        >
          {t('deleteDialog.text')}
        </Dialog>
      )}
      {confirmCancel && (
        <Dialog
          title={t('cancelDialog.title')}
          onClose={() => setConfirmCancel(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
                {t('cancelDialog.keep')}
              </Button>
              <Button variant="danger" onClick={cancelRevision} disabled={busy}>
                {t('cancelRevision')}
              </Button>
            </>
          }
        >
          {t('cancelDialog.text')}
        </Dialog>
      )}
      {showImport && (
        <ImportQuestionsDialog
          quizId={quiz.id}
          onClose={() => setShowImport(false)}
          onImportInto={async (file) => {
            let imported: QuizDetail | undefined;
            await enqueue(async () => {
              if (dirtyRef.current) await persist();
              imported = await importIntoQuiz(
                quiz.id,
                versionRef.current,
                file,
              );
              versionRef.current = imported.version;
              const next = toDraft(imported);
              draftRef.current = next;
              dirtyRef.current = false;
              stopped.current = true;
              setDraft(next);
              setDirty(false);
              setSave('saved');
            });
            if (!imported) throw new Error(tr(dTeacherShared, 'importFailed'));
            return imported;
          }}
          onImported={() => {
            setShowImport(false);
            onReload();
          }}
        />
      )}
    </TeacherShell>
  );
}
