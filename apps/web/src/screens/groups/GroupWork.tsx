'use client';

import { useState } from 'react';
import type {
  ActivityType,
  ActivityView,
  ClassDetail,
  LiveHostView,
  Paginated,
} from '@classail/contracts';
import { ClipboardList } from 'lucide-react';
import {
  Button,
  Chip,
  Dialog,
  EmptyState,
  IllNoAssignments,
  SkelTable,
  StatusBadge,
  toast,
  type BadgeKind,
} from '@classail/ui';
import { api } from '@classail/web-core/api';
import { Link } from '@classail/web-core/router';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { common, useT } from '@classail/web-core/i18n';
import { FEATURES } from '../../lib/features';
import { DueText } from '../../components/DueDate';
import { duePastText } from '../../lib/dueDate';
import { eDue } from '../../lib/i18n/messages/e-due';
import { useIsMobile } from '../../lib/useIsMobile';
import { eClass } from '../../lib/i18n/messages/e-class';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';
import { Gate } from '../teacher/Gate';
import { classQueryKey, ts } from '../teacher/classApi';
import { dayShort, hhmm } from '../teacher/format';
import { managerRole } from './data';
import { useAction } from './useAction';

const PAGE_SIZE = 20;
const FILTERS = ['ALL', 'LIVE', 'ASSIGNMENT'] as const;
type Filter = 'ALL' | ActivityType;

const BADGE: Record<ActivityView['status'], BadgeKind> = {
  WAITING: 'live-waiting',
  RUNNING: 'live-running',
  ENDED: 'live-ended',
  OPEN: 'assign-open',
  CLOSED: 'assign-closed',
};

/**
 * Tab Bài tập của Chủ nhóm và Admin (NH-11): bài giao và live của nhóm trong một bảng, lọc theo hình thức, mới nhất
 * trước. Máy chủ trả `assignedByName` từ khi có Admin: thêm cột Người giao, và phòng live chỉ người mở vào điều khiển
 * được; Chủ nhóm kết thúc được phòng của Admin, ví dụ khi người đó đã rời nhóm (RB-143).
 */
