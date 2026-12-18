'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate, useParams } from '@classail/web-core/router';
import {
  CircleAlert,
  CircleCheck,
  Copy,
  Info,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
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
  TextArea,
  TextField,
  toast,
  type ChoiceState,
} from '@classail/ui';
import {
  POINTS_PER_CORRECT,
  isGradedType,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionForPlayer,
  type PracticeAnswerResponse,
  type PublicQuizDetail,
  type QuizDetail,
} from '@classail/contracts';
import { PublicShell } from '../../shells';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe, useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { bPublic } from '@/lib/i18n/messages/b-public';
import { OrderingList } from '../live/OrderingList';
import { correctAnswerText } from '../live/outcome';
import { ReportQuizButton } from './ReportQuiz';
import { RateQuiz } from './QuizRating';
import { useIsMobile } from '../../lib/useIsMobile';
import styles from './practice.module.css';

type Step = 'intro' | number | 'done';
/** Câu trả lời người chơi đã gửi và kết quả máy chủ chấm (đáp án chỉ có sau khi gửi, RB-45). */
type Answer = { value: AnswerValue; result: PracticeAnswerResponse | null };

/** Ba dạng chọn một chạm gửi ngay; năm dạng còn lại cần nút gửi riêng trước khi hiện "Câu tiếp". */
function isSingleTap(question: AnyQuestionForPlayer): boolean {
  const type = questionTypeOf(question);
  return type === 'SINGLE_CHOICE' || type === 'TRUE_FALSE' || type === 'POLL';
}

/**
 * Ô trả lời cho đủ 8 dạng câu ở trang tự chơi (RB-02a..h). Gắn `key={`${run}-${question.index}`}` để đổi câu cùng
 * dạng hoặc bấm Chơi lại không rò rỉ dữ liệu nháp; khi rớt mạng ở câu nhiều bước, giữ nguyên nháp để gửi lại.
 */
