'use client';

import type { HistoryItem, MyAssignmentView } from '@aquora/contracts';
import { Link } from '@/lib/router';
import { History as HistoryIcon } from 'lucide-react';
import { EmptyState, ErrorState, Skel, StatusBadge } from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import {
  badgeOf,
  cardTarget,
  dm,
  fetchMyAssignments,
  fetchMyHistory,
} from './data';
import type { BadgeKind } from '../../ui';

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
        ? ` · hạng ${h.rank}/${h.participantTotal}`
        : '';
    return {
      id: `live-${h.activityId}`,
      title: h.title,
      sub: `Live · ${h.className ?? 'Live mở'}${h.finishedAt ? ` · ${dm(h.finishedAt)}` : ''}${rank}`,
      badge: 'live-ended',
    };
  }
  const row = mine.find((r) => r.id === h.activityId);
  const at = h.finishedAt ?? row?.openedAt;
  // Điểm chỉ có sau khi bài đóng (RB-16).
  const result =
    h.correctCount !== null ? ` · ${h.correctCount}/${n} đúng` : '';
  return {
    id: `asg-${h.activityId}`,
    title: h.title,
    sub: `Giao bài · ${h.className ?? 'Giao qua link'}${at ? ` · ${dm(at)}` : ''}${result}`,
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
  const q = useApiQuery(
    ['learner-history', me?.id],
    async () => {
      const [page, mine] = await Promise.all([
        fetchMyHistory(),
        // Không phải Người học trong tổ chức nào thì không có bài giao, chỉ có lịch sử live.
        fetchMyAssignments().catch(() => [] as MyAssignmentView[]),
      ]);
      return page.data.map((h) => toItem(h, mine));
    },
    { enabled: !!me, isEmpty: (x) => x.length === 0 },
  );
  const items = q.data ?? [];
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
