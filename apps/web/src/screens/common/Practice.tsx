'use client';

import { useState } from 'react';
import { useNavigate, useParams } from '@/lib/router';
import { Copy, Play, RotateCcw, Trophy } from 'lucide-react';
import {
  Button,
  Card,
  Choice,
  EmptyState,
  Ic,
  LETTERS,
  ProgressBar,
  Stat,
  toast,
  type ChoiceState,
} from '../../ui';
import { PublicShell } from '../../shells';
import { modesFor, useMe, useStore } from '../../mock/store';
import { P } from '../../routes';
import { usePublicQuizzes } from './PublicQuizzes';

type Step = 'intro' | number | 'done';

/**
 * Tự chơi quiz công khai: một mình, không giới hạn thời gian, đáp án đúng hiện ngay sau mỗi câu.
 * Không phải hoạt động (không lượt làm, không báo cáo); kết quả không lưu, chỉ tăng lượt chơi.
 */
export function PracticePage() {
  const { quizId = '' } = useParams();
  const nav = useNavigate();
  const me = useMe();
  const quiz = usePublicQuizzes().find((q) => q.id === quizId);
  const recordPractice = useStore((s) => s.recordPractice);
  const duplicateQuiz = useStore((s) => s.duplicateQuiz);
  const setMode = useStore((s) => s.setMode);
  const [step, setStep] = useState<Step>('intro');
  const [answers, setAnswers] = useState<(number | null)[]>([]);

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
  const correctCount = answers.filter(
    (a, i) => a !== null && a === quiz.questions[i]?.correct,
  ).length;
  const canCopy =
    !!me && modesFor(me).includes('teacher') && quiz.ownerId !== me.id;

  const start = () => {
    setAnswers(Array(n).fill(null));
    setStep(0);
  };
  const copy = () => {
    const id = duplicateQuiz(quiz.id);
    setMode('teacher');
    toast('Đã nhân bản về thư viện của bạn');
    nav(P.quizEdit(id));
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
            {quiz.author} · {n} câu · {quiz.plays.toLocaleString('vi-VN')} lượt
            chơi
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
            <Button variant="secondary" icon={Copy} full onClick={copy}>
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
            <Button variant="secondary" icon={Copy} full onClick={copy}>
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
  const picked = answers[i];
  const revealed = picked !== null && picked !== undefined;
  const stateOf = (k: number): ChoiceState => {
    if (!revealed) return 'default';
    if (k === qn.correct) return 'correct';
    if (k === picked) return 'wrong';
    return 'locked';
  };
  const choose = (k: number) => {
    if (revealed) return;
    setAnswers((a) => a.map((x, j) => (j === i ? k : x)));
  };
  const next = () => {
    if (i + 1 < n) setStep(i + 1);
    else {
      recordPractice(quiz.id);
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
            onClick={() => choose(k)}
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
            color: picked === qn.correct ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {picked === qn.correct
            ? 'Chính xác!'
            : `Chưa đúng. Đáp án đúng là ${LETTERS[qn.correct ?? 0].toUpperCase()}.`}
        </p>
      )}
      <Button full size="lg" disabled={!revealed} onClick={next}>
        {i + 1 < n ? 'Câu tiếp' : 'Xem kết quả'}
      </Button>
    </PublicShell>
  );
}

export default PracticePage;
