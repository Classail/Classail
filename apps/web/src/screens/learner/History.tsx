'use client';

import { Link } from '@/lib/router';
import { History as HistoryIcon } from 'lucide-react';
import { EmptyState, ErrorState, Skel, StatusBadge } from '../../ui';
import { LearnerShell } from '../../shells';
import { useMockQuery } from '../../mock/demo';
import { leaderboard } from '../../mock/scoring';
import { badgeOf, cardTarget, dm, useLearnerData } from './data';
import type { BadgeKind } from '../../ui';

type Item = {
  id: string;
  at: number;
  title: string;
  sub: string;
  badge: BadgeKind;
  to?: string;
};

/** S-09 Lịch sử: bài đã làm và live đã tham gia. */
export function History() {
  const d = useLearnerData();
  const items: Item[] = [
    ...d.rows
      .filter((r) => r.att && r.att.status !== 'not_started')
      .map((r): Item => {
        const n = r.a.questions.length;
        const result =
          r.a.status === 'closed' && r.score
            ? ` · ${r.score.correct}/${n} đúng`
            : '';
        return {
          id: r.a.id,
          at: r.att.submittedAt ?? r.att.savedAt ?? r.a.createdAt,
          title: r.a.title,
          sub: `Giao bài · ${r.a.className ?? 'Giao qua link'} · ${dm(r.att.submittedAt ?? r.a.createdAt)}${result}`,
          badge: badgeOf(r),
          to: cardTarget(r),
        };
      }),
    ...d.doneLives.map((l): Item => {
      const board = leaderboard(l);
      const mine = board.find((b) => b.accountId === d.me?.id);
      return {
        id: l.id,
        at: l.endedAt ?? l.createdAt,
        title: l.title,
        sub: `Live · ${l.className ?? 'Live mở'} · ${dm(l.endedAt ?? l.createdAt)}${mine ? ` · hạng ${mine.rank}/${board.length}` : ''}`,
        badge: 'live-ended',
      };
    }),
  ].sort((a, b) => b.at - a.at);

  const q = useMockQuery(items, { isEmpty: (x) => x.length === 0 });
  const shell = (children: React.ReactNode) => (
    <LearnerShell title="Lịch sử" active="Lịch sử">
      <h1 className="h3">Lịch sử</h1>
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
        title="Không tải được lịch sử"
        text="Kiểm tra kết nối mạng rồi bấm Thử lại."
        onRetry={q.retry}
      />,
    );
  if (q.state === 'empty')
    return shell(
      <div className="card">
        <EmptyState
          icon={HistoryIcon}
          title="Chưa có bài nào"
          text="Bài đã nộp và live đã tham gia sẽ hiện ở đây."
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
