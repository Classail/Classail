'use client';

import { useState } from 'react';
import { useNavigate, useParams } from '@/lib/router';
import { Copy, Play, RotateCcw, Trophy } from 'lucide-react';
import {
  Button,
  Card,
  Choice,
  EmptyState,
  ErrorState,
  Ic,
  LETTERS,
  ProgressBar,
  Skel,
  Stat,
  toast,
  type ChoiceState,
} from '../../ui';
import type {
  PracticeAnswerResponse,
  PublicQuizDetail,
  QuizDetail,
} from '@aquora/contracts';
import { PublicShell } from '../../shells';
import { api, errorMessage, isApiError } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { useMe, useSession } from '../../lib/session';
import { P } from '../../routes';

type Step = 'intro' | number | 'done';
/** Lựa chọn của người chơi và kết quả máy chủ chấm cho câu đó (đáp án chỉ có sau khi gửi, RB-45). */
type Answer = { choice: number; result: PracticeAnswerResponse | null };

/**
 * Tự chơi quiz công khai: một mình, không giới hạn thời gian, đáp án đúng hiện ngay sau mỗi câu.
 * Không phải hoạt động (không lượt làm, không báo cáo); kết quả không lưu, chỉ tăng lượt chơi.
 */
export function PracticePage() {
  const { quizId = '' } = useParams();
  const nav = useNavigate();
  const me = useMe();
  // Route mở; đã đăng nhập thì vẫn gửi header để máy chủ chặn tài khoản quản trị (REGULAR_ACCOUNT_ONLY, RB-43).
  const q = useApiQuery(
    ['public-quiz', quizId],
    () => api<PublicQuizDetail>(`/public-quizzes/${quizId}`),
    { enabled: !!quizId },
  );
  const setMode = useSession((s) => s.setMode);
  const [step, setStep] = useState<Step>('intro');
  const [answers, setAnswers] = useState<(Answer | null)[]>([]);
  const [sending, setSending] = useState(false);
  const [copying, setCopying] = useState(false);
  const quiz = q.data;

  if (q.state === 'loading')
    return (
      <PublicShell width={640}>
        <Card
          aria-busy="true"
          aria-label="Đang tải"
          style={{
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <Skel w={160} />
          <Skel w="80%" />
          <Skel w="50%" />
          <Skel w="90%" />
        </Card>
      </PublicShell>
    );

  // Máy chủ không phản hồi: cho thử lại. Quiz không còn công khai hay không tồn tại: báo trạng thái rỗng bên dưới.
  if (
    q.state === 'error' &&
    !isApiError(q.error, 'QUIZ_NOT_PUBLIC', 'NOT_FOUND', 'VALIDATION_FAILED')
  )
    return (
      <PublicShell width={640}>
        <ErrorState
          title="Không tải được quiz"
          text={errorMessage(
            q.error,
            'Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại.',
          )}
          onRetry={q.retry}
        />
      </PublicShell>
    );

  if (!quiz)
    return (
      <PublicShell width={640}>
        <EmptyState
          title="Quiz không còn công khai"
          text="Tác giả đã tắt công khai hoặc quiz không tồn tại. Xem các quiz công khai khác."
          action={<Button to={P.explore}>Xem quiz công khai</Button>}
        />
      </PublicShell>
    );

  const n = quiz.questions.length;
  const correctCount = answers.filter((a) => a?.result?.correct).length;
  // Hợp đồng không trả chủ quiz; máy chủ cho nhân bản cả quiz của mình lẫn quiz công khai (RB-45).
  const canCopy = !!me && me.modes.includes('teacher');

  const start = () => {
    setAnswers(Array(n).fill(null));
    setStep(0);
  };
  const copy = async () => {
    if (copying) return;
    setCopying(true);
    try {
      const copied = await api<QuizDetail>(`/quizzes/${quiz.id}/duplicate`, {
        method: 'POST',
        body: {},
      });
      setMode('teacher');
      toast('Đã nhân bản về thư viện của bạn');
      nav(P.quizEdit(copied.id));
    } catch (e) {
      toast(errorMessage(e, 'Chưa nhân bản được quiz. Thử lại.'), 'danger');
      setCopying(false);
    }
  };

  if (step === 'intro')
    return (
      <PublicShell width={640}>
        <Card
          style={{
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <span className="cap muted">Quiz công khai · tự chơi</span>
          <h1 className="h1">{quiz.title}</h1>
          <p className="muted" style={{ fontWeight: 700 }}>
            {quiz.authorName} · {n} câu · {quiz.plays.toLocaleString('vi-VN')}{' '}
            lượt chơi
          </p>
          {quiz.description && <p>{quiz.description}</p>}
          <ul
            className="sm"
            style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            <li>Chơi một mình, không giới hạn thời gian.</li>
            <li>Đáp án đúng hiện ngay sau khi bạn chọn.</li>
            <li>Kết quả không được lưu và không có bảng xếp hạng.</li>
          </ul>
          <Button icon={Play} size="lg" full onClick={start}>
            Bắt đầu
          </Button>
          {canCopy && (
            <Button
              variant="secondary"
              icon={Copy}
              full
              disabled={copying}
              onClick={() => void copy()}
            >
              Nhân bản về thư viện
            </Button>
          )}
        </Card>
      </PublicShell>
    );

  if (step === 'done')
    return (
      <PublicShell width={640}>
        <Card
          style={{
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            alignItems: 'stretch',
          }}
        >
          <span
            style={{ color: 'var(--primary)', display: 'inline-flex' }}
            aria-hidden="true"
          >
            <Ic i={Trophy} size={36} />
          </span>
          <h1 className="h1">Xong rồi!</h1>
          <p className="muted" style={{ fontWeight: 700 }}>
            {quiz.title}
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Stat label="Đúng" value={`${correctCount}/${n}`} />
            <Stat label="Điểm" value={String(correctCount * 100)} />
            <Stat
              label="Tỷ lệ đúng"
              value={`${Math.round((correctCount / n) * 10000) / 100}%`}
            />
          </div>
          <Button icon={RotateCcw} full onClick={start}>
            Chơi lại
          </Button>
          {canCopy && (
            <Button
              variant="secondary"
              icon={Copy}
              full
              disabled={copying}
              onClick={() => void copy()}
            >
              Nhân bản về thư viện
            </Button>
          )}
          {!me && (
            <Button variant="secondary" full to={P.login(P.practice(quiz.id))}>
              Đăng nhập để nhân bản quiz này
            </Button>
          )}
          <Button variant="ghost" full to={P.explore}>
            Quiz công khai khác
          </Button>
        </Card>
      </PublicShell>
    );

  const i = step;
  const qn = quiz.questions[i];
  const answer = answers[i];
  const picked = answer?.choice ?? null;
  const correctIndex = answer?.result?.correctIndex ?? null;
  const revealed = correctIndex !== null;
  const stateOf = (k: number): ChoiceState => {
    if (!revealed) return k === picked ? 'selected' : 'default';
    if (k === correctIndex) return 'correct';
    if (k === picked) return 'wrong';
    return 'locked';
  };
  const choose = async (k: number) => {
    if (revealed || sending) return;
    setSending(true);
    setAnswers((a) =>
      a.map((x, j) => (j === i ? { choice: k, result: null } : x)),
    );
    try {
      const result = await api<PracticeAnswerResponse>(
        `/public-quizzes/${quiz.id}/practice-answers`,
        {
          method: 'POST',
          body: { questionIndex: qn.index, choice: k },
        },
      );
      setAnswers((a) => a.map((x, j) => (j === i ? { choice: k, result } : x)));
    } catch (e) {
      // Chưa chấm được thì bỏ lựa chọn để người chơi chọn lại.
      setAnswers((a) => a.map((x, j) => (j === i ? null : x)));
      toast(errorMessage(e, 'Chưa gửi được câu trả lời. Thử lại.'), 'danger');
    } finally {
      setSending(false);
    }
  };
  const next = () => {
    if (i + 1 < n) setStep(i + 1);
    else {
      // Chỉ tăng lượt chơi; lỗi không chặn màn kết quả (kết quả không lưu, RB-45).
      void api(`/public-quizzes/${quiz.id}/plays`, {
        method: 'POST',
      }).catch(() => undefined);
      setStep('done');
    }
  };

  return (
    <PublicShell width={640}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="sm md">
          Câu {i + 1}/{n} · {quiz.title}
        </span>
        <ProgressBar value={((i + 1) / n) * 100} label="Tiến độ" />
      </div>
      <Card style={{ padding: 24 }}>
        <h1 className="h2">{qn.text}</h1>
      </Card>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {qn.options.map((opt, k) => (
          <Choice
            key={k}
            letter={LETTERS[k]}
            state={stateOf(k)}
            onClick={() => void choose(k)}
          >
            {opt}
          </Choice>
        ))}
      </div>
      {revealed && (
        <p
          className="md"
          role="status"
          style={{
            color: picked === correctIndex ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {picked === correctIndex
            ? 'Chính xác!'
            : `Chưa đúng. Đáp án đúng là ${LETTERS[correctIndex].toUpperCase()}.`}
        </p>
      )}
      <Button full size="lg" disabled={!revealed} onClick={next}>
        {i + 1 < n ? 'Câu tiếp' : 'Xem kết quả'}
      </Button>
    </PublicShell>
  );
}

export default PracticePage;
