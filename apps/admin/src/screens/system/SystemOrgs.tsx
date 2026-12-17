'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Filter, Search } from 'lucide-react';
import {
  PLAN_STATES,
  PLATFORM_ORG_STATUSES,
  type PlanState,
  type PlatformOrgListItem,
  type PlatformOrgQuery,
  type PlatformOrgStatus,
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
} from '@classail/ui';
import { isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Link } from '@classail/web-core/router';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { AdminShell } from '../../components/AdminShell';
import { platform } from '../../messages/platform';
import { system } from '../../messages/system';
import { P } from '../../routes';
import { systemApi } from './api';

const PAGE_SIZE = 20;

/** Bộ lọc đang soạn trên form. */
interface Draft {
  q: string;
  planId: string;
  status: PlatformOrgStatus | '';
  planState: PlanState | '';
}

const EMPTY: Draft = { q: '', planId: '', status: '', planState: '' };

function toQuery(f: Draft, page: number): PlatformOrgQuery {
  return {
    page,
    pageSize: PAGE_SIZE,
    q: f.q.trim() || undefined,
    planId: f.planId || undefined,
    status: f.status || undefined,
    planState: f.planState || undefined,
  };
}

/** Màu nhãn trạng thái gói (RB-117): sắp hết hạn, ân hạn cảnh báo; chỉ đọc là nguy hiểm. */
export const PLAN_STATE_TONE: Record<PlanState, string> = {
  NONE: 'tone-neutral',
  ACTIVE: 'tone-success',
  EXPIRING: 'tone-warning',
  GRACE: 'tone-warning',
  READ_ONLY: 'tone-danger',
};

/** Danh sách tổ chức (F68, RB-116): tìm, lọc theo gói, trạng thái khoá, trạng thái gói; bảng phân trang ở máy chủ. */
export default function SystemOrgs() {
  const t = useT(system);
  const tp = useT(platform);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [applied, setApplied] = useState<Draft>(EMPTY);
  const [page, setPage] = useState(1);

  const query = toQuery(applied, page);
  const q = useApiQuery(['system-orgs', query], () => systemApi.orgs(query));
  // Danh mục gói chỉ để lọc; không tải được thì vẫn lọc được theo các tiêu chí khác.
  const plans = useApiQuery(['system-plans'], () => systemApi.plans());

  const apply = (next: Draft) => {
    setDraft(next);
    setApplied(next);
    setPage(1);
  };

  const filters = (
    <Card as="section" style={{ padding: 16 }}>
      <form
        aria-label={t('orgs.filters')}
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
          <TextField
            type="search"
            label={t('orgs.search')}
            placeholder={t('orgs.searchPlaceholder')}
            value={draft.q}
            maxLength={100}
            onChange={(e) => setDraft({ ...draft, q: e.target.value })}
          />
          <SelectField
            label={t('orgs.plan')}
            value={draft.planId}
            onChange={(e) => setDraft({ ...draft, planId: e.target.value })}
            options={[
              { value: '', label: t('orgs.allPlans') },
              ...(plans.data ?? []).map((p) => ({
                value: p.id,
                label: p.name,
              })),
            ]}
          />
          <SelectField
            label={t('orgs.status')}
            value={draft.status}
            onChange={(e) =>
              setDraft({ ...draft, status: e.target.value as Draft['status'] })
            }
            options={[
              { value: '', label: t('orgs.allStatuses') },
              ...PLATFORM_ORG_STATUSES.map((s) => ({
                value: s,
                label: t(`orgs.statusLabel.${s}`),
              })),
            ]}
          />
          <SelectField
            label={t('orgs.planState')}
            value={draft.planState}
            onChange={(e) =>
              setDraft({
                ...draft,
                planState: e.target.value as Draft['planState'],
              })
            }
            options={[
              { value: '', label: t('orgs.allPlanStates') },
              ...PLAN_STATES.map((s) => ({
                value: s,
                label: t(`orgs.planStateLabel.${s}`),
              })),
            ]}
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
            {t('orgs.clear')}
          </Button>
          <Button type="submit" icon={Filter}>
            {t('orgs.apply')}
          </Button>
        </div>
      </form>
    </Card>
  );

  const heads = [
    t('orgs.colName'),
    t('orgs.colPlan'),
    t('orgs.colMembers'),
    t('orgs.colAdmins'),
    t('orgs.colStatus'),
    t('orgs.colCreated'),
  ];

  let body: React.ReactNode;
  if (q.state === 'loading') body = <SkelTable heads={heads} />;
  else if (q.state === 'error')
    body = <ErrorState title={t('orgs.loadFailed')} onRetry={q.retry} />;
  else if (q.data) {
    const { data, meta } = q.data;
    const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
    body =
      data.length === 0 ? (
        <Card>
          <EmptyState
            illustration={<IllEmptyTray size={120} />}
            icon={Search}
            title={t('orgs.empty')}
            text={t('orgs.emptyText')}
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <OrgTable items={data} heads={heads} />
          <nav
            aria-label={t('orgs.pagination')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span className="sm muted">
              {t('orgs.total', { count: meta.total })}
            </span>
            <span style={{ flex: 1 }} />
            <Button
              variant="secondary"
              size="sm"
              icon={ChevronLeft}
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t('orgs.prev')}
            </Button>
            <span className="sm" aria-live="polite">
              {t('orgs.page', { page: meta.page, pages })}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              {t('orgs.next')}
              <Ic i={ChevronRight} size={16} />
            </Button>
          </nav>
        </div>
      );
  }

  const forbidden =
    q.state === 'error' && isApiError(q.error, 'PLATFORM_ADMIN_ONLY');

  return (
    <AdminShell active="systemOrgs" title={t('orgs.title')} sub={t('orgs.sub')}>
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
            title={tp('forbidden.title')}
            text={tp('forbidden.text')}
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

function OrgTable({
  items,
  heads,
}: {
  items: PlatformOrgListItem[];
  heads: string[];
}) {
  const t = useT(system);
  const tag = useLocaleTag();
  const date = (iso: string) => new Date(iso).toLocaleDateString(tag);
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((o) => (
            <tr key={o.id}>
              <td>
                <Link
                  to={P.systemOrg(o.id)}
                  aria-label={t('orgs.viewOrg', { name: o.name })}
                  style={{ fontWeight: 600 }}
                >
                  {o.name}
                </Link>
                <div className="sm muted">{o.domain ?? t('orgs.noDomain')}</div>
              </td>
              <td>
                <div>{o.planName ?? t('orgs.noPlan')}</div>
                <div
                  style={{
                    display: 'flex',
                    gap: 6,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    marginTop: 2,
                  }}
                >
                  <span className={`badge ${PLAN_STATE_TONE[o.planState]}`}>
                    {t(`orgs.planStateLabel.${o.planState}`)}
                  </span>
                  {o.planName && (
                    <span className="sm muted">
                      {o.planExpiresAt
                        ? date(o.planExpiresAt)
                        : t('orgs.noExpiry')}
                    </span>
                  )}
                </div>
              </td>
              <td className="sm" style={{ whiteSpace: 'nowrap' }}>
                {t('orgs.ratio', { used: o.memberCount, limit: o.maxMembers })}
              </td>
              <td className="sm">
                {o.adminNames.length ? (
                  o.adminNames.join(', ')
                ) : (
                  <span className="muted">{t('orgs.none')}</span>
                )}
              </td>
              <td>
                <span
                  className={`badge ${o.status === 'SUSPENDED' ? 'tone-danger' : 'tone-success'}`}
                >
                  {t(`orgs.statusLabel.${o.status}`)}
                </span>
              </td>
              <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>
                {date(o.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
