'use client';

import { useState } from 'react';
import { useParams, useSearchParams } from '@classail/web-core/router';
import { Clock, Link2, Pencil, RotateCcw, Users } from 'lucide-react';
import {
  ASSIGNMENT_TITLE_MAX_LENGTH,
  type AssignmentDetail,
  type CompletionStatus,
  type RecipientProgress,
  type UpdateAssignmentRequest,
} from '@classail/contracts';
import { PageShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  IllBoardEraser,
  Notice,
  ProgressBar,
  SkelTable,
  Stat,
  StatusBadge,
  TextField,
  toast,
  type BadgeKind,
} from '@classail/ui';
import { P, BASE_URL } from '../../routes';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { DueDateField } from '../../components/DueDate';
import {
  dueWhen,
  dueWithLeft,
  isDueUnsupported,
  NO_DUE,
  parseDue,
  toDueDraft,
  useNow,
  type DueDraft,
} from '../../lib/dueDate';
import { Forbidden, Gate } from './Gate';
import { dayTime, hhmm } from './format';
import { resendActivation } from './classApi';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dAssignmentTracker } from '../../lib/i18n/messages/d-assignment-tracker';
import { dViolations } from '../../lib/i18n/messages/d-violations';
import {
  autoSubmittedForViolations,
  columnCount,
  showCount,
  showCounted,
  violationColumns,
} from './violations';
import { usePageName } from '@/lib/pageTitle';

const KIND: Record<CompletionStatus, BadgeKind> = {
  NOT_STARTED: 'attempt-not-started',
  IN_PROGRESS: 'attempt-in-progress',
  SUBMITTED: 'attempt-submitted',
  AUTO_CLOSED: 'attempt-auto-closed',
};
const badgeOf = (r: RecipientProgress): BadgeKind =>
  r.closeReason === 'DUE_DATE' ? 'attempt-due-closed' : KIND[r.status];

/**
 * T-08 Giao bài: theo dõi hoàn thành. Số liệu và quyền chủ sở hữu do API quyết định (RB-19, RB-30).
 * Sửa bài (BR-26, RB-105): đổi tên ở mọi trạng thái, mở lại bài đã đóng; câu hỏi và lớp không đổi được. Hạn nộp sửa
 * được khi bài đang mở và đặt lại lúc mở lại bài (RB-153).
 * `?edit=1` (từ danh sách hoạt động) mở sẵn hộp đổi tên.
 */
