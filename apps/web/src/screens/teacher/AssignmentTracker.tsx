'use client';

import { useMemo, useState } from 'react';
import { Navigate, useParams } from '@/lib/router';
import { Link2, Users } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ProgressBar,
  SkelTable,
  Stat,
  StatusBadge,
  toast,
  type BadgeKind,
} from '../../ui';
import { P, BASE_URL } from '../../routes';
import { useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import type { AttemptStatus } from '../../mock/types';
import { Gate, useIsOwner } from './Gate';
import { dayTime, hhmm } from './format';

const KIND: Record<AttemptStatus, BadgeKind> = {
  not_started: 'attempt-not-started',
  in_progress: 'attempt-in-progress',
  submitted: 'attempt-submitted',
  auto_closed: 'attempt-auto-closed',
};

/** T-08 Giao bài: theo dõi hoàn thành. */
export default function AssignmentTracker() {
  const { id = '' } = useParams();
  const asg = useStore((s) => s.assignments.find((a) => a.id === id));
  const accounts = useStore((s) => s.accounts);
  const closeAssignment = useStore((s) => s.closeAssignment);
  const owner = useIsOwner(asg?.ownerId);
  const [confirm, setConfirm] = useState(false);

  const rows = useMemo(() => {
    if (!asg) return [];
    const base = asg.roster.map((r) => ({
      accountId: r.accountId,
      name: r.name,
    }));
    const known = new Set(base.map((r) => r.accountId));
    // Link mở: người tự vào làm bài cũng hiện trong danh sách.
    Object.keys(asg.attempts)
      .filter((k) => !known.has(k))
      .forEach((k) =>
        base.push({
          accountId: k,
          name: accounts.find((a) => a.id === k)?.name ?? 'Người học',
        }),
      );
    return base.map((r) => ({
      ...r,
      attempt: asg.attempts[r.accountId] ?? {
        accountId: r.accountId,
        status: 'not_started' as const,
        answers: [],
        index: 0,
        version: 0,
      },
    }));
  }, [asg, accounts]);

  const started = rows.some((r) => r.attempt.status !== 'not_started');
  const q = useMockQuery(rows, {
    isEmpty: (d) =>
      d.length === 0 ||
      (!asg?.classId && !d.some((r) => r.attempt.status !== 'not_started')),
  });

  if (!asg) return <Navigate to={P.forbidden} replace />;
  if (!owner) return <Navigate to={P.forbidden} replace />;

  const total = asg.questions.length;
  const closed = asg.status === 'closed';
  const sub = `${asg.classId ? `Giao cho ${asg.className}` : 'Giao bài · Link mở'} · ${
    closed
      ? `Đã đóng lúc ${hhmm(asg.closedAt ?? asg.createdAt)}`
      : `Đang mở từ ${dayTime(asg.createdAt).toLowerCase()}`
  }`;
  const count = (st: AttemptStatus) =>
    rows.filter((r) => r.attempt.status === st).length;
  const submitted = count('submitted');
  const working = count('in_progress');
  const autoClosed = count('auto_closed');
  const notStarted = count('not_started');
  // RB-30: hoàn tất = lượt chốt (đã nộp + bị chốt khi đóng) / danh sách được giao.
  const finalized = submitted + autoClosed;
  const pct = rows.length ? Math.round((finalized / rows.length) * 100) : 0;
  const link = `${BASE_URL}${P.attempt(asg.id)}`;
  const copy = () => {
    void navigator.clipboard?.writeText(link);
    toast('Đã sao chép link');
  };

  return (
    <TeacherShell
      active="Hoạt động"
      title={asg.title}
      sub={sub}
      actions={
        q.state === 'ready' || q.state === 'empty' ? (
          <>
            <Button variant="secondary" icon={Link2} onClick={copy}>
              Sao chép link
            </Button>
            {closed ? (
              <Button to={P.report(asg.id)}>Xem báo cáo</Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirm(true)}>
                Đóng bài
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{ title: 'Không tải được danh sách hoàn thành' }}
        loading={
          <SkelTable
            heads={[
              'Người học',
              'Trạng thái',
              'Đã trả lời',
              'Lưu lần cuối',
              '',
            ]}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              icon={Users}
              title="Chưa có ai bắt đầu làm bài"
              text="Chia sẻ link mở hoặc chờ người học trong lớp vào bài. Danh sách hoàn thành hiện khi có ít nhất một lượt."
              action={
                <Button variant="secondary" icon={Link2} onClick={copy}>
                  Sao chép link
                </Button>
              }
            />
          </Card>
        }
      >
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat
            label="Đã nộp"
            value={submitted}
            sub={`trên ${rows.length} người học`}
          />
          {closed ? (
            <Stat
              label="Bị chốt khi đóng"
              value={autoClosed}
              sub="giữ câu đã trả lời"
            />
          ) : (
            <Stat label="Đang làm" value={working} sub="lượt dở" />
          )}
          <Stat
            label="Chưa bắt đầu"
            value={notStarted}
            sub={closed ? 'không tạo lượt' : 'chưa mở bài'}
          />
          <Stat
            label="Hoàn tất"
            value={`${pct}%`}
            sub={`${finalized} / ${rows.length}`}
          />
        </div>
        <ProgressBar value={pct} label={`Tỷ lệ hoàn tất ${pct}%`} />
        <Card style={{ overflow: 'hidden' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              borderBottom: '2px solid var(--border)',
            }}
          >
            <span className="label">Danh sách lớp đã chốt · {rows.length}</span>
            <span className="cap muted">Lượt đang làm lưu ngay khi chạm</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Người học</th>
                <th>Lượt làm</th>
                <th>Đã trả lời</th>
                <th>Nộp lúc</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const answered = r.attempt.answers.filter(
                  (v) => v !== null && v !== undefined,
                ).length;
                const none = r.attempt.status === 'not_started';
                return (
                  <tr key={r.accountId}>
                    <td className="md">{r.name}</td>
                    <td>
                      <StatusBadge kind={KIND[r.attempt.status]} />
                    </td>
                    <td className="num">
                      {none
                        ? closed
                          ? 'Không có lượt'
                          : '—'
                        : `${answered}/${total}`}
                    </td>
                    <td className="num muted">
                      {r.attempt.submittedAt && r.attempt.status === 'submitted'
                        ? hhmm(r.attempt.submittedAt)
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </Gate>

      {confirm && (
        <Dialog
          title="Đóng bài?"
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Huỷ
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  closeAssignment(asg.id);
                  setConfirm(false);
                  toast('Đã đóng bài');
                }}
              >
                Đóng bài
              </Button>
            </>
          }
        >
          {working} lượt đang làm sẽ bị chốt với các câu đã trả lời.{' '}
          {notStarted} người chưa bắt đầu sẽ không có lượt. Sau khi đóng, người
          học xem được điểm và đáp án; không mở lại được.
          {!started && ' Chưa có ai bắt đầu làm bài.'}
        </Dialog>
      )}
    </TeacherShell>
  );
}
