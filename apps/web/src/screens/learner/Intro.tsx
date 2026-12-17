'use client';

import { useState } from 'react';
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
import { LearnerShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { useT } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { findMyAssignment } from './data';

/**
 * S-03 Trước khi làm: Bắt đầu / Tiếp tục; không có quyền khi không thuộc danh sách được giao (RB-19, RB-22).
 * Thông tin bài lấy từ GET /me/assignments (GET /assignments/{id} chỉ dành cho người giao bài). Bài giao bằng link
 * chưa bắt đầu chưa có trong danh sách: chỉ biết được bài khi bấm Bắt đầu (POST /assignments/{id}/attempts).
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function Intro() {
  const { aid = '' } = useParams();
  const [sp] = useSearchParams();
  const rawTid = sp.get('tournamentId');
  const tournamentId = rawTid && UUID_RE.test(rawTid) ? rawTid : undefined;
  const me = useMe();
  const nav = useNavigate();
  const t = useT(cLearner);
  const q = useApiQuery(
    ['my-assignment', aid, me?.id],
    () => findMyAssignment(aid),
    { enabled: !!me && !!aid },
  );
  const [starting, setStarting] = useState(false);
  /** Kết quả bấm Bắt đầu khi bài không có trong danh sách của tôi. */
  const [blocked, setBlocked] = useState<null | 'not-recipient' | 'not-found'>(
    null,
  );
  const asg = q.data;

  const home = (
    <Button
      to={tournamentId ? P.tournament(tournamentId) : P.learnerHome}
      variant="secondary"
      full
    >
      {tournamentId ? t('common.backToTournament') : t('common.backHome')}
    </Button>
  );
  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <LearnerShell
      title={asg?.title ?? t('intro.fallbackTitle')}
      menu={false}
      noBell
      footer={footer}
    >
      {children}
    </LearnerShell>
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
  // GET /me/assignments trả 403 khi tài khoản không phải Người học trong tổ chức nào (RB-46).
  // Tổ chức bị tạm khoá (RB-116): hiện câu của máy chủ, không sang trang Không có quyền.
  const suspended = isApiError(q.error, 'ORG_SUSPENDED');
  if (q.state === 'error' && q.error?.status === 403 && !suspended)
    return <Navigate to={P.forbiddenNeed('learner')} replace />;
  if (q.state === 'error')
    return shell(
      <ErrorState
        title={t('intro.errorTitle')}
        text={suspended ? errorMessage(q.error) : t('intro.errorText')}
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

  const n = asg?.questionCount;
  const head = (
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
        <h1 className="h3">{asg?.title ?? t('intro.fallbackTitle')}</h1>
        {asg && (
          <StatusBadge
            kind={asg.status === 'OPEN' ? 'assign-open' : 'assign-closed'}
          />
        )}
      </div>
      <p className="sm muted">{asg?.className ?? t('card.viaLink')}</p>
      <div
        className="sm"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
      >
        {n !== undefined && (
          <span>
            <span className="md num">{n}</span>{' '}
            {t('intro.questions', { count: n })}
          </span>
        )}
        <span>
          {asg?.timeLimitMinutes
            ? t('intro.timeLimit', { minutes: asg.timeLimitMinutes })
            : t('intro.noTimeLimit')}
        </span>
      </div>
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
      <Button
        to={tournamentId ? P.tournament(tournamentId) : P.learnerHome}
        full
      >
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
      if (isApiError(e, 'NOT_A_RECIPIENT')) setBlocked('not-recipient');
      // Id trên URL sai định dạng (400) cũng là không tìm thấy bài.
      else if (
        isApiError(e) &&
        (e.code === 'ASSIGNMENT_NOT_FOUND' || e.status === 400)
      )
        setBlocked('not-found');
      else if (isApiError(e, 'ORG_ROLE_REQUIRED'))
        nav(P.forbiddenNeed('learner'), { replace: true });
      else toast(errorMessage(e, t('intro.startFailed')), 'danger');
    } finally {
      setStarting(false);
    }
  };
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
            {t('intro.answeredAfter', { count: n ?? 0 })}
          </span>
        ) : (
          <span className="sm muted">{t('intro.startHint')}</span>
        )}
      </div>
      <Notice tone="info" title={t('intro.oneAttemptTitle')}>
        {doing ? t('intro.resumeText') : t('intro.startText')}
      </Notice>
    </>,
    <Button full onClick={() => void go()} disabled={starting}>
      {doing ? t('card.continue') : t('card.start')}
    </Button>,
  );
}
