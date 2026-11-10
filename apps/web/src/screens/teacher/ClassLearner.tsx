'use client';

import { useMemo } from 'react';
import { Link, Navigate, useParams } from '@/lib/router';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  SkelTable,
  Stat,
  StatusBadge,
  type BadgeKind,
} from '../../ui';
import { P } from '../../routes';
import { useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import { scoreAttempt, scoreParticipant } from '../../mock/scoring';
import type { AttemptStatus } from '../../mock/types';
import { useIsOwner } from './Gate';
import { dmy } from './format';

const ATTEMPT: Record<AttemptStatus, BadgeKind> = {
  not_started: 'attempt-not-started',
  in_progress: 'attempt-in-progress',
  submitted: 'attempt-submitted',
  auto_closed: 'attempt-auto-closed',
};

type AsgRow = {
  id: string;
  title: string;
  at: number;
  open: boolean;
  attempt: AttemptStatus;
  /** Điểm và độ chính xác, chỉ có khi bài đã đóng và lượt đã chốt (RB-15, RB-16). */
  result: { points: number; accuracy: number } | null;
};

type LiveRow = {
  id: string;
  title: string;
  at: number;
  status: 'waiting' | 'running' | 'ended';
  /** Điểm của người học, chỉ có khi phiên đã kết thúc và người học có tham gia (RB-28). */
  points: number | null;
  joined: boolean;
};

/** T-13 Chi tiết người học trong lớp: bài được giao, lượt làm, kết quả đã công bố, phiên trực tiếp của lớp. */
export default function ClassLearner() {
  const { classId = '', accountId = '' } = useParams();
  const classes = useStore((s) => s.classes);
  const assignments = useStore((s) => s.assignments);
  const lives = useStore((s) => s.lives);

  const cls = useMemo(
    () => classes.find((c) => c.id === classId),
    [classes, classId],
  );
  const member = useMemo(
    () => cls?.members.find((m) => m.accountId === accountId),
    [cls, accountId],
  );
  const owner = useIsOwner(cls?.ownerId);

  const asgRows = useMemo<AsgRow[]>(
    () =>
      assignments
        .filter(
          (a) =>
            a.classId === classId &&
            a.roster.some((r) => r.accountId === accountId),
        )
        .map((a) => {
          const attempt = a.attempts[accountId];
          const status: AttemptStatus = attempt?.status ?? 'not_started';
          const locked = status === 'submitted' || status === 'auto_closed';
          const score =
            attempt && a.status === 'closed' && locked
              ? scoreAttempt(a.questions, attempt)
              : null;
          return {
            id: a.id,
            title: a.title,
            at: a.createdAt,
            open: a.status === 'open',
            attempt: status,
            result: score
              ? { points: score.points, accuracy: score.accuracy }
              : null,
          };
        })
        .sort((p, q) => q.at - p.at),
    [assignments, classId, accountId],
  );

  const liveRows = useMemo<LiveRow[]>(
    () =>
      lives
        .filter((s) => s.classId === classId)
        .map((s) => {
          const p = s.participants.find(
            (x) => x.accountId === accountId && !x.kicked,
          );
          return {
            id: s.id,
            title: s.title,
            at: s.createdAt,
            status: s.status,
            joined: !!p,
            points:
              p && s.status === 'ended'
                ? scoreParticipant(s, p.id).points
                : null,
          };
        })
        .sort((p, q) => q.at - p.at),
    [lives, classId, accountId],
  );

  const q = useMockQuery(
    { asgRows, liveRows },
    { isEmpty: (d) => d.asgRows.length === 0 && d.liveRows.length === 0 },
  );

  // Không phải chủ lớp, hoặc người này không thuộc lớp: không lộ việc lớp hay người học có tồn tại (RB-19).
  if (!cls || !owner || !member) return <Navigate to={P.forbidden} replace />;

  const head = {
    title: member.name,
    sub: `${cls.name}, vào lớp ${dmy(member.joinedAt)}`,
    actions: (
      <Button variant="secondary" icon={ArrowLeft} to={P.classDetail(cls.id)}>
        Về lớp
      </Button>
    ),
  };

  if (q.state === 'loading')
    return (
      <TeacherShell active="Lớp" {...head}>
        <SkelTable heads={['Bài được giao', 'Lượt làm', 'Kết quả']} rows={4} />
      </TeacherShell>
    );
  if (q.state === 'error')
    return (
      <TeacherShell active="Lớp" {...head}>
        <ErrorState
          title="Không tải được kết quả của người học"
          onRetry={q.retry}
        />
      </TeacherShell>
    );
  if (q.state === 'empty')
    return (
      <TeacherShell active="Lớp" {...head}>
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="Người học này chưa có hoạt động nào"
            text="Bài giao cho lớp và phiên trực tiếp của lớp sẽ hiện ở đây khi có."
            action={
              <Button to={P.classDetail(cls.id)}>Giao bài cho lớp</Button>
            }
          />
        </Card>
      </TeacherShell>
    );

  const done = asgRows.filter(
    (r) => r.attempt === 'submitted' || r.attempt === 'auto_closed',
  ).length;
  const graded = asgRows.filter((r) => r.result);
  const avg = graded.length
    ? Math.round(
        (graded.reduce((n, r) => n + (r.result?.accuracy ?? 0), 0) /
          graded.length) *
          100,
      ) / 100
    : null;
  const joinedLives = liveRows.filter((r) => r.joined).length;

  return (
    <TeacherShell active="Lớp" {...head}>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Stat
          label="Bài được giao"
          value={asgRows.length}
          sub="trong lớp này"
        />
        <Stat label="Đã nộp hoặc bị chốt" value={done} sub="lượt đã chốt" />
        <Stat
          label="Độ chính xác trung bình"
          value={avg === null ? 'Chưa có' : `${avg}%`}
          sub="các bài đã đóng"
        />
        <Stat
          label="Phiên trực tiếp"
          value={`${joinedLives}/${liveRows.length}`}
          sub="đã tham gia"
        />
      </div>

      <Card style={{ marginTop: 24, overflow: 'hidden' }}>
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '2px solid var(--border)',
          }}
        >
          <span className="label">Bài được giao ({asgRows.length})</span>
        </div>
        {asgRows.length === 0 ? (
          <p className="sm muted" style={{ padding: '16px' }}>
            Chưa có bài nào giao cho người học này.
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Bài</th>
                <th>Trạng thái bài</th>
                <th>Lượt làm</th>
                <th style={{ textAlign: 'right' }}>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {asgRows.map((r) => (
                <tr key={r.id}>
                  <td className="md">
                    <Link to={r.open ? P.assignment(r.id) : P.report(r.id)}>
                      {r.title}
                    </Link>
                    <div className="cap muted">Giao {dmy(r.at)}</div>
                  </td>
                  <td>
                    <StatusBadge
                      kind={r.open ? 'assign-open' : 'assign-closed'}
                    />
                  </td>
                  <td>
                    <StatusBadge kind={ATTEMPT[r.attempt]} />
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {r.result ? (
                      `${r.result.points} điểm, ${r.result.accuracy}%`
                    ) : (
                      <span className="muted">
                        {r.open ? 'Chờ đóng bài' : 'Không có điểm'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card style={{ marginTop: 24, overflow: 'hidden' }}>
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '2px solid var(--border)',
          }}
        >
          <span className="label">
            Phiên trực tiếp của lớp ({liveRows.length})
          </span>
        </div>
        {liveRows.length === 0 ? (
          <p className="sm muted" style={{ padding: '16px' }}>
            Lớp chưa có phiên trực tiếp nào.
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Phiên</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Điểm</th>
              </tr>
            </thead>
            <tbody>
              {liveRows.map((r) => (
                <tr key={r.id}>
                  <td className="md">
                    {r.status === 'ended' ? (
                      <Link to={P.report(r.id)}>{r.title}</Link>
                    ) : (
                      r.title
                    )}
                    <div className="cap muted">{dmy(r.at)}</div>
                  </td>
                  <td>
                    <StatusBadge
                      kind={
                        r.status === 'waiting'
                          ? 'live-waiting'
                          : r.status === 'running'
                            ? 'live-running'
                            : 'live-ended'
                      }
                    />
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {r.points !== null ? (
                      `${r.points} điểm`
                    ) : (
                      <span className="muted">
                        {!r.joined
                          ? 'Không tham gia'
                          : r.status === 'ended'
                            ? 'Không có điểm'
                            : 'Chờ kết thúc'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </TeacherShell>
  );
}
