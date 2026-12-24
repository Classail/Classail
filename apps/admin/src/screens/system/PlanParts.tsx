'use client';

import { useState } from 'react';
import {
  SUBSCRIPTION_NOTE_MAX_LENGTH,
  type AssignPlanRequest,
  type OrgSubscriptionView,
  type PlanKind,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  ProgressBar,
  SelectField,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { system } from '../../messages/system';
import { systemApi } from './api';

// Phần gói dùng chung cho chi tiết tổ chức (F68) và chi tiết tài khoản (F70, F77).

/** Đầu ngày (giờ máy người xem) của YYYY-MM-DD, dạng ISO. */
const dayStart = (date: string) => new Date(`${date}T00:00:00`).toISOString();

/** Hôm nay dạng YYYY-MM-DD theo giờ máy, làm giá trị mặc định của ngày bắt đầu. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface UsageRow {
  label: string;
  used: number;
  limit: number;
}

/** Thanh mức đã dùng so với hạn mức của gói. */
export function UsageBars({ rows }: { rows: UsageRow[] }) {
  const t = useT(system);
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 16,
      }}
    >
      {rows.map((u) => (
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
              {u.limit === 0 && u.used === 0
                ? t('orgs.notIncluded')
                : t('orgs.ratio', { used: u.used, limit: u.limit })}
            </span>
          </div>
          <ProgressBar
            value={
              u.used === 0 ? 0 : u.limit > 0 ? (u.used / u.limit) * 100 : 100
            }
            label={u.label}
          />
        </div>
      ))}
    </div>
  );
}

/** Lịch sử gán gói, mới nhất trước. */
export function PlanHistory({ items }: { items: OrgSubscriptionView[] }) {
  const t = useT(system);
  const tag = useLocaleTag();
  const date = (iso: string) => new Date(iso).toLocaleDateString(tag);
  return (
    <section aria-label={t('org.history')}>
      <h2 className="h3" style={{ marginBottom: 8 }}>
        {t('org.history')}
      </h2>
      {items.length === 0 ? (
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
              {items.map((s) => (
                <tr key={s.id}>
                  <td>{s.planName}</td>
                  <td className="sm" style={{ whiteSpace: 'nowrap' }}>
                    {date(s.startsAt)} –{' '}
                    {s.expiresAt ? date(s.expiresAt) : t('orgs.noExpiry')}
                  </td>
                  <td className="sm">
                    {s.note ?? <span className="muted">{t('orgs.none')}</span>}
                  </td>
                  <td className="sm">{s.createdByName ?? t('org.script')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}

interface AssignErrors {
  planId?: string;
  startsAt?: string;
  expiresAt?: string;
}

/**
 * Gán, gia hạn, đổi gói (F69, RB-117, RB-125): chọn gói đang bán đúng loại (DR-36), ngày bắt đầu, ngày hết hạn hoặc
 * không hết hạn, ghi chú.
 */
export function AssignDialog({
  kind,
  title,
  assign,
  onClose,
  onDone,
}: {
  kind: PlanKind;
  title: string;
  assign: (body: AssignPlanRequest) => Promise<OrgSubscriptionView>;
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
  const active = (plans.data ?? []).filter((p) => p.active && p.kind === kind);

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
      await assign({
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
      title={title}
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
        aria-label={title}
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
