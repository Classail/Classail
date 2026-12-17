'use client';

import { useState } from 'react';
import { Package, Pencil, Plus } from 'lucide-react';
import {
  PLAN_CODE_PATTERN,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_NAME_MAX_LENGTH,
  PLAN_PRICE_NOTE_MAX_LENGTH,
  type CreatePlanRequest,
  type PlanLimits,
  type PlanView,
  type UpdatePlanRequest,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  IllForbidden,
  Notice,
  SkelTable,
  Switch,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { errorMessage, fieldErrors, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { AdminShell } from '../../components/AdminShell';
import { system } from '../../messages/system';
import { systemApi } from './api';

/** Hạn mức tối đa máy chủ nhận cho mỗi trường (PlanLimitsDto, RB-117). */
const LIMIT_MAX = 1_000_000;
const LIMIT_KEYS = [
  'maxMembers',
  'maxClasses',
  'maxConcurrentLive',
  'aiCallsPerMonth',
] as const satisfies readonly (keyof PlanLimits)[];

type LimitKey = (typeof LIMIT_KEYS)[number];

/** Form đang soạn: số giữ dạng chuỗi để ô nhập để trống được trong lúc gõ. */
interface Draft {
  code: string;
  name: string;
  description: string;
  priceNote: string;
  active: boolean;
  limits: Record<LimitKey, string>;
}

type DraftErrors = Partial<Record<'code' | 'name' | LimitKey, string>>;

const EMPTY: Draft = {
  code: '',
  name: '',
  description: '',
  priceNote: '',
  active: true,
  limits: {
    maxMembers: '200',
    maxClasses: '50',
    maxConcurrentLive: '5',
    aiCallsPerMonth: '2000',
  },
};

function draftOf(plan: PlanView): Draft {
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description ?? '',
    priceNote: plan.priceNote ?? '',
    active: plan.active,
    limits: {
      maxMembers: String(plan.limits.maxMembers),
      maxClasses: String(plan.limits.maxClasses),
      maxConcurrentLive: String(plan.limits.maxConcurrentLive),
      aiCallsPerMonth: String(plan.limits.aiCallsPerMonth),
    },
  };
}

/** Số nguyên 0..LIMIT_MAX, hoặc null khi không hợp lệ. */
function parseLimit(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return n <= LIMIT_MAX ? n : null;
}

/**
 * Gói dịch vụ (F69, RB-117): danh mục gói kèm số tổ chức đang dùng, tạo gói, sửa tên, hạn mức, ghi chú giá, ngừng
 * bán. Gán gói cho tổ chức nằm ở màn chi tiết tổ chức (F68).
 */
export default function SystemPlans() {
  const t = useT(system);
  const q = useApiQuery(['system-plans'], () => systemApi.plans(), {
    isEmpty: (d) => d.length === 0,
  });
  /** null: đóng; 'new': tạo gói; PlanView: sửa gói đó. */
  const [editing, setEditing] = useState<PlanView | 'new' | null>(null);

  const forbidden =
    q.state === 'error' && isApiError(q.error, 'PLATFORM_ADMIN_ONLY');

  const onSaved = (saved: PlanView, created: boolean) => {
    q.setData((cur) =>
      created
        ? [...(cur ?? []), saved]
        : (cur ?? []).map((p) => (p.id === saved.id ? saved : p)),
    );
    setEditing(null);
    toast(
      t(created ? 'plans.toast.created' : 'plans.toast.saved', {
        name: saved.name,
      }),
    );
  };

  let body: React.ReactNode;
  if (forbidden)
    body = (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={t('plans.forbidden.title')}
        text={t('plans.forbidden.text')}
      />
    );
  else if (q.state === 'loading')
    body = (
      <SkelTable
        heads={[
          t('plans.head.plan'),
          t('plans.head.limits'),
          t('plans.head.price'),
          t('plans.head.orgs'),
          t('plans.head.status'),
        ]}
      />
    );
  else if (q.state === 'error')
    body = <ErrorState title={t('plans.loadFailed')} onRetry={q.retry} />;
  else if (q.state === 'empty')
    body = (
      <Card>
        <EmptyState
          icon={Package}
          title={t('plans.empty')}
          text={t('plans.emptyText')}
          action={
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => setEditing('new')}
            >
              {t('plans.create')}
            </Button>
          }
        />
      </Card>
    );
  else if (q.data)
    body = (
      <>
        <Notice tone="info" title={t('plans.assignNote')} />
        <PlanTable plans={q.data} onEdit={setEditing} />
      </>
    );

  return (
    <AdminShell
      active="systemPlans"
      title={t('plans.title')}
      sub={t('plans.sub')}
      actions={
        forbidden ? undefined : (
          <Button icon={Plus} onClick={() => setEditing('new')}>
            {t('plans.create')}
          </Button>
        )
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
      {editing && (
        <PlanDialog
          plan={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </AdminShell>
  );
}

function PlanTable({
  plans,
  onEdit,
}: {
  plans: PlanView[];
  onEdit: (plan: PlanView) => void;
}) {
  const t = useT(system);
  const tag = useLocaleTag();
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>{t('plans.head.plan')}</th>
            <th>{t('plans.head.limits')}</th>
            <th>{t('plans.head.price')}</th>
            <th style={{ textAlign: 'right' }}>{t('plans.head.orgs')}</th>
            <th>{t('plans.head.status')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id}>
              <td>
                <div className="md">{p.name}</div>
                <code className="sm muted">{p.code}</code>
                {p.description && (
                  <div className="sm muted" style={{ marginTop: 2 }}>
                    {p.description}
                  </div>
                )}
              </td>
              <td className="sm">
                <div>
                  {t('plans.limit.members', { n: p.limits.maxMembers })}
                </div>
                <div>
                  {t('plans.limit.classes', { n: p.limits.maxClasses })}
                </div>
                <div>
                  {t('plans.limit.live', { n: p.limits.maxConcurrentLive })}
                </div>
                <div>
                  {t('plans.limit.ai', { n: p.limits.aiCallsPerMonth })}
                </div>
              </td>
              <td className="sm">
                {p.priceNote ?? (
                  <span className="muted">{t('plans.noPrice')}</span>
                )}
              </td>
              <td style={{ textAlign: 'right' }}>
                {p.orgCount.toLocaleString(tag)}
              </td>
              <td>
                <span
                  className={`badge ${p.active ? 'tone-success' : 'tone-neutral'}`}
                >
                  {p.active ? t('plans.active') : t('plans.inactive')}
                </span>
              </td>
              <td style={{ textAlign: 'right' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Pencil}
                  aria-label={t('plans.editOf', { name: p.name })}
                  onClick={() => onEdit(p)}
                >
                  {t('plans.edit')}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Hộp thoại tạo gói (plan null) hoặc sửa gói. Mã gói chỉ nhập khi tạo. */
function PlanDialog({
  plan,
  onClose,
  onSaved,
}: {
  plan: PlanView | null;
  onClose: () => void;
  onSaved: (saved: PlanView, created: boolean) => void;
}) {
  const t = useT(system);
  const [draft, setDraft] = useState<Draft>(plan ? draftOf(plan) : EMPTY);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [busy, setBusy] = useState(false);

  const setLimit = (key: LimitKey, value: string) => {
    setDraft({ ...draft, limits: { ...draft.limits, [key]: value } });
    setErrors({ ...errors, [key]: undefined });
  };

  /** Kiểm tra trên máy trước khi gửi; trả hạn mức đã đổi sang số khi hợp lệ. */
  const validate = (): PlanLimits | null => {
    const errs: DraftErrors = {};
    if (!plan && !PLAN_CODE_PATTERN.test(draft.code.trim()))
      errs.code = t('plans.dialog.codeInvalid');
    if (!draft.name.trim()) errs.name = t('plans.dialog.nameRequired');
    const limits = {} as PlanLimits;
    for (const key of LIMIT_KEYS) {
      const n = parseLimit(draft.limits[key]);
      if (n === null)
        errs[key] = t('plans.dialog.limitInvalid', {
          max: LIMIT_MAX.toLocaleString(),
        });
      else limits[key] = n;
    }
    setErrors(errs);
    return Object.keys(errs).length ? null : limits;
  };

  const submit = async () => {
    const limits = validate();
    if (!limits || busy) return;
    setBusy(true);
    try {
      if (plan) {
        const body: UpdatePlanRequest = {
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          limits,
          priceNote: draft.priceNote.trim() || null,
          active: draft.active,
        };
        onSaved(await systemApi.updatePlan(plan.id, body), false);
      } else {
        const body: CreatePlanRequest = {
          code: draft.code.trim(),
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          limits,
          priceNote: draft.priceNote.trim() || null,
        };
        onSaved(await systemApi.createPlan(body), true);
      }
    } catch (e) {
      if (isApiError(e, 'PLAN_CODE_EXISTS'))
        setErrors({ code: t('plans.dialog.codeExists') });
      else if (isApiError(e, 'VALIDATION_FAILED'))
        setErrors(fieldErrors(e) as DraftErrors);
      toast(errorMessage(e, t('plans.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={
        plan
          ? t('plans.dialog.editTitle', { name: plan.name })
          : t('plans.dialog.createTitle')
      }
      width={600}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('plans.dialog.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {plan ? t('plans.dialog.save') : t('plans.dialog.createSubmit')}
          </Button>
        </>
      }
    >
      <form
        aria-label={
          plan
            ? t('plans.dialog.editTitle', { name: plan.name })
            : t('plans.dialog.createTitle')
        }
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <TextField
          label={t('plans.dialog.code')}
          value={draft.code}
          readOnly={!!plan}
          readOnlyStyle={!!plan}
          hint={plan ? t('plans.dialog.codeFixed') : t('plans.dialog.codeHint')}
          error={errors.code}
          spellCheck={false}
          autoCapitalize="none"
          maxLength={32}
          onChange={(e) => {
            setDraft({ ...draft, code: e.target.value });
            setErrors({ ...errors, code: undefined });
          }}
        />
        <TextField
          label={t('plans.dialog.name')}
          value={draft.name}
          error={errors.name}
          maxLength={PLAN_NAME_MAX_LENGTH}
          onChange={(e) => {
            setDraft({ ...draft, name: e.target.value });
            setErrors({ ...errors, name: undefined });
          }}
        />
        <TextArea
          label={t('plans.dialog.description')}
          value={draft.description}
          maxLength={PLAN_DESCRIPTION_MAX_LENGTH}
          rows={2}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
        <fieldset
          style={{
            border: 0,
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <legend className="label" style={{ marginBottom: 4 }}>
            {t('plans.dialog.limits')}
          </legend>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
              alignItems: 'start',
            }}
          >
            {LIMIT_KEYS.map((key) => (
              <TextField
                key={key}
                type="number"
                inputMode="numeric"
                min={0}
                max={LIMIT_MAX}
                step={1}
                label={t(`plans.dialog.${key}`)}
                value={draft.limits[key]}
                error={errors[key]}
                onChange={(e) => setLimit(key, e.target.value)}
              />
            ))}
          </div>
          <span className="sm muted">{t('plans.dialog.limitsHint')}</span>
        </fieldset>
        <TextField
          label={t('plans.dialog.priceNote')}
          value={draft.priceNote}
          hint={t('plans.dialog.priceHint')}
          maxLength={PLAN_PRICE_NOTE_MAX_LENGTH}
          onChange={(e) => setDraft({ ...draft, priceNote: e.target.value })}
        />
        {plan && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Switch
              checked={draft.active}
              label={t('plans.dialog.active')}
              onChange={(active) => setDraft({ ...draft, active })}
            />
            <div>
              <div className="md">{t('plans.dialog.active')}</div>
              <div className="sm muted">{t('plans.dialog.activeHint')}</div>
            </div>
          </div>
        )}
        {/* Enter trong ô nhập gửi form như bấm nút Lưu. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
