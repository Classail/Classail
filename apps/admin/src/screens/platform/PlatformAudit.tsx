'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Crown, Filter } from 'lucide-react';
import {
  AUDIT_ACTIONS,
  type AuditAction,
  type AuditLogEntry,
  type AuditLogQuery,
} from '@classail/contracts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ic,
  IllEmptyTray,
  IllForbidden,
  SelectField,
  SkelTable,
  TextField,
  toast,
} from '@classail/ui';
import { isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { platform } from '../../messages/platform';
import { P } from '../../routes';
import { AdminShell } from '../../components/AdminShell';
import { platformApi } from './api';

const PAGE_SIZE = 50;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bộ lọc đang soạn trên form: ngày dạng YYYY-MM-DD theo giờ máy người xem. */
interface Draft {
  action: AuditAction | '';
  orgId: string;
  from: string;
  to: string;
}

const EMPTY: Draft = { action: '', orgId: '', from: '', to: '' };

/** Đầu ngày (giờ máy) của YYYY-MM-DD, cộng thêm `addDays` ngày, dạng ISO. */
function dayStart(date: string, addDays = 0): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + addDays);
  return d.toISOString();
}

/** Đổi bộ lọc trên form thành tham số API: `to` là đầu ngày hôm sau để tính trọn ngày cuối (from <= at < to). */
function toQuery(f: Draft, page: number): AuditLogQuery {
  return {
    page,
    pageSize: PAGE_SIZE,
    action: f.action || undefined,
    orgId: f.orgId.trim() || undefined,
    from: f.from ? dayStart(f.from) : undefined,
    to: f.to ? dayStart(f.to, 1) : undefined,
  };
}

/** Nhật ký thao tác của quản trị nền tảng (RB-69, NFR-07): bảng mới nhất trước, lọc hành động, tổ chức, ngày. */
export default function PlatformAudit() {
  const t = useT(platform);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft>(EMPTY);
  const [page, setPage] = useState(1);
  const [errors, setErrors] = useState<{ orgId?: string; to?: string }>({});

  const query = toQuery(applied, page);
  const q = useApiQuery(['platform-audit', query], () =>
    platformApi.auditLogs(query),
  );

  const apply = (next: Draft) => {
    const errs: typeof errors = {};
    if (next.orgId.trim() && !UUID_RE.test(next.orgId.trim()))
      errs.orgId = t('audit.orgInvalid');
    if (next.from && next.to && next.to < next.from)
      errs.to = t('audit.rangeInvalid');
    setErrors(errs);
    if (errs.orgId || errs.to) return;
    setDraft(next);
    setApplied(next);
    setPage(1);
  };

  const filters = (
    <Card as="section" style={{ padding: 16 }}>
      <form
        aria-label={t('audit.filters')}
        onSubmit={(e) => {
          e.preventDefault();
          apply(draft);
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
            alignItems: 'start',
          }}
        >
          <SelectField
            label={t('audit.action')}
            value={draft.action}
            onChange={(e) =>
              setDraft({ ...draft, action: e.target.value as Draft['action'] })
            }
            options={[
              { value: '', label: t('audit.allActions') },
              ...AUDIT_ACTIONS.map((a) => ({ value: a, label: a })),
            ]}
          />
          <TextField
            label={t('audit.org')}
            placeholder={t('audit.orgPlaceholder')}
            value={draft.orgId}
            error={errors.orgId}
            spellCheck={false}
            onChange={(e) => setDraft({ ...draft, orgId: e.target.value })}
          />
          <TextField
            type="date"
            label={t('audit.from')}
            value={draft.from}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
          <TextField
            type="date"
            label={t('audit.to')}
            value={draft.to}
            error={errors.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </div>
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
          }}
        >
          <Button type="button" variant="ghost" onClick={() => apply(EMPTY)}>
            {t('audit.clear')}
          </Button>
          <Button type="submit" icon={Filter}>
            {t('audit.apply')}
          </Button>
        </div>
      </form>
    </Card>
  );

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <SkelTable
        heads={[
          t('audit.at'),
          t('audit.action'),
          t('audit.actor'),
          t('audit.target'),
          t('audit.orgCol'),
        ]}
      />
    );
  else if (q.state === 'error')
    body = <ErrorState title={t('audit.loadFailed')} onRetry={q.retry} />;
  else if (q.data) {
    const { data, meta } = q.data;
    const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
    body =
      data.length === 0 ? (
        <Card>
          <EmptyState
            illustration={<IllEmptyTray size={120} />}
            title={t('audit.empty')}
            text={t('audit.emptyText')}
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <AuditTable
            items={data}
            onFilterOrg={(orgId) => apply({ ...applied, orgId })}
          />
          <nav
            aria-label={t('audit.pagination')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span className="sm muted">
              {t('audit.total', { count: meta.total })}
            </span>
            <span style={{ flex: 1 }} />
            <Button
              variant="secondary"
              size="sm"
              icon={ChevronLeft}
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t('audit.prev')}
            </Button>
            <span className="sm" aria-live="polite">
              {t('audit.page', { page: meta.page, pages })}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              {t('audit.next')}
              <Ic i={ChevronRight} size={16} />
            </Button>
          </nav>
        </div>
      );
  }

  const forbidden =
    q.state === 'error' && isApiError(q.error, 'PLATFORM_ADMIN_ONLY');

  return (
    <AdminShell
      active="platformAudit"
      title={t('audit.title')}
      sub={t('audit.sub')}
      actions={
        <Button to={P.platform} variant="secondary" size="sm" icon={Crown}>
          {t('audit.openQueues')}
        </Button>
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
        {forbidden ? (
          <ErrorState
            illustration={<IllForbidden size={120} />}
            title={t('forbidden.title')}
            text={t('forbidden.text')}
          />
        ) : (
          <>
            {filters}
            {body}
          </>
        )}
      </div>
    </AdminShell>
  );
}