function PracticeAnswerEditor({
  question,
  headingId,
  answer,
  sending,
  onSubmit,
}: {
  question: AnyQuestionForPlayer;
  headingId: string;
  answer: Answer | null;
  sending: boolean;
  onSubmit: (value: AnswerValue) => void;
}) {
  const t = useT(bPublic);
  const hintId = useId();
  // Điện thoại: các lựa chọn cách nhau 12px để bốn đáp án và nút Câu tiếp vừa một màn (P-02 · 360).
  const choiceGap = useIsMobile(768) ? 12 : 20;
  const [choices, setChoices] = useState<number[]>([]);
  const [text, setText] = useState('');
  const [order, setOrder] = useState<number[]>(() =>
    question.type === 'ORDERING' ? question.items.map((_, idx) => idx) : [],
  );
  const [matches, setMatches] = useState<(number | null)[]>(() =>
    question.type === 'MATCHING' ? question.left.map(() => null) : [],
  );

  const type = questionTypeOf(question);
  const result = answer?.result ?? null;
  const revealed = result !== null;
  const ungraded = result?.grade === 'UNGRADED';
  const disabled = revealed || sending;

  if (type === 'SINGLE_CHOICE' || type === 'TRUE_FALSE' || type === 'POLL') {
    const labels =
      type === 'TRUE_FALSE'
        ? [t('practice.true'), t('practice.false')]
        : 'options' in question
          ? question.options
          : [];
    const picked =
      answer && 'choice' in answer.value ? answer.value.choice : null;
    const correctIndex =
      result?.correctIndex ??
      (result?.correctAnswer && 'choice' in result.correctAnswer
        ? result.correctAnswer.choice
        : null);
    const stateOf = (k: number): ChoiceState => {
      if (!revealed) return k === picked ? 'selected' : 'default';
      if (ungraded) return k === picked ? 'locked-selected' : 'locked';
      if (k === correctIndex) return 'correct';
      if (k === picked) return 'wrong';
      return 'locked';
    };
    return (
      <div
        role="group"
        aria-labelledby={headingId}
        style={{ display: 'flex', flexDirection: 'column', gap: choiceGap }}
      >
        {labels.map((opt, k) => (
          <Choice
            key={k}
            letter={LETTERS[k % LETTERS.length]}
            label={String.fromCharCode(65 + k)}
            state={stateOf(k)}
            disabled={sending}
            onClick={() => onSubmit({ choice: k })}
          >
            {opt}
          </Choice>
        ))}
      </div>
    );
  }

  if (question.type === 'MULTIPLE_CHOICE') {
    const picked =
      answer && 'choices' in answer.value ? answer.value.choices : choices;
    const expected =
      result?.correctAnswer && 'choices' in result.correctAnswer
        ? result.correctAnswer.choices
        : [];
    const stateOf = (k: number): ChoiceState => {
      if (!revealed) return picked.includes(k) ? 'selected' : 'default';
      if (expected.includes(k)) return 'correct';
      if (picked.includes(k)) return 'wrong';
      return 'locked';
    };
    const toggle = (k: number) => {
      if (disabled) return;
      setChoices((previous) =>
        previous.includes(k)
          ? previous.filter((value) => value !== k)
          : [...previous, k].sort((a, b) => a - b),
      );
    };
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p id={hintId} className="sm muted">
          {t('practice.multiHint')}
        </p>
        <div
          role="group"
          aria-labelledby={headingId}
          aria-describedby={hintId}
          style={{ display: 'flex', flexDirection: 'column', gap: choiceGap }}
        >
          {question.options.map((opt, k) => (
            <Choice
              key={k}
              letter={LETTERS[k % LETTERS.length]}
              label={String.fromCharCode(65 + k)}
              state={stateOf(k)}
              disabled={sending}
              onClick={() => toggle(k)}
            >
              {opt}
            </Choice>
          ))}
        </div>
        {!revealed && (
          <Button
            size="lg"
            full
            disabled={sending || choices.length === 0}
            onClick={() => onSubmit({ choices })}
          >
            {t('practice.submitAnswer')}
          </Button>
        )}
      </div>
    );
  }

  if (question.type === 'FILL_IN') {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled && text.trim()) onSubmit({ text });
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <TextField
          label={t('practice.answerLabel')}
          placeholder={t('practice.answerPlaceholder')}
          inputMode={question.numeric ? 'decimal' : 'text'}
          maxLength={1000}
          value={text}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
        />
        {!revealed && (
          <Button
            type="submit"
            size="lg"
            full
            disabled={sending || !text.trim()}
          >
            {t('practice.submitAnswer')}
          </Button>
        )}
      </form>
    );
  }

  if (question.type === 'ORDERING') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p id={hintId} className="sm muted">
          {t('practice.orderHint')}
        </p>
        <OrderingList
          items={question.items}
          order={order}
          onChange={setOrder}
          disabled={disabled}
          describedBy={hintId}
        />
        {!revealed && (
          <Button
            size="lg"
            full
            disabled={sending}
            onClick={() => onSubmit({ order })}
          >
            {t('practice.submitAnswer')}
          </Button>
        )}
      </div>
    );
  }

  if (question.type === 'MATCHING') {
    const incomplete = matches.some((value) => value === null);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p id={hintId} className="sm muted">
          {t('practice.matchHint')}
        </p>
        {question.left.map((left, index) => (
          <label className="field" key={index}>
            <span
              id={`${hintId}-left-${index}`}
              className="label"
              style={{ overflowWrap: 'anywhere' }}
            >
              {left}
            </span>
            {/* Tên của ô chọn chỉ là vế trái, không lẫn chữ của lựa chọn đang chọn. */}
            <select
              className="input"
              aria-labelledby={`${hintId}-left-${index}`}
              aria-describedby={hintId}
              disabled={disabled}
              value={matches[index] ?? ''}
              onChange={(event) =>
                setMatches((previous) =>
                  previous.map((value, position) =>
                    position === index
                      ? event.target.value === ''
                        ? null
                        : Number(event.target.value)
                      : value,
                  ),
                )
              }
            >
              <option value="">{t('practice.choosePair')}</option>
              {question.right.map((right, option) => (
                <option
                  key={option}
                  value={option}
                  disabled={matches.some(
                    (value, position) => position !== index && value === option,
                  )}
                >
                  {right}
                </option>
              ))}
            </select>
          </label>
        ))}
        {!revealed && (
          <Button
            size="lg"
            full
            disabled={sending || incomplete}
            onClick={() => onSubmit({ matches })}
          >
            {t('practice.submitAnswer')}
          </Button>
        )}
      </div>
    );
  }

  // OPEN_ENDED (RB-02h, RB-17a)
  if (question.type === 'OPEN_ENDED') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <TextArea
          label={t('practice.answerLabel')}
          placeholder={t('practice.answerPlaceholder')}
          rows={5}
          maxLength={question.maxLength}
          value={text}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
        />
        <p className="cap muted">
          {t('practice.chars', { count: text.length, max: question.maxLength })}
        </p>
        {!revealed && (
          <Button
            size="lg"
            full
            disabled={sending || !text.trim()}
            onClick={() => onSubmit({ text })}
          >
            {t('practice.submitOpenEnded')}
          </Button>
        )}
      </div>
    );
  }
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
  // Điện thoại (P-02 · 360, chốt 16/12/2026): nút nằm dưới thẻ, nút Câu tiếp dính ở đáy màn.
  const phone = useIsMobile(768);
  // Route mở; đã đăng nhập thì vẫn gửi header để máy chủ chặn tài khoản quản trị (REGULAR_ACCOUNT_ONLY, RB-43).
  const q = useApiQuery(
    ['public-quiz', quizId],
    () => api<PublicQuizDetail>(`/public-quizzes/${quizId}`),
    { enabled: !!quizId },
  );
  const setMode = useSession((s) => s.setMode);
  const [step, setStep] = useState<Step>('intro');
  /** Đếm lượt bắt đầu để reset sạch trạng thái nháp của câu hỏi khi bấm Chơi lại. */
  const [run, setRun] = useState(0);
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
      <PublicShell width={640} guestNavOnPhone={false}>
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
      <PublicShell width={640} guestNavOnPhone={false}>
        <ErrorState
          title={t('practice.loadFailed')}
          text={errorMessage(q.error, t('practice.serverDown'))}
          onRetry={q.retry}
        />
      </PublicShell>
    );

  if (!quiz)
    return (
      <PublicShell width={640} guestNavOnPhone={false}>
        <EmptyState
          title={t('practice.notPublicTitle')}
          text={t('practice.notPublicText')}
          action={<Button to={P.explore}>{t('practice.browse')}</Button>}
        />
      </PublicShell>
    );

  const n = quiz.questions.length;
  const correctCount = answers.filter((a) => a?.result?.correct).length;
  // Chỉ câu thăm dò và trả lời mở không chấm (RB-17a); mọi dạng có chấm đều vào mẫu số kết quả (AC-18).
  const gradedCount = quiz.questions.filter((x) =>
    isGradedType(questionTypeOf(x)),
  ).length;
  // Hợp đồng không trả chủ quiz; máy chủ cho nhân bản cả quiz của mình lẫn quiz công khai (RB-45).
  const canCopy = !!me && me.modes.includes('teacher');

  const start = () => {
    setRun((r) => r + 1);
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

  if (step === 'intro') {
    const introActions = (
      <>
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
      </>
    );
    return (
      <PublicShell width={640} guestNavOnPhone={false}>
        <Card
          style={{
            padding: phone ? 24 : 28,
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
            className={phone ? styles.rules : 'sm'}
            style={
              phone
                ? undefined
                : { display: 'flex', flexDirection: 'column', gap: 4 }
            }
          >
            <li>{t('practice.rule1')}</li>
            <li>{t('practice.rule2')}</li>
            <li>{t('practice.rule3')}</li>
          </ul>
          {!phone && introActions}
        </Card>
        {phone && introActions}
      </PublicShell>
    );
  }

  if (step === 'done') {
    const doneActions = (
      <>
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
      </>
    );
    return (
      <PublicShell width={640} guestNavOnPhone={false}>
        <Card
          className={phone ? styles.doneCard : undefined}
          style={{
            padding: phone ? 24 : 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            alignItems: 'stretch',
          }}
        >
          {!phone && (
            <span
              style={{ color: 'var(--primary)', display: 'inline-flex' }}
              aria-hidden="true"
            >
              <Ic i={Trophy} size={36} />
            </span>
          )}
          <h1 ref={headingRef} tabIndex={-1} className="h1">
            {t('practice.done')}
          </h1>
          <p className="muted" style={{ fontWeight: 600 }}>
            {quiz.title}
          </p>
          <div
            className={phone ? styles.stats : undefined}
            style={
              phone ? undefined : { display: 'flex', gap: 12, flexWrap: 'wrap' }
            }
          >
            <Stat
              label={t('practice.correct')}
              value={`${correctCount}/${gradedCount}`}
            />
            <Stat
              label={t('practice.score')}
              value={String(correctCount * POINTS_PER_CORRECT)}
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
          {!phone && doneActions}
        </Card>
        {phone && doneActions}
      </PublicShell>
    );
  }

  const i = step;
  const qn = quiz.questions[i];
  const qnType = questionTypeOf(qn);
  const singleTap = isSingleTap(qn);
  const answer = answers[i] ?? null;
  const result = answer?.result ?? null;
  const revealed = result !== null;
  const ungraded = result?.grade === 'UNGRADED';
  const correctAnswer =
    result?.correctAnswer ??
    (result?.correctIndex !== null && result?.correctIndex !== undefined
      ? { choice: result.correctIndex }
      : null);
  const correctText = correctAnswer
    ? correctAnswerText(qn, correctAnswer, {
        true: t('practice.true'),
        false: t('practice.false'),
      })
    : '';

  const submitAnswer = async (value: AnswerValue) => {
    if (revealed || sending) return;
    setSending(true);
    if (singleTap) {
      setAnswers((a) =>
        a.map((x, j) => (j === i ? { value, result: null } : x)),
      );
    }
    try {
      const res = await api<PracticeAnswerResponse>(
        `/public-quizzes/${quiz.id}/practice-answers`,
        {
          method: 'POST',
          body: { questionIndex: qn.index, response: value },
        },
      );
      setAnswers((a) =>
        a.map((x, j) => (j === i ? { value, result: res } : x)),
      );
    } catch (e) {
      // Câu 1 chạm bỏ lựa chọn để chọn lại; câu nhiều bước giữ nguyên bản nháp trong editor.
      if (singleTap) {
        setAnswers((a) => a.map((x, j) => (j === i ? null : x)));
      }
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
    <PublicShell width={640} guestNavOnPhone={false}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="sm md">
          {t('practice.progressOf', { n: i + 1, total: n, title: quiz.title })}
        </span>
        <ProgressBar
          value={((i + 1) / n) * 100}
          label={t('practice.progress')}
        />
      </div>
      {phone ? (
        <h1
          ref={headingRef}
          id={headingId}
          tabIndex={-1}
          className={styles.question}
        >
          {qn.text}
        </h1>
      ) : (
        <Card style={{ padding: 24 }}>
          <h1 ref={headingRef} id={headingId} tabIndex={-1} className="h2">
            {qn.text}
          </h1>
        </Card>
      )}
      <PracticeAnswerEditor
        key={`${run}-${qn.index}`}
        question={qn}
        headingId={headingId}
        answer={answer}
        sending={sending}
        onSubmit={(value) => void submitAnswer(value)}
      />
      {revealed && ungraded && (
        <p className={phone ? `md ${styles.verdict}` : 'md'} role="status">
          {phone && <Ic i={Info} size={20} />}
          <span>
            {qnType === 'OPEN_ENDED'
              ? t('practice.openEndedNoted')
              : t('practice.pollNoted')}
          </span>
        </p>
      )}
      {revealed && !ungraded && (
        <p
          className={
            phone
              ? `md ${styles.verdict} ${result.correct ? styles.verdictRight : styles.verdictWrong}`
              : 'md'
          }
          role="status"
          style={
            phone
              ? undefined
              : { color: result.correct ? 'var(--success)' : 'var(--danger)' }
          }
        >
          {/* Điện thoại: hộp nền kèm biểu tượng ✓ / ! để kết quả không chỉ dựa vào màu. */}
          {phone && (
            <Ic i={result.correct ? CircleCheck : CircleAlert} size={20} />
          )}
          <span>
            {result.correct
              ? t('practice.right')
              : correctText
                ? t('practice.wrong', { answer: correctText })
                : t('practice.wrongFallback')}
          </span>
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
      {(singleTap || revealed) && (
        <div ref={nextRef} className={phone ? styles.nextBar : undefined}>
          <Button full size="lg" disabled={!revealed} onClick={next}>
            {i + 1 < n ? t('practice.next') : t('practice.results')}
          </Button>
        </div>
      )}
      {/* Chừa chỗ cho thanh Câu tiếp cố định ở đáy màn điện thoại. */}
      {phone && (singleTap || revealed) && (
        <div aria-hidden="true" className={styles.nextSpacer} />
      )}
    </PublicShell>
  );
}

export default PracticePage;