export function GroupWork({
  cls,
  onAssign,
}: {
  cls: ClassDetail;
  onAssign: () => void;
}) {
  const t = useT(eGroups);
  const td = useT(eDue);
  const tk = useT(eClass);
  const tc = useT(common);
  const phone = useIsMobile(768);
  const [ending, setEnding] = useState<ActivityView | null>(null);
  const reload = () => void invalidateApiQueries(classQueryKey(cls.id));
  const { busy, run } = useAction(reload);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [page, setPage] = useState(1);
  const q = useApiQuery(
    [...classQueryKey(cls.id), 'activities', filter, page],
    () =>
      api<Paginated<ActivityView>>('/activities', {
        query: {
          classId: cls.id,
          ...(filter === 'ALL' ? {} : { type: filter }),
          page,
          pageSize: PAGE_SIZE,
        },
      }),
  );
  const rows = q.data?.data ?? [];
  const pages = Math.max(1, Math.ceil((q.data?.meta.total ?? 0) / PAGE_SIZE));
  const shared = rows.some((a) => a.assignedByName !== undefined);
  // Máy chủ chưa có hạn nộp thì thiếu `dueAt` ở mọi bài: bảng giữ các cột như trước.
  const dated = rows.some((a) => a.dueAt !== undefined);
  const heads = [
    t('work.col.title'),
    ...(shared ? [t('work.col.by')] : []),
    t('work.col.type'),
    ...(dated ? [td('label')] : []),
    t('work.col.status'),
    t('work.col.done'),
    '',
  ];

  const typeOf = (a: ActivityView) =>
    a.type === 'LIVE'
      ? t('work.liveAt', {
          date: dayShort(ts(a.createdAt)),
          time: hhmm(ts(a.createdAt)),
        })
      : t('work.type.ASSIGNMENT');
  const dueOf = (a: ActivityView) => {
    // Dòng xếp dọc trên điện thoại chỉ ghi hạn khi có, live không có hạn nộp.
    if (!a.dueAt) return phone ? null : td(a.type === 'LIVE' ? 'live' : 'none');
    if (a.status !== 'CLOSED')
      return <DueText dueAt={a.dueAt} prefixed={phone} />;
    const text = duePastText(ts(a.dueAt));
    return phone ? td('prefixed', { text }) : text;
  };
  const doneOf = (a: ActivityView) =>
    a.recipientCount === null
      ? t('work.joined', { count: a.participantCount })
      : phone
        ? t('home.submitted', {
            done: a.participantCount,
            total: a.recipientCount,
          })
        : `${a.participantCount}/${a.recipientCount}`;
  const target = (a: ActivityView) => {
    if (a.status === 'CLOSED' || a.status === 'ENDED')
      return { to: P.report(a.id), label: t('work.report'), over: true };
    if (a.type === 'LIVE' && a.assignedByName) return null;
    return a.type === 'LIVE'
      ? { to: P.host(a.id), label: t('work.enterRoom'), over: false }
      : { to: P.assignment(a.id), label: t('home.track'), over: false };
  };

  const canEnd = (a: ActivityView) =>
    a.type === 'LIVE' &&
    a.status !== 'ENDED' &&
    !!a.assignedByName &&
    managerRole(cls) === 'owner';
  const end = (a: ActivityView) =>
    void run(async () => {
      await api<LiveHostView>(`/live-sessions/${a.id}/end`, {
        method: 'POST',
      });
      reload();
      setEnding(null);
      toast(t('work.ended'));
    }, t('work.endFailed'));

  return (
    <>
      <div className="page-section-head" style={{ alignItems: 'center' }}>
        <div className="gtools" role="group" aria-label={t('work.filter')}>
          {FILTERS.map((x) => (
            <Chip
              key={x}
              active={filter === x}
              onClick={() => {
                setFilter(x);
                setPage(1);
              }}
            >
              {t(x === 'ALL' ? 'work.all' : `work.type.${x}`)}
            </Chip>
          ))}
        </div>
        {(FEATURES.paperExams || FEATURES.tournaments) && !cls.archived && (
          <div className="gtools">
            {FEATURES.paperExams && (
              <>
                <Button size="sm" variant="ghost" to={P.paperExams(cls.id)}>
                  {tk('detail.paperExams')}
                </Button>
                <Button size="sm" variant="ghost" to={P.essayExams(cls.id)}>
                  {tk('detail.essayExams')}
                </Button>
              </>
            )}
            {FEATURES.tournaments && (
              <Button size="sm" variant="ghost" to={P.tournaments(cls.id)}>
                {tk('detail.tournaments')}
              </Button>
            )}
          </div>
        )}
      </div>
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        error={{ title: t('work.loadFailed') }}
        loading={<SkelTable heads={heads} rows={4} />}
      >
        {rows.length === 0 ? (
          filter === 'ALL' ? (
            <EmptyState
              illustration={<IllNoAssignments size={140} />}
              icon={ClipboardList}
              title={t('work.emptyTitle')}
              text={t(cls.archived ? 'work.emptyArchived' : 'work.empty')}
              action={
                cls.archived ? undefined : (
                  <Button variant="secondary" onClick={onAssign}>
                    {t('page.assign')}
                  </Button>
                )
              }
            />
          ) : (
            <p className="muted">{t('work.noneOfType')}</p>
          )
        ) : (
          <table className="table table-stack table-bare">
            <thead>
              <tr>
                {heads.map((h, i) => (
                  <th key={i} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const go = target(a);
                return (
                  <tr key={a.id}>
                    <td>
                      {go ? (
                        <Link to={go.to} className="md">
                          {a.title}
                        </Link>
                      ) : (
                        <span className="md">{a.title}</span>
                      )}
                    </td>
                    {shared && (
                      <td className="muted">
                        {a.assignedByName ?? t('work.you')}
                      </td>
                    )}
                    <td className="muted">{typeOf(a)}</td>
                    {dated && (!phone || a.dueAt) && (
                      <td className="muted">{dueOf(a)}</td>
                    )}
                    <td>
                      <StatusBadge kind={BADGE[a.status]} />
                    </td>
                    <td className="num">{doneOf(a)}</td>
                    <td>
                      {go && (
                        <div style={{ display: 'flex', justifyContent: 'end' }}>
                          <Button
                            size="sm"
                            variant={go.over ? 'ghost' : 'secondary'}
                            to={go.to}
                          >
                            {go.label}
                          </Button>
                        </div>
                      )}
                      {canEnd(a) && (
                        <div style={{ display: 'flex', justifyContent: 'end' }}>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEnding(a)}
                          >
                            {t('work.end')}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {shared && <p className="sm muted">{t('work.note')}</p>}
        {pages > 1 && (
          <div className="page-section-head">
            <span className="sm muted">{t('work.page', { page, pages })}</span>
            <div className="gtools">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t('work.prev')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                {t('work.next')}
              </Button>
            </div>
          </div>
        )}
      </Gate>
      {ending && (
        <Dialog
          title={t('work.endTitle', { title: ending.title })}
          onClose={() => setEnding(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setEnding(null)}>
                {tc('action.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => end(ending)}
              >
                {t('work.end')}
              </Button>
            </>
          }
        >
          {t('work.endText', { name: ending.assignedByName ?? '' })}
        </Dialog>
      )}
    </>
  );
}