function AuditTable({
  items,
  onFilterOrg,
}: {
  items: AuditLogEntry[];
  onFilterOrg: (orgId: string) => void;
}) {
  const t = useT(platform);
  const tag = useLocaleTag();
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>{t('audit.at')}</th>
            <th>{t('audit.action')}</th>
            <th>{t('audit.actor')}</th>
            <th>{t('audit.target')}</th>
            <th>{t('audit.orgCol')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id}>
              <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>
                {new Date(it.at).toLocaleString(tag)}
              </td>
              <td>
                <code className="sm">{it.action}</code>
              </td>
              <td>
                {it.actorId ? (
                  <IdCell id={it.actorId} />
                ) : (
                  <span className="badge tone-neutral">
                    {t('audit.system')}
                  </span>
                )}
              </td>
              <td>
                {it.targetId ? (
                  <IdCell id={it.targetId} />
                ) : (
                  <span className="muted">{t('audit.none')}</span>
                )}
              </td>
              <td>
                {it.orgId ? (
                  <IdCell id={it.orgId} onFilter={onFilterOrg} />
                ) : (
                  <span className="muted">{t('audit.none')}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/**
 * Id rút gọn 4 ký tự đầu và 4 ký tự cuối (id mẫu như 0a000000-…-000000000001 chỉ khác ở cuối), kèm nút chép id
 * đầy đủ; id tổ chức bấm vào để lọc.
 */
function IdCell({
  id,
  onFilter,
}: {
  id: string;
  onFilter?: (id: string) => void;
}) {
  const t = useT(platform);
  const short = `${id.slice(0, 4)}…${id.slice(-4)}`;
  const copy = () => {
    void navigator.clipboard
      ?.writeText(id)
      .then(() => toast(t('audit.copied')));
  };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        whiteSpace: 'nowrap',
      }}
    >
      {onFilter ? (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onFilter(id)}
          title={id}
          aria-label={t('audit.filterByOrg', { id })}
        >
          <code>{short}</code>
        </button>
      ) : (
        <code className="sm" title={id}>
          {short}
        </code>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-sm btn-icon"
        onClick={copy}
        aria-label={t('audit.copy', { id })}
        title={t('audit.copy', { id })}
      >
        <Ic i={Copy} size={14} />
      </button>
    </span>
  );
}
