'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate, useParams } from '@aquora/web-core/router';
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
} from '@aquora/ui';
import {
  isGradedType,
  questionTypeOf,
  type AnyQuestionForPlayer,
  type PracticeAnswerResponse,
  type PublicQuizDetail,
  type QuizDetail,
} from '@aquora/contracts';
import { PublicShell } from '../../shells';
import { api, errorMessage, isApiError } from '@aquora/web-core/api';
import { useApiQuery } from '@aquora/web-core/query';
import { useMe, useSession } from '@aquora/web-core/session';
import { P } from '../../routes';
import { tr, useLocaleTag, useT } from '@aquora/web-core/i18n';
import { bPublic } from '@/lib/i18n/messages/b-public';
import { ReportQuizButton } from './ReportQuiz';
import { RateQuiz } from './QuizRating';

type Step = 'intro' | number | 'done';
/** Lựa chọn của người chơi và kết quả máy chủ chấm cho câu đó (đáp án chỉ có sau khi gửi, RB-45). */
type Answer = { choice: number; result: PracticeAnswerResponse | null };

/**
 * Nhãn các lựa chọn của câu chơi được bằng một lần chọn: câu chọn một, thăm dò (options) và Đúng/Sai (0 Đúng,
 * 1 Sai). Dạng khác (nhiều đáp án, điền, sắp xếp, ghép cặp, trả lời mở) màn này chưa có ô trả lời: trả null.
 */
function choiceLabels(
  question: AnyQuestionForPlayer,
  trueFalse: [string, string],
): string[] | null {
  const type = questionTypeOf(question);
  if (type === 'TRUE_FALSE') return trueFalse;
  if ((type === 'SINGLE_CHOICE' || type === 'POLL') && 'options' in question)
    return question.options;
  return null;
}

/**
 * Tự chơi quiz công khai: một mình, không giới hạn thời gian, đáp án đúng hiện ngay sau mỗi câu.
 * Không phải hoạt động (không lượt làm, không báo cáo); kết quả không lưu, chỉ tăng lượt chơi.
 */
