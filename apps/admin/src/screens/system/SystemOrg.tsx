'use client';

import { useState } from 'react';
import { ArrowLeft, Ban, LockOpen, Package } from 'lucide-react';
import {
  SUBSCRIPTION_NOTE_MAX_LENGTH,
  SUSPEND_REASON_MAX_LENGTH,
  type OrgRole,
  type PlatformOrgDetail,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  ErrorState,
  IllForbidden,
  IllNotFound,
  Notice,
  ProgressBar,
  SelectField,
  Skel,
  SkelCards,
  Stat,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useParams } from '@classail/web-core/router';
import { tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { AdminShell } from '../../components/AdminShell';
import { platform } from '../../messages/platform';
import { system } from '../../messages/system';
import { P } from '../../routes';
import { systemApi } from './api';
import { PLAN_STATE_TONE } from './SystemOrgs';

const ROLES: OrgRole[] = ['ADMIN', 'TEACHER', 'LEARNER'];

type DialogKind = 'suspend' | 'unsuspend' | 'assign' | null;

/** Đầu ngày (giờ máy người xem) của YYYY-MM-DD, dạng ISO. */
const dayStart = (date: string) => new Date(`${date}T00:00:00`).toISOString();

/** Hôm nay dạng YYYY-MM-DD theo giờ máy, làm giá trị mặc định của ngày bắt đầu. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Chi tiết tổ chức (F68, RB-115, RB-116): chỉ số đếm, gói và mức đã dùng, lịch sử gói, 20 thao tác gần nhất; tạm khoá
 * kèm lý do, mở khoá, gán gói (F69). Không có danh sách thành viên, lớp hay điểm.
 */
export default function SystemOrg() {
  const { orgId = '' } = useParams<{ orgId: string }>();
  const t = useT(system);
  const tp = useT(platform);
  const q = useApiQuery(['system-org', orgId], () => systemApi.org(orgId), {
    enabled: !!orgId,
  });
  const [dialog, setDialog] = useState<DialogKind>(null);
  const org = q.data;

  let body: React.ReactNode;
  if (q.state === 'error' && isApiError(q.error, 'PLATFORM_ADMIN_ONLY'))
    body = (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={tp('forbidden.title')}
        text={tp('forbidden.text')}
      />
    );
  else if (
    q.state === 'error' &&
    isApiError(q.error, 'ORGANIZATION_NOT_FOUND', 'VALIDATION_FAILED')
  )
    body = (
      <ErrorState
        illustration={<IllNotFound size={120} />}
        title={t('org.notFound')}
        text={t('org.notFoundText')}
      />
    );
  else if (q.state === 'error')
    body = (
      <ErrorState
        title={t('org.loadFailed')}
        text={errorMessage(q.error)}
        onRetry={q.retry}
      />
    );
  else if (!org)
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Skel w="40%" />
        <SkelCards n={3} />
      </div>
    );
  else body = <OrgBody org={org} />;

  return (
    <AdminShell
      active="systemOrgs"
      title={org?.name ?? t('org.title')}
      sub={t('org.sub')}
      actions={
        <>
          <Button
            to={P.systemOrgs}
            variant="secondary"
            size="sm"
            icon={ArrowLeft}
          >
            {t('org.back')}
          </Button>
          {org && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={Package}
                onClick={() => setDialog('assign')}
              >
                {t('org.assign')}
              </Button>
              {org.status === 'SUSPENDED' ? (
                <Button
                  size="sm"
                  icon={LockOpen}
                  onClick={() => setDialog('unsuspend')}
                >
                  {t('org.unsuspend')}
                </Button>
              ) : (
                <Button
                  variant="danger-flat"
                  size="sm"
                  icon={Ban}
                  onClick={() => setDialog('suspend')}
                >
                  {t('org.suspend')}
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      <div
        style={{
          maxWidth: 1100,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {body}
      </div>
      {org && (dialog === 'suspend' || dialog === 'unsuspend') && (
        <SuspendDialog
          org={org}
          kind={dialog}
          onClose={() => setDialog(null)}
          onDone={(next) => {
            q.setData(next);
            setDialog(null);
          }}
        />
      )}
      {org && dialog === 'assign' && (
        <AssignDialog
          orgId={org.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void q.reload();
          }}
        />
      )}
    </AdminShell>
  );
}

function OrgBody({ org }: { org: PlatformOrgDetail }) {
  const t = useT(system);
  const tag = useLocaleTag();
  const date = (iso: string) => new Date(iso).toLocaleDateString(tag);
  const time = (iso: string) => new Date(iso).toLocaleString(tag);
  const { usage } = org;
  const usageRows = [
    {
      label: t('org.usedMembers'),
      used: usage.used.members,
      limit: usage.limits.maxMembers,
    },
    {
      label: t('org.usedClasses'),
      used: usage.used.classes,
      limit: usage.limits.maxClasses,
    },
    {
      label: t('org.usedLive'),
      used: usage.used.concurrentLive,
      limit: usage.limits.maxConcurrentLive,
    },
    {
      label: t('org.usedAi'),
      used: usage.used.aiCallsThisMonth,
      limit: usage.limits.aiCallsPerMonth,
    },
  ];

  return (
    <>
      {org.status === 'SUSPENDED' && (
        <Notice tone="danger" title={t('org.suspendedTitle')}>
          {t('org.suspendedText', {
            date: org.suspendedAt ? time(org.suspendedAt) : '',
            reason: org.suspendReason ?? '',
          })}
        </Notice>
      )}

      <Card as="section" style={{ padding: 16 }}>
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span
            className={`badge ${org.status === 'SUSPENDED' ? 'tone-danger' : 'tone-success'}`}
          >
            {t(`orgs.statusLabel.${org.status}`)}
          </span>
          <span className="sm muted">{org.domain ?? t('orgs.noDomain')}</span>
          <span className="sm muted">
            {t('org.createdAt', { date: date(org.createdAt) })}
          </span>
        </div>
        <p className="sm" style={{ marginTop: 8 }}>
          {t('org.admins', {
            names: org.adminNames.length
              ? org.adminNames.join(', ')
              : t('orgs.none'),
          })}
        </p>
      </Card>

      <section aria-label={t('org.counts')}>
        <h2 className="h3" style={{ marginBottom: 8 }}>
          {t('org.counts')}
        </h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {ROLES.map((r) => (
            <Stat
              key={r}
              label={t(`org.role.${r}`)}
              value={org.membersByRole[r] ?? 0}
            />
          ))}
          <Stat label={t('org.classes')} value={org.classCount} />
          <Stat label={t('org.subjects')} value={org.subjectCount} />
        </div>
      </section>

      <section aria-label={t('org.activity')}>
        <h2 className="h3" style={{ marginBottom: 8 }}>
          {t('org.activity')}
        </h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Stat
            label={t('org.liveSessions')}
            value={org.activity30d.liveSessions}
          />
          <Stat
            label={t('org.assignments')}
            value={org.activity30d.assignments}
          />
          <Stat label={t('org.attempts')} value={org.activity30d.attempts} />
        </div>
      </section>

      <Card as="section" aria-label={t('org.plan')} style={{ padding: 16 }}>
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <h2 className="h3">{usage.planName ?? t('orgs.noPlan')}</h2>
          <span className={`badge ${PLAN_STATE_TONE[usage.state]}`}>
            {t(`orgs.planStateLabel.${usage.state}`)}
          </span>
          <span className="sm muted">
            {usage.expiresAt
              ? t('org.expires', { date: date(usage.expiresAt) })
              : t('orgs.noExpiry')}
          </span>
          {usage.graceEndsAt && (
            <span className="sm muted">
              {t('org.graceEnds', { date: date(usage.graceEndsAt) })}
            </span>
          )}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 16,
          }}
        >
          {usageRows.map((u) => (
            <div
              key={u.label}
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              <div
                className="sm"
                style={{ display: 'flex', justifyContent: 'space-between' }}
              >
                <span>{u.label}</span>
                <span className="num">
                  {t('orgs.ratio', { used: u.used, limit: u.limit })}
                </span>
              </div>
              <ProgressBar
                value={u.limit > 0 ? (u.used / u.limit) * 100 : 100}
                label={u.label}
              />
            </div>
          ))}
        </div>
      </Card>

      <section aria-label={t('org.history')}>
        <h2 className="h3" style={{ marginBottom: 8 }}>
          {t('org.history')}
        </h2>
        {org.subscriptions.length === 0 ? (
          <p className="sm muted">{t('org.historyEmpty')}</p>
        ) : (
          <Card style={{ padding: 0, overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('orgs.colPlan')}</th>
                  <th>{t('org.historyPeriod')}</th>
                  <th>{t('org.historyNote')}</th>
                  <th>{t('org.historyBy')}</th>
                </tr>
              </thead>
              <tbody>
                {org.subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td>{s.planName}</td>
                    <td className="sm" style={{ whiteSpace: 'nowrap' }}>
                      {date(s.startsAt)} –{' '}
                      {s.expiresAt ? date(s.expiresAt) : t('orgs.noExpiry')}
                    </td>
                    <td className="sm">
                      {s.note ?? (
                        <span className="muted">{t('orgs.none')}</span>
                      )}
                    </td>
                    <td className="sm">{s.createdByName ?? t('org.script')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      <section aria-label={t('org.audit')}>
        <h2 className="h3" style={{ marginBottom: 8 }}>
          {t('org.audit')}
        </h2>
        {org.auditLogs.length === 0 ? (
          <p className="sm muted">{t('org.auditEmpty')}</p>
        ) : (
          <Card style={{ padding: 0, overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t('org.auditAt')}</th>
                  <th>{t('org.auditAction')}</th>
                  <th>{t('org.auditActor')}</th>
                </tr>
              </thead>
              <tbody>
                {org.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>
                      {time(a.at)}
                    </td>
                    <td>
                      <code className="sm">{a.action}</code>
                    </td>
                    <td>
                      {a.actorId ? (
                        <code className="sm" title={a.actorId}>
                          {`${a.actorId.slice(0, 4)}…${a.actorId.slice(-4)}`}
                        </code>
                      ) : (
                        <span className="badge tone-neutral">
                          {t('org.script')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </>
  );
}

/** Tạm khoá kèm lý do (1–500 ký tự sau khi bỏ khoảng trắng) hoặc xác nhận mở khoá (RB-116). */
function SuspendDialog({
  org,
  kind,
  onClose,
  onDone,
}: {
  org: PlatformOrgDetail;
  kind: 'suspend' | 'unsuspend';
  onClose: () => void;
  onDone: (next: PlatformOrgDetail) => void;
}) {
  const t = useT(system);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const text = reason.trim();
    if (kind === 'suspend' && !text) {
      setError(t('org.reasonRequired'));
      return;
    }
    setBusy(true);
    try {
      const next =
        kind === 'suspend'
          ? await systemApi.suspendOrg(org.id, text)
          : await systemApi.unsuspendOrg(org.id);
      toast(
        tr(
          system,
          kind === 'suspend' ? 'org.toastSuspended' : 'org.toastUnsuspended',
        ),
      );
      onDone(next);
    } catch (e) {
      toast(errorMessage(e, tr(system, 'org.toastFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={
        kind === 'suspend' ? t('org.suspendTitle') : t('org.unsuspendTitle')
      }
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('org.cancel')}
          </Button>
          <Button
            variant={kind === 'suspend' ? 'danger' : 'primary'}
            disabled={busy}
            onClick={() => void submit()}
          >
            {kind === 'suspend' ? t('org.suspend') : t('org.unsuspend')}
          </Button>
        </>
      }
    >
      <p style={{ fontWeight: 600, marginBottom: 4 }}>{org.name}</p>
      <p className="sm muted" style={{ marginBottom: 12 }}>
        {kind === 'suspend' ? t('org.suspendText') : t('org.unsuspendText')}
      </p>
      {kind === 'suspend' && (
        <TextArea
          label={t('org.reasonLabel')}
          hint={t('org.reasonHint', { max: SUSPEND_REASON_MAX_LENGTH })}
          value={reason}
          maxLength={SUSPEND_REASON_MAX_LENGTH}
          error={error}
          onChange={(e) => {
            setReason(e.target.value);
            setError('');
          }}
        />
      )}
    </Dialog>
  );
}

interface AssignErrors {
  planId?: string;
  startsAt?: string;
  expiresAt?: string;
}

/** Gán, gia hạn, đổi gói (F69, RB-117): chọn gói đang bán, ngày bắt đầu, ngày hết hạn hoặc không hết hạn, ghi chú. */
function AssignDialog({
  orgId,
  onClose,
  onDone,
}: {
  orgId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT(system);
  const plans = useApiQuery(['system-plans'], () => systemApi.plans());
  const [planId, setPlanId] = useState('');
  const [startsAt, setStartsAt] = useState(today);
  const [expiresAt, setExpiresAt] = useState('');
  const [noExpiry, setNoExpiry] = useState(false);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<AssignErrors>({});
  const [busy, setBusy] = useState(false);
  const active = (plans.data ?? []).filter(
    (p) => p.active && p.kind === 'ORGANIZATION',
  );

  const submit = async () => {
    const errs: AssignErrors = {};
    if (!planId) errs.planId = t('org.planRequired');
    if (!startsAt) errs.startsAt = t('org.startRequired');
    if (!noExpiry && !expiresAt) errs.expiresAt = t('org.expiresRequired');
    else if (!noExpiry && startsAt && expiresAt <= startsAt)
      errs.expiresAt = t('org.rangeInvalid');
    setErrors(errs);
    if (errs.planId || errs.startsAt || errs.expiresAt) return;
    setBusy(true);
    try {
      await systemApi.assignPlan(orgId, {
        planId,
        startsAt: dayStart(startsAt),
        expiresAt: noExpiry ? null : dayStart(expiresAt),
        note: note.trim() || null,
      });
      toast(tr(system, 'org.toastAssigned'));
      onDone();
    } catch (e) {
      toast(errorMessage(e, tr(system, 'org.toastFailed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('org.assignTitle')}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('org.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {t('org.assign')}
          </Button>
        </>
      }
    >
      <form
        aria-label={t('org.assignTitle')}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <p className="sm muted">{t('org.assignText')}</p>
        <SelectField
          label={t('org.assignPlan')}
          value={planId}
          error={
            errors.planId ??
            (plans.state === 'error' ? t('org.plansFailed') : undefined)
          }
          onChange={(e) => {
            setPlanId(e.target.value);
            setErrors({ ...errors, planId: undefined });
          }}
          options={[
            { value: '', label: t('org.assignPlanPlaceholder') },
            ...active.map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
        <TextField
          type="date"
          label={t('org.startsAt')}
          value={startsAt}
          error={errors.startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
        <label
          className="sm"
          style={{ display: 'flex', gap: 8, alignItems: 'center' }}
        >
          <input
            type="checkbox"
            checked={noExpiry}
            onChange={(e) => {
              setNoExpiry(e.target.checked);
              setErrors({ ...errors, expiresAt: undefined });
            }}
          />
          {t('org.noExpiry')}
        </label>
        {!noExpiry && (
          <TextField
            type="date"
            label={t('org.expiresAt')}
            value={expiresAt}
            min={startsAt || undefined}
            error={errors.expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
          />
        )}
        <TextArea
          label={t('org.note')}
          hint={t('org.noteHint', { max: SUBSCRIPTION_NOTE_MAX_LENGTH })}
          value={note}
          maxLength={SUBSCRIPTION_NOTE_MAX_LENGTH}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </Dialog>
  );
}
