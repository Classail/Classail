'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type {
  AnswerValue,
  AnyQuestionForPlayer,
  AttemptView,
  AttemptViolationType,
  RecordViolationResponse,
  SaveAnswerResponse,
} from '@classail/contracts';
import { ATTEMPT_DEADLINE_REMINDERS_SECONDS } from '@classail/contracts';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import { ChevronLeft, ChevronRight, Clock, RefreshCw } from 'lucide-react';
import {
  Button,
  Choice,
  Dialog,
  ErrorState,
  LETTERS,
  OfflineBanner,
  SaveIndicator,
  Skel,
  toast,
  type ChoiceState,
  TextArea,
  TextField,
  IllClosed,
} from '@classail/ui';
import { LearnerShell } from '../../shells';
import { useIsMobile } from '../../lib/useIsMobile';
import { useApiQuery } from '@classail/web-core/query';
import {
  api,
  errorMessage,
  isApiError,
  isTransientError,
} from '@classail/web-core/api';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { common, useT } from '@classail/web-core/i18n';
import { dueClock, dueWhen } from '../../lib/dueDate';
import { cAttempt } from '../../lib/i18n/messages/c-attempt';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { findMyAssignment, hm } from './data';
import { PictureChoices } from './PictureChoices';
import {
  QuestionImageSurroundings,
  QuestionPicture,
} from '@/components/QuestionImage';
import { eQuestionImage } from '../../lib/i18n/messages/e-question-image';
import { usePageName } from '@/lib/pageTitle';

type Save = 'saved' | 'saving' | 'failed';
/** Kết quả đẩy hàng đợi lưu: xong, lỗi tạm thời (giữ hàng đợi để Thử lại), hoặc dừng (xung đột, bài đóng…). */
type Drain = 'ok' | 'failed' | 'stopped';

/** Chu kỳ kiểm tra bản mới trên máy chủ khi tab đang mở (S-08: tab hay thiết bị khác vừa ghi). */
const POLL_MS = 20_000;

/** Lượt dừng ở hạn nộp chỉ đếm ngược khi còn dưới 60 phút (RB-154). */
const DUE_COUNTDOWN_SECONDS = 60 * 60;

const formatRemaining = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
};

type StoredAnswer = AnswerValue | number | null;

const countAnswered = (answers: (StoredAnswer | undefined)[]) =>
  answers.filter((v) => v !== null && v !== undefined).length;

const answerEqual = (
  a: StoredAnswer | undefined,
  b: StoredAnswer | undefined,
) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Thanh điều hướng câu: đã trả lời, đang xem, chưa trả lời; có nhãn chữ cho trình đọc. */
function QuestionNav({
  n,
  current,
  answers,
  onGo,
  disabled,
}: {
  n: number;
  current: number;
  answers: (StoredAnswer | undefined)[];
  onGo: (i: number) => void;
  disabled?: boolean;
}) {
  const t = useT(cAttempt);
  return (
    <nav
      aria-label={t('nav.label')}
      style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
    >
      {Array.from({ length: n }).map((_, i) => {
        const done = answers[i] !== null && answers[i] !== undefined;
        const cur = i === current;
        return (
          <button
            key={i}
            type="button"
            className="num"
            disabled={disabled}
            aria-current={cur ? 'step' : undefined}
            aria-label={`${t('nav.item', { n: i + 1, state: done ? t('nav.answered') : t('nav.unanswered') })}${cur ? t('nav.viewing') : ''}`}
            onClick={() => onGo(i)}
            style={{
              // Vùng chạm 44px theo quy tắc a11y của DESIGN.md.
              width: 44,
              height: 44,
              border: 0,
              borderRadius: 999,
              fontFamily: 'inherit',
              fontSize: 14,
              fontWeight: 600,
              cursor: disabled ? 'not-allowed' : 'pointer',
              background: cur
                ? 'var(--ink)'
                : done
                  ? 'var(--role-bg)'
                  : 'var(--surface)',
              color: cur
                ? 'var(--surface)'
                : done
                  ? 'var(--role-ink)'
                  : 'var(--ink)',
              boxShadow:
                cur || done ? undefined : 'inset 0 0 0 1px var(--border)',
            }}
          >
            {i + 1}
          </button>
        );
      })}
    </nav>
  );
}

