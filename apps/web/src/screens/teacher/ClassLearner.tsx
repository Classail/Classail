'use client';

import type {
  ActivityReport,
  AssignmentDetail,
  CompletionStatus,
} from '@aquora/contracts';
import { Link, useParams } from '@/lib/router';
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
import { api } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Forbidden } from './Gate';
import { dmy } from './format';
import {
  getClass,
  getClassAssignments,
  getClassMembers,
  isClassForbidden,
  memberNotFound,
  ts,
} from './classApi';

const ATTEMPT: Record<CompletionStatus, BadgeKind> = {
  NOT_STARTED: 'attempt-not-started',
  IN_PROGRESS: 'attempt-in-progress',
  SUBMITTED: 'attempt-submitted',
  AUTO_CLOSED: 'attempt-auto-closed',
};

type AsgRow = {
  id: string;
  title: string;
  at: number;
  open: boolean;
  attempt: CompletionStatus;
  /** Điểm và độ chính xác, chỉ có khi bài đã đóng và lượt đã chốt (RB-15, RB-16). */
  result: { points: number; accuracy: number } | null;
};

const locked = (s: CompletionStatus) =>
  s === 'SUBMITTED' || s === 'AUTO_CLOSED';

/**
 * Người học trong lớp và kết quả của họ ở các bài giao cho lớp. Người không có trong danh sách lớp (chưa vào
 * hoặc đã bị loại) đi nhánh Không có quyền như mock. Trạng thái lượt lấy từ danh sách được giao của từng bài
 * (GET /assignments/{id}); điểm chỉ đọc từ báo cáo sau khi bài đóng (GET /assignments/{id}/report, RB-16).
 */
async function loadLearner(classId: string, accountId: string) {
  const [cls, members, assignments] = await Promise.all([
    getClass(classId),
    getClassMembers(classId),
    getClassAssignments(classId),
  ]);
  const member = members.find((m) => m.accountId === accountId);
  if (!member) throw memberNotFound();

  const rows = await Promise.all(
    assignments.map(async (a): Promise<AsgRow | null> => {
      const detail = await api<AssignmentDetail>(`/assignments/${a.id}`);
      const recipient = detail.recipients.find(
        (r) => r.accountId === accountId,
      );
      if (!recipient) return null;
      let result: AsgRow['result'] = null;
      if (a.status === 'CLOSED' && locked(recipient.status)) {
        // Dòng báo cáo bài giao có id là accountId của người làm (getAssignmentReport).
        const report = await api<ActivityReport>(`/assignments/${a.id}/report`);
        const row = report.participants.find((p) => p.id === accountId);
        if (row) result = { points: row.score, accuracy: row.accuracy };
      }
      return {
        id: a.id,
        title: a.title,
        at: ts(a.openedAt),
        open: a.status === 'OPEN',
        attempt: recipient.status,
        result,
      };
    }),
  );
  return {
    cls,
    member,
    asgRows: rows.filter((r): r is AsgRow => r !== null),
  };
}

/** T-13 Chi tiết người học trong lớp: bài được giao, lượt làm, kết quả đã công bố. */
export default function ClassLearner() {
  const { classId = '', accountId = '' } = useParams();
  const q = useApiQuery(
    ['class-learner', classId, accountId],
    () => loadLearner(classId, accountId),
    {
      enabled: !!classId && !!accountId,
      isEmpty: (d) => d.asgRows.length === 0,
    },
  );

  // Không phải chủ lớp, hoặc người này không thuộc lớp: không lộ việc lớp hay người học có tồn tại (RB-19).
  if (q.error && isClassForbidden(q.error)) return <Forbidden />;

  if (q.state === 'loading')
    return (
      <TeacherShell active="Lớp" title="Người học">
        <SkelTable heads={['Bài được giao', 'Lượt làm', 'Kết quả']} rows={4} />
      </TeacherShell>
    );
  if (q.state === 'error' || !q.data)
    return (
      <TeacherShell
        active="Lớp"
        title="Người học"
        actions={
          <Button
            variant="secondary"
            icon={ArrowLeft}
            to={P.classDetail(classId)}
          >
            Về lớp
          </Button>
        }
      >
        <ErrorState
          title="Không tải được kết quả của người học"
          onRetry={q.retry}
        />
      </TeacherShell>
    );

  const { cls, member, asgRows } = q.data;

  const head = {
    title: member.name,
    sub: `${cls.name}, vào lớp ${dmy(ts(member.joinedAt))}`,
    actions: (
      <Button variant="secondary" icon={ArrowLeft} to={P.classDetail(cls.id)}>
        Về lớp
      </Button>
    ),
  };

  if (q.state === 'empty')
    return (
      <TeacherShell active="Lớp" {...head}>
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="Người học này chưa có hoạt động nào"
            text="Bài giao cho lớp sẽ hiện ở đây khi có."
            action={
              <Button to={P.classDetail(cls.id)}>Giao bài cho lớp</Button>
            }
          />
        </Card>
      </TeacherShell>
    );

  const done = asgRows.filter((r) => locked(r.attempt)).length;
  const graded = asgRows.filter((r) => r.result);
  const avg = graded.length
    ? Math.round(
        (graded.reduce((n, r) => n + (r.result?.accuracy ?? 0), 0) /
          graded.length) *
          100,
      ) / 100
    : null;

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
      </div>

      <Card style={{ marginTop: 24, overflow: 'hidden' }}>
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border)',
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
    </TeacherShell>
  );
}
