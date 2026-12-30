'use client';

import { QuestionTypeEditor } from './QuestionTypeEditor';
import { ImportQuestionsDialog } from './ImportQuestionsDialog';
import { ExportQuestionsDialog } from './ExportQuestionsDialog';
import { QuestionPreview } from './QuestionPreview';
import {
  OptionImageButton,
  QuestionImageField,
  imageAt,
  useQuestionImages,
  withImage,
  type EditableQuestion,
  type ImageSlot,
} from './QuestionImageField';
import { QuestionImageSurroundings } from '@/components/QuestionImage';
import { QuizCoverField } from './QuizCoverField';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  Plus,
  Trash2,
} from 'lucide-react';
import { Link } from '@classail/web-core/router';
import { LogoMark, PageShell } from '../../shells';
import {
  AddSlidePicker,
  QuestionTypeIcon,
  SlideStrip,
  type StripSlide,
} from './QuizSlides';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Notice,
  SaveIndicator,
  Skel,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import {
  QUIZ_MAX_QUESTIONS,
  QUESTION_EXPLANATION_MAX_LENGTH,
  type QuestionType,
  type QuestionImageOwnerView,
  type QuizDetail,
} from '@classail/contracts';
import {
  networkErrorText,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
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
import { common, tr, useLocale, useT } from '@classail/web-core/i18n';
import { dQuizEditor } from '../../lib/i18n/messages/d-quiz-editor';
import { ModerationNotice } from './ModerationNotice';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';
import { usePageName } from '@/lib/pageTitle';

/** Câu hỏi đang soạn: `key` chỉ dùng phía máy khách vì API tạo lại id câu sau mỗi lần lưu. */
type DraftQuestion = EditableQuestion & {
  key: string;
  /** Bản dựng cũ của contracts có thể chưa sinh lại trường này. */
  explanation?: string | null;
};
type Draft = {
  title: string;
  description: string;
  questions: DraftQuestion[];
};
type SaveState = 'saved' | 'saving' | 'failed' | 'conflict';

/** Giới hạn của API (SaveQuizDto, RB-01). */
const MAX_QUESTIONS = QUIZ_MAX_QUESTIONS;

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
    // Bản nháp giữ cả URL để hiện ảnh; lúc lưu chỉ gửi id và mô tả.
    image: qn.image ?? null,
    optionImages: qn.optionImages ?? null,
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
      <PageShell parent="quiz" title={t('loadingTitle')} sub={t('loadingSub')}>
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
      </PageShell>
    );

  if (q.state === 'error' || !quiz)
    return (
      <PageShell
        parent="quiz"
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
      </PageShell>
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
  usePageName(draft.title);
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Đang xem: một slide, Cài đặt (tên, mô tả), màn thêm slide, hoặc màn đổi dạng của câu đang trống. */
  const [view, setView] = useState<'slide' | 'settings' | 'add' | 'change'>(
    () =>
      quiz.questions.length === 0 && quiz.status !== 'PUBLISHED'
        ? 'add'
        : 'slide',
  );
  const [preview, setPreview] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showExport, setShowExport] = useState(false);
  /** Quiz gốc (khi đang sửa bản sửa) để ghi ngày xuất bản. */
  const [original, setOriginal] = useState<QuizDetail | null>(null);
  /** Bản sửa đang có (khi xem quiz đã xuất bản) để đổi nút Tạo / Mở bản sửa. */
  const [existingRevision, setExistingRevision] = useState(false);
  /** URL ký của ảnh bìa (RB-101); đổi ảnh không tăng version nên tách khỏi bản nháp. */
  const [coverUrl, setCoverUrl] = useState(quiz.coverImageUrl);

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

  const images = useQuestionImages(quiz.id, (key, slot, image) =>
    update((d) => ({
      ...d,
      questions: d.questions.map((x) =>
        x.key === key ? withImage(x, slot, image) : x,
      ),
    })),
  );
  /** URL ảnh hết hạn khi soạn lâu: lấy URL mới, giữ nguyên mọi thứ đang nhập và không tính là một lần sửa. */
  const renewImages = useCallback(async () => {
    const fresh = new Map<string, QuestionImageOwnerView>();
    for (const x of (await quizApi.get(quiz.id)).questions)
      for (const image of [x.image, ...(x.optionImages ?? [])])
        if (image) fresh.set(image.imageId, image);
    const renew = <T extends QuestionImageOwnerView | null | undefined>(
      image: T,
    ): T => {
      const next = image && fresh.get(image.imageId);
      return next ? { ...image, ...next, alt: image.alt } : image;
    };
    setDraft((d) => ({
      ...d,
      questions: d.questions.map((x) => ({
        ...x,
        image: renew(x.image),
        optionImages: x.optionImages?.map(renew) ?? null,
      })),
    }));
  }, [quiz.id]);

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
  const add = (type: QuestionType) => {
    if (n >= MAX_QUESTIONS) {
      toast(t('maxQuestions', { max: MAX_QUESTIONS }), 'danger');
      return;
    }
    update((d) => ({ ...d, questions: [...d.questions, blank(type)] }));
    setCur(n);
    setPreview(false);
    setView('slide');
  };
  /** Đổi dạng chỉ khi câu còn trống (nội dung câu theo dạng khác nhau). */
  const changeType = (type: QuestionType) => {
    setQ(idx, (x) => ({ ...createQuestion(type), key: x.key }));
    setView('slide');
  };
  const remove = () => {
    update((d) => ({
      ...d,
      questions: d.questions.filter((_, k) => k !== idx),
    }));
    setCur(Math.max(0, idx - 1));
    setConfirmDelete(false);
    if (n === 1) setView('add');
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

  const canPublish =
    !readOnly && save === 'saved' && !dirty && !images.uploading && n > 0;
  /** Phần chung của ô ảnh câu hỏi và ô ảnh lựa chọn. */
  const slotProps = (slot: ImageSlot) => ({
    n: idx + 1,
    image: imageAt(qn, slot),
    state: images.stateOf(qn.key, slot),
    serverError: qServerError(
      slot === 'question' ? 'image' : `optionImages[${slot}]`,
    ),
    readOnly,
    onPick: (file: File) => void images.upload(qn.key, slot, file),
    onAlt: (alt: string) =>
      setQ(idx, (x) => {
        const image = imageAt(x, slot);
        return image ? withImage(x, slot, { ...image, alt }) : x;
      }),
    onRemove: () => images.remove(qn.key, slot),
  });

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

  const showPicker = view === 'add' || view === 'change' || (!qn && !readOnly);
  const slides: StripSlide[] = draft.questions.map((x, i) => ({
    key: x.key,
    type: x.type ?? 'SINGLE_CHOICE',
    text: x.text,
    hasIssue: issuesByQ[i].length > 0,
  }));

  return (
    <div
      className="aq page-bg role-teacher"
      style={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      <header
        style={{
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          padding: '10px 20px',
          background: 'var(--surface)',
          boxShadow: '0 1px 0 var(--border)',
          zIndex: 5,
        }}
      >
        <Link
          to={P.enter}
          aria-label={t('slides.home')}
          style={{ display: 'flex' }}
        >
          <LogoMark size={34} />
        </Link>
        <Button variant="secondary" icon={Check} to={P.quizzes}>
          {t('slides.done')}
        </Button>
        <Button
          variant="soft"
          icon={preview ? EyeOff : Eye}
          aria-pressed={preview}
          disabled={!qn || showPicker || view === 'settings'}
          onClick={() => setPreview((v) => !v)}
        >
          {preview ? t('slides.edit') : t('slides.preview')}
        </Button>
        <Button
          variant="secondary"
          icon={FileDown}
          disabled={!draft.questions.length}
          onClick={() => setShowExport(true)}
        >
          {t('slides.exportFile')}
        </Button>
        <button
          type="button"
          onClick={() => setView('settings')}
          style={{
            minWidth: 0,
            flex: '1 1 160px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            background: 'transparent',
            border: 0,
            padding: '0 6px',
            cursor: 'pointer',
            color: 'var(--ink)',
            textAlign: 'left',
          }}
        >
          <span
            className="md"
            style={{
              maxWidth: '100%',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {draft.title.trim() || t('untitled')}
          </span>
          <span className="cap muted">{subText}</span>
        </button>
        {readOnly ? (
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
            {isRevision && (
              <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
                {t('cancelRevision')}
              </Button>
            )}
            <Button to={P.quizPublish(quiz.id)} disabled={!canPublish}>
              {isRevision ? t('checkRepublish') : t('checkPublish')}
            </Button>
          </>
        )}
      </header>

      <main style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <div
          style={{
            maxWidth: 940,
            margin: '0 auto',
            padding: '28px 20px 40px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {readOnly && (
            <Notice tone="info" title={t('readOnlyNotice.title')}>
              {t('readOnlyNotice.text')}
            </Notice>
          )}
          {!isRevision && <ModerationNotice quiz={quiz} />}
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
              <Button
                size="sm"
                variant="secondary"
                onClick={reloadAfterConflict}
              >
                {t('conflict.reload')}
              </Button>
            </Notice>
          )}

          {view === 'settings' ? (
            <Card
              as="section"
              aria-labelledby="quiz-settings"
              style={{
                padding: 28,
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
                maxWidth: 680,
                width: '100%',
                margin: '0 auto',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <h2 id="quiz-settings" className="h2">
                  {t('slides.settingsTitle')}
                </h2>
                <p className="sm muted">{t('slides.settingsHint')}</p>
              </div>
              <TextField
                label={t('titleLabel')}
                value={draft.title}
                readOnly={readOnly}
                maxLength={120}
                error={serverErrors.title}
                placeholder={t('titlePlaceholder')}
                onChange={(e) =>
                  update((d) => ({ ...d, title: e.target.value }))
                }
              />
              <TextArea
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
              <QuizCoverField
                quiz={{
                  ...quiz,
                  title: draft.title,
                  coverImageUrl: coverUrl,
                }}
                onChange={(detail) => setCoverUrl(detail.coverImageUrl)}
              />
              <span className="sm muted">
                {n === 1 ? t('questionOne') : t('questionCount', { n })}
              </span>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  variant="secondary"
                  onClick={() => setView(n === 0 ? 'add' : 'slide')}
                >
                  {n === 0 ? t('slides.addSlide') : t('slides.backToSlides')}
                </Button>
              </div>
            </Card>
          ) : showPicker ? (
            <AddSlidePicker
              mode={view === 'change' ? 'change' : 'add'}
              disabled={view !== 'change' && n >= MAX_QUESTIONS}
              onPick={(type) =>
                view === 'change' ? changeType(type) : add(type)
              }
              onImport={() => setShowImport(true)}
              onCancel={qn ? () => setView('slide') : undefined}
            />
          ) : !qn ? (
            <EmptyState title={t('empty.title')} text={t('empty.text')} />
          ) : (
            <Card
              as="section"
              aria-labelledby="slide-title"
              style={{
                padding: 28,
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <QuestionTypeIcon type={qn.type ?? 'SINGLE_CHOICE'} size={40} />
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                  <h2 id="slide-title" className="h3">
                    {t('questionOf', { n: idx + 1, total: n })}
                  </h2>
                  <span className="sm muted">
                    {QUESTION_LABELS[qn.type ?? 'SINGLE_CHOICE']}
                  </span>
                </div>
                {!readOnly && !preview && isBlankQuestion(qn) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setView('change')}
                  >
                    {t('slides.changeType')}
                  </Button>
                )}
                <span style={{ flex: 1 }} />
                {!readOnly && !preview && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={ChevronLeft}
                      aria-label={t('moveUp')}
                      disabled={idx === 0}
                      onClick={() => move(idx, idx - 1)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={ChevronRight}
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
                      icon={Trash2}
                      style={{ color: 'var(--danger)' }}
                      onClick={() => setConfirmDelete(true)}
                    >
                      {t('deleteQuestion')}
                    </Button>
                  </div>
                )}
              </div>
              <QuestionImageSurroundings value={{ reload: renewImages }}>
                {preview ? (
                  <QuestionPreview
                    key={`${qn.key}-${JSON.stringify(toQuestionInput(qn))}`}
                    question={qn}
                    n={idx + 1}
                  />
                ) : (
                  <>
                    <TextArea
                      label={t('questionText')}
                      value={qn.text}
                      readOnly={readOnly}
                      maxLength={500}
                      placeholder={t('slides.questionPlaceholder')}
                      error={qServerError('text')}
                      onChange={(e) =>
                        setQ(idx, (x) => ({ ...x, text: e.target.value }))
                      }
                    />
                    <QuestionImageField
                      key={`image-${qn.key}`}
                      {...slotProps('question')}
                    />
                    <QuestionTypeEditor
                      value={qn}
                      readOnly={readOnly}
                      optionImage={(i) => (
                        <OptionImageButton
                          key={`${qn.key}-${i}`}
                          letter={'ABCD'[i]}
                          {...slotProps(i)}
                        />
                      )}
                      optionError={(i) =>
                        images.stateOf(qn.key, i).error ||
                        qServerError(`optionImages[${i}]`) ||
                        ''
                      }
                      onChange={(value) =>
                        setQ(idx, (x) => ({ ...value, key: x.key }))
                      }
                    />
                    <TextArea
                      label={t('explanationLabel')}
                      hint={t('explanationHint', {
                        count: qn.explanation?.length ?? 0,
                        max: QUESTION_EXPLANATION_MAX_LENGTH,
                      })}
                      value={qn.explanation ?? ''}
                      readOnly={readOnly}
                      maxLength={QUESTION_EXPLANATION_MAX_LENGTH}
                      error={qServerError('explanation')}
                      onChange={(e) =>
                        setQ(idx, (x) => ({
                          ...x,
                          explanation: e.target.value,
                        }))
                      }
                    />
                    {issuesByQ[idx]?.length > 0 && (
                      <Notice tone="warning" title={t('needsWork')}>
                        {issuesByQ[idx].join(' ')}
                      </Notice>
                    )}
                  </>
                )}
              </QuestionImageSurroundings>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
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
                {idx < n - 1 || readOnly ? (
                  <Button
                    variant="secondary"
                    disabled={idx >= n - 1}
                    onClick={() => setCur(idx + 1)}
                  >
                    {t('nextQuestion')}
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    icon={Plus}
                    disabled={n >= MAX_QUESTIONS}
                    onClick={() => setView('add')}
                  >
                    {t('slides.addSlide')}
                  </Button>
                )}
              </div>
            </Card>
          )}
        </div>
      </main>

      <SlideStrip
        slides={slides}
        current={view === 'slide' && qn ? idx : null}
        settingsActive={view === 'settings'}
        readOnly={readOnly}
        canAdd={n < MAX_QUESTIONS && save !== 'conflict'}
        onSettings={() => setView('settings')}
        onSelect={(i) => {
          setCur(i);
          setView('slide');
        }}
        onMove={move}
        onAdd={() => setView('add')}
      />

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
      {showExport && (
        <ExportQuestionsDialog
          quiz={draft}
          onClose={() => setShowExport(false)}
        />
      )}
      {showImport && (
        <ImportQuestionsDialog
          quizId={quiz.id}
          currentCount={
            // Như API (importIntoQuiz): quiz chỉ có một câu trống mặc định thì câu đó bị thay, không tính.
            n === 1 &&
            (draft.questions[0].type ?? 'SINGLE_CHOICE') === 'SINGLE_CHOICE' &&
            isBlankQuestion(draft.questions[0])
              ? 0
              : n
          }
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
    </div>
  );
}
