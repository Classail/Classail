'use client';

import { useState } from 'react';
import {
  Copy,
  Pencil,
  Plug,
  Plus,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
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
    enabled: p.enabled,
  };
}

/** Mỗi dòng (hoặc dấu phẩy) một giá trị, bỏ khoảng trắng và dòng trống. */
const lines = (text: string) =>
  text
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Kiểm như API (SaveLtiPlatformDto) để báo lỗi ngay ở ô; trả lỗi hoặc request đã chuẩn hoá. LMS tự khai báo không có tên
 * miền email (RB-137).
 */
export function validateLtiDraft(
  d: Draft,
  selfDeclared = false,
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
  if (!emailDomains.length && !selfDeclared) errors.emailDomains = required;
  else if (badDomain)
    errors.emailDomains = tr(system, 'lti.form.domainInvalid', {
      value: badDomain,
    });
  else if (emailDomains.length > LTI_LIMITS.emailDomainsMax)
    errors.emailDomains = tr(system, 'lti.form.tooMany', {
      max: LTI_LIMITS.emailDomainsMax,
    });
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
      enabled: d.enabled,
    },
  };
}

/**
 * Tích hợp LMS (F95, ADR-0013): công tắc chung, địa chỉ của Classail để dán vào LMS, danh sách LMS (thêm, sửa, bật tắt,
 * xoá có xác nhận), xác minh hay bỏ xác minh LMS giảng viên tự khai báo (F77, RB-137). Mọi thay đổi có hiệu lực ngay ở lần mở kế tiếp, không cần deploy lại.
 */
