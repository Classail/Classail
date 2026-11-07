'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
import { useStore } from '../../mock/store';
import { useDemo, useMockQuery } from '../../mock/demo';
import type { Question, Quiz } from '../../mock/types';
import { dmy, hhmm } from './format';
import { isBlankQuestion, questionIssues } from './validate';

const blank = (): Question => ({
  id: `q_${Math.random().toString(36).slice(2, 8)}`,
  text: '',
  options: ['', '', '', ''],
  correct: null,
});

/** T-02 Soạn quiz (editor). */
export default function QuizEditorPage() {
  const { quizId = '' } = useParams();
  const quiz = useStore((s) => s.quizzes.find((x) => x.id === quizId));
  const q = useMockQuery(quiz);

  if (!quiz) return <Navigate to={P.forbidden} replace />;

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

  if (q.state === 'error')
    return (
      <TeacherShell
        active="Quiz"
        title={quiz.title}
        actions={
          <Button variant="secondary" to={P.quizzes}>
            Về thư viện quiz
          </Button>
        }
      >
        <ErrorState
          title="Không mở được quiz"
          text="Máy chủ không phản hồi. Quiz của bạn không bị mất; kiểm tra mạng rồi bấm Thử lại."
          onRetry={q.retry}
        />
      </TeacherShell>
    );

  return <EditorBody key={quiz.id} quiz={quiz} />;
}

function EditorBody({ quiz }: { quiz: Quiz }) {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const saveQuiz = useStore((s) => s.saveQuiz);
  const createRevision = useStore((s) => s.createRevision);
  const deleteQuiz = useStore((s) => s.deleteQuiz);
  const original = useStore((s) =>
    quiz.revisionOf
      ? s.quizzes.find((x) => x.id === quiz.revisionOf)
      : undefined,
  );
  const existingRevision = useStore((s) =>
    s.quizzes.find((x) => x.revisionOf === quiz.id),
  );
  const offline = useDemo((s) => s.offline);

  const readOnly = quiz.status === 'published';
  const [draft, setDraft] = useState<Quiz>(quiz);
  const [cur, setCur] = useState(() => {
    const n = Number(sp.get('q'));
    return n >= 1 && n <= quiz.questions.length ? n - 1 : 0;
  });
  const [dirty, setDirty] = useState(false);
  const [save, setSave] = useState<'saved' | 'saving' | 'failed'>('saved');
  const [savedAt, setSavedAt] = useState(quiz.updatedAt);
  const [tick, setTick] = useState(0);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // Lưu nháp tự động sau mỗi thay đổi (debounce). Mất kết nối thì báo "Chưa lưu được".
  useEffect(() => {
    if (!dirty || readOnly) return;
    setSave('saving');
    const t = setTimeout(() => {
      if (useDemo.getState().offline) {
        setSave('failed');
        return;
      }
      saveQuiz(draftRef.current);
      setSavedAt(Date.now());
      setSave('saved');
      setDirty(false);
    }, 700);
    return () => clearTimeout(t);
  }, [draft, dirty, offline, tick, readOnly, saveQuiz]);

  // Rời trang khi còn thay đổi chưa lưu: lưu ngay nếu có mạng.
  useEffect(
    () => () => {
      if (dirtyRef.current && !useDemo.getState().offline)
        saveQuiz(draftRef.current);
    },
    [saveQuiz],
  );

  const update = (fn: (d: Quiz) => Quiz) => {
    if (readOnly) return;
    setDraft((d) => fn(d));
    setDirty(true);
  };
  const setQ = (i: number, fn: (qn: Question) => Question) =>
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
    update((d) => {
      const arr = [...d.questions];
      arr.splice(idx + 1, 0, {
        ...qn,
        id: blank().id,
        options: [...qn.options] as Question['options'],
      });
      return { ...d, questions: arr };
    });
    setCur(idx + 1);
  };

  const issuesByQ = useMemo(
    () =>
      draft.questions.map((x) => (isBlankQuestion(x) ? [] : questionIssues(x))),
    [draft.questions],
  );

  const isRevision = !!quiz.revisionOf;
  const subText = readOnly
    ? 'Đã xuất bản · chỉ xem'
    : isRevision
      ? `Bản sửa của bản đã xuất bản ${original ? dmy(original.updatedAt) : ''} · lưu tự động`
      : save === 'failed'
        ? 'Nháp · chưa lưu được'
        : quiz.questions.length === 0 && n === 0
          ? 'Nháp'
          : 'Nháp · lưu tự động';

  const canPublish = !readOnly && save === 'saved' && !dirty && n > 0;

  const createRev = () => {
    const id = createRevision(quiz.id);
    toast(existingRevision ? 'Đã mở bản sửa' : 'Đã tạo bản sửa', 'info');
    nav(P.quizEdit(id));
  };
  const cancelRevision = () => {
    dirtyRef.current = false;
    deleteQuiz(quiz.id);
    toast('Đã huỷ bản sửa', 'info');
    nav(P.quizzes);
  };

  return (
    <TeacherShell
      active="Quiz"
      title={draft.title.trim() || 'Quiz chưa đặt tên'}
      sub={subText}
      actions={
        readOnly ? (
          <Button onClick={createRev}>
            {existingRevision ? 'Mở bản sửa' : 'Tạo bản sửa'}
          </Button>
        ) : (
          <>
            {save === 'failed' ? (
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
      {save === 'failed' && (
        <Notice
          tone="warning"
          title={`Mất kết nối. Chưa lưu được câu ${idx + 1}.`}
        >
          Nội dung bạn gõ vẫn còn trên máy này. Kiểm tra mạng rồi bấm Thử lại;
          không xuất bản được khi còn thay đổi chưa lưu.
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
                  key={x.id}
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
              placeholder="Ví dụ: Cây AVL"
              onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
            />
            <TextField
              label="Mô tả (tuỳ chọn)"
              value={draft.description}
              readOnly={readOnly}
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
                        aria-label={`Lựa chọn ${'ABCD'[i]}`}
                        style={{ flex: '1 1 200px', width: 'auto' }}
                        onChange={(e) =>
                          setQ(idx, (x) => {
                            const opts = [...x.options] as Question['options'];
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
                          border: `2.5px solid ${qn.correct === i ? 'var(--ink)' : 'var(--border)'}`,
                          background:
                            qn.correct === i
                              ? 'var(--success-bg)'
                              : 'transparent',
                        }}
                      >
                        <input
                          type="radio"
                          name={`correct-${qn.id}`}
                          checked={qn.correct === i}
                          disabled={readOnly}
                          onChange={() =>
                            setQ(idx, (x) => ({ ...x, correct: i }))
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
                {qn.correct === null && !isBlankQuestion(qn) ? (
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
              <Button variant="danger" onClick={cancelRevision}>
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
