'use client';

import { useState } from 'react';
import { useParams } from '@/lib/router';
import { Link2, Users } from 'lucide-react';
import type { AssignmentDetail, CompletionStatus } from '@aquora/contracts';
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
import { api, errorMessage, isApiError } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { Forbidden, Gate } from './Gate';
import { dayTime, hhmm } from './format';
import { resendActivation } from './classApi';

const KIND: Record<CompletionStatus, BadgeKind> = {
  NOT_STARTED: 'attempt-not-started',
  IN_PROGRESS: 'attempt-in-progress',
  SUBMITTED: 'attempt-submitted',
  AUTO_CLOSED: 'attempt-auto-closed',
};

/** T-08 Giao bài: theo dõi hoàn thành. Số liệu và quyền chủ sở hữu do API quyết định (RB-19, RB-30). */
export default function AssignmentTracker() {
  const { id = '' } = useParams();
  const [confirm, setConfirm] = useState(false);
  const [closing, setClosing] = useState(false);
  const [resending, setResending] = useState<string | null>(null);

  const q = useApiQuery(
    ['assignment', id],
    () => api<AssignmentDetail>(`/assignments/${id}`),
    {
      // Link mở: danh sách chỉ có ý nghĩa khi đã có ít nhất một lượt.
      isEmpty: (d) =>
        d.recipients.length === 0 ||
        (!d.classId && !d.recipients.some((r) => r.status !== 'NOT_STARTED')),
    },
  );
  const asg = q.data;

  // Không có bài, id sai dạng hoặc không phải chủ sở hữu: trang Không có quyền (RB-19).
  if (
    q.state === 'error' &&
    isApiError(
      q.error,
      'NOT_OWNER',
      'ASSIGNMENT_NOT_FOUND',
      'VALIDATION_FAILED',
    )
  )
    return <Forbidden />;

  const rows = asg?.recipients ?? [];
  const total = asg?.questionCount ?? 0;
  const closed = asg?.status === 'CLOSED';
  const sub = asg
    ? `${asg.classId ? `Giao cho ${asg.className}` : 'Giao bài · Link mở'} · ${
        closed
          ? `Đã đóng lúc ${hhmm(Date.parse(asg.closedAt ?? asg.openedAt))}`
          : `Đang mở từ ${dayTime(Date.parse(asg.openedAt)).toLowerCase()}`
      }`
    : undefined;
  const count = (st: CompletionStatus) =>
    rows.filter((r) => r.status === st).length;
  const submitted = count('SUBMITTED');
  const working = count('IN_PROGRESS');
  const autoClosed = count('AUTO_CLOSED');
  const inactive = rows.filter((r) => r.activated === false).length;
  const notStarted = rows.filter(
    (r) => r.activated !== false && r.status === 'NOT_STARTED',
  ).length;
  const started = rows.some((r) => r.status !== 'NOT_STARTED');
  // RB-30: hoàn tất = lượt chốt (đã nộp + bị chốt khi đóng) / danh sách được giao; tỷ lệ lấy từ API.
  const finalized = submitted + autoClosed;
  const recipients = asg?.recipientCount ?? rows.length;
  const pct = Math.round(asg?.completionRate ?? 0);
  const link = `${BASE_URL}${P.attempt(id)}`;
  const copy = () => {
    void navigator.clipboard?.writeText(link);
    toast('Đã sao chép link');
  };

  const resend = async (accountId: string, name: string) => {
    if (!asg?.classId || resending) return;
    setResending(accountId);
    try {
      await resendActivation(asg.classId, accountId);
      toast(`Đã gửi lại email kích hoạt cho ${name}`);
    } catch (e) {
      toast(errorMessage(e, 'Không gửi lại được email kích hoạt.'), 'danger');
    } finally {
      setResending(null);
    }
  };

  const close = async () => {
    setClosing(true);
    try {
      const next = await api<AssignmentDetail>(`/assignments/${id}/close`, {
        method: 'POST',
      });
      q.setData(next);
      setConfirm(false);
      toast('Đã đóng bài');
    } catch (e) {
      toast(errorMessage(e, 'Không đóng được bài. Thử lại sau.'), 'danger');
      // Bài đã được đóng ở nơi khác: tải lại để hiện trạng thái mới.
      if (isApiError(e, 'ASSIGNMENT_CLOSED')) {
        setConfirm(false);
        void q.reload();
      }
    } finally {
      setClosing(false);
    }
  };

  return (
    <TeacherShell
      active="Hoạt động"
      title={asg?.title ?? 'Giao bài'}
      sub={sub}
      actions={
        q.state === 'ready' || q.state === 'empty' ? (
          <>
            <Button variant="secondary" icon={Link2} onClick={copy}>
              Sao chép link
            </Button>
            {closed ? (
              <Button to={P.report(id)}>Xem báo cáo</Button>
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
            sub={`trên ${recipients} người học`}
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
            label="Chưa kích hoạt"
            value={inactive}
            sub="đã chốt danh sách"
          />
          <Stat
            label="Hoàn tất"
            value={`${pct}%`}
            sub={`${finalized} / ${recipients}`}
          />
        </div>
        <ProgressBar
          value={asg?.completionRate ?? 0}
          label={`Tỷ lệ hoàn tất ${pct}%`}
        />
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
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const unactivated = r.activated === false;
                const none = !unactivated && r.status === 'NOT_STARTED';
                return (
                  <tr key={r.accountId}>
                    <td className="md">{r.name}</td>
                    <td>
                      <StatusBadge
                        kind={unactivated ? 'member-inactive' : KIND[r.status]}
                      />
                    </td>
                    <td className="num">
                      {none
                        ? closed
                          ? 'Không có lượt'
                          : '—'
                        : `${r.answeredCount}/${total}`}
                    </td>
                    <td className="num muted">
                      {r.submittedAt && r.status === 'SUBMITTED'
                        ? hhmm(Date.parse(r.submittedAt))
                        : '—'}
                    </td>
                    <td className="num">
                      {unactivated && asg?.classId ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={resending !== null}
                          onClick={() => void resend(r.accountId, r.name)}
                        >
                          {resending === r.accountId
                            ? 'Đang gửi…'
                            : 'Gửi lại email'}
                        </Button>
                      ) : (
                        '—'
                      )}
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
              <Button
                variant="ghost"
                disabled={closing}
                onClick={() => setConfirm(false)}
              >
                Huỷ
              </Button>
              <Button
                variant="danger"
                disabled={closing}
                onClick={() => void close()}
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
