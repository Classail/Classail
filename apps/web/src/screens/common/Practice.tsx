'use client';

import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from '@classail/web-core/router';
import { Copy, Play, RotateCcw, Trophy } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ic,
  Skel,
  Stat,
  toast,
} from '@classail/ui';
import {
  POINTS_PER_CORRECT,
  isGradedType,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionForPlayer,
  type PracticeAnswerResponse,
  type PublicQuizDetail,
  type QuestionImage,
  type QuizDetail,
} from '@classail/contracts';
import { PublicShell } from '../../shells';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { isAdminAccount, useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { bPublic } from '@/lib/i18n/messages/b-public';
import { useIsMobile } from '../../lib/useIsMobile';
import {
  LiveAnswerEditor,
  ScoreChip,
  StageBar,
  StageFooter,
  StageFrame,
  StageHeader,
  VerdictLine,
  isChoiceQuestion,
  type AnswerVerdict,
} from '../live/common';
import { correctAnswerText } from '../live/outcome';
import liveStyles from '../live/live.module.css';
import { ReportQuizButton } from './ReportQuiz';
import { RateQuiz } from './QuizRating';
import styles from './practice.module.css';
import { QuestionImageSurroundings, fileOf } from '@/components/QuestionImage';
import { usePageName } from '@/lib/pageTitle';

type Step = 'intro' | number | 'done';
/** Câu trả lời người chơi đã gửi và kết quả máy chủ chấm (đáp án chỉ có sau khi gửi, RB-45). */
type Answer = { value: AnswerValue; result: PracticeAnswerResponse | null };

/** Ba dạng chọn một chạm là chấm ngay; năm dạng còn lại có nút gửi riêng trước khi hiện "Câu tiếp". */
function isSingleTap(question: AnyQuestionForPlayer): boolean {
  const type = questionTypeOf(question);
  return type === 'SINGLE_CHOICE' || type === 'TRUE_FALSE' || type === 'POLL';
}

/** Chữ cái của lựa chọn thứ `index` (A, B…); câu Đúng/Sai dùng chữ "Đúng", "Sai". */
function choiceName(
  question: AnyQuestionForPlayer,
  index: number,
  labels: { true: string; false: string },
): string {
  if (question.type === 'TRUE_FALSE')
    return index === 0 ? labels.true : labels.false;
  return String.fromCharCode(65 + index);
}

/**
 * Tự chơi quiz công khai: một mình, không giới hạn thời gian, đáp án đúng hiện ngay sau mỗi câu.
 * Không phải hoạt động (không lượt làm, không báo cáo); kết quả không lưu, chỉ tăng lượt chơi.
 */
export function PracticePage() {
  /** Slug của quiz (RB-152), hoặc id ở link gửi từ trước. */
  const { slug = '' } = useParams();
  const nav = useNavigate();
  const me = useMe();
  const t = useT(bPublic);
  const localeTag = useLocaleTag();
  // Điện thoại (chốt 16/12/2026): màn Bắt đầu và Hoàn thành đặt nút dưới thẻ (dưới 768px).
  const phone = useIsMobile(768);
  // Màn câu hỏi theo khung Phòng Live: bản gọn dưới 1024px như Phòng Live.
  const mobile = useIsMobile();
  // Route mở; đã đăng nhập thì vẫn gửi header để máy chủ chặn tài khoản quản trị (REGULAR_ACCOUNT_ONLY, RB-43).
  const q = useApiQuery(
    ['public-quiz', slug],
    () => api<PublicQuizDetail>(`/public-quizzes/${slug}`),
    { enabled: !!slug },
  );
  /**
   * URL ảnh hết hạn: chỉ nhận URL mới của đúng ảnh đó. Tác giả có thể vừa xuất bản bản khác, câu đang chơi giữ nguyên.
   * Máy chủ chưa đọc được địa chỉ ảnh thì trả `about:invalid`, không so được: lấy ảnh cùng chỗ của đúng câu đó.
   */
  const renewImages = async () => {
    const latest = await api<PublicQuizDetail>(`/public-quizzes/${slug}`);
    const fresh = new Map<string, QuestionImage>();
    for (const x of latest.questions)
      for (const image of [x.image, ...(x.optionImages ?? [])])
        if (image) fresh.set(fileOf(image.url), image);
    const renew = (
      image: QuestionImage | null | undefined,
      same?: QuestionImage | null,
    ) => {
      const next =
        image &&
        (image.url === 'about:invalid' ? same : fresh.get(fileOf(image.url)));
      return next
        ? { ...image, url: next.url, urlExpiresAt: next.urlExpiresAt }
        : (image ?? null);
    };
    q.setData((d = latest) => ({
      ...d,
      questions: d.questions.map((x) => {
        const same = latest.questions.find(
          (y) => y.index === x.index && y.text === x.text,
        );
        return {
          ...x,
          image: renew(x.image, same?.image),
          optionImages:
            x.optionImages?.map((image, i) =>
              renew(image, same?.optionImages?.[i]),
            ) ?? null,
        };
      }),
    }));
  };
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
  usePageName(quiz?.title);
  // Mở bằng link cũ dạng id: đổi địa chỉ sang slug, không tải lại trang và không thêm bước Quay lại (RB-152).
  const address = quiz?.slug;
  useEffect(() => {
    if (address && address !== slug)
      window.history.replaceState(
        null,
        '',
        P.practice(address) + window.location.search + window.location.hash,
      );
  }, [address, slug]);
  /** Đích focus khi sang câu mới, màn kết quả (tiêu đề) và sau khi chấm (nút Câu tiếp): nút cũ đã gỡ hoặc bị khoá nên
   *  focus rơi về body, người dùng bàn phím phải Tab lại từ đầu trang. */
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step !== 'intro') headingRef.current?.focus({ preventScroll: true });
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
          action={
            <Button to={P.publicQuizzes()}>{t('practice.browse')}</Button>
          }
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
  const canCopy = !!me && !isAdminAccount(me);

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
        <ReportQuizButton quizId={quiz.id} slug={quiz.slug} />
      </>
    );
    return (
      <PublicShell width={640}>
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
          <Button
            variant="secondary"
            full
            to={P.login(P.practice(quiz.slug ?? quiz.id))}
          >
            {t('practice.signInToCopy')}
          </Button>
        )}
        <Button variant="ghost" full to={P.publicQuizzes()}>
          {t('practice.otherQuizzes')}
        </Button>
        <ReportQuizButton quizId={quiz.id} slug={quiz.slug} />
      </>
    );
    return (
      <PublicShell width={640}>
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
  const choiceQuestion = isChoiceQuestion(qn);
  const answer = answers[i] ?? null;
  const result = answer?.result ?? null;
  const revealed = result !== null;
  const ungraded = result?.grade === 'UNGRADED';
  const tfLabels = { true: t('practice.true'), false: t('practice.false') };
  const correctAnswer =
    result?.correctAnswer ??
    (result?.correctIndex !== null && result?.correctIndex !== undefined
      ? { choice: result.correctIndex }
      : null);
  const pickedChoices: number[] | undefined = !answer
    ? undefined
    : 'choices' in answer.value
      ? answer.value.choices
      : 'choice' in answer.value
        ? [answer.value.choice]
        : undefined;
  // Câu lựa chọn nói đáp án đúng bằng chữ cái (B; A, C); câu Đúng/Sai bằng chữ; dạng khác bằng nội dung đáp án.
  const correctText = !correctAnswer
    ? ''
    : choiceQuestion && 'choice' in correctAnswer
      ? choiceName(qn, correctAnswer.choice, tfLabels)
      : choiceQuestion && 'choices' in correctAnswer
        ? correctAnswer.choices
            .map((index) => choiceName(qn, index, tfLabels))
            .join(', ')
        : correctAnswerText(qn, correctAnswer, tfLabels);
  /** Nhãn trên ô sau khi chấm: ô đúng "✓ Đúng", ô đã chọn mà sai "✗ Bạn chọn"; ô còn lại mờ (không nhãn). */
  const verdicts: (AnswerVerdict | null)[] | undefined =
    revealed && !ungraded && choiceQuestion && pickedChoices
      ? Array.from(
          {
            length:
              qn.type === 'TRUE_FALSE'
                ? 2
                : 'options' in qn
                  ? qn.options.length
                  : 0,
          },
          (_, k): AnswerVerdict | null => {
            const expected = !correctAnswer
              ? null
              : 'choice' in correctAnswer
                ? [correctAnswer.choice]
                : 'choices' in correctAnswer
                  ? correctAnswer.choices
                  : null;
            if (expected) {
              if (expected.includes(k)) return 'ok';
              return pickedChoices.includes(k) ? 'bad' : null;
            }
            // Máy chủ không trả đáp án đúng: chỉ ô đã chọn có nhãn theo kết quả chấm.
            if (!pickedChoices.includes(k)) return null;
            return result.correct ? 'ok' : 'bad';
          },
        )
      : undefined;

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

  const explanation = revealed && result.explanation && (
    <p className={liveStyles.footExplain} tabIndex={0}>
      <b>{t('practice.explanation')}:</b> <span>{result.explanation}</span>
    </p>
  );
  const resultLine = !revealed ? null : ungraded ? (
    <VerdictLine
      tone="info"
      title={
        qnType === 'OPEN_ENDED'
          ? t('practice.openEndedNoted')
          : t('practice.pollNoted')
      }
    />
  ) : result.correct ? (
    <VerdictLine tone="ok" title={t('practice.right')} />
  ) : (
    <VerdictLine
      tone="bad"
      title={t('practice.wrongTitle')}
      detail={
        correctText
          ? t('practice.wrongAnswer', { answer: correctText })
          : undefined
      }
    />
  );
  // Câu nhiều đáp án chưa gửi: chân trang của Phòng Live ("Đã chọn A, C…" và nút gửi). Câu còn lại: vùng status giữ
  // chỗ, trước khi chấm là gợi ý, sau khi chấm là kết quả và nút "Câu tiếp".
  const footer =
    qn.type === 'MULTIPLE_CHOICE' && !revealed ? undefined : (
      <StageFooter
        compact={mobile}
        action={
          revealed ? (
            <div ref={nextRef}>
              <Button size={mobile ? 'md' : 'lg'} full onClick={next}>
                {i + 1 < n ? t('practice.next') : t('practice.results')}
              </Button>
            </div>
          ) : undefined
        }
      >
        {revealed ? (
          <>
            {resultLine}
            {explanation}
          </>
        ) : singleTap ? (
          t('practice.pickHint')
        ) : (
          t('practice.checkHint')
        )}
      </StageFooter>
    );
  const count = t('practice.questionOf', { n: i + 1, total: n });
  const chip = (
    <ScoreChip>{t('practice.correctCount', { count: correctCount })}</ScoreChip>
  );

  return (
    <StageFrame compact={mobile}>
      <StageHeader
        compact={mobile}
        title={
          mobile ? quiz.title : t('practice.soloTitle', { title: quiz.title })
        }
        role={me ? undefined : 'guest'}
      >
        {!mobile && (
          <>
            <span className={liveStyles.qCount}>{count}</span>
            {chip}
          </>
        )}
      </StageHeader>
      <StageBar
        now={i + 1}
        max={n}
        label={t('practice.progressLabel', { n: i + 1, total: n })}
      />
      <QuestionImageSurroundings value={{ reload: renewImages }}>
        <LiveAnswerEditor
          key={`${run}-${qn.index}`}
          question={qn}
          heading={
            <h1 ref={headingRef} tabIndex={-1} className={liveStyles.qText}>
              {qn.text}
            </h1>
          }
          before={
            mobile ? (
              <div className={liveStyles.qMeta}>
                <span className={liveStyles.qCount}>
                  {t('practice.questionOfSolo', { n: i + 1, total: n })}
                </span>
                {chip}
              </div>
            ) : undefined
          }
          initial={[]}
          locked={revealed}
          busy={sending}
          footer={footer}
          compact={mobile}
          instant={singleTap}
          submitOnEnter
          picked={singleTap || revealed ? (pickedChoices ?? []) : undefined}
          verdicts={verdicts}
          verdictLabels={{
            ok: t('practice.verdictOk'),
            bad: t('practice.verdictPicked'),
          }}
          onSubmit={(value) => void submitAnswer(value)}
        />
      </QuestionImageSurroundings>
    </StageFrame>
  );
}

export default PracticePage;
