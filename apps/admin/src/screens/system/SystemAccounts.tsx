'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, Search } from 'lucide-react';
import {
  PLATFORM_ACCOUNT_STATUSES,
  type PlatformAccountListItem,
  type PlatformAccountQuery,
  type PlatformAccountStatus,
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
/** Từ khoá ngắn nhất API nhận (PlatformAccountQueryDto). */
const Q_MIN = 2;

interface Filters {
  q: string;
  status: PlatformAccountStatus | '';
}

const EMPTY: Filters = { q: '', status: '' };

export const ACCOUNT_STATUS_TONE: Record<PlatformAccountStatus, string> = {
  ACTIVE: 'tone-success',
  SUSPENDED: 'tone-danger',
  DELETED: 'tone-neutral',
};

/** Tra cứu tài khoản (F70, BR-36, RB-118): tìm theo email hoặc tên, lọc trạng thái, bảng phân trang mới tạo trước. */
export default function SystemAccounts() {
  const t = useT(system);
  const tp = useT(platform);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [qError, setQError] = useState('');

  const query: PlatformAccountQuery = {
    page,
    pageSize: PAGE_SIZE,
    q: applied.q || undefined,
    status: applied.status || undefined,
  };
  const q = useApiQuery(['system-accounts', query], () =>
    systemApi.accounts(query),
  );

  const apply = (next: Filters) => {
    const text = next.q.trim();
    if (text && text.length < Q_MIN) {
      setQError(t('accounts.searchShort'));
      return;
    }
    setQError('');
    const clean = { ...next, q: text };
    setDraft(clean);
    setApplied(clean);
    setPage(1);
  };

  const filters = (
    <Card as="section" style={{ padding: 16 }}>
      <form
        aria-label={t('accounts.filters')}
        onSubmit={(e) => {
          e.preventDefault();
          apply(draft);
        }}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <TextField
          label={t('accounts.search')}
          placeholder={t('accounts.searchPlaceholder')}
          value={draft.q}
          error={qError}
          spellCheck={false}
          onChange={(e) => {
            setDraft({ ...draft, q: e.target.value });
            setQError('');
          }}
        />
        <SelectField
          label={t('accounts.status')}
          value={draft.status}
          onChange={(e) =>
            apply({ ...draft, status: e.target.value as Filters['status'] })
          }
          options={[
            { value: '', label: t('accounts.allStatuses') },
            ...PLATFORM_ACCOUNT_STATUSES.map((s) => ({
              value: s,
              label: t(`accountStatus.${s}`),
            })),
          ]}
        />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button type="button" variant="ghost" onClick={() => apply(EMPTY)}>
            {t('accounts.clear')}
          </Button>
          <Button type="submit" icon={Search}>
            {t('accounts.apply')}
          </Button>
        </div>
      </form>
    </Card>
  );

  const heads = [
    t('accounts.colAccount'),
    t('accounts.colStatus'),
    t('accounts.colOrgs'),
    t('accounts.colLastSignIn'),
    t('accounts.colCreated'),
  ];

  let body: React.ReactNode;
  if (q.state === 'loading') body = <SkelTable heads={heads} />;
  else if (q.state === 'error')
    body = <ErrorState title={t('accounts.loadFailed')} onRetry={q.retry} />;
  else if (q.data) {
    const { data, meta } = q.data;
    const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
    body =
      data.length === 0 ? (
        <Card>
          <EmptyState
            illustration={<IllEmptyTray size={120} />}
            title={t('accounts.empty')}
            text={t('accounts.emptyText')}
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <AccountsTable items={data} heads={heads} />
          <nav
            aria-label={t('accounts.pagination')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span className="sm muted">
              {t('accounts.total', { count: meta.total })}
            </span>
            <span style={{ flex: 1 }} />
            <Button
              variant="secondary"
              size="sm"
              icon={ChevronLeft}
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t('accounts.prev')}
            </Button>
            <span className="sm" aria-live="polite">
              {t('accounts.page', { page: meta.page, pages })}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              {t('accounts.next')}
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
      active="systemAccounts"
      title={t('accounts.title')}
      sub={t('accounts.sub')}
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

function AccountsTable({
  items,
  heads,
}: {
  items: PlatformAccountListItem[];
  heads: string[];
}) {
  const t = useT(system);
  const tag = useLocaleTag();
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
          {items.map((a) => (
            <tr key={a.id}>
              <td>
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      gap: 6,
                      alignItems: 'center',
                    }}
                  >
                    <Link to={P.systemAccount(a.id)}>{a.name}</Link>
                    {a.isPlatformAdmin && (
                      <span
                        title={t('accounts.platformAdmin')}
                        aria-label={t('accounts.platformAdmin')}
                        style={{ display: 'inline-flex' }}
                      >
                        <Ic i={Crown} size={14} />
                      </span>
                    )}
                  </span>
                  <span className="sm muted">{a.email}</span>
                </div>
              </td>
              <td>
                <span className={`badge ${ACCOUNT_STATUS_TONE[a.status]}`}>
                  {t(`accountStatus.${a.status}`)}
                </span>
              </td>
              <td className="sm">
                {a.memberships.length === 0 ? (
                  <span className="muted">{t('accounts.noOrg')}</span>
                ) : (
                  a.memberships
                    .map((m) => `${m.orgName} (${t(`orgRole.${m.role}`)})`)
                    .join(', ')
                )}
              </td>
              <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>
                {a.lastSignInAt
                  ? new Date(a.lastSignInAt).toLocaleString(tag)
                  : t('accounts.never')}
              </td>
              <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>
                {new Date(a.createdAt).toLocaleDateString(tag)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
