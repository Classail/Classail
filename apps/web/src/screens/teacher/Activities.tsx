'use client';

import { useState } from 'react';
import { useNavigate } from '@classail/web-core/router';
import { History, Plus, Play } from 'lucide-react';
import type {
  ActivityType,
  ActivityView,
  Paginated,
} from '@classail/contracts';
import { PageShell } from '../../shells';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IllPaperBoat,
  SkelTable,
  StatusBadge,
  type BadgeKind,
} from '@classail/ui';
import { P } from '../../routes';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import { dayTime, liveModeLabel } from './format';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dActivities } from '../../lib/i18n/messages/d-activities';

type Item = {
  id: string;
  title: string;
  mode: string;
  badge: BadgeKind;
  people: string;
  at: number;
  to: string;
  /** Bài giao: mở T-08 kèm hộp đổi tên; bài đã đóng mở lại ở đó (RB-105). */
  edit?: string;
};

const PAGE_SIZE = 20;

/** API chỉ lọc theo loại hoạt động (ActivityQuery.type), nên chip lọc theo loại thay cho trạng thái. */
const FILTERS: (ActivityType | 'all')[] = ['all', 'LIVE', 'ASSIGNMENT'];

const BADGE: Record<ActivityView['status'], BadgeKind> = {
  WAITING: 'live-waiting',
  RUNNING: 'live-running',
  ENDED: 'live-ended',
  OPEN: 'assign-open',
  CLOSED: 'assign-closed',
};

/**
 * Một dòng hoạt động. Liên kết dùng id gốc (UUID) của phiên hoặc bài giao; T-09 tự nhận loại từ API.
 * Live chưa kết thúc mở màn host; bài còn mở mở màn theo dõi T-08.
 */
function toItem(a: ActivityView): Item {
  if (a.type === 'LIVE')
    return {
      id: a.id,
      title: a.title,
      mode: tr(dActivities, 'liveMode', {
        mode: liveModeLabel(a.advanceMode === 'AUTO' ? 'auto' : 'teacher'),
      }),
      badge: BADGE[a.status],
      people: tr(dActivities, 'people', { count: a.participantCount }),
      at: Date.parse(a.createdAt),
      to: a.status === 'ENDED' ? P.report(a.id) : P.host(a.id),
    };
  return {
    id: a.id,
    title: a.title,
    mode: tr(dActivities, 'assignment'),
    badge: BADGE[a.status],
    people: tr(dActivities, 'submitted', {
      done: a.participantCount,
      total: a.recipientCount ?? a.participantCount,
    }),
    at: Date.parse(a.createdAt),
    to: a.status === 'CLOSED' ? P.report(a.id) : P.assignment(a.id),
    edit: `${P.assignment(a.id)}?edit=1`,
  };
}

/** T-10 Danh sách hoạt động (live và bài giao của tôi), mới nhất trước, phân trang ở máy chủ. */
export default function Activities() {
  const nav = useNavigate();
  const [filter, setFilter] = useState<ActivityType | 'all'>('all');
  const [page, setPage] = useState(1);
  const t = useT(dActivities);
  const tc = useT(common);

  const q = useApiQuery(
    ['activities', filter, page],
    () =>
      api<Paginated<ActivityView>>('/activities', {
        query: {
          type: filter === 'all' ? undefined : filter,
          page,
          pageSize: PAGE_SIZE,
        },
      }),
    // Chỉ hiện trạng thái rỗng khi chưa có hoạt động nào; lọc ra rỗng thì báo trong bảng.
    { isEmpty: (d) => d.meta.total === 0 && filter === 'all' },
  );
  const shown = (q.data?.data ?? []).map(toItem);
  const pages = q.data
    ? Math.max(1, Math.ceil(q.data.meta.total / q.data.meta.pageSize))
    : 1;

  const chips = (
    <div
      style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
      role="group"
      aria-label={t('filterGroup')}
    >
      {FILTERS.map((f) => (
        <Chip
          key={f}
          active={filter === f}
          onClick={() => {
            setFilter(f);
            setPage(1);
          }}
        >
          {t(`filter.${f}`)}
        </Chip>
      ))}
    </div>
  );

  return (
    <PageShell
      title={t('title')}
      sub={t('lead')}
      actions={
        <>
          <Button variant="secondary" icon={History} to={P.history}>
            {t('history')}
          </Button>
          <Button icon={Plus} to={P.quizzes}>
            {t('hostQuiz')}
          </Button>
        </>
      }
    >
      {chips}
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('loadFailed') }}
        loading={
          <SkelTable
            heads={[
              t('col.quiz'),
              t('col.mode'),
              t('col.status'),
              t('col.joined'),
              t('col.started'),
              '',
            ]}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              illustration={<IllPaperBoat size={120} />}
              icon={Play}
              title={t('empty.title')}
              text={t('empty.text')}
              action={
                <Button variant="secondary" to={P.quizzes}>
                  {t('empty.action')}
                </Button>
              }
            />
          </Card>
        }
      >
        <Card style={{ overflowX: 'auto' }}>
          <table className="table table-stack">
            <thead>
              <tr>
                <th>{t('col.quiz')}</th>
                <th>{t('col.mode')}</th>
                <th>{t('col.status')}</th>
                <th>{t('col.joined')}</th>
                <th>{t('col.started')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id}>
                  <td>
                    <a
                      className="md"
                      href={i.to}
                      onClick={(e) => {
                        e.preventDefault();
                        nav(i.to);
                      }}
                      style={{ color: 'var(--text)', textDecoration: 'none' }}
                    >
                      {i.title}
                    </a>
                  </td>
                  <td>{i.mode}</td>
                  <td>
                    <StatusBadge kind={i.badge} />
                  </td>
                  <td className="num">{i.people}</td>
                  <td className="muted num">{dayTime(i.at)}</td>
                  <td>
                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        justifyContent: 'flex-end',
                      }}
                    >
                      {i.edit && (
                        <Button size="sm" variant="ghost" to={i.edit}>
                          {t('editAssignment')}
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" to={i.to}>
                        {tc('action.open')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="muted"
                    style={{ textAlign: 'center', height: 80 }}
                  >
                    {t('noneOfType')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {pages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                borderTop: '1px solid var(--border)',
              }}
            >
              <span className="cap muted">{t('page', { page, pages })}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  {t('prevPage')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t('nextPage')}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </Gate>
    </PageShell>
  );
}
