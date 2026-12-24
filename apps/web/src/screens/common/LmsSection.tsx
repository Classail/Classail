'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  CircleAlert,
  Copy,
  Info,
  Pencil,
  Plus,
} from 'lucide-react';
import {
  LTI_VENDOR_LABELS,
  type LtiToolInfo,
  type MyLtiPlatformView,
  type MyLtiState,
} from '@classail/contracts';
import {
  Badge,
  Button,
  Dialog,
  ErrorState,
  Ic,
  Notice,
  SkelCards,
  Tabs,
  TextField,
  toast,
} from '@classail/ui';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useT } from '@classail/web-core/i18n';
import { ProChip } from '../../components/ProChip';
import { PlanContact } from '../../components/PlanParts';
import { eLms } from '../../lib/i18n/messages/e-lms';
import {
  lmsBody,
  lmsDraft,
  validateLms,
  type LmsDraft,
  type LmsErrors,
} from '../../lib/lms';
import { usePlan } from '../../lib/plan';
import { useSettingsDialog } from '../../lib/settingsDialog';
import { dmy, hhmm } from '../teacher/format';

/** Mục Tích hợp LMS trong Cài đặt (C-07; BR-44, RB-136): giới thiệu, danh sách LMS của tôi, form khai báo. */
export function LmsSection() {
  const t = useT(eLms);
  const q = useApiQuery(['lti', 'mine'], () =>
    api<MyLtiState>('/lti/platforms'),
  );
  /** Form đang mở: thêm mới, hay LMS đang sửa. */
  const [form, setForm] = useState<'new' | MyLtiPlatformView | null>(null);
  if (q.state === 'loading') return <SkelCards n={2} />;
  if (!q.data)
    return (
      <ErrorState
        title={t('title')}
        text={errorMessage(q.error)}
        onRetry={q.retry}
      />
    );
  const state = q.data;
  if (form)
    return (
      <LmsForm
        key={form === 'new' ? 'new' : form.id}
        tool={state.tool}
        editing={form === 'new' ? null : form}
        onDone={(saved) => {
          if (saved) void q.reload();
          setForm(null);
        }}
      />
    );
  if (state.maxLms === 0 && !state.platforms.length) return <LmsIntro />;
  return <LmsList state={state} reload={q.reload} onForm={setForm} />;
}

function LmsIntro() {
  const t = useT(eLms);
  const open = useSettingsDialog((s) => s.open);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h3 className="h3 lms-title">
          {t('title')} <ProChip />
        </h3>
        <p>{t('intro')}</p>
      </div>
      <ol className="lms-steps">
        <li>{t('step.declare')}</li>
        <li>{t('step.add')}</li>
        <li>{t('step.open')}</li>
      </ol>
      <PlanContact kind="use" />
      <div>
        <Button onClick={() => open('plan')}>{t('seePro')}</Button>
      </div>
    </div>
  );
}

function LmsList({
  state,
  reload,
  onForm,
}: {
  state: MyLtiState;
  reload: () => Promise<void>;
  onForm: (form: 'new' | MyLtiPlatformView) => void;
}) {
  const t = useT(eLms);
  const { plan } = usePlan();
  const { platforms, maxLms, tool } = state;
  const ended = maxLms === 0;
  const full = !ended && platforms.length >= maxLms;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {(!state.enabled || !tool.keyConfigured) && (
        <Notice tone="info" icon={Info} title={t('pausedTitle')}>
          {t('pausedText')}
        </Notice>
      )}
      {ended && (
        <Notice tone="warning" icon={CircleAlert} title={t('endedTitle')}>
          {t('endedText')}
        </Notice>
      )}
      <div className="lms-head">
        <div>
          <h3 className="h3">{t('mine')}</h3>
          {!ended && (
            <p className="sm muted">
              {full
                ? t('full', { max: maxLms })
                : t('quota', {
                    used: platforms.length,
                    max: maxLms,
                    plan: plan?.name ?? '',
                  })}
            </p>
          )}
        </div>
        {!ended && (
          <Button
            size="sm"
            icon={Plus}
            disabled={full}
            onClick={() => onForm('new')}
          >
            {t('add')}
          </Button>
        )}
      </div>
      {platforms.length ? (
        <ul className="lms-list">
          {platforms.map((p) => (
            <LmsItem
              key={p.id}
              platform={p}
              reload={reload}
              onEdit={() => onForm(p)}
            />
          ))}
        </ul>
      ) : (
        <p className="muted">{t('empty')}</p>
      )}
      <div>
        <h3 className="h3">{t('address.title')}</h3>
        <p className="sm muted" style={{ padding: '2px 0 8px' }}>
          {t('address.text')}
        </p>
        <Addresses tool={tool} />
      </div>
    </div>
  );
}

