'use client';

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
  Key,
  Notice,
  SaveIndicator,
  Skel,
  TextArea,
  TextField,
  LETTERS,
  toast,
} from '../../ui';
import { P } from '../../routes';
import type { QuestionInput, QuizDetail } from '@aquora/contracts';
import {
  NETWORK_ERROR,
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
  toQuestionInput,
} from './quizApi';
import { isBlankQuestion, issuesByQuestion, questionIssues } from './validate';

/** Câu hỏi đang soạn: `key` chỉ dùng phía máy khách vì API tạo lại id câu sau mỗi lần lưu. */
type DraftQuestion = QuestionInput & { key: string };
type Draft = {
  title: string;
  description: string;
  questions: DraftQuestion[];
};
type SaveState = 'saved' | 'saving' | 'failed' | 'conflict';

/** Giới hạn của API (SaveQuizDto). */
const MAX_QUESTIONS = 100;

const newKey = () => `k_${Math.random().toString(36).slice(2, 10)}`;
const blank = (): DraftQuestion => ({
  key: newKey(),
  text: '',
  options: ['', '', '', ''],
  correctIndex: null,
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

  if (isQuizForbidden(q.error)) return <Navigate to={QUIZ_FORBIDDEN} replace />;

  if (q.state === 'loading')
    return (
      <TeacherShell active="Quiz" title="Đang mở quiz…" sub="Đang tải">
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
        active="Quiz"
        title="Soạn quiz"
        actions={
          <Button variant="secondary" to={P.quizzes}>
            Về thư viện quiz
          </Button>
        }
      >
        <ErrorState
          title="Không mở được quiz"
          text={
            q.error && q.error.status !== 0
              ? `${q.error.message} Quiz của bạn không bị mất.`
              : 'Máy chủ không phản hồi. Quiz của bạn không bị mất; kiểm tra mạng rồi bấm Thử lại.'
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
    if (!dirty || readOnly || conflictRef.current) return;
    setSave('saving');
    const t = setTimeout(() => {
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
          setSaveError(errorMessage(e, 'Chưa lưu được bản nháp.'));
          setSave('failed');
          if (isApiError(e) && e.status !== 0)
            toast(errorMessage(e, 'Chưa lưu được bản nháp.'), 'danger');
        }
      });
    }, 700);
    return () => clearTimeout(t);
  }, [draft, dirty, tick, readOnly, enqueue, persist]);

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
      toast(`Một quiz tối đa ${MAX_QUESTIONS} câu.`, 'danger');
      return;
    }
    update((d) => ({ ...d, questions: [...d.questions, blank()] }));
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
      toast(`Một quiz tối đa ${MAX_QUESTIONS} câu.`, 'danger');
      return;
    }
    update((d) => {
      const arr = [...d.questions];
      arr.splice(idx + 1, 0, {
        ...qn,
        key: newKey(),
        options: [...qn.options] as QuestionInput['options'],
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
    [draft.questions, serverByQ],
  );
  const qServerError = (field: string) =>
    serverErrors[`questions[${idx}].${field}`];
  const optionError = (i: number) =>
    serverErrors[`questions[${idx}].options[${i}]`];

  const originalDate = original?.publishedAt ?? original?.updatedAt;
  const subText = readOnly
    ? 'Đã xuất bản · chỉ xem'
    : isRevision
      ? `Bản sửa của bản đã xuất bản ${originalDate ? dmy(Date.parse(originalDate)) : ''} · lưu tự động`
      : save === 'failed' || save === 'conflict'
        ? 'Nháp · chưa lưu được'
        : quiz.questions.length === 0 && n === 0
          ? 'Nháp'
          : 'Nháp · lưu tự động';

  const canPublish = !readOnly && save === 'saved' && !dirty && n > 0;

  const createRev = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const rev = await quizApi.createRevision(quiz.id);
      toast(existingRevision ? 'Đã mở bản sửa' : 'Đã tạo bản sửa', 'info');
      nav(P.quizEdit(rev.id));
    } catch (e) {
      toast(errorMessage(e, 'Chưa tạo được bản sửa. Hãy thử lại.'), 'danger');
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
      toast('Đã huỷ bản sửa', 'info');
      nav(P.quizzes);
    } catch (e) {
      stopped.current = false;
      toast(errorMessage(e, 'Chưa huỷ được bản sửa. Hãy thử lại.'), 'danger');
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
      active="Quiz"
      title={draft.title.trim() || 'Quiz chưa đặt tên'}
      sub={subText}
      actions={
        readOnly ? (
          <Button onClick={createRev} disabled={busy}>
            {existingRevision ? 'Mở bản sửa' : 'Tạo bản sửa'}
          </Button>
        ) : (
          <>
            {save === 'conflict' ? null : save === 'failed' ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setTick((t) => t + 1)}
              >
                Thử lại
              </Button>
            ) : (
              <SaveIndicator
                state={save === 'saving' ? 'saving' : 'saved'}
                time={hhmm(savedAt)}
              />
            )}
            {isRevision && (
              <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
                Huỷ bản sửa
              </Button>
            )}
            <Button to={P.quizPublish(quiz.id)} disabled={!canPublish}>
              {isRevision ? 'Kiểm tra & xuất bản lại' : 'Kiểm tra & xuất bản'}
            </Button>
          </>
        )
      }
    >
      {readOnly && (
        <Notice tone="info" title="Quiz đã xuất bản, đang ở chế độ chỉ xem">
          Muốn sửa, tạo bản sửa: hoạt động đang mở và báo cáo cũ giữ nguyên nội
          dung hiện tại (snapshot).
        </Notice>
      )}
      {isRevision && (
        <Notice tone="info" title="Bạn đang sửa bản nháp của quiz đã xuất bản">
          Hoạt động đang mở và báo cáo cũ giữ nguyên nội dung hiện tại. Xuất bản
          lại để dùng bản sửa cho hoạt động mới.
        </Notice>
      )}
      {save === 'failed' &&
        (saveError === NETWORK_ERROR ? (
          <Notice
            tone="warning"
            title={`Mất kết nối. Chưa lưu được câu ${idx + 1}.`}
          >
            Nội dung bạn gõ vẫn còn trên máy này. Kiểm tra mạng rồi bấm Thử lại;
            không xuất bản được khi còn thay đổi chưa lưu.
          </Notice>
        ) : (
          <Notice tone="warning" title={saveError}>
            {Object.keys(serverErrors).length > 0
              ? 'Sửa các ô được đánh dấu rồi lưu lại; '
              : 'Bấm Thử lại sau ít phút; '}
            nội dung bạn gõ vẫn còn trên máy này. Không xuất bản được khi còn
            thay đổi chưa lưu.
          </Notice>
        ))}
      {save === 'conflict' && (
        <Notice tone="warning" title={saveError}>
          Quiz vừa được lưu hoặc xuất bản ở nơi khác (tab hay thiết bị khác).
          Tải lại để xem bản mới nhất; thay đổi chưa lưu ở đây sẽ mất.{' '}
          <Button size="sm" variant="secondary" onClick={reloadAfterConflict}>
            Tải lại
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
              <span className="label">0 câu</span>
              <p className="sm muted">
                Thêm câu đầu tiên. Mỗi câu có 4 lựa chọn và đúng một đáp án.
              </p>
            </>
          ) : (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="label">{n} câu</span>
              {!readOnly && <span className="cap muted">Kéo để sắp xếp</span>}
            </div>
          )}
          {n > 0 && (
            <ul
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
              aria-label="Danh sách câu hỏi"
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
                    border: `2.5px solid ${dragOver === i && dragFrom !== null ? 'var(--primary)' : i === idx ? 'var(--ink)' : 'transparent'}`,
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
                      Câu {i + 1} · {x.text.trim() || 'Chưa có nội dung'}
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
            <Button
              variant={n === 0 ? 'primary' : 'secondary'}
              full
              icon={Plus}
              disabled={n >= MAX_QUESTIONS}
              onClick={add}
            >
              Thêm câu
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
              label="Tên quiz"
              value={draft.title}
              readOnly={readOnly}
              maxLength={120}
              error={serverErrors.title}
              placeholder="Ví dụ: Cây AVL"
              onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
            />
            <TextField
              label="Mô tả (tuỳ chọn)"
              value={draft.description}
              readOnly={readOnly}
              maxLength={500}
              error={serverErrors.description}
              placeholder="Lớp, tuần, chủ đề"
              onChange={(e) =>
                update((d) => ({ ...d, description: e.target.value }))
              }
            />
          </div>

          {!qn ? (
            <EmptyState
              title="Chưa có câu hỏi nào"
              text="Bấm Thêm câu để bắt đầu. Quiz lưu nháp tự động sau mỗi thay đổi."
            />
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
                  Câu {idx + 1} / {n}
                </h2>
                {!readOnly && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={ChevronUp}
                      aria-label="Chuyển câu lên"
                      disabled={idx === 0}
                      onClick={() => move(idx, idx - 1)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon={ChevronDown}
                      aria-label="Chuyển câu xuống"
                      disabled={idx === n - 1}
                      onClick={() => move(idx, idx + 1)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Copy}
                      onClick={duplicate}
                    >
                      Nhân bản
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => setConfirmDelete(true)}
                    >
                      Xoá câu
                    </Button>
                  </div>
                )}
              </div>
              <TextArea
                label="Nội dung câu hỏi"
                value={qn.text}
                readOnly={readOnly}
                maxLength={500}
                error={qServerError('text')}
                onChange={(e) =>
                  setQ(idx, (x) => ({ ...x, text: e.target.value }))
                }
              />
              <div className="field">
                <span className="label" id="opts-label">
                  4 lựa chọn
                </span>
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                  role="radiogroup"
                  aria-labelledby="opts-label"
                >
                  {qn.options.map((o, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        gap: 12,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <Key letter={LETTERS[i]} />
                      <input
                        className="input"
                        type="text"
                        value={o}
                        readOnly={readOnly}
                        maxLength={200}
                        aria-invalid={optionError(i) ? true : undefined}
                        title={optionError(i)}
                        aria-label={`Lựa chọn ${'ABCD'[i]}`}
                        style={{ flex: '1 1 200px', width: 'auto' }}
                        onChange={(e) =>
                          setQ(idx, (x) => {
                            const opts = [
                              ...x.options,
                            ] as QuestionInput['options'];
                            opts[i] = e.target.value;
                            return { ...x, options: opts };
                          })
                        }
                      />
                      <label
                        className="sm md"
                        style={{
                          display: 'inline-flex',
                          gap: 8,
                          alignItems: 'center',
                          cursor: readOnly ? 'default' : 'pointer',
                          padding: '6px 12px',
                          borderRadius: 999,
                          border: `2.5px solid ${qn.correctIndex === i ? 'var(--ink)' : 'var(--border)'}`,
                          background:
                            qn.correctIndex === i
                              ? 'var(--success-bg)'
                              : 'transparent',
                        }}
                      >
                        <input
                          type="radio"
                          name={`correct-${qn.key}`}
                          checked={qn.correctIndex === i}
                          disabled={readOnly}
                          onChange={() =>
                            setQ(idx, (x) => ({ ...x, correctIndex: i }))
                          }
                          style={{
                            width: 20,
                            height: 20,
                            accentColor: 'var(--primary)',
                          }}
                        />
                        Đáp án đúng
                      </label>
                    </div>
                  ))}
                </div>
                {optionError(0) ||
                optionError(1) ||
                optionError(2) ||
                optionError(3) ||
                qServerError('options') ||
                qServerError('correctIndex') ? (
                  <div className="hint hint-error" role="alert">
                    <Ic i={TriangleAlert} size={16} />
                    <span>
                      {[0, 1, 2, 3].map(optionError).find(Boolean) ??
                        qServerError('options') ??
                        qServerError('correctIndex')}
                    </span>
                  </div>
                ) : qn.correctIndex === null && !isBlankQuestion(qn) ? (
                  <div className="hint hint-error" role="alert">
                    <Ic i={TriangleAlert} size={16} />
                    <span>
                      Chọn đúng một đáp án cho câu này trước khi xuất bản.
                    </span>
                  </div>
                ) : (
                  <div className="hint">
                    <span>
                      Đúng một đáp án mỗi câu. Người học thấy A–D theo thứ tự
                      này.
                    </span>
                  </div>
                )}
              </div>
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
                  Câu trước
                </Button>
                <Button
                  variant="secondary"
                  disabled={idx >= n - 1}
                  onClick={() => setCur(idx + 1)}
                >
                  Câu tiếp
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>

      {confirmDelete && (
        <Dialog
          title={`Xoá câu ${idx + 1}?`}
          onClose={() => setConfirmDelete(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                Huỷ
              </Button>
              <Button variant="danger" onClick={remove}>
                Xoá câu
              </Button>
            </>
          }
        >
          Câu hỏi này sẽ bị gỡ khỏi bản nháp. Các hoạt động đã mở vẫn giữ nội
          dung cũ.
        </Dialog>
      )}
      {confirmCancel && (
        <Dialog
          title="Huỷ bản sửa?"
          onClose={() => setConfirmCancel(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
                Giữ bản sửa
              </Button>
              <Button variant="danger" onClick={cancelRevision} disabled={busy}>
                Huỷ bản sửa
              </Button>
            </>
          }
        >
          Mọi thay đổi trong bản sửa sẽ mất. Quiz đã xuất bản và các hoạt động
          đã mở không đổi.
        </Dialog>
      )}
    </TeacherShell>
  );
}