function AnswerEditor({
  question,
  answer,
  locked,
  onChange,
  stateOf,
}: {
  question: AnyQuestionForPlayer;
  answer: StoredAnswer;
  locked: boolean;
  onChange: (answer: StoredAnswer) => void;
  stateOf: (index: number) => ChoiceState;
}) {
  const t = useT(cAttempt);
  const hintId = useId();
  /** Câu báo vị trí mới sau khi đổi chỗ (câu sắp xếp), cho trình đọc màn hình. */
  const [orderNote, setOrderNote] = useState('');
  const orderList = useRef<HTMLOListElement>(null);
  const [moved, setMoved] = useState<{ item: number; dir: 'up' | 'down' }>();
  useEffect(() => {
    // Sau khi đổi chỗ, giữ focus trên mục vừa di chuyển; tới đầu hoặc cuối thì sang nút ngược chiều.
    if (!moved) return;
    const find = (dir: 'up' | 'down') =>
      orderList.current?.querySelector<HTMLButtonElement>(
        `[data-move="${moved.item}-${dir}"]`,
      );
    const same = find(moved.dir);
    (same && !same.disabled
      ? same
      : find(moved.dir === 'up' ? 'down' : 'up')
    )?.focus();
  }, [answer, moved]);
  if ('options' in question) {
    const choices =
      answer && typeof answer === 'object' && 'choices' in answer
        ? answer.choices
        : [];
    const multi = question.type === 'MULTIPLE_CHOICE';
    const pick = (index: number) => {
      if (locked) return;
      if (multi) {
        const next = choices.includes(index)
          ? choices.filter((choice) => choice !== index)
          : [...choices, index].sort((a, b) => a - b);
        onChange({ choices: next });
      } else onChange(index);
    };
    const pictures = question.optionImages?.some(Boolean);
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
        role="group"
        aria-label={t('editor.choices')}
        aria-describedby={multi ? hintId : undefined}
      >
        {multi && (
          <p id={hintId} className="sm muted">
            {t('editor.multiHint')}
          </p>
        )}
        {pictures ? (
          <PictureChoices
            options={question.options}
            images={question.optionImages ?? []}
            questionNumber={question.index + 1}
            stateOf={stateOf}
            onPick={pick}
          />
        ) : (
          question.options.map((option, index) => (
            <Choice
              key={index}
              // Khảo sát có tới 6 lựa chọn, bảng màu chỉ có A–D: lựa chọn thứ năm, thứ sáu dùng lại màu A, B và mang
              // chữ E, F. Thiếu `letter` thì ô chữ cái ném lỗi, cả màn làm bài sập.
              letter={LETTERS[index % LETTERS.length]}
              label={
                index < LETTERS.length
                  ? undefined
                  : String.fromCharCode(65 + index)
              }
              state={stateOf(index)}
              onClick={() => pick(index)}
            >
              {option}
            </Choice>
          ))
        )}
      </div>
    );
  }

  if (question.type === 'TRUE_FALSE') {
    return (
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
        role="group"
        aria-label={t('editor.choices')}
      >
        {(['editor.true', 'editor.false'] as const).map((label, index) => (
          <Choice
            key={label}
            letter={LETTERS[index]}
            state={stateOf(index)}
            onClick={() => !locked && onChange(index)}
          >
            {t(label)}
          </Choice>
        ))}
      </div>
    );
  }

  if (question.type === 'FILL_IN') {
    return (
      <TextField
        label={t('editor.answer')}
        type={question.numeric ? 'number' : 'text'}
        value={
          answer && typeof answer === 'object' && 'text' in answer
            ? answer.text
            : ''
        }
        disabled={locked}
        onChange={(event) => onChange({ text: event.target.value })}
      />
    );
  }

  if (question.type === 'OPEN_ENDED') {
    return (
      <TextArea
        label={t('editor.answer')}
        maxLength={question.maxLength}
        rows={6}
        value={
          answer && typeof answer === 'object' && 'text' in answer
            ? answer.text
            : ''
        }
        disabled={locked}
        onChange={(event) => onChange({ text: event.target.value })}
      />
    );
  }

  if (question.type === 'MATCHING') {
    const matches =
      answer && typeof answer === 'object' && 'matches' in answer
        ? answer.matches
        : Array<number | null>(question.left.length).fill(null);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {question.left.map((left, index) => (
          <label key={left} className="field">
            <span id={`${hintId}-left-${index}`} className="label">
              {left}
            </span>
            {/* Tên của ô chọn chỉ là vế trái, không lẫn chữ của lựa chọn đang chọn. */}
            <select
              className="input"
              aria-labelledby={`${hintId}-left-${index}`}
              disabled={locked}
              value={matches[index] ?? ''}
              onChange={(event) => {
                const next = [...matches];
                next[index] =
                  event.target.value === '' ? null : Number(event.target.value);
                onChange({ matches: next });
              }}
            >
              <option value="">{t('editor.notMatched')}</option>
              {question.right.map((right, rightIndex) => (
                <option key={rightIndex} value={rightIndex}>
                  {right}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    );
  }

  const order =
    answer && typeof answer === 'object' && 'order' in answer
      ? answer.order
      : question.items.map((_, index) => index);
  const move = (slot: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? slot - 1 : slot + 1;
    const next = [...order];
    [next[target], next[slot]] = [next[slot], next[target]];
    onChange({ order: next });
    setMoved({ item: order[slot], dir });
    setOrderNote(
      t('editor.movedTo', {
        item: question.items[order[slot]],
        position: target + 1,
        total: order.length,
      }),
    );
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p id={hintId} className="sm muted">
        {t('editor.orderHint')}
      </p>
      <p role="status" className="sr-only">
        {orderNote}
      </p>
      <ol
        ref={orderList}
        aria-describedby={hintId}
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {order.map((itemIndex, slot) => (
          <li
            key={itemIndex}
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
          >
            <span className="num muted">{slot + 1}</span>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
              {question.items[itemIndex]}
            </span>
            <Button
              variant="ghost"
              data-move={`${itemIndex}-up`}
              aria-label={t('editor.moveUp', {
                item: question.items[itemIndex],
              })}
              disabled={locked || slot === 0}
              onClick={() => move(slot, 'up')}
            >
              {t('editor.up')}
            </Button>
            <Button
              variant="ghost"
              data-move={`${itemIndex}-down`}
              aria-label={t('editor.moveDown', {
                item: question.items[itemIndex],
              })}
              disabled={locked || slot === order.length - 1}
              onClick={() => move(slot, 'down')}
            >
              {t('editor.down')}
            </Button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * S-04 Làm bài, S-05 Xác nhận nộp, S-08 Xung đột nhiều thiết bị. Không hiện đúng/sai (RB-16).
 * Mỗi lần chọn lưu ngay bằng PUT /attempts/{id}/answers/{i} kèm version; các lần chọn được xếp hàng và gửi lần
 * lượt để version luôn khớp. Version cũ (409 VERSION_CONFLICT) nghĩa là tab hay thiết bị khác vừa ghi: hiện hộp
 * Tải lại, không ghi đè im lặng (RB-13). Bài bị đóng giữa chừng (ASSIGNMENT_CLOSED) thì khoá và chốt (RB-15, RB-20).
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function Attempt() {
  const { aid = '' } = useParams();
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : undefined;
  const nav = useNavigate();
  const me = useMe();
  const t = useT(cAttempt);
  const tl = useT(cLearner);
  const ti = useT(eQuestionImage);
  const tc = useT(common);
  // Chân trang một hàng chỉ dưới 768px; máy tính bảng giữ hai hàng như máy tính.
  const mobile = useIsMobile(768);
  /** Bài có giới hạn thời gian: luôn đếm ngược (RB-109), kể cả khi hạn nộp là mốc tới trước. */
  const [timed, setTimed] = useState(false);
  // Đường dẫn chỉ có id bài: lấy id lượt từ GET /me/assignments rồi đọc lượt (GET /attempts/{id}).
  const q = useApiQuery(
    ['attempt', aid, me?.id],
    async () => {
      const row = await findMyAssignment(aid);
      if (!row?.attemptId) return null;
      setTimed(!!row.timeLimitMinutes);
      return api<AttemptView>(`/attempts/${row.attemptId}`);
    },
    { enabled: !!me && !!aid },
  );
  const att = q.data ?? undefined;
  usePageName(att?.title);
  const setAtt = q.setData;

  /** null: chưa chuyển câu, dùng câu đang xem đã lưu trên máy chủ (RB-13). */
  const [index, setIndex] = useState<number | null>(null);
  const [save, setSave] = useState<Save>('saved');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  /** Lựa chọn chưa lưu xong, theo chỉ số câu. */
  const [pending, setPending] = useState<Record<number, StoredAnswer>>({});
  const [confirm, setConfirm] = useState(false);
  const [submitErr, setSubmitErr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [conflict, setConflict] = useState<{
    qs: number[];
    at: number;
    fresh: AttemptView;
  } | null>(null);
  const [blurred, setBlurred] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const attemptId = useRef<string | null>(null);
  const version = useRef(0);
  const known = useRef<StoredAnswer[]>([]);
  const queue = useRef(new Map<number, StoredAnswer>());
  const running = useRef<Promise<Drain> | null>(null);
  const conflictOpen = useRef(false);
  /** Đã hỏi máy chủ lúc đồng hồ về 0. */
  const expiredCheck = useRef(false);

  // Lần đầu có lượt: nhớ version và đáp án máy chủ đang giữ.
  useEffect(() => {
    if (!att || attemptId.current === att.id) return;
    attemptId.current = att.id;
    version.current = att.version;
    known.current = [...att.answers];
  }, [att]);
  useEffect(() => {
    conflictOpen.current = !!conflict;
  }, [conflict]);

  const syncPending = () => setPending(Object.fromEntries(queue.current));

  /** Nhận bản mới nhất của máy chủ làm bản đang hiện. */
  const apply = (fresh: AttemptView) => {
    version.current = fresh.version;
    known.current = [...fresh.answers];
    setAtt(fresh);
  };

  const fetchFresh = () => api<AttemptView>(`/attempts/${attemptId.current}`);

  /** So bản trên máy chủ với bản tab này biết: bài đóng hay đã nộp thì nhận luôn; version khác thì báo xung đột. */
  const onFresh = (fresh: AttemptView) => {
    if (fresh.status !== 'IN_PROGRESS' || fresh.assignmentStatus === 'CLOSED') {
      queue.current.clear();
      syncPending();
      setSave('saved');
      apply(fresh);
      return;
    }
    // Người giao đổi hạn nộp giữa chừng (RB-153): đồng hồ theo mốc mới, đáp án và version giữ nguyên.
    if (fresh.deadlineAt !== att?.deadlineAt || fresh.dueAt !== att?.dueAt) {
      expiredCheck.current = false;
      setAtt((d) =>
        d
          ? {
              ...d,
              dueAt: fresh.dueAt,
              deadlineAt: fresh.deadlineAt,
              serverTime: fresh.serverTime,
            }
          : (d ?? null),
      );
    }
    if (fresh.version === version.current) return;
    const qs = fresh.answers
      .map((v, i) => (!answerEqual(v, known.current[i]) ? i : -1))
      .filter((i) => i >= 0);
    setConflict({ qs, at: Date.now(), fresh });
  };

  const onSaveError = async (e: unknown): Promise<Drain> => {
    if (isTransientError(e)) {
      // Mất mạng hoặc máy chủ tạm lỗi (502, 503, 504): giữ hàng đợi, hiện băng cảnh báo và nút Thử lại (SCRUM-289).
      setSave('failed');
      return 'failed';
    }
    queue.current.clear();
    syncPending();
    setSave('saved');
    if (isApiError(e, 'ATTEMPT_SUBMITTED')) {
      nav(P.attemptResult(aid, tournamentId), { replace: true });
      return 'stopped';
    }
    if (
      isApiError(
        e,
        'VERSION_CONFLICT',
        'ASSIGNMENT_CLOSED',
        'ATTEMPT_TIME_UP',
        'ATTEMPT_LOCKED_VIOLATIONS',
      )
    ) {
      try {
        const fresh = await fetchFresh();
        if (
          isApiError(e, 'VERSION_CONFLICT') &&
          fresh.version === version.current
        )
          apply(fresh);
        else onFresh(fresh);
      } catch {
        if (isApiError(e, 'ASSIGNMENT_CLOSED'))
          setAtt((d) =>
            d
              ? { ...d, assignmentStatus: 'CLOSED', status: 'AUTO_CLOSED' }
              : (d ?? null),
          );
        else setSave('failed');
      }
      return 'stopped';
    }
    toast(errorMessage(e, t('attempt.saveFailed')), 'danger');
    return 'stopped';
  };

  /** Gửi lần lượt các lựa chọn trong hàng đợi, mỗi lần một yêu cầu với version mới nhất. */
  const drain = async (): Promise<Drain> => {
    while (queue.current.size > 0) {
      const [qi, answer] = queue.current.entries().next().value as [
        number,
        StoredAnswer,
      ];
      setSave('saving');
      try {
        const r = await api<SaveAnswerResponse>(
          `/attempts/${attemptId.current}/answers/${qi}`,
          {
            method: 'PUT',
            body: {
              choice: typeof answer === 'number' ? answer : null,
              response:
                answer !== null && typeof answer !== 'number' ? answer : null,
              version: version.current,
            },
          },
        );
        version.current = r.version;
        known.current[qi] = answer;
        setSavedAt(r.savedAt);
        // Trong lúc gửi có thể đã chọn lại câu này: giữ lại để gửi tiếp.
        if (answerEqual(queue.current.get(qi), answer))
          queue.current.delete(qi);
        syncPending();
        setAtt((d) =>
          d
            ? {
                ...d,
                version: r.version,
                answers: d.answers.map((v, i) => (i === qi ? answer : v)),
              }
            : (d ?? null),
        );
      } catch (e) {
        return onSaveError(e);
      }
    }
    setSave('saved');
    return 'ok';
  };

  const flush = () => {
    if (!running.current)
      running.current = drain().finally(() => {
        running.current = null;
      });
    return running.current;
  };

  // Kiểm tra bản mới khi quay lại tab và theo chu kỳ (S-08); chỉ khi không đang lưu.
  const checkRemote = async () => {
    if (
      !attemptId.current ||
      running.current ||
      queue.current.size > 0 ||
      conflictOpen.current
    )
      return;
    try {
      onFresh(await fetchFresh());
    } catch {
      // Lỗi mạng lúc kiểm tra ngầm: bỏ qua, lần lưu tới sẽ báo.
    }
  };
  const checkRef = useRef(checkRemote);
  useEffect(() => {
    checkRef.current = checkRemote;
  });
  const watching =
    !!att && att.status === 'IN_PROGRESS' && att.assignmentStatus === 'OPEN';

  const reportViolation = useCallback(
    (type: AttemptViolationType) => {
      if (!att?.antiCheat || !attemptId.current) return;
      const eventId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      void api<RecordViolationResponse>(
        `/attempts/${attemptId.current}/violations`,
        {
          method: 'POST',
          body: { eventId, type, clientAt: new Date().toISOString() },
        },
      )
        .then((result) => {
          setAtt((current) =>
            current
              ? {
                  ...current,
                  status: result.status,
                  closeReason: result.closeReason,
                  violationCount: result.violationCount,
                }
              : (current ?? null),
          );
        })
        .catch(() => {
          // Không chặn làm bài khi sự kiện chống gian lận không gửi được; máy chủ vẫn là nguồn đếm.
        });
    },
    [att?.antiCheat, setAtt],
  );

  useEffect(() => {
    if (!watching || !att?.antiCheat) return;
    const policy = att.antiCheat;
    const onVisibility = () => {
      const left = document.visibilityState !== 'visible';
      setBlurred(policy.blurOnLeave && left);
      if (left && policy.detectLeavePage) reportViolation('LEAVE_PAGE');
    };
    const onBlur = () => {
      setBlurred(policy.blurOnLeave);
      if (policy.detectLeavePage) reportViolation('LEAVE_PAGE');
    };
    const onFocus = () => setBlurred(false);
    const onFullscreen = () => {
      const active = !!document.fullscreenElement;
      setFullscreen(active);
      if (!active && policy.requireFullscreen)
        reportViolation('FULLSCREEN_EXIT');
    };
    const onClipboard = (event: Event) => {
      if (!policy.blockCopy) return;
      event.preventDefault();
      const type =
        event.type === 'copy'
          ? 'COPY'
          : event.type === 'cut'
            ? 'COPY'
            : 'PASTE';
      reportViolation(type);
    };
    const onContextMenu = (event: MouseEvent) => {
      if (!policy.blockCopy) return;
      event.preventDefault();
      reportViolation('CONTEXT_MENU');
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'PrintScreen') reportViolation('SCREENSHOT_KEY');
    };
    setFullscreen(!!document.fullscreenElement);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('copy', onClipboard);
    document.addEventListener('cut', onClipboard);
    document.addEventListener('paste', onClipboard);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('copy', onClipboard);
      document.removeEventListener('cut', onClipboard);
      document.removeEventListener('paste', onClipboard);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('keydown', onKeyDown);
      setBlurred(false);
    };
  }, [att?.antiCheat, reportViolation, watching]);

  const enterFullscreen = () => {
    if (document.documentElement.requestFullscreen)
      void document.documentElement.requestFullscreen().catch(() => undefined);
  };
  useEffect(() => {
    if (!watching) return;
    const check = () => {
      if (document.visibilityState === 'visible') void checkRef.current();
    };
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [watching]);

  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!watching || !att?.deadlineAt) {
      setRemainingSeconds(null);
      expiredCheck.current = false;
      return;
    }
    const deadline = Date.parse(att.deadlineAt);
    const serverOffset = att.serverTime
      ? Date.parse(att.serverTime) - Date.now()
      : 0;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadline - (Date.now() + serverOffset)) / 1000),
      );
      setRemainingSeconds(remaining);
      if (remaining === 0 && !expiredCheck.current) {
        expiredCheck.current = true;
        void checkRef.current();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [att?.deadlineAt, att?.serverTime, watching]);

  const back = (
    <Button to={P.enter} variant="secondary" full>
      {tl('common.backHome')}
    </Button>
  );

  if (q.state === 'loading')
    return (
      <LearnerShell title={t('attempt.title')} fixedHeight>
        <div
          aria-busy="true"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <Skel w="100%" />
          <Skel w="70%" />
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="card"
              style={{ height: 64, boxShadow: 'var(--shadow-xs)' }}
            />
          ))}
        </div>
      </LearnerShell>
    );
  // Không có quyền hay không thấy lượt: về màn giới thiệu bài, màn đó báo đúng trạng thái.
  if (
    q.state === 'error' &&
    (q.error?.status === 403 || q.error?.status === 404)
  )
    return <Navigate to={P.attempt(aid, tournamentId)} replace />;
  if (q.state === 'error')
    return (
      <LearnerShell title={t('attempt.title')} fixedHeight footer={back}>
        <ErrorState
          title={t('attempt.loadErrorTitle')}
          text={t('attempt.loadErrorText')}
          onRetry={q.retry}
        />
      </LearnerShell>
    );

  // Chưa có lượt (chưa bấm Bắt đầu) hoặc không được giao: về S-03.
  if (!att) return <Navigate to={P.attempt(aid, tournamentId)} replace />;
  if (att.status === 'SUBMITTED')
    return <Navigate to={P.attemptResult(aid, tournamentId)} replace />;

  const n = att.questions.length;
  const locked =
    att.assignmentStatus === 'CLOSED' || att.status === 'AUTO_CLOSED';
  const cur = Math.max(0, Math.min(index ?? att.currentIndex, n - 1));
  const qn = att.questions[cur];
  const shownAnswers = att.answers.map((v, i) =>
    i in pending ? pending[i] : v,
  );
  const selected = shownAnswers[cur] ?? null;
  const pendingQs = Object.keys(pending).map(Number);

  const commit = (qi: number, answer: StoredAnswer) => {
    queue.current.set(qi, answer);
    syncPending();
    void flush();
  };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(n - 1, i));
    setIndex(next);
    // Focus vẫn ở nút vừa bấm (Câu tiếp, ô số câu): báo câu mới cho trình đọc màn hình.
    setAnnounce(
      t('editor.questionAnnounce', {
        n: next + 1,
        total: n,
        text: att.questions[next]?.text ?? '',
      }),
    );
    if (locked) return;
    // Nhớ câu đang xem để thiết bị khác mở đúng chỗ (RB-13); lỗi thì bỏ qua, không chặn làm bài.
    void api(`/attempts/${att.id}`, {
      method: 'PATCH',
      body: { currentIndex: next },
    }).catch((e: unknown) => {
      if (isApiError(e, 'ASSIGNMENT_CLOSED', 'ATTEMPT_SUBMITTED'))
        void checkRef.current();
    });
  };
  const empties = shownAnswers
    .map((v, i) => (v === null || v === undefined ? i + 1 : 0))
    .filter(Boolean);

  const doSubmit = async () => {
    setConfirm(false);
    if (submitting) return;
    setSubmitting(true);
    try {
      // Lưu hết lựa chọn còn trong hàng đợi trước khi nộp.
      const saved = await flush();
      if (saved === 'failed') {
        setSubmitErr(true);
        return;
      }
      if (saved === 'stopped') return;
      await api<AttemptView>(`/attempts/${att.id}/submit`, { method: 'POST' });
      setSubmitErr(false);
      toast(t('attempt.submitted'));
      nav(P.attemptResult(aid, tournamentId));
    } catch (e) {
      if (isTransientError(e)) setSubmitErr(true);
      else if (isApiError(e, 'ASSIGNMENT_CLOSED')) {
        setSubmitErr(false);
        try {
          onFresh(await fetchFresh());
        } catch {
          setAtt((d) =>
            d
              ? { ...d, assignmentStatus: 'CLOSED', status: 'AUTO_CLOSED' }
              : (d ?? null),
          );
        }
      } else {
        setSubmitErr(false);
        toast(errorMessage(e, t('attempt.submitFailed')), 'danger');
      }
    } finally {
      setSubmitting(false);
    }
  };
  /** URL ảnh hết hạn: chỉ nhận ảnh mới của câu hỏi, không đụng tới câu trả lời hay version đang giữ. */
  const renewImages = async () => {
    const fresh = await fetchFresh();
    setAtt((d) => (d ? { ...d, questions: fresh.questions } : (d ?? null)));
  };
  const reload = () => {
    if (conflict) apply(conflict.fresh);
    queue.current.clear();
    syncPending();
    setSave('saved');
    setConflict(null);
  };

  const byDue = !!att.dueAt && att.closeReason === 'DUE_DATE';
  const answered = countAnswered(att.answers);
  // Lượt dừng ở hạn nộp chứ không ở giới hạn thời gian (RB-154): nói rõ mốc đó, còn xa thì chưa cần đếm ngược.
  const dueTs =
    att.dueAt &&
    att.deadlineAt &&
    Date.parse(att.dueAt) === Date.parse(att.deadlineAt)
      ? Date.parse(att.dueAt)
      : null;
  const countdown =
    dueTs === null ||
    timed ||
    (remainingSeconds !== null && remainingSeconds < DUE_COUNTDOWN_SECONDS);
  const chipStyle = {
    flex: 'none',
    minHeight: 36,
    padding: '6px 14px',
    fontSize: 16,
    lineHeight: '24px',
    fontWeight: 600,
  } as const;

  const failed = save === 'failed';
  const footer = failed ? (
    <div style={{ display: 'flex', gap: 10 }}>
      <Button
        variant="secondary"
        icon={RefreshCw}
        style={{ flex: 1 }}
        onClick={() => void flush()}
      >
        {tc('action.retry')}
      </Button>
      <Button disabled style={{ flex: 1 }}>
        {t('attempt.submit')}
      </Button>
    </div>
  ) : locked ? (
    <Button full to={P.attemptResult(aid, tournamentId)}>
      {t('attempt.viewStatus')}
    </Button>
  ) : mobile ? (
    // Điện thoại: một hàng vừa 360px (chốt 18/12). "Câu trước" là nút vuông 52 chỉ có mũi tên, "Câu tiếp" và
    // "Nộp bài" chia đều phần còn lại.
    <div style={{ display: 'flex', gap: 10, width: '100%' }}>
      <Button
        variant="secondary"
        icon={ChevronLeft}
        iconOnly
        aria-label={t('attempt.prev')}
        title={t('attempt.prev')}
        disabled={cur === 0}
        style={{ flex: '0 0 52px', width: 52, height: 52 }}
        onClick={() => go(cur - 1)}
      />
      <Button
        variant="secondary"
        disabled={cur === n - 1}
        style={{ flex: '1 1 0', minWidth: 0, padding: '0 12px' }}
        onClick={() => go(cur + 1)}
      >
        {t('attempt.next')}
        <ChevronRight size={18} aria-hidden="true" />
      </Button>
      <Button
        style={{ flex: '1 1 0', minWidth: 0, padding: '0 12px' }}
        onClick={() => setConfirm(true)}
        disabled={submitting}
      >
        {t('attempt.submit')}
      </Button>
    </div>
  ) : (
    <>
      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
        <Button
          variant="secondary"
          icon={ChevronLeft}
          disabled={cur === 0}
          style={{ flex: 1 }}
          onClick={() => go(cur - 1)}
        >
          {t('attempt.prev')}
        </Button>
        <Button
          variant="secondary"
          disabled={cur === n - 1}
          style={{ flex: 1 }}
          onClick={() => go(cur + 1)}
        >
          {t('attempt.next')}
        </Button>
      </div>
      <Button full onClick={() => setConfirm(true)} disabled={submitting}>
        {t('attempt.submit')}
      </Button>
    </>
  );

  const selectedChoices =
    selected && typeof selected === 'object' && 'choices' in selected
      ? selected.choices
      : [];
  const stateOf = (i: number): ChoiceState => {
    const sel =
      (typeof selected === 'number' && selected === i) ||
      selectedChoices.includes(i);
    if (locked) return sel ? 'locked-selected' : 'locked';
    return sel ? 'selected' : 'default';
  };

  /** Đồng hồ và chữ mờ hiện cả trên màn phóng to ảnh, vì màn đó che hết trang.
   * `brief`: chỉ số phút còn lại, cho thanh trên của màn phóng to ở điện thoại. */
  const timeLeft = (brief = false) =>
    remainingSeconds !== null &&
    !locked &&
    (countdown ? (
      <p
        role="timer"
        aria-live={
          ATTEMPT_DEADLINE_REMINDERS_SECONDS.includes(
            remainingSeconds as 300 | 60,
          )
            ? 'assertive'
            : 'off'
        }
        className={`badge num ${remainingSeconds <= 300 ? 'tone-danger' : 'tone-info'}`}
        style={chipStyle}
      >
        <Clock aria-hidden="true" />
        {dueTs !== null && !brief
          ? t('attempt.dueLeft', {
              time: formatRemaining(remainingSeconds),
              clock: dueClock(dueTs),
            })
          : t(
              remainingSeconds <= 300 && !brief
                ? 'attempt.timeWarning'
                : 'attempt.timeLeft',
              { time: formatRemaining(remainingSeconds) },
            )}
      </p>
    ) : (
      !brief && (
        <p className="badge num tone-neutral" style={chipStyle}>
          <Clock aria-hidden="true" />
          {t('attempt.due', { when: dueWhen(dueTs) })}
        </p>
      )
    ));
  const watermark = att.antiCheat?.watermark && (
    <span
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: '35% 10%',
        color: 'var(--ink)',
        opacity: 0.08,
        fontSize: 28,
        fontWeight: 700,
        textAlign: 'center',
        pointerEvents: 'none',
        transform: 'rotate(-18deg)',
      }}
    >
      {me?.name ?? ''} · {me?.email ?? ''}
    </span>
  );

  return (
    <LearnerShell
      title={t('attempt.questionTitle', { n: cur + 1, total: n })}
      fixedHeight
      right={<SaveIndicator state={save} time={savedAt ? hm(savedAt) : ''} />}
      banner={
        failed && pendingQs.length > 0 ? (
          <OfflineBanner
            text={t('attempt.offline', {
              list: pendingQs.map((i) => i + 1).join(', '),
            })}
            sub={t('attempt.offlineSub')}
          />
        ) : undefined
      }
      footer={footer}
    >
      {timeLeft()}
      {att.antiCheat && (
        <div
          className="card"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <strong>{t('security.title')}</strong>
          <span className="sm muted">
            {t('security.count', { count: att.violationCount ?? 0 })}
            {att.antiCheat.maxViolations !== null
              ? ` · ${t('security.remaining', { count: Math.max(0, att.antiCheat.maxViolations - (att.violationCount ?? 0)) })}`
              : ''}
          </span>
          {att.antiCheat.requireFullscreen && !fullscreen && !locked && (
            <Button variant="secondary" onClick={enterFullscreen}>
              {t('security.enterFullscreen')}
            </Button>
          )}
        </div>
      )}
      <div style={{ position: 'relative' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            filter: blurred ? 'blur(8px)' : undefined,
            transition: 'filter 120ms ease',
          }}
        >
          <QuestionNav
            n={n}
            current={cur}
            answers={shownAnswers}
            onGo={go}
            disabled={!!conflict}
          />
          <p role="status" className="sr-only">
            {announce}
          </p>
          <QuestionImageSurroundings
            value={{
              reload: renewImages,
              concealed: blurred,
              session: locked ? 'locked' : conflict ? 'conflict' : 'open',
              overlay: watermark,
              timer: timeLeft(mobile),
            }}
          >
            <h1 className="h3">{qn.text}</h1>
            {qn.image && (
              <QuestionPicture
                key={`image-${cur}`}
                image={qn.image}
                title={ti('questionTitle', { n: cur + 1 })}
                label={ti('zoomQuestion')}
                style={{ height: mobile ? 190 : 260, borderRadius: 14 }}
              />
            )}
            <AnswerEditor
              key={cur}
              question={qn}
              answer={selected}
              locked={locked || !!conflict}
              onChange={(answer) => commit(cur, answer)}
              stateOf={stateOf}
            />
          </QuestionImageSurroundings>
        </div>
        {watermark}
      </div>
      {confirm && (
        <Dialog
          title={t('confirm.title')}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setConfirm(false);
                  if (empties.length) go(empties[0] - 1);
                }}
              >
                {t('confirm.review')}
              </Button>
              <Button onClick={() => void doSubmit()}>
                {t('attempt.submit')}
              </Button>
            </>
          }
        >
          {empties.length > 0
            ? t('confirm.empties', {
                count: empties.length,
                list: empties.join(', '),
              })
            : t('confirm.complete', { total: n })}
          {t('confirm.final')}
        </Dialog>
      )}
      {submitErr && (
        <Dialog
          title={t('submitError.title')}
          onClose={() => setSubmitErr(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setSubmitErr(false)}>
                {t('submitError.later')}
              </Button>
              <Button icon={RefreshCw} onClick={() => void doSubmit()}>
                {tc('action.retry')}
              </Button>
            </>
          }
        >
          {t('submitError.text')}
        </Dialog>
      )}
      {conflict && !locked && (
        <Dialog
          title={t('conflict.title')}
          actions={
            <Button full onClick={reload}>
              {t('conflict.reload')}
            </Button>
          }
        >
          {conflict.qs.length > 0
            ? t(
                conflict.qs.length === 1
                  ? 'conflict.questionsOne'
                  : 'conflict.questionsMany',
                {
                  list: conflict.qs.map((i) => i + 1).join(t('conflict.and')),
                  time: hm(conflict.at),
                },
              )
            : t('conflict.updated', { time: hm(conflict.at) })}
          {t('conflict.next')}
        </Dialog>
      )}
      {locked && (
        <Dialog
          title={t(byDue ? 'due.title' : 'closed.title')}
          actions={
            <Button full to={P.attemptResult(aid, tournamentId)}>
              {t('closed.viewResult')}
            </Button>
          }
        >
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <IllClosed size={120} />
          </div>
          {byDue
            ? t(answered < n ? 'due.textBlank' : 'due.text', {
                clock: dueClock(Date.parse(att.dueAt ?? '')),
                answered,
                total: n,
                blank: n - answered,
              })
            : t('closed.text', { answered, total: n })}
        </Dialog>
      )}
    </LearnerShell>
  );
}
