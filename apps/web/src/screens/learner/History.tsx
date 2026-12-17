'use client';

import type { HistoryItem, MyAssignmentView } from '@classail/contracts';
import { Link } from '@classail/web-core/router';
import {
  EmptyState,
  ErrorState,
  Skel,
  StatusBadge,
  IllNoHistory,
} from '@classail/ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { tr, useT } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import {
  badgeOf,
  cardTarget,
  dm,
  fetchMyAssignments,
  fetchMyHistory,
} from './data';
import type { BadgeKind } from '@classail/ui';

type Item = {
  id: string;
  title: string;
  sub: string;
  badge: BadgeKind;
  to?: string;
};

/**
 * Dòng lịch sử. HistoryItem không có trạng thái lượt hay bài nên nhãn và đích lấy từ dòng tương ứng của
 * GET /me/assignments; không có (hiếm, ví dụ bài cũ) thì suy từ việc đã có điểm hay chưa.
 */
function toItem(h: HistoryItem, mine: MyAssignmentView[]): Item {
  const n = h.questionCount;
  if (h.type === 'LIVE') {
    const rank =
      h.rank !== null && h.participantTotal !== null
        ? tr(cLearner, 'history.rank', {
            rank: h.rank,
            total: h.participantTotal,
          })
        : '';
    return {
      id: `live-${h.activityId}`,
      title: h.title,
      sub: `${tr(cLearner, 'history.liveSub', { where: h.className ?? tr(cLearner, 'history.openLive') })}${h.finishedAt ? ` · ${dm(h.finishedAt)}` : ''}${rank}`,
      badge: 'live-ended',
    };
  }
  const row = mine.find((r) => r.id === h.activityId);
  const at = h.finishedAt ?? row?.openedAt;
  // Điểm chỉ có sau khi bài đóng (RB-16).
  const result =
    h.correctCount !== null
      ? tr(cLearner, 'history.correct', { correct: h.correctCount, total: n })
      : '';
  return {
    id: `asg-${h.activityId}`,
    title: h.title,
    sub: `${tr(cLearner, 'history.assignSub', { where: h.className ?? tr(cLearner, 'card.viaLink') })}${at ? ` · ${dm(at)}` : ''}${result}`,
    badge: row
      ? badgeOf(row)
      : h.score !== null
        ? 'assign-closed'
        : 'attempt-submitted',
    to: row ? cardTarget(row) : P.attemptResult(h.activityId),
  };
}

/** S-09 Lịch sử: bài đã làm và live đã tham gia (GET /me/history, mới nhất trước). */
export function History() {
  const me = useMe();
  const t = useT(cLearner);
  const q = useApiQuery(
    ['learner-history', me?.id],
    async () => {
      const [page, mine] = await Promise.all([
        fetchMyHistory(),
        // Không phải Người học trong tổ chức nào thì không có bài giao, chỉ có lịch sử live.
        fetchMyAssignments().catch(() => [] as MyAssignmentView[]),
      ]);
      return { list: page.data, mine };
    },
    { enabled: !!me, isEmpty: (x) => x.list.length === 0 },
  );
  // Dựng chữ lúc vẽ để đổi ngôn ngữ thì dòng lịch sử đổi theo.
  const data = q.data;
  const items = data ? data.list.map((h) => toItem(h, data.mine)) : [];
  const shell = (children: React.ReactNode) => (
    <LearnerShell title={t('history.title')} active="history">
      <h1 className="h3">{t('history.title')}</h1>
      {children}
    </LearnerShell>
  );

  if (q.state === 'loading')
    return shell(
      <div className="card" aria-busy="true" style={{ overflow: 'hidden' }}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              borderBottom: '1px solid var(--border)',
            }}
          >
            <Skel w={160 + i * 12} />
            <Skel w="70%" />
          </div>
        ))}
      </div>,
    );
  if (q.state === 'error')
    return shell(
      <ErrorState
        title={t('history.errorTitle')}
        text={t('history.errorText')}
        onRetry={q.retry}
      />,
    );
  if (q.state === 'empty')
    return shell(
      <div className="card">
        <EmptyState
          illustration={<IllNoHistory />}
          title={t('history.emptyTitle')}
          text={t('history.emptyText')}
        />
      </div>,
    );

  return shell(
    <div className="card" style={{ overflow: 'hidden' }}>
      {items.map((it, i) => {
        const inner = (
          <>
            <span
              style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}
            >
              <span className="md">{it.title}</span>
              <span className="sm muted">{it.sub}</span>
            </span>
            <StatusBadge kind={it.badge} />
          </>
        );
        const style: React.CSSProperties = {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '14px 16px',
          borderBottom:
            i < items.length - 1 ? '1px solid var(--border)' : undefined,
          textDecoration: 'none',
          color: 'var(--ink)',
        };
        return it.to ? (
          <Link key={it.id} to={it.to} style={style}>
            {inner}
          </Link>
        ) : (
          <div key={it.id} style={style}>
            {inner}
          </div>
        );
      })}
    </div>,
  );
}
