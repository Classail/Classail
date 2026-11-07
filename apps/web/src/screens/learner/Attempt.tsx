'use client';

import { useEffect, useRef, useState } from 'react';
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
import { useDemo, useMockQuery } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import { P } from '../../routes';
import { answered, hm } from './data';

type Save = 'saved' | 'saving' | 'failed';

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

/** S-04 Làm bài, S-05 Xác nhận nộp, S-08 Xung đột nhiều thiết bị. Không hiện đúng/sai (RB-16). */
export function Attempt() {
  const { aid = '' } = useParams();
  const nav = useNavigate();
  const me = useMe();
  const asg = useStore((s) => s.assignments.find((a) => a.id === aid));
  const saveAnswer = useStore((s) => s.saveAnswer);
  const setIdx = useStore((s) => s.setAttemptIndex);
  const submit = useStore((s) => s.submitAttempt);
  const other = useStore((s) => s.simulateOtherDevice);
  const offline = useDemo((s) => s.offline);
  const q = useMockQuery(asg);

  const att = me ? asg?.attempts[me.id] : undefined;
  const [index, setIndex] = useState(att?.index ?? 0);
  const [save, setSave] = useState<Save>('saved');
  const [pending, setPending] = useState<{ qi: number; choice: number } | null>(
    null,
  );
  const [confirm, setConfirm] = useState(false);
  const [submitErr, setSubmitErr] = useState(false);
  const [conflict, setConflict] = useState<{ qs: number[]; at: number } | null>(
    null,
  );
  const knownVersion = useRef(att?.version ?? 0);
  const knownAnswers = useRef(att?.answers ?? []);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Phát hiện ghi từ thiết bị khác (S-08): version đổi mà không phải do chính tab này ghi.
  const version = att?.version;
  useEffect(() => {
    if (!att || version === undefined || version === knownVersion.current)
      return;
    if (att.status !== 'in_progress') return;
    const qs = att.answers
      .map((v, i) => (v !== knownAnswers.current[i] ? i : -1))
      .filter((i) => i >= 0);
    setConflict({ qs, at: att.savedAt ?? Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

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

  if (
    !asg ||
    !me ||
    !att ||
    !asg.roster.some((r) => r.accountId === me.id) ||
    att.status === 'not_started'
  )
    return <Navigate to={P.attempt(aid)} replace />;
  if (att.status === 'submitted' && asg.status === 'open')
    return <Navigate to={P.attemptResult(aid)} replace />;

  const n = asg.questions.length;
  const locked = asg.status === 'closed' || att.status === 'auto_closed';
  const cur = Math.min(index, n - 1);
  const qn = asg.questions[cur];
  const selected =
    pending && pending.qi === cur
      ? pending.choice
      : ((att.answers[cur] as number | null | undefined) ?? null);
  const shownAnswers = att.answers.map((v, i) =>
    pending && pending.qi === i ? pending.choice : v,
  );

  const commit = (qi: number, choice: number) => {
    if (offline) {
      setPending({ qi, choice });
      setSave('failed');
      return;
    }
    setPending({ qi, choice });
    setSave('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      saveAnswer(aid, me.id, qi, choice);
      const fresh = useStore.getState().assignments.find((a) => a.id === aid)
        ?.attempts[me.id];
      if (fresh) {
        knownVersion.current = fresh.version;
        knownAnswers.current = fresh.answers;
      }
      setPending(null);
      setSave('saved');
    }, 280);
  };
  const choose = (c: number) => {
    if (locked || conflict) return;
    commit(cur, c);
  };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(n - 1, i));
    setIndex(next);
    setIdx(aid, me.id, next);
  };
  const empties = shownAnswers
    .map((v, i) => (v === null || v === undefined ? i + 1 : 0))
    .filter(Boolean);

  const doSubmit = () => {
    if (offline) {
      setConfirm(false);
      setSubmitErr(true);
      return;
    }
    const r = submit(aid, me.id);
    setConfirm(false);
    setSubmitErr(false);
    if (r === 'ok') {
      toast('Đã nộp bài');
      nav(P.attemptResult(aid));
    }
  };
  const reload = () => {
    knownVersion.current = att.version;
    knownAnswers.current = att.answers;
    setPending(null);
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
        onClick={() => pending && commit(pending.qi, pending.choice)}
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
      <Button full onClick={() => setConfirm(true)}>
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
      right={
        <SaveIndicator
          state={save}
          time={att.savedAt ? hm(att.savedAt) : undefined}
        />
      }
      banner={
        failed && pending ? (
          <OfflineBanner
            text={`Chưa lưu được câu ${pending.qi + 1}. Kiểm tra mạng rồi bấm Thử lại.`}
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
      {!locked && (
        <div
          style={{
            border: '2px dashed var(--border)',
            borderRadius: 16,
            padding: '8px 12px',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span className="cap muted" style={{ flex: 1, minWidth: 160 }}>
            Chỉ để demo: đã trả lời {answered(att)}/{n} câu. Giả lập một thiết
            bị khác trả lời câu chưa làm.
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => other(aid, me.id)}
          >
            Giả lập thiết bị khác
          </Button>
        </div>
      )}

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
              <Button onClick={doSubmit}>Nộp bài</Button>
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
              <Button icon={RefreshCw} onClick={doSubmit}>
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
          Giáo viên đã đóng bài{asg.closedAt ? ` lúc ${hm(asg.closedAt)}` : ''}.
          Lượt của bạn được chốt với {answered(att)}/{n} câu đã trả lời. Kết quả
          hiện ở Trang chính.
        </Dialog>
      )}
    </LearnerShell>
  );
}
