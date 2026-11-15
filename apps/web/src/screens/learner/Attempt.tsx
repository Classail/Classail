'use client';

import { useEffect, useRef, useState } from 'react';
import type { AttemptView, SaveAnswerResponse } from '@aquora/contracts';
import { Navigate, useNavigate, useParams } from '@/lib/router';
import { ChevronLeft, RefreshCw } from 'lucide-react';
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
} from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { api, errorMessage, isApiError } from '../../lib/api';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import { findMyAssignment, hm } from './data';

type Save = 'saved' | 'saving' | 'failed';
/** Kết quả đẩy hàng đợi lưu: xong, lỗi mạng (giữ hàng đợi để Thử lại), hoặc dừng (xung đột, bài đóng…). */
type Drain = 'ok' | 'failed' | 'stopped';

/** Chu kỳ kiểm tra bản mới trên máy chủ khi tab đang mở (S-08: tab hay thiết bị khác vừa ghi). */
const POLL_MS = 20_000;

const countAnswered = (answers: (number | null | undefined)[]) =>
  answers.filter((v) => v !== null && v !== undefined).length;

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
  answers: (number | null | undefined)[];
  onGo: (i: number) => void;
  disabled?: boolean;
}) {
  return (
    <nav
      aria-label="Điều hướng câu"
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
            aria-label={`Câu ${i + 1}, ${done ? 'đã trả lời' : 'chưa trả lời'}${cur ? ' (đang xem)' : ''}`}
            onClick={() => onGo(i)}
            style={{
              width: 32,
              height: 32,
              borderRadius: 'var(--radius-sm)',
              border: '2px solid var(--ink)',
              fontFamily: 'inherit',
              fontSize: 14,
              fontWeight: 800,
              cursor: disabled ? 'not-allowed' : 'pointer',
              background: cur
                ? 'var(--c-primary)'
                : done
                  ? 'var(--primary-bg)'
                  : 'var(--surface)',
              color: 'var(--ink)',
              boxShadow: cur ? '0 3px 0 0 var(--c-primary-shade)' : undefined,
            }}
          >
            {i + 1}
          </button>
        );
      })}
    </nav>
  );
}

/**
 * S-04 Làm bài, S-05 Xác nhận nộp, S-08 Xung đột nhiều thiết bị. Không hiện đúng/sai (RB-16).
 * Mỗi lần chọn lưu ngay bằng PUT /attempts/{id}/answers/{i} kèm version; các lần chọn được xếp hàng và gửi lần
 * lượt để version luôn khớp. Version cũ (409 VERSION_CONFLICT) nghĩa là tab hay thiết bị khác vừa ghi: hiện hộp
 * Tải lại, không ghi đè im lặng (RB-13). Bài bị đóng giữa chừng (ASSIGNMENT_CLOSED) thì khoá và chốt (RB-15, RB-20).
 */
