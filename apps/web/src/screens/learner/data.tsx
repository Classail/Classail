'use client';

import type {
  HistoryItem,
  IsoDate,
  MyAssignmentView,
  MyClassView,
  Paginated,
} from '@classail/contracts';
import { Link } from '@classail/web-core/router';
import { api, isApiError } from '@classail/web-core/api';
import { StatusBadge, type BadgeKind } from '@classail/ui';
import { P } from '../../routes';
import { localeTag, tr, useT } from '@classail/web-core/i18n';
import { DueText } from '../../components/DueDate';
import { cLearner } from '../../lib/i18n/messages/c-learner';

type When = IsoDate | number;

export const hm = (t: When) =>
  new Date(t).toLocaleTimeString(localeTag(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
export const dm = (t: When) => {
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString())
    return tr(cLearner, 'date.today');
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const dmy = (t: When) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/** Tỷ lệ máy chủ đã làm tròn 2 chữ số (RB-18), hiện theo kiểu Việt Nam: 66,67%. */
export const fmtPct = (v: number) =>
  `${(Math.round(v * 100) / 100).toLocaleString(localeTag())}%`;

// ---- Gọi API của người học ----

/** GET /me/assignments (S-01): máy chủ đã sắp đang làm, chưa làm, chờ công bố, đã đóng. */
export const fetchMyAssignments = () =>
  api<MyAssignmentView[]>('/me/assignments');

/** GET /me/classes (S-11). */
export const fetchMyClasses = () => api<MyClassView[]>('/me/classes');

const HISTORY_PAGE = 100;

/** GET /me/history, mới nhất trước: tải hết các trang, vì mục Tôi tham gia lọc theo hình thức ở trình duyệt. */
export async function fetchAllMyHistory(): Promise<HistoryItem[]> {
  const load = (page: number) =>
    api<Paginated<HistoryItem>>('/me/history', {
      query: { page, pageSize: HISTORY_PAGE },
    });
  const first = await load(1);
  const rest = await Promise.all(
    Array.from(
      { length: Math.ceil(first.meta.total / HISTORY_PAGE) - 1 },
      (_, i) => load(i + 2),
    ),
  );
  return [first, ...rest].flatMap((p) => p.data);
}

/**
 * Bài được giao cho tôi theo id trên URL, kèm id lượt làm nếu đã bắt đầu. Đường dẫn của người học dùng id bài
 * (`/learn/assignments/{aid}`), còn API lượt làm dùng id lượt: lấy từ GET /me/assignments.
 * null: bài không có trong danh sách của tôi (không được giao, hoặc bài giao bằng link chưa bắt đầu).
 */
export async function findMyAssignment(
  aid: string,
): Promise<MyAssignmentView | null> {
  const rows = await fetchMyAssignments();
  return rows.find((r) => r.id === aid) ?? null;
}

/**
 * GET /me/assignments/{id} (S-03): một bài của tôi, gồm cả bài giao bằng link chưa bắt đầu (chưa có trong danh sách của
 * fetchMyAssignments). Không được giao thì ném NOT_A_RECIPIENT hay NOT_A_TOURNAMENT_PLAYER, không có bài thì
 * ASSIGNMENT_NOT_FOUND.
 */
export const fetchMyAssignment = (aid: string) =>
  api<MyAssignmentView>(`/me/assignments/${aid}`);

/** Lỗi của fetchMyAssignment nghĩa là không có bài này; id trên URL sai định dạng (400) cũng vậy. */
export const isAssignmentNotFound = (e: unknown) =>
  isApiError(e, 'ASSIGNMENT_NOT_FOUND') || (isApiError(e) && e.status === 400);

// ---- Trạng thái thẻ bài ----

export type Phase = 'doing' | 'todo' | 'waiting' | 'closed';
export type Row = MyAssignmentView;

export function phaseOf(r: Row): Phase {
  if (r.status === 'CLOSED') return 'closed';
  if (!r.attemptStatus) return 'todo';
  if (r.attemptStatus === 'IN_PROGRESS') return 'doing';
  // Bài mở lại (RB-105): lượt đã nộp hay bị chốt ở lần đóng trước chờ công bố lại.
  return 'waiting';
}

export function badgeOf(r: Row): BadgeKind {
  // Lượt bị chốt giữ nhãn của nó cả khi bài được mở lại (RB-105).
  if (r.attemptStatus === 'AUTO_CLOSED')
    return r.closedByDue ? 'attempt-due-closed' : 'attempt-auto-closed';
  if (r.status === 'CLOSED') return 'assign-closed';
  if (!r.attemptStatus) return 'attempt-not-started';
  if (r.attemptStatus === 'IN_PROGRESS') return 'attempt-in-progress';
  return 'attempt-submitted';
}

export function cardTarget(r: Row) {
  const phase = phaseOf(r);
  if (phase === 'waiting' || phase === 'closed') return P.attemptResult(r.id);
  return P.attempt(r.id);
}

/** Bài thuộc lớp nào: dùng id lớp, tên là fallback cho dữ liệu cũ. */
export const inClass = (r: Row, c: MyClassView) =>
  r.classId ? r.classId === c.id : r.className === c.name;

/** Thẻ bài được giao (S-01, S-11). */
export function AssignmentCard({
  r,
  showClass = true,
}: {
  r: Row;
  showClass?: boolean;
}) {
  const t = useT(cLearner);
  const n = r.questionCount;
  const phase = phaseOf(r);
  const cls = showClass ? (r.className ?? t('card.viaLink')) : null;
  let line = '';
  let cta = '';
  if (phase === 'doing') {
    line = t('card.openProgress', { answered: r.answeredCount, total: n });
    cta = t('card.continue');
  } else if (phase === 'todo') {
    line = t('card.open');
    cta = t('card.start');
  } else if (phase === 'waiting') {
    line = t('card.waiting');
    cta = t('card.submitted');
  } else {
    const got =
      r.attemptId && r.correctCount !== null
        ? t('card.correctOf', { correct: r.correctCount, total: n })
        : t('card.noSubmission');
    line = t('card.closed', { got });
    cta = r.attemptId ? t('card.viewResult') : t('card.viewDetails');
  }
  return (
    <Link
      to={cardTarget(r)}
      className="card"
      style={{
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        textDecoration: 'none',
        color: 'var(--ink)',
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
        <span className="md">{r.title}</span>
        <StatusBadge kind={badgeOf(r)} />
      </div>
      <span className="sm muted">
        {[cls, line].filter(Boolean).join(' · ')}
      </span>
      {r.dueAt && (phase === 'doing' || phase === 'todo') && (
        <span className="sm">
          <DueText dueAt={r.dueAt} prefixed />
        </span>
      )}
      <span className="sm md" style={{ color: 'var(--primary)' }}>
        {cta}
      </span>
    </Link>
  );
}
