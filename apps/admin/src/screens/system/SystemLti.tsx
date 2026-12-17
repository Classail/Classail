'use client';

import { useState } from 'react';
import { Copy, Pencil, Plug, Plus, Trash2 } from 'lucide-react';
import {
  LTI_LIMITS,
  LTI_VENDOR_LABELS,
  LTI_VENDORS,
  type LtiAdminState,
  type LtiPlatformView,
  type LtiToolInfo,
  type LtiVendor,
  type SaveLtiPlatformRequest,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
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
import { common, tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { AdminShell } from '../../components/AdminShell';
import { system } from '../../messages/system';
import { systemApi } from './api';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const URL_RE = /^https?:\/\/\S+$/i;
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z0-9-]{2,}$/;

interface Draft {
  vendor: LtiVendor;
  name: string;
  issuer: string;
  clientId: string;
  deploymentIds: string;
  authUrl: string;
  tokenUrl: string;
  jwksUrl: string;
  emailDomains: string;
  orgId: string;
  enabled: boolean;
}

type DraftErrors = Partial<Record<keyof Draft, string>>;

const EMPTY: Draft = {
  vendor: 'MOODLE',
  name: '',
  issuer: '',
  clientId: '',
  deploymentIds: '',
  authUrl: '',
  tokenUrl: '',
  jwksUrl: '',
  emailDomains: '',
  orgId: '',
  enabled: true,
};

function draftOf(p: LtiPlatformView): Draft {
  return {
    vendor: p.vendor,
    name: p.name,
    issuer: p.issuer,
    clientId: p.clientId,
    deploymentIds: p.deploymentIds.join('\n'),
    authUrl: p.authUrl,
    tokenUrl: p.tokenUrl,
    jwksUrl: p.jwksUrl,
    emailDomains: p.emailDomains.join('\n'),
    orgId: p.orgId ?? '',
    enabled: p.enabled,
  };
}

/** Mỗi dòng (hoặc dấu phẩy) một giá trị, bỏ khoảng trắng và dòng trống. */
const lines = (text: string) =>
  text
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Kiểm như API (SaveLtiPlatformDto) để báo lỗi ngay ở ô; trả lỗi hoặc request đã chuẩn hoá. */
export function validateLtiDraft(
  d: Draft,
): { errors: DraftErrors } | { body: SaveLtiPlatformRequest } {
  const errors: DraftErrors = {};
  const required = tr(system, 'lti.form.required');
  const name = d.name.trim();
  const clientId = d.clientId.trim();
  if (!name) errors.name = required;
  if (!clientId) errors.clientId = required;
  for (const key of ['issuer', 'authUrl', 'tokenUrl', 'jwksUrl'] as const) {
    const v = d[key].trim();
    if (!v) errors[key] = required;
    else if (!URL_RE.test(v)) errors[key] = tr(system, 'lti.form.urlInvalid');
  }
  const deploymentIds = lines(d.deploymentIds);
  if (!deploymentIds.length) errors.deploymentIds = required;
  else if (deploymentIds.length > LTI_LIMITS.deploymentsMax)
    errors.deploymentIds = tr(system, 'lti.form.tooMany', {
      max: LTI_LIMITS.deploymentsMax,
    });
  const emailDomains = lines(d.emailDomains).map((x) =>
    x.replace(/^@/, '').toLowerCase(),
  );
  const badDomain = emailDomains.find((x) => !DOMAIN_RE.test(x));
  if (!emailDomains.length) errors.emailDomains = required;
  else if (badDomain)
    errors.emailDomains = tr(system, 'lti.form.domainInvalid', {
      value: badDomain,
    });
  else if (emailDomains.length > LTI_LIMITS.emailDomainsMax)
    errors.emailDomains = tr(system, 'lti.form.tooMany', {
      max: LTI_LIMITS.emailDomainsMax,
    });
  const orgId = d.orgId.trim();
  if (orgId && !UUID_RE.test(orgId))
    errors.orgId = tr(system, 'lti.form.orgInvalid');
  if (Object.keys(errors).length) return { errors };
  return {
    body: {
      vendor: d.vendor,
      name,
      issuer: d.issuer.trim(),
      clientId,
      deploymentIds,
      authUrl: d.authUrl.trim(),
      tokenUrl: d.tokenUrl.trim(),
      jwksUrl: d.jwksUrl.trim(),
      emailDomains,
      orgId: orgId || null,
      enabled: d.enabled,
    },
  };
}

/**
 * Tích hợp LMS (F95, ADR-0013): công tắc chung, địa chỉ của Classail để dán vào LMS, danh sách LMS (thêm, sửa, bật tắt,
 * xoá có xác nhận). Mọi thay đổi có hiệu lực ngay ở lần mở kế tiếp, không cần deploy lại.
 */
export default function SystemLti() {
  const t = useT(system);
  const tag = useLocaleTag();
  const q = useApiQuery(['system-lti'], () => systemApi.lti());
  const [editing, setEditing] = useState<LtiPlatformView | 'new' | null>(null);
  const [removing, setRemoving] = useState<LtiPlatformView | null>(null);
  const [busy, setBusy] = useState(false);

  /** Sửa trạng thái đã tải; chỉ gọi sau khi tải xong (nút chỉ hiện khi có dữ liệu). */
  const patch = (fn: (s: LtiAdminState) => LtiAdminState) =>
    q.setData((s) => (s ? fn(s) : (s as unknown as LtiAdminState)));
  const upsert = (p: LtiPlatformView) =>
    patch((s) => ({
      ...s,
      platforms: s.platforms.some((x) => x.id === p.id)
        ? s.platforms.map((x) => (x.id === p.id ? p : x))
        : [...s.platforms, p],
    }));

  const setMaster = async (enabled: boolean) => {
    setBusy(true);
    try {
      q.setData(await systemApi.setLtiEnabled(enabled));
      toast(t(enabled ? 'lti.master.toastOn' : 'lti.master.toastOff'));
    } catch (e) {
      toast(errorMessage(e, t('lti.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const setPlatformEnabled = async (p: LtiPlatformView, enabled: boolean) => {
    const result = validateLtiDraft({ ...draftOf(p), enabled });
    if (!('body' in result)) return;
    try {
      upsert(await systemApi.updateLtiPlatform(p.id, result.body));
      toast(t('lti.toast.updated'));
    } catch (e) {
      toast(errorMessage(e, t('lti.toast.failed')), 'danger');
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await systemApi.removeLtiPlatform(removing.id);
      patch((s) => ({
        ...s,
        platforms: s.platforms.filter((x) => x.id !== removing.id),
      }));
      toast(t('lti.toast.removed'));
      setRemoving(null);
    } catch (e) {
      toast(errorMessage(e, t('lti.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(tag, {
      dateStyle: 'short',
      timeStyle: 'short',
    });

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <SkelTable
        heads={[
          t('lti.platforms.col.name'),
          t('lti.platforms.col.issuer'),
          t('lti.platforms.col.state'),
        ]}
      />
    );
  else if (q.state === 'error' || !q.data)
    body = <ErrorState title={t('lti.loadFailed')} onRetry={q.retry} />;
  else {
    const s = q.data;
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Card>
          <div
            style={{
              display: 'flex',
              gap: 16,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h2 className="h3" style={{ margin: 0 }}>
                {t('lti.master.title')}
              </h2>
              <p className="sm muted" style={{ margin: 0 }}>
                {t(s.enabled ? 'lti.master.on' : 'lti.master.off')}
              </p>
              {s.updatedAt && (
                <span className="sm muted">
                  {t('lti.master.updatedAt', { time: fmt(s.updatedAt) })}
                </span>
              )}
            </div>
            <Switch
              checked={s.enabled}
              label={t('lti.master.label')}
              onChange={(v) => {
                if (!busy) void setMaster(v);
              }}
            />
          </div>
        </Card>
        <ToolCard tool={s.tool} />
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <h2 className="h3" style={{ margin: 0 }}>
              {t('lti.platforms.title')}
            </h2>
            <span className="sm muted">
              {t('lti.platforms.count', { count: s.platforms.length })}
            </span>
          </div>
          {s.platforms.length === 0 ? (
            <Card>
              <EmptyState
                icon={Plug}
                title={t('lti.platforms.empty')}
                text={t('lti.platforms.emptyText')}
              />
            </Card>
          ) : (
            <PlatformTable
              items={s.platforms}
              fmt={fmt}
              onToggle={(p, v) => void setPlatformEnabled(p, v)}
              onEdit={setEditing}
              onRemove={setRemoving}
            />
          )}
        </section>
      </div>
    );
  }

  return (
    <AdminShell
      active="systemLti"
      title={t('lti.title')}
      sub={t('lti.sub')}
      actions={
        <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
          {t('lti.platforms.create')}
        </Button>
      }
    >
      <div style={{ maxWidth: 1100 }}>{body}</div>
      {editing && (
        <PlatformDialog
          platform={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            upsert(p);
            setEditing(null);
          }}
        />
      )}
      {removing && (
        <Dialog
          title={t('lti.removeDialog.title')}
          onClose={() => setRemoving(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                {tr(common, 'action.cancel')}
              </Button>
              <Button
                variant="danger"
                icon={Trash2}
                disabled={busy}
                onClick={() => void remove()}
              >
                {t('lti.removeDialog.confirm')}
              </Button>
            </>
          }
        >
          <p className="sm" style={{ margin: 0 }}>
            {t('lti.removeDialog.text', { name: removing.name })}
          </p>
        </Dialog>
      )}
    </AdminShell>
  );
}

function ToolCard({ tool }: { tool: LtiToolInfo }) {
  const t = useT(system);
  const rows = [
    ['launchUrl', tool.launchUrl],
    ['loginUrl', tool.loginUrl],
    ['jwksUrl', tool.jwksUrl],
  ] as const;
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(t('lti.tool.copied'));
    } catch {
      /* trình duyệt chặn clipboard: người dùng tự chọn chữ */
    }
  };
  return (
    <Card>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 className="h3" style={{ margin: 0 }}>
            {t('lti.tool.title')}
          </h2>
          <p className="sm muted" style={{ margin: 0 }}>
            {t('lti.tool.text')}
          </p>
        </div>
        {!tool.keyConfigured && (
          <Notice tone="warning" title={t('lti.tool.missingTitle')}>
            {t('lti.tool.missingText')}
          </Notice>
        )}
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(180px, auto) 1fr',
            gap: '8px 16px',
            margin: 0,
          }}
        >
          {rows.map(([key, value]) => (
            <div key={key} style={{ display: 'contents' }}>
              <dt className="sm muted">{t(`lti.tool.${key}`)}</dt>
              <dd
                style={{
                  margin: 0,
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  minWidth: 0,
                }}
              >
                <code className="sm" style={{ overflowWrap: 'anywhere' }}>
                  {value ?? '—'}
                </code>
                {value && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Copy}
                    aria-label={`${t('lti.tool.copy')} ${t(`lti.tool.${key}`)}`}
                    onClick={() => void copy(value)}
                  >
                    {t('lti.tool.copy')}
                  </Button>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

function PlatformTable({
  items,
  fmt,
  onToggle,
  onEdit,
  onRemove,
}: {
  items: LtiPlatformView[];
  fmt: (iso: string) => string;
  onToggle: (p: LtiPlatformView, enabled: boolean) => void;
  onEdit: (p: LtiPlatformView) => void;
  onRemove: (p: LtiPlatformView) => void;
}) {
  const t = useT(system);
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>{t('lti.platforms.col.name')}</th>
            <th>{t('lti.platforms.col.issuer')}</th>
            <th>{t('lti.platforms.col.domains')}</th>
            <th>{t('lti.platforms.col.org')}</th>
            <th>{t('lti.platforms.col.usage')}</th>
            <th>{t('lti.platforms.col.state')}</th>
            <th style={{ textAlign: 'right' }}>
              {t('lti.platforms.col.actions')}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td>
                <div className="sm md">{p.name}</div>
                <div className="sm muted">{LTI_VENDOR_LABELS[p.vendor]}</div>
              </td>
              <td className="sm" style={{ maxWidth: 260 }}>
                <div style={{ overflowWrap: 'anywhere' }}>{p.issuer}</div>
                <div className="muted">{p.clientId}</div>
              </td>
              <td className="sm">{p.emailDomains.join(', ')}</td>
              <td className="sm">
                {p.orgId ? (
                  <span title={p.orgId}>{p.orgName ?? p.orgId}</span>
                ) : (
                  <span className="muted">{t('lti.platforms.noOrg')}</span>
                )}
              </td>
              <td className="sm">
                <div>
                  {t('lti.platforms.usage', {
                    users: p.linkedUsers,
                    links: p.resourceLinks,
                  })}
                </div>
                {p.lastLaunchAt && (
                  <div className="muted">
                    {t('lti.platforms.lastLaunch', {
                      time: fmt(p.lastLaunchAt),
                    })}
                  </div>
                )}
              </td>
              <td>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Switch
                    checked={p.enabled}
                    label={t('lti.platforms.toggleLabel', { name: p.name })}
                    onChange={(v) => onToggle(p, v)}
                  />
                  <span
                    className={`badge ${p.enabled ? 'tone-success' : 'tone-neutral'}`}
                  >
                    {t(
                      p.enabled
                        ? 'lti.platforms.enabled'
                        : 'lti.platforms.disabled',
                    )}
                  </span>
                </div>
              </td>
              <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Pencil}
                  aria-label={t('lti.platforms.editLabel', { name: p.name })}
                  onClick={() => onEdit(p)}
                >
                  {t('lti.platforms.edit')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Trash2}
                  aria-label={t('lti.platforms.removeLabel', { name: p.name })}
                  onClick={() => onRemove(p)}
                >
                  {t('lti.platforms.remove')}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function PlatformDialog({
  platform,
  onClose,
  onSaved,
}: {
  platform: LtiPlatformView | null;
  onClose: () => void;
  onSaved: (p: LtiPlatformView) => void;
}) {
  const t = useT(system);
  const [draft, setDraft] = useState<Draft>(() =>
    platform ? draftOf(platform) : EMPTY,
  );
  const [errors, setErrors] = useState<DraftErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const title = t(platform ? 'lti.form.editTitle' : 'lti.form.createTitle');

  const save = async () => {
    const result = validateLtiDraft(draft);
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = platform
        ? await systemApi.updateLtiPlatform(platform.id, result.body)
        : await systemApi.createLtiPlatform(result.body);
      toast(t(platform ? 'lti.toast.updated' : 'lti.toast.created'));
      onSaved(saved);
    } catch (e) {
      const fields = fieldErrors(e) as DraftErrors;
      if (isApiError(e, 'ORGANIZATION_NOT_FOUND'))
        fields.orgId = t('lti.form.orgNotFound');
      if (isApiError(e, 'LTI_PLATFORM_EXISTS'))
        fields.clientId = t('lti.form.exists');
      if (Object.keys(fields).length) setErrors(fields);
      else toast(errorMessage(e, t('lti.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const vendorHint =
    draft.vendor === 'MOODLE'
      ? t('lti.form.moodleHint')
      : draft.vendor === 'CANVAS'
        ? t('lti.form.canvasHint')
        : t('lti.form.vendorHint');

  const field = (
    key: 'issuer' | 'clientId' | 'authUrl' | 'tokenUrl' | 'jwksUrl',
    max: number,
  ) => (
    <TextField
      label={t(`lti.form.${key}`)}
      value={draft[key]}
      error={errors[key]}
      maxLength={max}
      spellCheck={false}
      onChange={(e) => set({ [key]: e.target.value })}
    />
  );

  return (
    <Dialog
      title={title}
      width={680}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr(common, 'action.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {t('lti.form.save')}
          </Button>
        </>
      }
    >
      <form
        aria-label={title}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <SelectField
            label={t('lti.form.vendor')}
            value={draft.vendor}
            options={LTI_VENDORS.map((v) => ({
              value: v,
              label: LTI_VENDOR_LABELS[v],
            }))}
            onChange={(e) => set({ vendor: e.target.value as LtiVendor })}
          />
          <TextField
            label={t('lti.form.name')}
            placeholder={t('lti.form.namePlaceholder')}
            value={draft.name}
            error={errors.name}
            maxLength={LTI_LIMITS.nameMaxLength}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <p className="sm muted" style={{ margin: 0 }}>
          {vendorHint}
        </p>
        {field('issuer', LTI_LIMITS.urlMaxLength)}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          {field('clientId', LTI_LIMITS.idMaxLength)}
          <TextArea
            label={t('lti.form.deploymentIds')}
            hint={t('lti.form.deploymentHint')}
            value={draft.deploymentIds}
            error={errors.deploymentIds}
            rows={2}
            spellCheck={false}
            onChange={(e) => set({ deploymentIds: e.target.value })}
          />
        </div>
        {field('authUrl', LTI_LIMITS.urlMaxLength)}
        {field('tokenUrl', LTI_LIMITS.urlMaxLength)}
        {field('jwksUrl', LTI_LIMITS.urlMaxLength)}
        <TextArea
          label={t('lti.form.emailDomains')}
          hint={t('lti.form.emailHint')}
          value={draft.emailDomains}
          error={errors.emailDomains}
          rows={2}
          spellCheck={false}
          onChange={(e) => set({ emailDomains: e.target.value })}
        />
        <TextField
          label={t('lti.form.orgId')}
          hint={t('lti.form.orgHint')}
          placeholder={t('lti.form.orgPlaceholder')}
          value={draft.orgId}
          error={errors.orgId}
          spellCheck={false}
          onChange={(e) => set({ orgId: e.target.value })}
        />
        <label
          style={{ display: 'flex', gap: 12, alignItems: 'center' }}
          className="label"
        >
          <Switch
            checked={draft.enabled}
            label={t('lti.form.enabled')}
            onChange={(enabled) => set({ enabled })}
          />
          {t('lti.form.enabled')}
        </label>
      </form>
    </Dialog>
  );
}
