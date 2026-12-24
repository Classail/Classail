'use client';

import { useState } from 'react';
import { Package, Pencil, Plus } from 'lucide-react';
import {
  PLAN_CODE_PATTERN,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_FEATURES,
  PLAN_NAME_MAX_LENGTH,
  PLAN_PRICE_NOTE_MAX_LENGTH,
  PLAN_KINDS,
  type CreatePlanRequest,
  type PlanFeature,
  type PlanKind,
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
  SelectField,
  SkelTable,
  Switch,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { errorMessage, fieldErrors, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useT } from '@classail/web-core/i18n';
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
  'maxLms',
] as const satisfies readonly (keyof PlanLimits)[];

type LimitKey = (typeof LIMIT_KEYS)[number];

/** Form đang soạn: số giữ dạng chuỗi để ô nhập để trống được trong lúc gõ. */
interface Draft {
  code: string;
  kind: PlanKind;
  features: PlanFeature[];
  name: string;
  description: string;
  priceNote: string;
  active: boolean;
  limits: Record<LimitKey, string>;
}

type DraftErrors = Partial<Record<'code' | 'name' | LimitKey, string>>;

/** Tính năng bật sẵn khi tạo gói, như mặc định của máy chủ (CreatePlanRequest.features). */
const defaultFeatures = (kind: PlanKind): PlanFeature[] =>
  kind === 'ORGANIZATION' ? [...PLAN_FEATURES] : [];

/** Hạn mức số LMS chỉ có nghĩa với gói cá nhân (RB-125). */
const limitKeysOf = (kind: PlanKind) =>
  LIMIT_KEYS.filter((key) => key !== 'maxLms' || kind === 'PERSONAL');

const EMPTY: Draft = {
  code: '',
  kind: 'ORGANIZATION',
  features: defaultFeatures('ORGANIZATION'),
  name: '',
  description: '',
  priceNote: '',
  active: true,
  limits: {
    maxMembers: '200',
    maxClasses: '50',
    maxConcurrentLive: '5',
    aiCallsPerMonth: '2000',
    maxLms: '0',
  },
};

function draftOf(plan: PlanView): Draft {
  return {
    code: plan.code,
    kind: plan.kind,
    features: plan.features,
    name: plan.name,
    description: plan.description ?? '',
    priceNote: plan.priceNote ?? '',
    active: plan.active,
    limits: {
      maxMembers: String(plan.limits.maxMembers),
      maxClasses: String(plan.limits.maxClasses),
      maxConcurrentLive: String(plan.limits.maxConcurrentLive),
      aiCallsPerMonth: String(plan.limits.aiCallsPerMonth),
      maxLms: String(plan.limits.maxLms ?? 0),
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
 * Gói dịch vụ (F69, F77, RB-117, RB-125): danh mục gói tổ chức và gói cá nhân kèm số nơi đang dùng, tạo gói, sửa tên,
 * tính năng, hạn mức, ghi chú giá, ngừng bán. Gán gói nằm ở màn chi tiết tổ chức (F68) và chi tiết tài khoản (F70).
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
          t('plans.head.features'),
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
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>{t('plans.head.plan')}</th>
            <th>{t('plans.head.limits')}</th>
            <th>{t('plans.head.features')}</th>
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
                <div className="sm muted">
                  {t(`plans.kind.${p.kind}`)} <code>{p.code}</code>
                </div>
                {p.description && (
                  <div className="sm muted" style={{ marginTop: 2 }}>
                    {p.description}
                  </div>
                )}
              </td>
              <td className="sm" style={{ minWidth: 180 }}>
                <div>
                  {t(
                    p.kind === 'PERSONAL'
                      ? 'plans.limit.learners'
                      : 'plans.limit.members',
                    { n: p.limits.maxMembers },
                  )}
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
                {p.kind === 'PERSONAL' && (
                  <div>{t('plans.limit.lms', { n: p.limits.maxLms ?? 0 })}</div>
                )}
              </td>
              <td className="sm" style={{ minWidth: 180 }}>
                {p.features.length === 0 ? (
                  <span className="muted">{t('plans.featuresNone')}</span>
                ) : p.features.length === PLAN_FEATURES.length ? (
                  t('plans.featuresAll')
                ) : (
                  PLAN_FEATURES.filter((f) => p.features.includes(f))
                    .map((f) => t(`plans.feature.${f}`))
                    .join(', ')
                )}
              </td>
              <td className="sm">
                {p.priceNote ?? (
                  <span className="muted">{t('plans.noPrice')}</span>
                )}
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                {t(
                  p.kind === 'PERSONAL'
                    ? 'plans.usedByAccounts'
                    : 'plans.usedByOrgs',
                  { n: p.orgCount },
                )}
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
    for (const key of limitKeysOf(draft.kind)) {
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
          features: draft.features,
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
          kind: draft.kind,
          features: draft.features,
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
        {plan ? (
          <p className="sm muted">{t(`plans.kind.${plan.kind}`)}</p>
        ) : (
          <SelectField
            label={t('plans.dialog.kind')}
            hint={t('plans.dialog.kindHint')}
            value={draft.kind}
            options={PLAN_KINDS.map((kind) => ({
              value: kind,
              label: t(`plans.kind.${kind}`),
            }))}
            onChange={(e) => {
              const kind = e.target.value as PlanKind;
              setDraft({ ...draft, kind, features: defaultFeatures(kind) });
            }}
          />
        )}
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
            {limitKeysOf(draft.kind).map((key) => (
              <TextField
                key={key}
                type="number"
                inputMode="numeric"
                min={0}
                max={LIMIT_MAX}
                step={1}
                label={t(
                  key === 'maxMembers' && draft.kind === 'PERSONAL'
                    ? 'plans.dialog.maxLearners'
                    : `plans.dialog.${key}`,
                )}
                value={draft.limits[key]}
                error={errors[key]}
                onChange={(e) => setLimit(key, e.target.value)}
              />
            ))}
          </div>
          <span className="sm muted">{t('plans.dialog.limitsHint')}</span>
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>
            {t('plans.dialog.features')}
          </legend>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 8,
            }}
          >
            {PLAN_FEATURES.map((f) => (
              <label
                key={f}
                className="sm"
                style={{ display: 'flex', gap: 8, alignItems: 'center' }}
              >
                <input
                  type="checkbox"
                  checked={draft.features.includes(f)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      features: e.target.checked
                        ? [...draft.features, f]
                        : draft.features.filter((x) => x !== f),
                    })
                  }
                />
                {t(`plans.feature.${f}`)}
              </label>
            ))}
          </div>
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
