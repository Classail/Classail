'use client';

import { useState } from 'react';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  NOTICE_TEXT_MAX_LENGTH,
  SYSTEM_NOTICE_LEVELS,
  type SaveSystemNoticeRequest,
  type SystemNoticeLevel,
  type SystemNoticeState,
  type SystemNoticeView,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Radio,
  SkelTable,
  SystemNoticeBar,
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
const HOUR_MS = 60 * 60 * 1000;

const STATE_TONE: Record<SystemNoticeState, string> = {
  SCHEDULED: 'tone-info',
  ACTIVE: 'tone-success',
  ENDED: 'tone-neutral',
  REMOVED: 'tone-danger',
};

/** Ô datetime-local nhận và trả giờ máy người dùng dạng YYYY-MM-DDTHH:mm. */
export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface Draft {
  level: SystemNoticeLevel;
  textVi: string;
  textEn: string;
  startsAt: string;
  endsAt: string;
  orgId: string;
}

type DraftErrors = Partial<Record<keyof Draft, string>>;

function emptyDraft(): Draft {
  const start = new Date();
  start.setSeconds(0, 0);
  return {
    level: 'INFO',
    textVi: '',
    textEn: '',
    startsAt: toLocalInput(start),
    endsAt: toLocalInput(new Date(start.getTime() + HOUR_MS)),
    orgId: '',
  };
}

function draftOf(n: SystemNoticeView): Draft {
  return {
    level: n.level,
    textVi: n.textVi,
    textEn: n.textEn,
    startsAt: toLocalInput(new Date(n.startsAt)),
    endsAt: toLocalInput(new Date(n.endsAt)),
    orgId: n.orgId ?? '',
  };
}

/** Kiểm như API (RB-120) để báo lỗi ngay ở ô; trả lỗi hoặc request đã chuẩn hoá. */
function validate(
  d: Draft,
): { errors: DraftErrors } | { body: SaveSystemNoticeRequest } {
  const errors: DraftErrors = {};
  const textVi = d.textVi.trim();
  const textEn = d.textEn.trim();
  const max = NOTICE_TEXT_MAX_LENGTH;
  for (const [key, text] of [
    ['textVi', textVi],
    ['textEn', textEn],
  ] as const) {
    if (!text) errors[key] = tr(system, 'notices.form.required');
    else if (text.length > max)
      errors[key] = tr(system, 'notices.form.tooLong', { max });
  }
  const startsAt = d.startsAt ? new Date(d.startsAt) : null;
  const endsAt = d.endsAt ? new Date(d.endsAt) : null;
  if (!startsAt || Number.isNaN(startsAt.getTime()))
    errors.startsAt = tr(system, 'notices.form.timeRequired');
  if (!endsAt || Number.isNaN(endsAt.getTime()))
    errors.endsAt = tr(system, 'notices.form.timeRequired');
  else if (startsAt && endsAt <= startsAt)
    errors.endsAt = tr(system, 'notices.form.rangeInvalid');
  const orgId = d.orgId.trim();
  if (orgId && !UUID_RE.test(orgId))
    errors.orgId = tr(system, 'notices.form.orgInvalid');
  if (Object.keys(errors).length || !startsAt || !endsAt) return { errors };
  return {
    body: {
      level: d.level,
      textVi,
      textEn,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      orgId: orgId || null,
    },
  };
}

/**
 * Thông báo hệ thống (F72, BR-38, RB-120): danh sách kèm trạng thái, tạo, sửa (khi chưa gỡ, chưa kết thúc), gỡ có
 * xác nhận, xem trước dải thông báo như web hiện.
 */