function LmsItem({
  platform: p,
  reload,
  onEdit,
}: {
  platform: MyLtiPlatformView;
  reload: () => Promise<void>;
  onEdit: () => void;
}) {
  const t = useT(eLms);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const last = p.lastLaunchAt ? Date.parse(p.lastLaunchAt) : null;
  const run = async (
    action: () => Promise<unknown>,
    done: string,
    failed: string,
  ) => {
    setBusy(true);
    try {
      await action();
      toast(done);
      setConfirm(false);
      await reload();
    } catch (e) {
      toast(errorMessage(e, failed), 'danger');
    } finally {
      setBusy(false);
    }
  };
  const toggle = () =>
    run(
      () =>
        api(`/lti/platforms/${p.id}`, {
          method: 'PATCH',
          body: { ...lmsBody(p), enabled: !p.enabled },
        }),
      t(p.enabled ? 'toast.off' : 'toast.on', { name: p.name }),
      t('error.save'),
    );
  const remove = () =>
    run(
      () => api(`/lti/platforms/${p.id}`, { method: 'DELETE' }),
      t('toast.removed', { name: p.name }),
      t('error.remove'),
    );
  const action = (key: 'edit' | 'turnOn' | 'turnOff' | 'remove') => ({
    children: t(key),
    'aria-label': t('actionFor', { action: t(key), name: p.name }),
  });
  return (
    <li className="lms-item">
      <div className="lms-item-head">
        <div>
          <strong>{p.name}</strong>
          <p className="sm muted">
            {LTI_VENDOR_LABELS[p.vendor]}, {p.issuer}
          </p>
        </div>
        <span className="lms-tags">
          {p.status === 'VERIFIED' && (
            <Badge tone="info">{t('status.verified')}</Badge>
          )}
          <Badge tone={p.locked ? 'danger' : p.enabled ? 'success' : 'neutral'}>
            {t(
              p.locked
                ? 'status.locked'
                : p.enabled
                  ? 'status.on'
                  : 'status.off',
            )}
          </Badge>
        </span>
      </div>
      <p className="sm muted">
        {(last || p.linkedUsers > 0 || p.resourceLinks > 0) && (
          <>
            {t('usage', { users: p.linkedUsers, links: p.resourceLinks })}
            <br />
          </>
        )}
        {last
          ? t('lastLaunch', { date: dmy(last), time: hhmm(last) })
          : t('neverLaunched')}
      </p>
      {p.locked ? (
        <p className="sm">{t('lockedText')}</p>
      ) : (
        <div className="lms-actions">
          <Button
            variant="secondary"
            size="sm"
            icon={Pencil}
            disabled={busy}
            onClick={onEdit}
            {...action('edit')}
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void toggle()}
            {...action(p.enabled ? 'turnOff' : 'turnOn')}
          />
          <Button
            variant="danger-flat"
            size="sm"
            disabled={busy}
            onClick={() => setConfirm(true)}
            {...action('remove')}
          />
        </div>
      )}
      {confirm && (
        <Dialog
          title={t('confirm.title', { name: p.name })}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                {t('form.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                {t('confirm.remove')}
              </Button>
            </>
          }
        >
          <p>
            {t('confirm.text')}
            {p.linkedUsers > 0 &&
              ` ${t('confirm.relink', { users: p.linkedUsers })}`}
          </p>
        </Dialog>
      )}
    </li>
  );
}