export function PracticePage() {
  const { quizId = '' } = useParams();
  const nav = useNavigate();
  const me = useMe();
  const t = useT(bPublic);
  const localeTag = useLocaleTag();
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
  /** Lượt chơi xong vừa gửi (POST /plays): chấm sao phải chờ máy chủ ghi lượt chơi của tài khoản (RB-102). */
  const [played, setPlayed] = useState<Promise<unknown>>(() =>
    Promise.resolve(),
  );
  const quiz = q.data;
  /** Đích focus khi sang câu mới, màn kết quả (tiêu đề) và sau khi chấm (nút Câu tiếp): nút cũ đã gỡ hoặc bị khoá nên
   *  focus rơi về body, người dùng bàn phím phải Tab lại từ đầu trang. */
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  useEffect(() => {
    if (step !== 'intro') headingRef.current?.focus();
  }, [step]);
  const revealedNow =
    typeof step === 'number' && answers[step]?.result ? step : null;
  useEffect(() => {
    if (revealedNow !== null)
      nextRef.current?.querySelector<HTMLElement>('button')?.focus();
  }, [revealedNow]);

  if (q.state === 'loading')
    return (
      <PublicShell width={640}>
        <Card
          aria-busy="true"
          aria-label={t('practice.loading')}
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
          title={t('practice.loadFailed')}
          text={errorMessage(q.error, t('practice.serverDown'))}
          onRetry={q.retry}
        />
      </PublicShell>
    );

  if (!quiz)
    return (
      <PublicShell width={640}>
        <EmptyState
          title={t('practice.notPublicTitle')}
          text={t('practice.notPublicText')}
          action={<Button to={P.explore}>{t('practice.browse')}</Button>}
        />
      </PublicShell>
    );

  const n = quiz.questions.length;
  const correctCount = answers.filter((a) => a?.result?.correct).length;
  // Câu thăm dò, trả lời mở không chấm (RB-17a) và câu chưa có ô trả lời (bỏ qua) không tính vào tỷ lệ đúng.
  const gradedCount = quiz.questions.filter(
    (x) => isGradedType(questionTypeOf(x)) && choiceLabels(x, ['', '']),
  ).length;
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
      toast(tr(bPublic, 'practice.copied'));
      nav(P.quizEdit(copied.id));
    } catch (e) {
      toast(errorMessage(e, tr(bPublic, 'practice.copyFailed')), 'danger');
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
          <span className="cap muted">{t('practice.kicker')}</span>
          <h1 className="h1">{quiz.title}</h1>
          <p className="muted" style={{ fontWeight: 600 }}>
            {t('practice.meta', {
              author: quiz.authorName,
              count: n,
              plays: quiz.plays.toLocaleString(localeTag),
            })}
          </p>
          {quiz.description && <p>{quiz.description}</p>}
          <ul
            className="sm"
            style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            <li>{t('practice.rule1')}</li>
            <li>{t('practice.rule2')}</li>
            <li>{t('practice.rule3')}</li>
          </ul>
          <Button icon={Play} size="lg" full onClick={start}>
            {t('practice.start')}
          </Button>
          {canCopy && (
            <Button
              variant="secondary"
              icon={Copy}
              full
              disabled={copying}
              onClick={() => void copy()}
            >
              {t('practice.copy')}
            </Button>
          )}
          <ReportQuizButton quizId={quiz.id} />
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
          <h1 ref={headingRef} tabIndex={-1} className="h1">
            {t('practice.done')}
          </h1>
          <p className="muted" style={{ fontWeight: 600 }}>
            {quiz.title}
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Stat
              label={t('practice.correct')}
              value={`${correctCount}/${gradedCount}`}
            />
            <Stat
              label={t('practice.score')}
              value={String(correctCount * 100)}
            />
            <Stat
              label={t('practice.accuracy')}
              value={`${gradedCount ? Math.round((correctCount / gradedCount) * 10000) / 100 : 0}%`}
            />
          </div>
          {me ? (
            <RateQuiz
              quizId={quiz.id}
              initial={{
                myRating: quiz.myRating,
                ratingAverage: quiz.ratingAverage,
                ratingCount: quiz.ratingCount,
              }}
              played={played}
            />
          ) : (
            <p className="sm muted">{t('rating.signIn')}</p>
          )}
          <Button icon={RotateCcw} full onClick={start}>
            {t('practice.again')}
          </Button>
          {canCopy && (
            <Button
              variant="secondary"
              icon={Copy}
              full
              disabled={copying}
              onClick={() => void copy()}
            >
              {t('practice.copy')}
            </Button>
          )}
          {!me && (
            <Button variant="secondary" full to={P.login(P.practice(quiz.id))}>
              {t('practice.signInToCopy')}
            </Button>
          )}
          <Button variant="ghost" full to={P.explore}>
            {t('practice.otherQuizzes')}
          </Button>
          <ReportQuizButton quizId={quiz.id} />
        </Card>
      </PublicShell>
    );

  const i = step;
  const qn = quiz.questions[i];
  const answer = answers[i];
  const picked = answer?.choice ?? null;
  const result = answer?.result ?? null;
  const correctIndex = result?.correctIndex ?? null;
  const revealed = result !== null;
  const ungraded = result?.grade === 'UNGRADED';
  const labels = choiceLabels(qn, [t('practice.true'), t('practice.false')]);
  // Chưa có ô trả lời cho dạng này: cho qua câu, không chấm.
  const unsupported = labels === null;
  const stateOf = (k: number): ChoiceState => {
    if (!revealed) return k === picked ? 'selected' : 'default';
    if (ungraded) return k === picked ? 'locked-selected' : 'locked';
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
      toast(errorMessage(e, tr(bPublic, 'practice.sendFailed')), 'danger');
    } finally {
      setSending(false);
    }
  };
  const next = () => {
    if (i + 1 < n) setStep(i + 1);
    else {
      // Chỉ tăng lượt chơi; lỗi không chặn màn kết quả (kết quả không lưu, RB-45).
      const play = api(`/public-quizzes/${quiz.id}/plays`, {
        method: 'POST',
      }).catch(() => undefined);
      setPlayed(play);
      setStep('done');
    }
  };

  return (
    <PublicShell width={640}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="sm md">
          {t('practice.progressOf', { n: i + 1, total: n, title: quiz.title })}
        </span>
        <ProgressBar
          value={((i + 1) / n) * 100}
          label={t('practice.progress')}
        />
      </div>
      <Card style={{ padding: 24 }}>
        <h1 ref={headingRef} id={headingId} tabIndex={-1} className="h2">
          {qn.text}
        </h1>
      </Card>
      <div
        role="group"
        aria-labelledby={headingId}
        style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
      >
        {labels?.map((opt, k) => (
          <Choice
            key={k}
            letter={LETTERS[k % LETTERS.length]}
            label={String.fromCharCode(65 + k)}
            state={stateOf(k)}
            onClick={() => void choose(k)}
          >
            {opt}
          </Choice>
        ))}
      </div>
      {unsupported && <p className="sm muted">{t('practice.unsupported')}</p>}
      {revealed && ungraded && (
        <p className="md" role="status">
          {t('practice.pollNoted')}
        </p>
      )}
      {revealed && !ungraded && correctIndex !== null && (
        <p
          className="md"
          role="status"
          style={{
            color: picked === correctIndex ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {picked === correctIndex
            ? t('practice.right')
            : t('practice.wrong', {
                letter: String.fromCharCode(65 + correctIndex),
              })}
        </p>
      )}
      {revealed && result?.explanation && (
        <Card
          style={{
            padding: 16,
            borderLeft: '4px solid var(--primary)',
            background: 'var(--primary-bg)',
          }}
        >
          <p className="sm md">{t('practice.explanation')}</p>
          <p className="sm" style={{ margin: '6px 0 0' }}>
            {result.explanation}
          </p>
        </Card>
      )}
      <div ref={nextRef}>
        <Button
          full
          size="lg"
          disabled={!revealed && !unsupported}
          onClick={next}
        >
          {i + 1 < n ? t('practice.next') : t('practice.results')}
        </Button>
      </div>
    </PublicShell>
  );
}

export default PracticePage;