export default function SystemLti() {
  const t = useT(system);
  const tag = useLocaleTag();
  const q = useApiQuery(['system-lti'], () => systemApi.lti());
  const [editing, setEditing] = useState<LtiPlatformView | 'new' | null>(null);
  const [removing, setRemoving] = useState<LtiPlatformView | null>(null);
  const [verifying, setVerifying] = useState<LtiPlatformView | null>(null);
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
    const result = validateLtiDraft(
      { ...draftOf(p), enabled },
      p.status === 'SELF_DECLARED',
    );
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
        <Card style={{ padding: 20 }}>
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
              onVerify={setVerifying}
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
      {verifying && (
        <VerifyDialog
          platform={verifying}
          onClose={() => setVerifying(null)}
          onSaved={(p) => {
            upsert(p);
            setVerifying(null);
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
    <Card style={{ padding: 20 }}>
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
  onVerify,
}: {
  items: LtiPlatformView[];
  fmt: (iso: string) => string;
  onToggle: (p: LtiPlatformView, enabled: boolean) => void;
  onEdit: (p: LtiPlatformView) => void;
  onRemove: (p: LtiPlatformView) => void;
  onVerify: (p: LtiPlatformView) => void;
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
            <th>{t('lti.platforms.col.owner')}</th>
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
              <td className="sm" style={{ minWidth: 200, maxWidth: 260 }}>
                <div style={{ overflowWrap: 'anywhere' }}>{p.issuer}</div>
                <div className="muted">{p.clientId}</div>
              </td>
              <td className="sm">{p.emailDomains.join(', ') || '—'}</td>
              <td className="sm">
                <div>{p.ownerName ?? t('lti.platforms.byOps')}</div>
                <div className="muted">
                  {t(
                    p.status === 'VERIFIED'
                      ? 'lti.platforms.verified'
                      : 'lti.platforms.selfDeclared',
                  )}
                </div>
                {/* LMS đội vận hành thêm luôn ở trạng thái đã xác minh. */}
                {p.ownerId && (
                  <Button
                    variant="secondary"
                    style={{ marginTop: 6 }}
                    size="sm"
                    icon={p.status === 'VERIFIED' ? ShieldOff : ShieldCheck}
                    aria-label={t(
                      p.status === 'VERIFIED'
                        ? 'lti.verify.undoLabel'
                        : 'lti.verify.openLabel',
                      { name: p.name },
                    )}
                    onClick={() => onVerify(p)}
                  >
                    {t(
                      p.status === 'VERIFIED'
                        ? 'lti.verify.undo'
                        : 'lti.verify.open',
                    )}
                  </Button>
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

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url;
  }
};

/** Tên miền `host` là `domain` hoặc tên miền con của nó. */
const within = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);

/**
 * Điều cần xem lại trước khi xác minh (RB-137): địa chỉ nằm khác máy chủ với Platform ID, và Platform ID không thuộc tên
 * miền email đã nhập. Chỉ cảnh báo, vì Canvas Cloud và LMS thuê ngoài khác tên miền là bình thường.
 */
export function verifyWarnings(p: LtiPlatformView, domains: string[]) {
  const issuer = hostOf(p.issuer);
  const otherHosts = [
    ...new Set([p.authUrl, p.tokenUrl, p.jwksUrl].map(hostOf)),
  ].filter((host) => host !== issuer);
  return {
    issuer,
    otherHosts,
    outside: domains.length > 0 && !domains.some((d) => within(issuer, d)),
  };
}

/** Xác minh LMS tự khai báo kèm tên miền email, hoặc bỏ xác minh. */
function VerifyDialog({
  platform: p,
  onClose,
  onSaved,
}: {
  platform: LtiPlatformView;
  onClose: () => void;
  onSaved: (p: LtiPlatformView) => void;
}) {
  const t = useT(system);
  const undo = p.status === 'VERIFIED';
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const domains = lines(text).map((x) => x.replace(/^@/, '').toLowerCase());
  const { issuer, otherHosts, outside } = verifyWarnings(p, domains);

  const save = async () => {
    const result = validateLtiDraft(
      { ...draftOf(p), emailDomains: undo ? '' : text },
      undo,
    );
    if ('errors' in result) {
      setError(result.errors.emailDomains ?? t('lti.verify.invalid'));
      return;
    }
    setBusy(true);
    try {
      const saved = await systemApi.updateLtiPlatform(p.id, {
        ...result.body,
        status: undo ? 'SELF_DECLARED' : 'VERIFIED',
      });
      toast(t(undo ? 'lti.verify.undone' : 'lti.verify.done'));
      onSaved(saved);
    } catch (e) {
      const field = fieldErrors(e).emailDomains;
      if (field) setError(field);
      else toast(errorMessage(e, t('lti.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t(undo ? 'lti.verify.undoTitle' : 'lti.verify.title', {
        name: p.name,
      })}
      width={600}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr(common, 'action.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {t(undo ? 'lti.verify.undo' : 'lti.verify.open')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="sm" style={{ margin: 0 }}>
          {t(undo ? 'lti.verify.undoText' : 'lti.verify.text')}
        </p>
        {!undo && (
          <>
            <dl
              style={{
                display: 'grid',
                gridTemplateColumns: 'max-content 1fr',
                gap: '6px 16px',
                margin: 0,
              }}
            >
              <dt className="sm muted">{t('lti.platforms.col.owner')}</dt>
              <dd className="sm" style={{ margin: 0 }}>
                {p.ownerName}
              </dd>
              <dt className="sm muted">{t('lti.platforms.col.issuer')}</dt>
              <dd
                className="sm"
                style={{ margin: 0, overflowWrap: 'anywhere' }}
              >
                {p.issuer}
              </dd>
            </dl>
            <TextArea
              label={t('lti.form.emailDomains')}
              hint={t('lti.form.emailHint')}
              value={text}
              error={error}
              rows={2}
              spellCheck={false}
              onChange={(e) => {
                setText(e.target.value);
                setError('');
              }}
            />
            {otherHosts.length > 0 && (
              <Notice tone="warning" title={t('lti.verify.hostsTitle')}>
                {t('lti.verify.hostsText', {
                  issuer,
                  hosts: otherHosts.join(', '),
                })}
              </Notice>
            )}
            {outside && (
              <Notice tone="warning" title={t('lti.verify.outsideTitle')}>
                {t('lti.verify.outsideText', { issuer })}
              </Notice>
            )}
            <p className="sm muted" style={{ margin: 0 }}>
              {t('lti.verify.unlink')}
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Liên kết cũ sẽ bị xoá khi lưu, như máy chủ xét (LtiAdminService); null khi không mất gì. */
export function lostLinks(
  p: LtiPlatformView,
  draft: Pick<Draft, 'issuer' | 'clientId' | 'jwksUrl'>,
): 'all' | 'users' | null {
  if (draft.issuer.trim().replace(/\/+$/, '') !== p.issuer)
    return p.linkedUsers || p.resourceLinks ? 'all' : null;
  return p.linkedUsers &&
    (draft.clientId.trim() !== p.clientId || draft.jwksUrl.trim() !== p.jwksUrl)
    ? 'users'
    : null;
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
  const selfDeclared = platform?.status === 'SELF_DECLARED';
  const unlink = platform && lostLinks(platform, draft);

  const save = async () => {
    const result = validateLtiDraft(draft, selfDeclared);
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
        {!selfDeclared && (
          <TextArea
            label={t('lti.form.emailDomains')}
            hint={t('lti.form.emailHint')}
            value={draft.emailDomains}
            error={errors.emailDomains}
            rows={2}
            spellCheck={false}
            onChange={(e) => set({ emailDomains: e.target.value })}
          />
        )}
        {unlink && (
          <Notice tone="warning" title={t('lti.form.unlinkTitle')}>
            {t(`lti.form.unlink.${unlink}`, {
              users: platform.linkedUsers,
              links: platform.resourceLinks,
            })}
          </Notice>
        )}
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
