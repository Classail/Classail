'use client';

import { useState } from 'react';
import { useParams } from '@aquora/web-core/router';
import { Link2, Users } from 'lucide-react';
import type { AssignmentDetail, CompletionStatus } from '@aquora/contracts';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  IllBoardEraser,
  ProgressBar,
  SkelTable,
  Stat,
  StatusBadge,
  toast,
  type BadgeKind,
} from '@aquora/ui';
import { P, BASE_URL } from '../../routes';
import { api, errorMessage, isApiError } from '@aquora/web-core/api';
import { useApiQuery } from '@aquora/web-core/query';
import { Forbidden, Gate } from './Gate';
import { dayTime, hhmm } from './format';
import { resendActivation } from './classApi';
import { common, tr, useT } from '@aquora/web-core/i18n';
import { dAssignmentTracker } from '../../lib/i18n/messages/d-assignment-tracker';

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
  const t = useT(dAssignmentTracker);
  const tc = useT(common);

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
    return <Forbidden error={q.error} />;

  const rows = asg?.recipients ?? [];
  const total = asg?.questionCount ?? 0;
  const closed = asg?.status === 'CLOSED';
  const sub = asg
    ? `${asg.classId ? t('assignedTo', { name: asg.className ?? '' }) : t('openLink')} · ${
        closed
          ? t('closedAt', {
              time: hhmm(Date.parse(asg.closedAt ?? asg.openedAt)),
            })
          : t('openSince', {
              when: dayTime(Date.parse(asg.openedAt)).toLowerCase(),
            })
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
    toast(tr(dAssignmentTracker, 'linkCopied'));
  };

  const resend = async (accountId: string, name: string) => {
    if (!asg?.classId || resending) return;
    setResending(accountId);
    try {
      await resendActivation(asg.classId, accountId);
      toast(tr(dAssignmentTracker, 'resent', { name }));
    } catch (e) {
      toast(errorMessage(e, tr(dAssignmentTracker, 'resendFailed')), 'danger');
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
      toast(tr(dAssignmentTracker, 'closed'));
    } catch (e) {
      toast(errorMessage(e, tr(dAssignmentTracker, 'closeFailed')), 'danger');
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
      active="activities"
      title={asg?.title ?? t('fallbackTitle')}
      sub={sub}
      actions={
        q.state === 'ready' || q.state === 'empty' ? (
          <>
            <Button variant="secondary" icon={Link2} onClick={copy}>
              {t('copyLink')}
            </Button>
            {closed ? (
              <Button to={P.report(id)}>{t('viewReport')}</Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirm(true)}>
                {t('close')}
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('loadFailed') }}
        loading={
          <SkelTable
            heads={[
              t('col.learner'),
              t('col.status'),
              t('col.answered'),
              t('col.lastSaved'),
              '',
            ]}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              illustration={<IllBoardEraser size={104} />}
              icon={Users}
              title={t('empty.title')}
              text={t('empty.text')}
              action={
                <Button variant="secondary" icon={Link2} onClick={copy}>
                  {t('copyLink')}
                </Button>
              }
            />
          </Card>
        }
      >
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat
            label={t('stat.submitted')}
            value={submitted}
            sub={t('stat.ofLearners', { count: recipients })}
          />
          {closed ? (
            <Stat
              label={t('stat.autoClosed')}
              value={autoClosed}
              sub={t('stat.autoClosedSub')}
            />
          ) : (
            <Stat
              label={t('stat.working')}
              value={working}
              sub={t('stat.workingSub')}
            />
          )}
          <Stat
            label={t('stat.notStarted')}
            value={notStarted}
            sub={closed ? t('stat.noAttempt') : t('stat.notOpened')}
          />
          <Stat
            label={t('stat.inactive')}
            value={inactive}
            sub={t('stat.inactiveSub')}
          />
          <Stat
            label={t('stat.complete')}
            value={`${pct}%`}
            sub={`${finalized} / ${recipients}`}
          />
        </div>
        <ProgressBar
          value={asg?.completionRate ?? 0}
          label={t('completionRate', { pct })}
        />
        <Card style={{ overflow: 'hidden' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <span className="label">{t('roster', { count: rows.length })}</span>
            <span className="cap muted">{t('savesInstantly')}</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.learner')}</th>
                <th>{t('col.attempt')}</th>
                <th>{t('col.answered')}</th>
                <th>{t('col.submittedAt')}</th>
                <th aria-label={t('col.actions')} />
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
                          ? t('noAttempt')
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
                            ? t('sending')
                            : t('resend')}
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
          title={t('dialog.title')}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={closing}
                onClick={() => setConfirm(false)}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={closing}
                onClick={() => void close()}
              >
                {t('close')}
              </Button>
            </>
          }
        >
          {t('dialog.text', { working, notStarted })}
          {!started && t('dialog.nobodyStarted')}
        </Dialog>
      )}
    </TeacherShell>
  );
}
