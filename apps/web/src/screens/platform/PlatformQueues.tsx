'use client';

import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { Link } from '@aquora/web-core/router';
import type { ModerationQueueItem, ReportQueueItem } from '@aquora/contracts';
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
} from '@aquora/ui';
import { isApiError } from '@aquora/web-core/api';
import { useApiQuery } from '@aquora/web-core/query';
import { useLocaleTag, useT } from '@aquora/web-core/i18n';
import { platform } from '../../lib/i18n/messages/platform';
import { P } from '../../routes';
import { TeacherShell } from '../../shells';
import { platformApi } from './api';

type Tab = 'moderation' | 'reports';

/** Hàng chờ của quản trị nền tảng (F52, RB-98): quiz chờ duyệt và quiz bị báo cáo. */
export default function PlatformQueues() {
  const t = useT(platform);
  const [tab, setTab] = useState<Tab>('moderation');
  const q = useApiQuery('platform-queues', async () => {
    const [moderation, reports] = await Promise.all([
      platformApi.moderationQueue(),
      platformApi.reportQueue(),
    ]);
    return { moderation, reports };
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
    const { moderation, reports } = q.data;
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
          ]}
        />
        {tab === 'moderation' ? (
          <ModerationTable items={moderation.data} />
        ) : (
          <ReportTable items={reports.data} />
        )}
      </div>
    );
  }

  return (
    <TeacherShell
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
    </TeacherShell>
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