export default function SystemNotices() {
  const t = useT(system);
  const q = useApiQuery(['system-notices'], () => systemApi.notices(), {
    isEmpty: (d) => d.length === 0,
  });
  const [editing, setEditing] = useState<SystemNoticeView | 'new' | null>(null);
  const [removing, setRemoving] = useState<SystemNoticeView | null>(null);
  const [busy, setBusy] = useState(false);

  /** Thay hoặc thêm thông báo vừa lưu vào đầu danh sách (mới tạo trước). */
  const upsert = (n: SystemNoticeView) =>
    q.setData((list = []) =>
      list.some((x) => x.id === n.id)
        ? list.map((x) => (x.id === n.id ? n : x))
        : [n, ...list],
    );

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      upsert(await systemApi.removeNotice(removing.id));
      toast(t('notices.toast.removed'));
      setRemoving(null);
    } catch (e) {
      toast(errorMessage(e, t('notices.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <SkelTable
        heads={[
          t('notices.col.level'),
          t('notices.col.content'),
          t('notices.col.time'),
          t('notices.col.scope'),
          t('notices.col.state'),
        ]}
      />
    );
  else if (q.state === 'error')
    body = <ErrorState title={t('notices.loadFailed')} onRetry={q.retry} />;
  else if (q.state === 'empty')
    body = (
      <Card>
        <EmptyState
          icon={Megaphone}
          title={t('notices.empty')}
          text={t('notices.emptyText')}
        />
      </Card>
    );
  else if (q.data)
    body = (
      <NoticeTable items={q.data} onEdit={setEditing} onRemove={setRemoving} />
    );

  return (
    <AdminShell
      active="systemNotices"
      title={t('notices.title')}
      sub={t('notices.sub')}
      actions={
        <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
          {t('notices.create')}
        </Button>
      }
    >
      <div style={{ maxWidth: 1100 }}>{body}</div>
      {editing && (
        <NoticeDialog
          notice={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(n) => {
            upsert(n);
            setEditing(null);
          }}
        />
      )}
      {removing && (
        <Dialog
          title={t('notices.removeDialog.title')}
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
                {t('notices.removeDialog.confirm')}
              </Button>
            </>
          }
        >
          <p className="sm" style={{ margin: 0 }}>
            {t('notices.removeDialog.text')}
          </p>
          <div style={{ marginTop: 12 }}>
            <SystemNoticeBar
              level={removing.level}
              text={removing.textVi}
              preview
            />
          </div>
        </Dialog>
      )}
    </AdminShell>
  );
}

function NoticeTable({
  items,
  onEdit,
  onRemove,
}: {
  items: SystemNoticeView[];
  onEdit: (n: SystemNoticeView) => void;
  onRemove: (n: SystemNoticeView) => void;
}) {
  const t = useT(system);
  const tag = useLocaleTag();
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(tag, {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span className="sm muted">
        {t('notices.count', { count: items.length })}
      </span>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>{t('notices.col.level')}</th>
              <th>{t('notices.col.content')}</th>
              <th>{t('notices.col.time')}</th>
              <th>{t('notices.col.scope')}</th>
              <th>{t('notices.col.state')}</th>
              <th>{t('notices.col.createdBy')}</th>
              <th style={{ textAlign: 'right' }}>{t('notices.col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((n) => {
              const editable = n.state === 'SCHEDULED' || n.state === 'ACTIVE';
              return (
                <tr key={n.id}>
                  <td>
                    <span
                      className={`badge ${n.level === 'WARNING' ? 'tone-warning' : 'tone-info'}`}
                    >
                      {t(`notices.level.${n.level}`)}
                    </span>
                  </td>
                  <td style={{ minWidth: 240, maxWidth: 360 }}>
                    <div className="sm">{n.textVi}</div>
                    <div className="sm muted">{n.textEn}</div>
                  </td>
                  <td className="sm" style={{ whiteSpace: 'nowrap' }}>
                    {t('notices.range', {
                      from: fmt(n.startsAt),
                      to: fmt(n.endsAt),
                    })}
                  </td>
                  <td className="sm">
                    {n.orgId ? (
                      <span title={n.orgId}>{n.orgName ?? n.orgId}</span>
                    ) : (
                      <span className="muted">{t('notices.everyone')}</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${STATE_TONE[n.state]}`}>
                      {t(`notices.state.${n.state}`)}
                    </span>
                  </td>
                  <td className="sm">
                    {n.createdByName ?? (
                      <span className="muted">
                        {t('notices.unknownCreator')}
                      </span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {editable && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Pencil}
                        aria-label={t('notices.editLabel', { text: n.textVi })}
                        onClick={() => onEdit(n)}
                      >
                        {t('notices.edit')}
                      </Button>
                    )}
                    {n.state !== 'REMOVED' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        aria-label={t('notices.removeLabel', {
                          text: n.textVi,
                        })}
                        onClick={() => onRemove(n)}
                      >
                        {t('notices.remove')}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function NoticeDialog({
  notice,
  onClose,
  onSaved,
}: {
  notice: SystemNoticeView | null;
  onClose: () => void;
  onSaved: (n: SystemNoticeView) => void;
}) {
  const t = useT(system);
  const [draft, setDraft] = useState<Draft>(() =>
    notice ? draftOf(notice) : emptyDraft(),
  );
  const [errors, setErrors] = useState<DraftErrors>({});
  const [busy, setBusy] = useState(false);
  const max = NOTICE_TEXT_MAX_LENGTH;
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

  const save = async () => {
    const result = validate(draft);
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = notice
        ? await systemApi.updateNotice(notice.id, result.body)
        : await systemApi.createNotice(result.body);
      toast(t(notice ? 'notices.toast.updated' : 'notices.toast.created'));
      onSaved(saved);
    } catch (e) {
      const fields = fieldErrors(e) as DraftErrors;
      if (isApiError(e, 'ORGANIZATION_NOT_FOUND'))
        fields.orgId = t('notices.form.orgNotFound');
      if (Object.keys(fields).length) setErrors(fields);
      else toast(errorMessage(e, t('notices.toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const counter = (text: string) =>
    t('notices.form.counter', { count: text.trim().length, max });
  const previewVi = draft.textVi.trim();
  const previewEn = draft.textEn.trim();

  return (
    <Dialog
      title={t(notice ? 'notices.form.editTitle' : 'notices.form.createTitle')}
      width={640}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tr(common, 'action.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {t('notices.form.save')}
          </Button>
        </>
      }
    >
      <form
        aria-label={t(
          notice ? 'notices.form.editTitle' : 'notices.form.createTitle',
        )}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className="label">{t('notices.form.level')}</legend>
          {SYSTEM_NOTICE_LEVELS.map((level) => (
            <Radio
              key={level}
              name="notice-level"
              label={t(`notices.level.${level}`)}
              sub={t(`notices.levelHint.${level}`)}
              checked={draft.level === level}
              onChange={() => set({ level })}
            />
          ))}
        </fieldset>
        <TextArea
          label={t('notices.form.textVi')}
          value={draft.textVi}
          rows={2}
          error={errors.textVi}
          hint={counter(draft.textVi)}
          onChange={(e) => set({ textVi: e.target.value })}
        />
        <TextArea
          label={t('notices.form.textEn')}
          value={draft.textEn}
          rows={2}
          error={errors.textEn}
          hint={counter(draft.textEn)}
          onChange={(e) => set({ textEn: e.target.value })}
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          <TextField
            type="datetime-local"
            label={t('notices.form.startsAt')}
            value={draft.startsAt}
            error={errors.startsAt}
            onChange={(e) => set({ startsAt: e.target.value })}
          />
          <TextField
            type="datetime-local"
            label={t('notices.form.endsAt')}
            value={draft.endsAt}
            error={errors.endsAt}
            onChange={(e) => set({ endsAt: e.target.value })}
          />
        </div>
        <TextField
          label={t('notices.form.orgId')}
          placeholder={t('notices.form.orgPlaceholder')}
          hint={t('notices.form.orgHint')}
          value={draft.orgId}
          error={errors.orgId}
          spellCheck={false}
          onChange={(e) => set({ orgId: e.target.value })}
        />
        <section
          aria-label={t('notices.form.preview')}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <span className="label">{t('notices.form.preview')}</span>
          {previewVi || previewEn ? (
            <>
              <span className="sm muted">{t('notices.form.previewVi')}</span>
              <PreviewBar level={draft.level} text={previewVi} />
              <span className="sm muted">{t('notices.form.previewEn')}</span>
              <PreviewBar level={draft.level} text={previewEn} />
            </>
          ) : (
            <span className="sm muted">{t('notices.form.previewEmpty')}</span>
          )}
        </section>
      </form>
    </Dialog>
  );
}

/** Dải xem trước như web hiện, bo góc để tách khỏi form. */
function PreviewBar({
  level,
  text,
}: {
  level: SystemNoticeLevel;
  text: string;
}) {
  return (
    <div
      data-testid="notice-preview"
      style={{
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
        border: '1px solid var(--border)',
      }}
    >
      <SystemNoticeBar level={level} text={text || '…'} preview />
    </div>
  );
}