export default function AssignmentTracker() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [confirm, setConfirm] = useState(false);
  const [closing, setClosing] = useState(false);
  const [editing, setEditing] = useState(() => params.get('edit') === '1');
  // null: chưa gõ gì, ô nhập lấy tên hiện tại của bài.
  const [draft, setDraft] = useState<string | null>(null);
  const [draftErr, setDraftErr] = useState('');
  /** null: chưa đụng tới hạn, ô nhập lấy hạn hiện tại của bài. */
  const [due, setDue] = useState<DueDraft | null>(null);
  const [showDueErr, setShowDueErr] = useState(false);
  const [reopenDue, setReopenDue] = useState(NO_DUE);
  const [saving, setSaving] = useState(false);
  const [reopenConfirm, setReopenConfirm] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [resending, setResending] = useState<string | null>(null);
  const t = useT(dAssignmentTracker);
  const tv = useT(dViolations);
  const tc = useT(common);
  const now = useNow();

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
  usePageName(asg?.title);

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
  // Admin xem bài của người khác: theo dõi được, không sửa, đóng hay mở lại (RB-143).
  const canManage = asg?.canManage !== false;
  const sub = asg
    ? `${asg.classId ? t('assignedTo', { name: asg.className ?? '' }) : t('openLink')} · ${
        closed
          ? asg.closedByDue && asg.closedAt
            ? t('closedByDue', { when: dueWhen(Date.parse(asg.closedAt)) })
            : t('closedAt', {
                time: hhmm(Date.parse(asg.closedAt ?? asg.openedAt)),
              })
          : t('openSince', {
              when: dayTime(Date.parse(asg.openedAt)).toLowerCase(),
            })
      }${asg.assignedByName ? ` · ${t('assignedBy', { name: asg.assignedByName })}` : ''}`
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
  // Chống gian lận (RB-107, RB-108): bài không bật thì không có cột vi phạm.
  const antiCheat = asg?.antiCheat ?? null;
  const vCols = violationColumns(antiCheat);
  // Dòng thời gian sự kiện của từng người chưa có trong hợp đồng: nút báo đang phát triển.
  const violationDetails = () => toast(tc('inDevelopment'), 'info');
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

  const patch = (body: UpdateAssignmentRequest) =>
    api<AssignmentDetail>(`/assignments/${id}`, { method: 'PATCH', body });

  const closeEdit = () => {
    setEditing(false);
    setDraft(null);
    setDraftErr('');
    setDue(null);
    setShowDueErr(false);
    if (params.get('edit')) {
      params.delete('edit');
      setParams(params, { replace: true });
    }
  };

  const rename = async () => {
    if (!asg || saving) return;
    const title = (draft ?? asg.title).trim();
    if (!title) return setDraftErr(t('rename.empty'));
    if (title.length > ASSIGNMENT_TITLE_MAX_LENGTH)
      return setDraftErr(
        t('rename.tooLong', { max: ASSIGNMENT_TITLE_MAX_LENGTH }),
      );
    const current = asg.dueAt ?? null;
    const parsed = due && !closed ? parseDue(due, current) : { dueAt: current };
    if ('error' in parsed) return setShowDueErr(true);
    const dueChanged = parsed.dueAt !== current;
    if (title === asg.title && !dueChanged) return closeEdit();
    setSaving(true);
    try {
      q.setData(
        await patch({
          ...(title === asg.title ? {} : { title }),
          ...(dueChanged ? { dueAt: parsed.dueAt } : {}),
        }),
      );
      closeEdit();
      toast(
        tr(dAssignmentTracker, dueChanged ? 'rename.savedDue' : 'rename.saved'),
      );
    } catch (e) {
      if (isDueUnsupported(e))
        return toast(tr(common, 'inDevelopment'), 'info');
      toast(errorMessage(e, tr(dAssignmentTracker, 'rename.failed')), 'danger');
    } finally {
      setSaving(false);
    }
  };

  const closeReopen = () => {
    setReopenConfirm(false);
    setReopenDue(NO_DUE);
    setShowDueErr(false);
  };

  const reopen = async () => {
    const parsed = parseDue(reopenDue);
    if ('error' in parsed) return setShowDueErr(true);
    setReopening(true);
    try {
      q.setData(
        await patch({
          status: 'OPEN',
          ...(parsed.dueAt ? { dueAt: parsed.dueAt } : {}),
        }),
      );
      closeReopen();
      toast(tr(dAssignmentTracker, 'reopen.done'));
    } catch (e) {
      if (isDueUnsupported(e))
        return toast(tr(common, 'inDevelopment'), 'info');
      toast(errorMessage(e, tr(dAssignmentTracker, 'reopen.failed')), 'danger');
      // Lớp đã lưu trữ: mở lại không được, đóng hộp xác nhận.
      if (isApiError(e, 'CLASS_ARCHIVED')) closeReopen();
    } finally {
      setReopening(false);
    }
  };

  return (
    <PageShell
      parent="activities"
      title={t('fallbackTitle')}
      name={asg?.title}
      sub={sub}
      actions={
        q.state === 'ready' || q.state === 'empty' ? (
          <>
            <Button variant="secondary" icon={Link2} onClick={copy}>
              {t('copyLink')}
            </Button>
            {canManage && (
              <Button
                variant="secondary"
                icon={Pencil}
                onClick={() => setEditing(true)}
              >
                {t('edit')}
              </Button>
            )}
            {closed ? (
              <>
                {canManage && (
                  <Button
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={() => setReopenConfirm(true)}
                  >
                    {t('reopen.action')}
                  </Button>
                )}
                <Button to={P.report(id)}>{t('viewReport')}</Button>
              </>
            ) : (
              canManage && (
                <Button onClick={() => setConfirm(true)}>{t('close')}</Button>
              )
            )}
          </>
        ) : undefined
      }
    >
      {asg && !closed && asg.dueAt && (
        <Notice
          tone="info"
          icon={Clock}
          title={t('dueBanner', {
            when: dueWithLeft(Date.parse(asg.dueAt), now),
          })}
        >
          {t('dueBannerText')}
        </Notice>
      )}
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
        <div
          style={{
            display: 'grid',
            gap: 16,
            // Bài mở lại có thêm ô "Bị chốt khi đóng" (6 ô): chia 3 + 3 thay vì để ô cuối một mình một hàng.
            gridTemplateColumns:
              !closed && autoClosed > 0
                ? 'repeat(auto-fit, minmax(max(160px, calc((100% - 32px) / 3)), 1fr))'
                : 'repeat(auto-fit, minmax(160px, 1fr))',
          }}
        >
          <Stat
            label={t('stat.submitted')}
            value={submitted}
            sub={t('stat.ofLearners', { count: recipients })}
          />
          {/* Bài mở lại vẫn giữ lượt bị chốt ở lần đóng trước (RB-105). */}
          {(closed || autoClosed > 0) && (
            <Stat
              label={t(asg?.closedByDue ? 'stat.dueClosed' : 'stat.autoClosed')}
              value={autoClosed}
              sub={t('stat.autoClosedSub')}
            />
          )}
          {!closed && (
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
        {/* Bài bật chống gian lận có thêm cột vi phạm: cuộn ngang khi màn hẹp, như bảng báo cáo. */}
        <Card style={{ overflowX: 'auto' }}>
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
            <span className="cap muted">
              {antiCheat
                ? antiCheat.maxViolations === null
                  ? tv('note.recordOnly')
                  : tv('note.limit', { max: antiCheat.maxViolations })
                : t('savesInstantly')}
            </span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.learner')}</th>
                <th>{t('col.attempt')}</th>
                <th>{t('col.answered')}</th>
                <th>{t('col.submittedAt')}</th>
                {vCols.map((c) => (
                  <th
                    key={c}
                    title={
                      c === 'copyPaste' ? tv('col.copyPasteHint') : undefined
                    }
                  >
                    {tv(`col.${c}`)}
                  </th>
                ))}
                {antiCheat && (
                  <th title={tv('col.countedHint')}>{tv('col.counted')}</th>
                )}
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
                        kind={unactivated ? 'member-inactive' : badgeOf(r)}
                      />
                      {antiCheat && autoSubmittedForViolations(r) && (
                        <div
                          className="cap"
                          style={{ color: 'var(--warning)' }}
                        >
                          {tv('autoSubmitted')}
                        </div>
                      )}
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
                    {vCols.map((c) => (
                      <td key={c} className="num">
                        {showCount(columnCount(r, c))}
                      </td>
                    ))}
                    {antiCheat && (
                      <td className="num md">
                        {showCounted(r, antiCheat)}
                        {r.status !== 'NOT_STARTED' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={tv('detailsFor', { name: r.name })}
                            onClick={violationDetails}
                            style={{ marginLeft: 8 }}
                          >
                            {tv('details')}
                          </Button>
                        )}
                      </td>
                    )}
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
              <Button disabled={closing} onClick={() => void close()}>
                {t('close')}
              </Button>
            </>
          }
        >
          {t('dialog.text', { working, notStarted })}
          {!started && t('dialog.nobodyStarted')}
        </Dialog>
      )}

      {editing && asg && canManage && (
        <Dialog
          title={t('rename.title')}
          onClose={closeEdit}
          actions={
            <>
              <Button variant="ghost" disabled={saving} onClick={closeEdit}>
                {tc('action.cancel')}
              </Button>
              <Button disabled={saving} onClick={() => void rename()}>
                {saving ? tc('state.saving') : tc('action.saveChanges')}
              </Button>
            </>
          }
        >
          <TextField
            label={t('rename.label')}
            value={draft ?? asg.title}
            maxLength={ASSIGNMENT_TITLE_MAX_LENGTH}
            hint={t('rename.hint')}
            error={draftErr || undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              setDraftErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void rename()}
          />
          {!closed && (
            <div style={{ marginTop: 16 }}>
              <DueDateField
                value={due ?? toDueDraft(asg.dueAt)}
                onChange={setDue}
                current={asg.dueAt ?? null}
                showError={showDueErr}
              />
            </div>
          )}
          <p className="cap muted" style={{ marginTop: 12 }}>
            {t('rename.locked')}
          </p>
        </Dialog>
      )}

      {reopenConfirm && (
        <Dialog
          title={t('reopen.title')}
          onClose={closeReopen}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={reopening}
                onClick={closeReopen}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                icon={RotateCcw}
                disabled={reopening}
                onClick={() => void reopen()}
              >
                {t('reopen.action')}
              </Button>
            </>
          }
        >
          <p>
            {asg?.classId
              ? t('reopen.counts', {
                  waiting: count('NOT_STARTED'),
                  done: finalized,
                })
              : t('reopen.text')}
          </p>
          <p style={{ marginTop: 8 }}>
            <strong>{t('reopen.hidden')}</strong>
          </p>
          <div style={{ marginTop: 16 }}>
            <DueDateField
              value={reopenDue}
              onChange={setReopenDue}
              showError={showDueErr}
              reopen
            />
          </div>
        </Dialog>
      )}
    </PageShell>
  );
}
