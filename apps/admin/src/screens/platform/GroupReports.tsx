'use client';

import { useState } from 'react';
import type { ClassReportQueueItem, Paginated } from '@classail/contracts';
import { Card, Chip, EmptyState, IllEmptyTray, IllIcedTea } from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { platform } from '../../messages/platform';
import { P } from '../../routes';
import { shortTime } from './format';

type Filter = 'open' | 'hidden';

/** Nhóm có báo cáo chưa xử lý, và nhóm đang bị ẩn để bỏ ẩn sau (X-03, RB-148). */
export function GroupReports({
  open,
  hidden,
}: Record<Filter, Paginated<ClassReportQueueItem>>) {
  const t = useT(platform);
  const tag = useLocaleTag();
  const [filter, setFilter] = useState<Filter>('open');
  const isOpen = filter === 'open';
  const items = (isOpen ? open : hidden).data;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="gtools" role="group" aria-label={t('group.filter')}>
        <Chip active={isOpen} onClick={() => setFilter('open')}>
          {t('group.open', { count: open.meta.total })}
        </Chip>
        <Chip active={!isOpen} onClick={() => setFilter('hidden')}>
          {t('group.hiddenNow', { count: hidden.meta.total })}
        </Chip>
      </div>
      {items.length === 0 ? (
        <Card>
          <EmptyState
            illustration={
              isOpen ? <IllIcedTea size={120} /> : <IllEmptyTray size={120} />
            }
            title={t(isOpen ? 'group.openEmpty' : 'group.hiddenEmpty')}
            text=""
          />
        </Card>
      ) : (
        <Card style={{ padding: 0, overflowX: 'auto' }}>
          <table className="table" style={{ minWidth: 680 }}>
            <thead>
              <tr>
                <th>{t('group.name')}</th>
                <th>{t('group.owner')}</th>
                <th>{t(isOpen ? 'group.reason' : 'group.hideReason')}</th>
                <th>{t(isOpen ? 'group.lastReport' : 'group.hiddenFrom')}</th>
                <th aria-label={t('queue.view')} />
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const at = isOpen ? it.lastReportedAt : it.hiddenAt;
                return (
                  <tr key={it.classId}>
                    <td>
                      <span className="md" style={{ display: 'block' }}>
                        {it.className}
                      </span>
                      <span className="cap muted">
                        {t('group.about', {
                          privacy: t(`group.${it.privacy}`),
                          members: t('group.members', {
                            count: it.memberCount,
                          }),
                        })}
                        {isOpen &&
                          `, ${t('group.reports', { count: it.openReports })}`}
                      </span>
                    </td>
                    <td>{it.ownerName}</td>
                    <td>
                      {isOpen ? (
                        <span
                          style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
                        >
                          {Object.entries(it.reasons).map(([reason, count]) => (
                            <span key={reason} className="badge tone-warning">
                              {t('group.reasonCount', {
                                reason: t(
                                  `reportReason.${reason as keyof typeof it.reasons}`,
                                ),
                                count,
                              })}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="sm">{it.hiddenReason}</span>
                      )}
                    </td>
                    <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>
                      {at && shortTime(at, tag)}
                    </td>
                    <td>
                      <Link
                        className="btn btn-secondary btn-sm"
                        aria-label={t('group.viewOne', { name: it.className })}
                        to={P.platformGroup(it.classId)}
                      >
                        {t('queue.view')}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
