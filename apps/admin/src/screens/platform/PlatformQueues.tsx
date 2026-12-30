'use client';

import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { Link } from '@classail/web-core/router';
import type { ModerationQueueItem, ReportQueueItem } from '@classail/contracts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IllForbidden,
  IllEmptyTray,
  IllIcedTea,
  SkelTable,
  Tabs,
} from '@classail/ui';
import { ApiError, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { platform } from '../../messages/platform';
import { P } from '../../routes';
import { AdminShell } from '../../components/AdminShell';
import { platformApi } from './api';
import { GroupReports } from './GroupReports';

type Tab = 'moderation' | 'reports' | 'groups';

/** null khi máy chủ chưa có báo cáo nhóm (404): không hiện tab, hai hàng chờ quiz vẫn dùng được. */
const loadGroups = async () => {
  try {
    const [open, hidden] = await Promise.all([
      platformApi.groupQueue(),
      platformApi.groupQueue({ hidden: true }),
    ]);
    return { open, hidden };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};

/** Hàng chờ của quản trị nền tảng (F52, RB-98): quiz chờ duyệt, quiz bị báo cáo, nhóm bị báo cáo (RB-148). */
export default function PlatformQueues() {
  const t = useT(platform);
  const [tab, setTab] = useState<Tab>('moderation');
  const q = useApiQuery('platform-queues', async () => {
    const [moderation, reports, groups] = await Promise.all([
      platformApi.moderationQueue(),
      platformApi.reportQueue(),
      loadGroups(),
    ]);
    return { moderation, reports, groups };
  });

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <SkelTable
        heads={[t('queue.quiz'), t('queue.owner'), t('queue.reason')]}
      />
    );
  else if (q.state === 'error')
    body = isApiError(q.error, 'PLATFORM_ADMIN_ONLY') ? (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={t('forbidden.title')}
        text={t('forbidden.text')}
      />
    ) : (
      <ErrorState title={t('queue.loadFailed')} onRetry={q.retry} />
    );
  else if (q.data) {
    const { moderation, reports, groups } = q.data;
    body = (
      <div className="tabs-scroll">
        {' '}
        <Tabs<Tab>
          label={t('tabs.label')}
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: 'moderation',
              label: t('tabs.moderation', { count: moderation.meta.total }),
            },
            {
              id: 'reports',
              label: t('tabs.reports', { count: reports.meta.total }),
            },
            ...(groups
              ? [
                  {
                    id: 'groups' as const,
                    label: t('tabs.groups', { count: groups.open.meta.total }),
                  },
                ]
              : []),
          ]}
        >
          {tab === 'moderation' ? (
            <ModerationTable items={moderation.data} />
          ) : tab === 'groups' && groups ? (
            <GroupReports open={groups.open} hidden={groups.hidden} />
          ) : (
            <ReportTable items={reports.data} />
          )}
        </Tabs>
      </div>
    );
  }

  return (
    <AdminShell
      active="platform"
      title={t('title')}
      sub={t('sub')}
      actions={
        <Button
          to={P.platformAudit}
          variant="secondary"
          size="sm"
          icon={ScrollText}
        >
          {t('audit.openAudit')}
        </Button>
      }
    >
      <div style={{ maxWidth: 1000 }}>{body}</div>
    </AdminShell>
  );
}

function ModerationTable({ items }: { items: ModerationQueueItem[] }) {
  const t = useT(platform);
  const tag = useLocaleTag();
  if (items.length === 0)
    return (
      <Card>
        <EmptyState
          illustration={<IllEmptyTray size={120} />}
          title={t('queue.moderationEmpty')}
          text=""
        />
      </Card>
    );
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>{t('queue.quiz')}</th>
            <th>{t('queue.owner')}</th>
            <th>{t('queue.reason')}</th>
            <th>{t('queue.at')}</th>
            <th aria-label={t('queue.view')} />
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.moderationId}>
              <td>
                <span className="md" style={{ display: 'block' }}>
                  {it.quizTitle}
                </span>
                {it.trigger === 'REVISION' && (
                  <span className="cap muted">{t('queue.revision')}</span>
                )}
              </td>
              <td>{it.ownerName}</td>
              <td>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {it.verdict === 'ERROR' ? (
                    <span className="badge tone-neutral">
                      {t('queue.aiError')}
                    </span>
                  ) : (
                    it.categories.map((c) => (
                      <span key={c} className="badge tone-danger">
                        {t(`category.${c}`)}
                      </span>
                    ))
                  )}
                </span>
              </td>
              <td className="sm muted">
                {new Date(it.checkedAt).toLocaleString(tag)}
              </td>
              <td>
                <Link
                  className="btn btn-secondary btn-sm"
                  to={P.platformQuiz(it.quizId)}
                >
                  {t('queue.view')}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function ReportTable({ items }: { items: ReportQueueItem[] }) {
  const t = useT(platform);
  const tag = useLocaleTag();
  if (items.length === 0)
    return (
      <Card>
        <EmptyState
          illustration={<IllIcedTea size={120} />}
          title={t('queue.reportsEmpty')}
          text=""
        />
      </Card>
    );
  return (
    <Card style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>{t('queue.quiz')}</th>
            <th>{t('queue.owner')}</th>
            <th>{t('queue.reason')}</th>
            <th>{t('queue.at')}</th>
            <th aria-label={t('queue.view')} />
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.quizId}>
              <td>
                <span className="md" style={{ display: 'block' }}>
                  {it.quizTitle}
                </span>
                <span className="cap muted">
                  {t('queue.reportCount', { count: it.openReports })}
                  {it.hidden && ` · ${t('queue.hidden')}`}
                </span>
              </td>
              <td>{it.ownerName}</td>
              <td>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {Object.entries(it.reasons).map(([reason, n]) => (
                    <span key={reason} className="badge tone-warning">
                      {t(`reportReason.${reason as keyof typeof it.reasons}`)} ·{' '}
                      {n}
                    </span>
                  ))}
                </span>
              </td>
              <td className="sm muted">
                {new Date(it.lastReportedAt).toLocaleString(tag)}
              </td>
              <td>
                <Link
                  className="btn btn-secondary btn-sm"
                  to={P.platformQuiz(it.quizId)}
                >
                  {t('queue.view')}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
