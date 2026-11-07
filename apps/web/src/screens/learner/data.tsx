'use client';

import { useMemo } from 'react';
import { Link } from '@/lib/router';
import { useMe, useStore } from '../../mock/store';
import { scoreAttempt, type Score } from '../../mock/scoring';
import type {
  Assignment,
  Attempt,
  Classroom,
  LiveSession,
} from '../../mock/types';
import { StatusBadge, type BadgeKind } from '../../ui';
import { P } from '../../routes';

export const hm = (t: number) =>
  new Date(t).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
export const dm = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Hôm nay';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const dmy = (t: number) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

export type Phase = 'doing' | 'todo' | 'waiting' | 'closed';
export type Row = {
  a: Assignment;
  att: Attempt;
  phase: Phase;
  score: Score | null;
  teacher: string;
};

const ORDER: Record<Phase, number> = {
  doing: 0,
  todo: 1,
  waiting: 2,
  closed: 3,
};

export function phaseOf(a: Assignment, att: Attempt | undefined): Phase {
  if (a.status === 'closed') return 'closed';
  if (!att || att.status === 'not_started') return 'todo';
  if (att.status === 'in_progress') return 'doing';
  if (att.status === 'submitted') return 'waiting';
  return 'closed';
}

/** Dữ liệu của người học đang đăng nhập: bài được giao, lớp, live lớp đang chờ, lịch sử live. */
export function useLearnerData() {
  const me = useMe();
  const assignments = useStore((s) => s.assignments);
  const classes = useStore((s) => s.classes);
  const lives = useStore((s) => s.lives);
  const accounts = useStore((s) => s.accounts);
  return useMemo(() => {
    const id = me?.id ?? '';
    const nameOf = (ownerId: string) =>
      accounts.find((a) => a.id === ownerId)?.name ?? 'Giáo viên';
    const rows: Row[] = assignments
      .filter((a) => a.roster.some((r) => r.accountId === id))
      .map((a) => {
        const att = a.attempts[id];
        const phase = phaseOf(a, att);
        const score =
          att && (att.status === 'submitted' || att.status === 'auto_closed')
            ? scoreAttempt(a.questions, att)
            : null;
        return { a, att, phase, score, teacher: nameOf(a.ownerId) };
      })
      .sort(
        (x, y) =>
          ORDER[x.phase] - ORDER[y.phase] || y.a.createdAt - x.a.createdAt,
      );
    const myClasses: Classroom[] = classes.filter((c) =>
      c.members.some((m) => m.accountId === id),
    );
    const waitingLive: LiveSession | undefined = lives.find(
      (l) =>
        l.kind === 'class' &&
        l.status === 'waiting' &&
        myClasses.some((c) => c.id === l.classId && !c.archived),
    );
    const doneLives = lives.filter(
      (l) =>
        l.status === 'ended' && l.participants.some((p) => p.accountId === id),
    );
    return { me, rows, myClasses, waitingLive, doneLives, nameOf };
  }, [me, assignments, classes, lives, accounts]);
}

export function badgeOf(r: Row): BadgeKind {
  if (r.a.status === 'closed') {
    if (r.att?.status === 'auto_closed') return 'attempt-auto-closed';
    return 'assign-closed';
  }
  if (!r.att || r.att.status === 'not_started') return 'attempt-not-started';
  if (r.att.status === 'in_progress') return 'attempt-in-progress';
  return 'attempt-submitted';
}

export function answered(att: Attempt | undefined) {
  return att
    ? att.answers.filter((v) => v !== null && v !== undefined).length
    : 0;
}

export function cardTarget(r: Row) {
  if (r.phase === 'waiting' || r.phase === 'closed')
    return P.attemptResult(r.a.id);
  return P.attempt(r.a.id);
}

/** Thẻ bài được giao (S-01, S-11). */
export function AssignmentCard({
  r,
  showClass = true,
}: {
  r: Row;
  showClass?: boolean;
}) {
  const n = r.a.questions.length;
  const cls = showClass ? (r.a.className ?? 'Giao qua link') : null;
  let line = '';
  let cta = '';
  if (r.phase === 'doing') {
    line = `Đang mở · ${answered(r.att)}/${n} câu`;
    cta = 'Tiếp tục làm bài';
  } else if (r.phase === 'todo') {
    line = 'Đang mở';
    cta = 'Bắt đầu làm bài';
  } else if (r.phase === 'waiting') {
    line = 'Chờ công bố';
    cta = r.att.submittedAt ? `Đã nộp lúc ${hm(r.att.submittedAt)}` : 'Đã nộp';
  } else {
    const got = r.score ? `${r.score.correct}/${n} đúng` : 'Không có lượt nộp';
    line = `Đã chốt · ${got}`;
    cta = r.score ? 'Xem kết quả' : 'Xem chi tiết';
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
        <span className="md">{r.a.title}</span>
        <StatusBadge kind={badgeOf(r)} />
      </div>
      <span className="sm muted">
        {[cls, line].filter(Boolean).join(' · ')}
      </span>
      <span className="sm md" style={{ color: 'var(--primary)' }}>
        {cta}
      </span>
    </Link>
  );
}
