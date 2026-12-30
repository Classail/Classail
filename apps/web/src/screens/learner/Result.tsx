'use client';

import {
  POINTS_PER_CORRECT,
  type AttemptResult,
  type AttemptView,
  type MyAssignmentView,
} from '@classail/contracts';
import {
  Navigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import { Check, Minus, X } from 'lucide-react';
import {
  Button,
  EmptyState,
  ErrorState,
  Ic,
  IllPaperBoat,
  Notice,
  Skel,
  SkelCards,
  StatusBadge,
} from '@classail/ui';
import { PageShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { useT } from '@classail/web-core/i18n';
import { cAttempt } from '../../lib/i18n/messages/c-attempt';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import {
  dmy,
  fetchMyAssignment,
  fmtPct,
  hm,
  isAssignmentNotFound,
} from './data';
import { resultAnswerText } from './resultAnswer';
import { usePageName } from '@/lib/pageTitle';

type Loaded =
  /** Không có bài, hoặc bài không giao cho tôi (RB-19). */
  | { kind: 'none' }
  | { kind: 'no-attempt'; row: MyAssignmentView }
  /** Bài còn mở: API trả RESULT_NOT_PUBLISHED (RB-16), lấy lượt để biết đã nộp lúc nào. */
  | { kind: 'pending'; row: MyAssignmentView; attempt: AttemptView }
  | { kind: 'result'; row: MyAssignmentView; result: AttemptResult };

async function loadResult(aid: string): Promise<Loaded> {
  let row: MyAssignmentView;
  try {
    row = await fetchMyAssignment(aid);
  } catch (e) {
    if (
      isAssignmentNotFound(e) ||
      isApiError(e, 'NOT_A_RECIPIENT') ||
      isApiError(e, 'NOT_A_TOURNAMENT_PLAYER')
    )
      return { kind: 'none' };
    throw e;
  }
  if (!row.attemptId) return { kind: 'no-attempt', row };
  try {
    const result = await api<AttemptResult>(
      `/attempts/${row.attemptId}/result`,
    );
    return { kind: 'result', row, result };
  } catch (e) {
    if (!isApiError(e, 'RESULT_NOT_PUBLISHED')) throw e;
    const attempt = await api<AttemptView>(`/attempts/${row.attemptId}`);
    return { kind: 'pending', row, attempt };
  }
}

/** S-06 Chờ công bố (bài còn mở) và S-07 Kết quả cá nhân (bài đã đóng, RB-16/RB-17). Điểm do máy chủ tính. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function Result() {
  const { aid = '' } = useParams();
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : undefined;
  const me = useMe();
  const t = useT(cAttempt);
  const tl = useT(cLearner);
  const q = useApiQuery(
    ['attempt-result', aid, me?.id],
    () => loadResult(aid),
    {
      enabled: !!me && !!aid,
    },
  );
  const d = q.data;
  const asg = d && d.kind !== 'none' ? d.row : undefined;
  usePageName(asg?.title);

  const home = (
    <Button to={tournamentId ? P.tournament(tournamentId) : P.enter} full>
      {tournamentId ? tl('common.backToTournament') : tl('common.backHome')}
    </Button>
  );
  const shell = (
    children: React.ReactNode,
    o: { footer?: React.ReactNode; title?: string } = {},
  ) => (
    <PageShell
      title={t('result.title')}
      name={o.title ?? asg?.title}
      parent="home"
      width={760}
      footer={o.footer}
    >
      {children}
    </PageShell>
  );

  if (q.state === 'loading')
    return shell(
      <>
        <div
          className="card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <Skel w={140} />
          <Skel w={90} />
          <Skel w="60%" />
        </div>
        <SkelCards n={2} />
      </>,
    );
  // GET /me/assignments/{id} trả 403 khi tài khoản không phải Người học trong tổ chức nào (RB-46).
  // Tổ chức bị tạm khoá (RB-116): hiện câu của máy chủ, không sang trang Không có quyền.
  const suspended = isApiError(q.error, 'ORG_SUSPENDED');
  if (q.state === 'error' && q.error?.status === 403 && !suspended)
    return <Navigate to={P.forbiddenNeed('learner')} replace />;
  if (q.state === 'error')
    return shell(
      <ErrorState
        title={t('result.errorTitle')}
        text={suspended ? errorMessage(q.error) : t('result.errorText')}
        onRetry={q.retry}
      />,
    );

  if (!d || d.kind === 'none' || !asg)
    return shell(
      <Notice tone="warning" title={t('result.forbiddenTitle')}>
        {t('result.forbiddenText')}
      </Notice>,
      { footer: home },
    );

  if (
    asg.status === 'OPEN' &&
    (d.kind === 'no-attempt' ||
      (d.kind === 'pending' && d.attempt.status === 'IN_PROGRESS'))
  )
    return <Navigate to={P.attempt(aid, tournamentId)} replace />;

  if (d.kind === 'pending') {
    const att = d.attempt;
    // S-06: đã nộp, chờ công bố. Không điểm, không tín hiệu đúng/sai.
    return shell(
      <>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            textAlign: 'center',
            padding: '24px 0 8px',
          }}
        >
          <div style={{ marginBottom: 8 }}>
            <IllPaperBoat size={128} />
          </div>
          <h2 className="h3">{t('result.submittedTitle')}</h2>
          <p className="muted" style={{ maxWidth: 360 }}>
            {t('result.submittedText')}
          </p>
        </div>
        <div
          className="card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {[
            [
              t('result.rowAssignment'),
              <span key="a" className="md">
                {asg.title}
              </span>,
            ],
            [
              t('result.rowSubmittedAt'),
              <span key="b" className="md num">
                {att?.submittedAt
                  ? `${hm(att.submittedAt)} · ${dmy(att.submittedAt)}`
                  : '—'}
              </span>,
            ],
            [
              t('result.rowAttempt'),
              <StatusBadge key="c" kind="attempt-submitted" />,
            ],
          ].map(([k, v], i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <span className="sm muted">{k}</span>
              {v}
            </div>
          ))}
        </div>
      </>,
      { footer: home, title: asg.title },
    );
  }

  // S-07: bài đã đóng
  if (d.kind !== 'result')
    return shell(
      <div className="card">
        <EmptyState
          title={t('result.notTakenTitle')}
          text={t('result.notTakenText')}
          action={home}
        />
      </div>,
    );

  const res = d.result;
  const gradedQuestionCount = res.gradedQuestionCount ?? res.questionCount;
  const blank = res.items.filter(
    (it) =>
      it.grade === 'BLANK' || (it.grade === undefined && it.choice === null),
  ).length;
  const wrong = res.items.filter(
    (it) =>
      it.grade === 'WRONG' ||
      (it.grade === undefined &&
        it.choice !== null &&
        it.choice !== undefined &&
        it.choice !== it.correctIndex),
  ).length;
  return shell(
    <>
      <div
        className="card"
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            alignItems: 'flex-start',
          }}
        >
          <span className="sm muted">
            {t('result.closedSuffix', {
              where: asg.className ?? tl('card.viaLink'),
            })}
          </span>
          <StatusBadge
            kind={
              res.status !== 'AUTO_CLOSED'
                ? 'attempt-submitted'
                : res.closeReason === 'DUE_DATE'
                  ? 'attempt-due-closed'
                  : 'attempt-auto-closed'
            }
          />
        </div>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display num">
              {res.score}
              <span className="h3 muted">
                /{gradedQuestionCount * POINTS_PER_CORRECT}
              </span>
            </span>
            <span className="sm muted">{t('result.points')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display num">{fmtPct(res.accuracy)}</span>
            <span className="sm muted">{t('result.accuracy')}</span>
          </div>
        </div>
        <div
          className="sm"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
        >
          <span className="md">
            {t('result.correctCount', { count: res.correctCount })}
          </span>
          <span className="md">{t('result.wrongCount', { count: wrong })}</span>
          <span className="muted md">
            {t('result.blankCount', { count: blank })}
          </span>
        </div>
        {res.status === 'AUTO_CLOSED' && (
          <Notice
            tone="warning"
            title={t(
              res.closeReason === 'DUE_DATE'
                ? 'result.dueClosedTitle'
                : 'result.autoClosedTitle',
            )}
          >
            {t('result.autoClosedText')}
          </Notice>
        )}
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <span className="label">{t('result.review')}</span>
        </div>
        <ul>
          {res.items.map((qn, i) => {
            const v = qn.choice;
            const blank =
              qn.grade === 'BLANK' || (qn.grade === undefined && v === null);
            const ok =
              qn.grade === 'CORRECT' ||
              (qn.grade === undefined && v !== null && v === qn.correctIndex);
            const ungraded = qn.grade === 'UNGRADED';
            const status = ungraded
              ? t('result.ungraded')
              : blank
                ? t('result.blank')
                : ok
                  ? t('result.correct')
                  : t('result.wrong');
            const answerText = resultAnswerText(qn, {
              true: t('editor.true'),
              false: t('editor.false'),
            });
            return (
              <li
                key={qn.index}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  padding: '12px 16px',
                  borderBottom:
                    i < res.items.length - 1
                      ? '1px solid var(--border)'
                      : undefined,
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    flex: 'none',
                    borderRadius: 999,
                    background: ungraded
                      ? 'var(--surface)'
                      : blank
                        ? 'var(--muted)'
                        : ok
                          ? 'var(--success-bg)'
                          : 'var(--danger-bg)',
                    color: ungraded
                      ? 'var(--muted-foreground)'
                      : blank
                        ? 'var(--muted-foreground)'
                        : ok
                          ? 'var(--success)'
                          : 'var(--danger)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ic
                    i={ungraded ? Minus : blank ? Minus : ok ? Check : X}
                    size={16}
                  />
                </span>
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <span className="sm md">
                    {t('result.questionLine', {
                      n: qn.index + 1,
                      text: qn.text,
                    })}
                  </span>
                  <span className="cap muted">
                    {t('result.yourAnswer', { answer: answerText })}
                  </span>
                  {!ok && !ungraded && qn.correctAnswer && (
                    <span className="cap" style={{ color: 'var(--success)' }}>
                      {t('result.correctPublished')}
                    </span>
                  )}
                  {qn.explanation && (
                    <span className="cap" style={{ color: 'var(--primary)' }}>
                      {t('result.explanation', { text: qn.explanation })}
                    </span>
                  )}
                </span>
                <span className="label" style={{ whiteSpace: 'nowrap' }}>
                  {status}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </>,
  );
}