/** Ba địa chỉ của Classail để dán vào LMS, mỗi dòng một nút sao chép. */
function Addresses({ tool }: { tool: LtiToolInfo }) {
  const t = useT(eLms);
  const copy = async (value: string, name: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(t('address.copied', { name }));
    } catch {
      toast(t('address.copyFailed'), 'danger');
    }
  };
  return (
    <ul className="lms-addresses">
      {(['launchUrl', 'loginUrl', 'jwksUrl'] as const).map((key) => {
        const value = tool[key];
        const name = t(`address.${key}`);
        return (
          <li key={key}>
            <strong>{name}</strong>
            <span className="sm muted">{value ?? t('address.missing')}</span>
            {value && (
              <Button
                variant="secondary"
                size="sm"
                icon={Copy}
                aria-label={t('address.copy', { name })}
                onClick={() => void copy(value, name)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Câu hướng dẫn có tên nút của LMS giữa hai dấu `**`. */
function Marked({ text }: { text: string }) {
  return text
    .split('**')
    .map((part, i) =>
      i % 2 ? (
        <strong key={i}>{part}</strong>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
}

const GUIDES = {
  MOODLE: ['moodle1', 'moodle2', 'moodle3', 'moodle4'],
  CANVAS: ['canvas1', 'canvas2', 'canvas3', 'canvas4'],
  OTHER: ['other1', 'other2', 'other3'],
} as const;
type GuideKind = keyof typeof GUIDES;
const GUIDE_KINDS = Object.keys(GUIDES) as GuideKind[];

function LmsForm({
  tool,
  editing,
  onDone,
}: {
  tool: LtiToolInfo;
  editing: MyLtiPlatformView | null;
  onDone: (saved: boolean) => void;
}) {
  const t = useT(eLms);
  const [draft, setDraft] = useState<LmsDraft>(() =>
    lmsDraft(editing ?? undefined),
  );
  const [errors, setErrors] = useState<LmsErrors>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  // Danh sách vừa được thay bằng form: đưa con trỏ về đầu form, không để rơi ra ngoài hộp Cài đặt.
  useEffect(() => backRef.current?.focus(), []);
  // Có ô sai: tới ô sai đầu tiên.
  useEffect(() => {
    if (Object.keys(errors).length)
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [errors]);

  const guide: GuideKind =
    draft.vendor === 'MOODLE' || draft.vendor === 'CANVAS'
      ? draft.vendor
      : 'OTHER';
  const field = (key: Exclude<keyof LmsDraft, 'vendor'>) => ({
    label: t(`form.${key}`),
    value: draft[key],
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setDraft((d) => ({ ...d, [key]: e.target.value })),
  });
  const url = (key: 'issuer' | 'jwksUrl' | 'tokenUrl' | 'authUrl') => ({
    ...field(key),
    inputMode: 'url' as const,
    autoComplete: 'off',
    spellCheck: false,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const checked = validateLms(draft);
    if ('errors' in checked) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api(editing ? `/lti/platforms/${editing.id}` : '/lti/platforms', {
        method: editing ? 'PATCH' : 'POST',
        body: checked.body,
      });
      toast(
        t(editing ? 'toast.saved' : 'toast.added', { name: checked.body.name }),
      );
      onDone(true);
    } catch (err) {
      const fields: LmsErrors = isApiError(err, 'LTI_PLATFORM_EXISTS')
        ? { clientId: t('error.exists') }
        : fieldErrors(err);
      if (Object.keys(fields).length) setErrors(fields);
      else toast(errorMessage(err, t('error.save')), 'danger');
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <button
        ref={backRef}
        type="button"
        className="lms-back"
        onClick={() => onDone(false)}
      >
        <Ic i={ChevronLeft} size={16} />
        {t('title')}
      </button>
      {!editing && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 className="h3">{t('guide.title')}</h3>
            <Tabs<GuideKind>
              label={t('guide.tabs')}
              value={guide}
              onChange={(vendor) => setDraft((d) => ({ ...d, vendor }))}
              tabs={GUIDE_KINDS.map((id) => ({ id, label: t(`guide.${id}`) }))}
              gap={12}
            >
              <ol className="lms-steps sm">
                {GUIDES[guide].map((key) => (
                  <li key={key}>
                    <Marked text={t(`guide.${key}`)} />
                  </li>
                ))}
              </ol>
              {guide === 'CANVAS' && (
                <p className="sm muted">{t('guide.canvasNote')}</p>
              )}
            </Tabs>
            <Addresses tool={tool} />
          </div>
          <hr className="plan-rule" />
        </>
      )}
      <form
        ref={formRef}
        noValidate
        onSubmit={submit}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <h3 className="h3">
          {editing
            ? t('form.editTitle', { name: editing.name })
            : t('form.title')}
        </h3>
        {editing?.status === 'VERIFIED' && (
          <Notice tone="info" icon={Info} title={t('form.verifiedHint')} />
        )}
        <TextField
          {...field('name')}
          placeholder={t('form.namePlaceholder')}
          autoComplete="off"
        />
        <TextField
          {...url('issuer')}
          hint={editing ? t('form.issuerEditHint') : undefined}
        />
        <div className="lms-pair">
          <TextField
            {...field('clientId')}
            autoComplete="off"
            spellCheck={false}
          />
          <TextField
            {...field('deploymentIds')}
            hint={t('form.deploymentHint')}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <TextField {...url('jwksUrl')} />
        <TextField {...url('tokenUrl')} />
        <TextField {...url('authUrl')} />
        <div className="lms-form-actions">
          <Button variant="ghost" onClick={() => onDone(false)}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? t('form.saving') : editing ? t('form.save') : t('add')}
          </Button>
        </div>
      </form>
    </div>
  );
}