export function Attempt() {
  const { aid = '' } = useParams();
  const nav = useNavigate();
  const me = useMe();
  // Đường dẫn chỉ có id bài: lấy id lượt từ GET /me/assignments rồi đọc lượt (GET /attempts/{id}).
  const q = useApiQuery(
    ['attempt', aid, me?.id],
    async () => {
      const row = await findMyAssignment(aid);
      if (!row?.attemptId) return null;
      return api<AttemptView>(`/attempts/${row.attemptId}`);
    },
    { enabled: !!me && !!aid },
  );
  const att = q.data ?? undefined;
  const setAtt = q.setData;

  /** null: chưa chuyển câu, dùng câu đang xem đã lưu trên máy chủ (RB-13). */
  const [index, setIndex] = useState<number | null>(null);
  const [save, setSave] = useState<Save>('saved');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  /** Lựa chọn chưa lưu xong, theo chỉ số câu. */
  const [pending, setPending] = useState<Record<number, number | null>>({});
  const [confirm, setConfirm] = useState(false);
  const [submitErr, setSubmitErr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [conflict, setConflict] = useState<{
    qs: number[];
    at: number;
    fresh: AttemptView;
  } | null>(null);

  const attemptId = useRef<string | null>(null);
  const version = useRef(0);
  const known = useRef<(number | null)[]>([]);
  const queue = useRef(new Map<number, number | null>());
  const running = useRef<Promise<Drain> | null>(null);
  const conflictOpen = useRef(false);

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
    if (fresh.version === version.current) return;
    const qs = fresh.answers
      .map((v, i) => (v !== (known.current[i] ?? null) ? i : -1))
      .filter((i) => i >= 0);
    setConflict({ qs, at: Date.now(), fresh });
  };

  const onSaveError = async (e: unknown): Promise<Drain> => {
    if (isApiError(e) && e.status === 0) {
      // Mất mạng: giữ hàng đợi, hiện băng cảnh báo và nút Thử lại.
      setSave('failed');
      return 'failed';
    }
    queue.current.clear();
    syncPending();
    setSave('saved');
    if (isApiError(e, 'ATTEMPT_SUBMITTED')) {
      nav(P.attemptResult(aid), { replace: true });
      return 'stopped';
    }
    if (isApiError(e, 'VERSION_CONFLICT', 'ASSIGNMENT_CLOSED')) {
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
    toast(errorMessage(e, 'Chưa lưu được câu trả lời.'), 'danger');
    return 'stopped';
  };

  /** Gửi lần lượt các lựa chọn trong hàng đợi, mỗi lần một yêu cầu với version mới nhất. */
  const drain = async (): Promise<Drain> => {
    while (queue.current.size > 0) {
      const [qi, choice] = queue.current.entries().next().value as [
        number,
        number | null,
      ];
      setSave('saving');
      try {
        const r = await api<SaveAnswerResponse>(
          `/attempts/${attemptId.current}/answers/${qi}`,
          { method: 'PUT', body: { choice, version: version.current } },
        );
        version.current = r.version;
        known.current[qi] = choice;
        setSavedAt(r.savedAt);
        // Trong lúc gửi có thể đã chọn lại câu này: giữ lại để gửi tiếp.
        if (queue.current.get(qi) === choice) queue.current.delete(qi);
        syncPending();
        setAtt((d) =>
          d
            ? {
                ...d,
                version: r.version,
                answers: d.answers.map((v, i) => (i === qi ? choice : v)),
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

  const back = (
    <Button to={P.learnerHome} variant="secondary" full>
      Về trang chính
    </Button>
  );

  if (q.state === 'loading')
    return (
      <LearnerShell title="Làm bài" tabs={false} noBell fixedHeight>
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
    return <Navigate to={P.attempt(aid)} replace />;
  if (q.state === 'error')
    return (
      <LearnerShell
        title="Làm bài"
        tabs={false}
        noBell
        fixedHeight
        footer={back}
      >
        <ErrorState
          title="Không tải được câu hỏi"
          text="Đáp án đã chọn vẫn được giữ. Kiểm tra mạng rồi bấm Thử lại."
          onRetry={q.retry}
        />
      </LearnerShell>
    );

  // Chưa có lượt (chưa bấm Bắt đầu) hoặc không được giao: về S-03.
  if (!att) return <Navigate to={P.attempt(aid)} replace />;
  if (att.status === 'SUBMITTED')
    return <Navigate to={P.attemptResult(aid)} replace />;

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

  const commit = (qi: number, choice: number) => {
    queue.current.set(qi, choice);
    syncPending();
    void flush();
  };
  const choose = (c: number) => {
    if (locked || conflict) return;
    commit(cur, c);
  };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(n - 1, i));
    setIndex(next);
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
      toast('Đã nộp bài');
      nav(P.attemptResult(aid));
    } catch (e) {
      if (isApiError(e) && e.status === 0) setSubmitErr(true);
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
        toast(errorMessage(e, 'Chưa nộp được bài. Thử lại.'), 'danger');
      }
    } finally {
      setSubmitting(false);
    }
  };
  const reload = () => {
    if (conflict) apply(conflict.fresh);
    queue.current.clear();
    syncPending();
    setSave('saved');
    setConflict(null);
  };

  const failed = save === 'failed';
  const footer = failed ? (
    <div style={{ display: 'flex', gap: 10 }}>
      <Button
        variant="secondary"
        icon={RefreshCw}
        style={{ flex: 1 }}
        onClick={() => void flush()}
      >
        Thử lại
      </Button>
      <Button disabled style={{ flex: 1 }}>
        Nộp bài
      </Button>
    </div>
  ) : locked ? (
    <Button full to={P.attemptResult(aid)}>
      Xem trạng thái
    </Button>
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
          Câu trước
        </Button>
        <Button
          variant="secondary"
          disabled={cur === n - 1}
          style={{ flex: 1 }}
          onClick={() => go(cur + 1)}
        >
          Câu tiếp
        </Button>
      </div>
      <Button full onClick={() => setConfirm(true)} disabled={submitting}>
        Nộp bài
      </Button>
    </>
  );

  const stateOf = (i: number): ChoiceState => {
    const sel = selected === i;
    if (locked) return sel ? 'locked-selected' : 'locked';
    return sel ? 'selected' : 'default';
  };

  return (
    <LearnerShell
      title={`Câu ${cur + 1}/${n}`}
      tabs={false}
      noBell
      fixedHeight
      right={<SaveIndicator state={save} time={savedAt ? hm(savedAt) : ''} />}
      banner={
        failed && pendingQs.length > 0 ? (
          <OfflineBanner
            text={`Chưa lưu được câu ${pendingQs.map((i) => i + 1).join(', ')}. Kiểm tra mạng rồi bấm Thử lại.`}
            sub="Các câu đã lưu trước đó vẫn an toàn."
          />
        ) : undefined
      }
      footer={footer}
    >
      <QuestionNav
        n={n}
        current={cur}
        answers={shownAnswers}
        onGo={go}
        disabled={!!conflict}
      />
      <h1 className="h3">{qn.text}</h1>
      <div
        style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
        role="group"
        aria-label="Các lựa chọn"
      >
        {qn.options.map((opt, i) => (
          <Choice
            key={i}
            letter={LETTERS[i]}
            state={stateOf(i)}
            onClick={() => choose(i)}
          >
            {opt}
          </Choice>
        ))}
      </div>
      {confirm && (
        <Dialog
          title="Nộp bài?"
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
                Xem lại
              </Button>
              <Button onClick={() => void doSubmit()}>Nộp bài</Button>
            </>
          }
        >
          {empties.length > 0
            ? `Còn ${empties.length} câu chưa trả lời: câu ${empties.join(', ')}. `
            : `Bạn đã trả lời đủ ${n} câu. `}
          Sau khi nộp không sửa được. Nộp lại sau đó chỉ trả về cùng trạng thái
          đã nộp.
        </Dialog>
      )}
      {submitErr && (
        <Dialog
          title="Chưa nộp được bài"
          onClose={() => setSubmitErr(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setSubmitErr(false)}>
                Để sau
              </Button>
              <Button icon={RefreshCw} onClick={() => void doSubmit()}>
                Thử lại
              </Button>
            </>
          }
        >
          Mạng không ổn định. Bài của bạn vẫn được lưu, chưa bị tính là đã nộp.
          Bấm Thử lại để nộp.
        </Dialog>
      )}
      {conflict && !locked && (
        <Dialog
          title="Bài đã được cập nhật ở thiết bị khác"
          actions={
            <Button full onClick={reload}>
              Tải lại
            </Button>
          }
        >
          {conflict.qs.length > 0
            ? `Câu ${conflict.qs.map((i) => i + 1).join(' và ')} vừa được trả lời trên thiết bị khác lúc ${hm(conflict.at)}. `
            : `Bài vừa được cập nhật trên thiết bị khác lúc ${hm(conflict.at)}. `}
          Tải lại để tiếp tục từ bản mới nhất; không có câu nào bị ghi đè.
        </Dialog>
      )}
      {locked && (
        <Dialog
          title="Bài đã đóng"
          actions={
            <Button full to={P.attemptResult(aid)}>
              Xem kết quả
            </Button>
          }
        >
          Giáo viên đã đóng bài. Lượt của bạn được chốt với{' '}
          {countAnswered(att.answers)}/{n} câu đã trả lời. Kết quả hiện ở Trang
          chính.
        </Dialog>
      )}
    </LearnerShell>
  );
}
