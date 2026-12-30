'use client';

import { useState } from 'react';
import { Clock } from 'lucide-react';
import type { AttemptView } from '@classail/contracts';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from '@classail/web-core/router';
import {
  Button,
  ErrorState,
  IllNotFound,
  Notice,
  Skel,
  StatusBadge,
  toast,
} from '@classail/ui';
import { PageShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { useT } from '@classail/web-core/i18n';
import { DueText } from '../../components/DueDate';
import { spanText, useNow } from '../../lib/dueDate';
import { eDue } from '../../lib/i18n/messages/e-due';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { fetchMyAssignment, isAssignmentNotFound } from './data';
import { usePageName } from '@/lib/pageTitle';

/**
 * S-03 Trước khi làm: Bắt đầu / Tiếp tục; không có quyền khi không thuộc danh sách được giao (RB-19, RB-22).
 * Thông tin bài lấy từ GET /me/assignments/{id} (GET /assignments/{id} chỉ dành cho người giao bài), có cả bài giao
 * bằng link chưa bắt đầu: phải báo giới hạn giờ trước khi đồng hồ chạy (RB-109, SCRUM-415).
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bài không giới hạn thời gian: hạn nộp còn dưới chừng này phút thì báo trước khi bắt đầu. */
const DUE_WARNING_MINUTES = 60;

type Block = 'not-recipient' | 'not-found';

const blockOf = (e: unknown): Block | null =>
  isApiError(e, 'NOT_A_RECIPIENT')
    ? 'not-recipient'
    : isAssignmentNotFound(e)
      ? 'not-found'
      : null;

export function Intro() {
  const { aid = '' } = useParams();
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : undefined;
  const me = useMe();
  const nav = useNavigate();
  const t = useT(cLearner);
  const td = useT(eDue);
  const now = useNow();
  const q = useApiQuery(
    ['my-assignment', aid, me?.id],
    () => fetchMyAssignment(aid),
    { enabled: !!me && !!aid },
  );
  const [starting, setStarting] = useState(false);
  /** Bị từ chối lúc bấm Bắt đầu (bài vừa bị xoá, vừa bị rút khỏi danh sách). */
  const [startBlock, setStartBlock] = useState<Block | null>(null);
  const blocked = startBlock ?? blockOf(q.error);
  const asg = q.data;
  usePageName(asg?.title);

  const home = (
    <Button
      to={tournamentId ? P.tournament(tournamentId) : P.enter}
      variant="secondary"
      full
    >
      {tournamentId ? t('common.backToTournament') : t('common.backHome')}
    </Button>
  );
  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <PageShell
      title={t('intro.fallbackTitle')}
      name={asg?.title}
      parent="home"
      width={640}
      footer={footer}
    >
      {children}
    </PageShell>
  );

  if (q.state === 'loading')
    return shell(
      <>
        {[0, 1].map((i) => (
          <div
            key={i}
            className="card"
            style={{
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <Skel w={170} />
            <Skel w="90%" />
            <Skel w="45%" />
          </div>
        ))}
      </>,
    );
  // Máy chủ trả 403 khi tài khoản không dùng được phần người học (RB-46).
  // Tổ chức bị tạm khoá (RB-116), không có tên trong vòng giải đấu: hiện câu của máy chủ, không sang trang Không có quyền.
  const explained =
    isApiError(q.error, 'ORG_SUSPENDED') ||
    isApiError(q.error, 'NOT_A_TOURNAMENT_PLAYER');
  if (q.state === 'error' && !blocked && q.error?.status === 403 && !explained)
    return <Navigate to={P.forbiddenNeed('learner')} replace />;
  if (q.state === 'error' && !blocked)
    return shell(
      <ErrorState
        title={t('intro.errorTitle')}
        text={explained ? errorMessage(q.error) : t('intro.errorText')}
        onRetry={q.retry}
      />,
      home,
    );

  if (blocked === 'not-found')
    return shell(
      <ErrorState
        illustration={<IllNotFound size={140} />}
        title={t('intro.notFoundTitle')}
        text={t('intro.notFoundText')}
      />,
      home,
    );

  const n = asg?.questionCount ?? 0;
  // Không có thông tin bài (giao cho lớp khác) thì không đoán tên bài hay giới hạn giờ.
  const dueTs = asg?.dueAt ? Date.parse(asg.dueAt) : null;
  // Máy chủ đã có hạn nộp (HN-09): mọi thông tin bài gom vào một thẻ, mỗi mục một dòng.
  const dated = asg?.dueAt !== undefined;
  const facts = asg && dated && (
    <dl className="facts">
      <div>
        <dt>{td('label')}</dt>
        <dd>{asg.dueAt ? <DueText dueAt={asg.dueAt} /> : td('none')}</dd>
      </div>
      <div>
        <dt>{t('intro.fact.timeLimit')}</dt>
        <dd>
          {asg.timeLimitMinutes
            ? t('intro.fact.minutes', { count: asg.timeLimitMinutes })
            : t('intro.fact.noLimit')}
        </dd>
      </div>
      <div>
        <dt>{t('intro.fact.questions')}</dt>
        <dd>{t('intro.fact.questionCount', { count: n })}</dd>
      </div>
      <div>
        <dt>{t('intro.yourAttempt')}</dt>
        <dd>
          {asg.attemptStatus === 'IN_PROGRESS'
            ? t('intro.fact.answered', { done: asg.answeredCount, total: n })
            : t('intro.fact.notStarted')}
        </dd>
      </div>
    </dl>
  );
  const head = asg && (
    <div
      className="card"
      style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          alignItems: 'flex-start',
        }}
      >
        <p className="sm muted">{asg.className ?? t('card.viaLink')}</p>
        <StatusBadge
          kind={asg.status === 'OPEN' ? 'assign-open' : 'assign-closed'}
        />
      </div>
      {facts || (
        <div
          className="sm"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
        >
          <span>
            <span className="md num">{n}</span>{' '}
            {t('intro.questions', { count: n })}
          </span>
          <span>
            {asg.timeLimitMinutes
              ? t('intro.timeLimit', { minutes: asg.timeLimitMinutes })
              : t('intro.noTimeLimit')}
          </span>
        </div>
      )}
    </div>
  );

  if (blocked === 'not-recipient')
    return shell(
      <>
        {head}
        <Notice tone="warning" title={t('intro.otherClassTitle')}>
          {t('intro.otherClassText', {
            list: asg?.className ?? t('intro.assignedList'),
          })}
        </Notice>
      </>,
      <Button to={tournamentId ? P.tournament(tournamentId) : P.enter} full>
        {tournamentId ? t('common.backToTournament') : t('common.backHome')}
      </Button>,
    );

  if (
    asg &&
    (asg.status === 'CLOSED' ||
      asg.attemptStatus === 'SUBMITTED' ||
      asg.attemptStatus === 'AUTO_CLOSED')
  )
    return <Navigate to={P.attemptResult(aid, tournamentId)} replace />;

  const limit = asg?.timeLimitMinutes;
  const doing = asg?.attemptStatus === 'IN_PROGRESS';
  const go = async () => {
    if (doing) {
      nav(P.attemptDo(aid, tournamentId));
      return;
    }
    if (starting) return;
    setStarting(true);
    try {
      // Đã có lượt thì API trả lượt cũ, không tạo thêm (RB-11).
      await api<AttemptView>(`/assignments/${aid}/attempts`, {
        method: 'POST',
      });
      nav(P.attemptDo(aid, tournamentId));
    } catch (e) {
      const block = blockOf(e);
      if (block) setStartBlock(block);
      else if (isApiError(e, 'ORG_ROLE_REQUIRED'))
        nav(P.forbiddenNeed('learner'), { replace: true });
      else toast(errorMessage(e, t('intro.startFailed')), 'danger');
    } finally {
      setStarting(false);
    }
  };
  // Hạn nộp tới trước khi hết giới hạn thời gian, hoặc còn dưới 60 phút: báo số phút thật trước khi bắt đầu (RB-154).
  const left = dueTs === null ? null : dueTs - now;
  const short =
    !doing &&
    left !== null &&
    left > 0 &&
    left < (limit ?? DUE_WARNING_MINUTES) * 60_000;
  const start = (
    <Button full onClick={() => void go()} disabled={starting}>
      {doing ? t('card.continue') : t('card.start')}
    </Button>
  );
  if (dated)
    return shell(
      <>
        {head}
        {short && (
          <Notice
            tone="warning"
            icon={Clock}
            title={t('intro.shortTitle', { span: spanText(left) })}
          >
            {limit
              ? t('intro.shortTextTimed', { minutes: limit })
              : t('intro.shortText')}
          </Notice>
        )}
        <p className="sm muted">
          {doing
            ? t('intro.resumeText')
            : limit
              ? t('intro.onceTimed')
              : t('intro.once')}
        </p>
      </>,
      start,
    );
  return shell(
    <>
      {head}
      <div
        className="card"
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <span className="label">{t('intro.yourAttempt')}</span>
          <StatusBadge
            kind={doing ? 'attempt-in-progress' : 'attempt-not-started'}
          />
        </div>
        {doing ? (
          <span className="sm">
            {t('intro.answeredBefore')}{' '}
            <span className="md num">
              {asg?.answeredCount ?? 0} / {n}
            </span>{' '}
            {t('intro.answeredAfter', { count: n })}
          </span>
        ) : (
          <span className="sm muted">
            {limit
              ? t('intro.startHintTimed', { minutes: limit })
              : t('intro.startHint')}
          </span>
        )}
      </div>
      <Notice tone="info" title={t('intro.oneAttemptTitle')}>
        {doing
          ? t('intro.resumeText')
          : limit
            ? t('intro.startTextTimed')
            : t('intro.startText')}
      </Notice>
    </>,
    start,
  );
}
