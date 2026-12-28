'use client';

import { useState } from 'react';
import { Link, useSearchParams } from '@classail/web-core/router';
import { CalendarDays, Plus } from 'lucide-react';
import type {
  ActivityType,
  ActivityView,
  HistoryItem,
  MyAssignmentView,
  Paginated,
} from '@classail/contracts';
import {
  Button,
  Chip,
  EmptyState,
  IllNoHistory,
  SkelTable,
  StatusBadge,
  Tabs,
  type BadgeKind,
} from '@classail/ui';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { PageShell } from '../../shells';
import { dActivities } from '../../lib/i18n/messages/d-activities';
import { useIsMobile } from '../../lib/useIsMobile';
import { P } from '../../routes';
import {
  badgeOf,
  cardTarget,
  fetchAllMyHistory,
  fetchMyAssignments,
  phaseOf,
} from '../learner/data';
import { Gate } from '../teacher/Gate';
import { dayClock } from '../teacher/format';

const PAGE_SIZE = 20;
const FILTERS = ['ALL', 'LIVE', 'ASSIGNMENT'] as const;
type Filter = 'ALL' | ActivityType;
type ActivityTab = 'hosted' | 'joined';
type View = { filter: Filter; page: number };
type Text = ReturnType<typeof useT<(typeof dActivities)['vi']>>;

const BADGE: Record<ActivityView['status'], BadgeKind> = {
  WAITING: 'live-waiting',
  RUNNING: 'live-running',
  ENDED: 'live-ended',
  OPEN: 'assign-open',
  CLOSED: 'assign-closed',
};

/** Một dòng của bảng, dùng chung cho hai mục. */
type Row = {
  id: string;
  title: string;
  form: string;
  badge: BadgeKind;
  /** Tôi tổ chức: số người tham gia, số bài đã nộp. Tôi tham gia: kết quả của mình. */
  result: string;
  /** Kết quả chưa công bố: chữ nhạt. */
  pending?: boolean;
  time: string;
  /** Live đã tham gia không có trang kết quả riêng nên không có đích. */
  go?: { to: string; label: string; quiet: boolean };
};

const formOf = (t: Text, type: ActivityType, className: string | null) =>
  t('form', {
    type: t(`filter.${type}`),
    where: className ?? t(type === 'LIVE' ? 'openRoom' : 'viaLink'),
  });

/** Live chưa kết thúc mở màn điều khiển; bài còn mở mở màn theo dõi; đã xong thì mở báo cáo. */
function hostedRow(t: Text, a: ActivityView): Row {
  const over = a.status === 'CLOSED' || a.status === 'ENDED';
  const go = over
    ? { to: P.report(a.id), label: t('report') }
    : a.type === 'LIVE'
      ? { to: P.host(a.id), label: t('enterRoom') }
      : { to: P.assignment(a.id), label: t('track') };
  return {
    id: a.id,
    title: a.title,
    form: formOf(t, a.type, a.className),
    badge: BADGE[a.status],
    result:
      a.recipientCount === null
        ? t('people', { count: a.participantCount })
        : t('submitted', { done: a.participantCount, total: a.recipientCount }),
    time: dayClock(Date.parse(a.createdAt)),
    go: { ...go, quiet: over },
  };
}

/**
 * Bài đã làm hoặc live đã vào. HistoryItem không có trạng thái lượt hay bài nên nhãn và đích lấy từ dòng tương ứng của
 * GET /me/assignments; không có (hiếm, ví dụ bài cũ) thì suy từ giờ nộp và việc đã có điểm hay chưa. Điểm chỉ có sau khi bài đóng
 * (RB-16).
 */
function joinedRow(t: Text, h: HistoryItem, mine: MyAssignmentView[]): Row {
  const live = h.type === 'LIVE';
  const row = live ? undefined : mine.find((r) => r.id === h.activityId);
  const pending = !live && h.correctCount === null;
  // Lượt đang làm cũng có trong lịch sử: chưa có gì để chờ công bố, làm tiếp được.
  const doing =
    !live && (row ? phaseOf(row) === 'doing' : h.finishedAt === null);
  const parts = [
    h.correctCount !== null &&
      t('correct', { correct: h.correctCount, total: h.questionCount }),
    h.rank !== null &&
      h.participantTotal !== null &&
      t('rank', { rank: h.rank, total: h.participantTotal }),
  ].filter(Boolean);
  return {
    id: `${h.type}-${h.activityId}`,
    title: h.title,
    form: formOf(t, h.type, h.className),
    badge: live
      ? 'live-ended'
      : row
        ? badgeOf(row)
        : doing
          ? 'attempt-in-progress'
          : pending
            ? 'attempt-submitted'
            : 'assign-closed',
    result: doing ? '' : pending ? t('pending') : parts.join(', '),
    pending,
    time: h.finishedAt ? dayClock(Date.parse(h.finishedAt)) : '',
    go: live
      ? undefined
      : {
          to: row
            ? cardTarget(row)
            : doing
              ? P.attempt(h.activityId)
              : P.attemptResult(h.activityId),
          label: t(doing ? 'resume' : pending ? 'open' : 'viewResult'),
          quiet: !pending,
        },
  };
}

/** Phiên live và bài giao do mình mở, mới nhất trước; máy chủ lọc và phân trang. */
function useHosted(view: View, enabled: boolean, t: Text) {
  const { filter, page } = view;
  const q = useApiQuery(
    ['activities', filter, page],
    () =>
      api<Paginated<ActivityView>>('/activities', {
        query: {
          type: filter === 'ALL' ? undefined : filter,
          page,
          pageSize: PAGE_SIZE,
        },
      }),
    // Chỉ hiện trạng thái rỗng khi chưa có hoạt động nào; lọc ra rỗng thì báo dưới bộ lọc.
    { enabled, isEmpty: (d) => d.meta.total === 0 && filter === 'ALL' },
  );
  return {
    q,
    rows: (q.data?.data ?? []).map((a) => hostedRow(t, a)),
    total: q.data?.meta.total ?? 0,
  };
}

/** Bài đã nộp và live đã vào, mới nhất trước. GET /me/history chưa lọc theo hình thức nên lọc và chia trang tại đây. */
function useJoined(view: View, enabled: boolean, t: Text) {
  const me = useMe();
  const q = useApiQuery(
    ['my-history', me?.id],
    async () => {
      const [list, mine] = await Promise.all([
        fetchAllMyHistory(),
        // Thiếu danh sách bài được giao thì vẫn hiện lịch sử, nhãn suy từ điểm.
        fetchMyAssignments().catch(() => [] as MyAssignmentView[]),
      ]);
      return { list, mine };
    },
    { enabled: enabled && !!me, isEmpty: (d) => d.list.length === 0 },
  );
  const list = (q.data?.list ?? []).filter(
    (h) => view.filter === 'ALL' || h.type === view.filter,
  );
  return {
    q,
    rows: list
      .slice((view.page - 1) * PAGE_SIZE, view.page * PAGE_SIZE)
      .map((h) => joinedRow(t, h, q.data?.mine ?? [])),
    total: list.length,
  };
}

const START: View = { filter: 'ALL', page: 1 };

/**
 * Hoạt động (RB-149), cho mọi tài khoản thường: Tôi tổ chức (NH-17) là phiên live và bài giao mình mở, Tôi tham gia
 * (NH-18, `?tab=joined`) là bài đã nộp và live đã vào. Mỗi mục giữ bộ lọc và trang riêng.
 */
export default function Activities() {
  const t = useT(dActivities);
  const [params, setParams] = useSearchParams();
  const tab: ActivityTab = params.get('tab') === 'joined' ? 'joined' : 'hosted';
  const isHosted = tab === 'hosted';
  const [views, setViews] = useState({ hosted: START, joined: START });
  const view = views[tab];
  const setView = (next: View) => setViews({ ...views, [tab]: next });
  const hosted = useHosted(views.hosted, isHosted, t);
  const joined = useJoined(views.joined, !isHosted, t);
  const { q, rows, total } = isHosted ? hosted : joined;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const heads = [
    t('col.quiz'),
    t('col.form'),
    t('col.status'),
    t(isHosted ? 'col.people' : 'col.result'),
    t(isHosted ? 'col.started' : 'col.finished'),
  ];

  const chips = (
    <div className="gtools" role="group" aria-label={t('filterGroup')}>
      {FILTERS.map((f) => (
        <Chip
          key={f}
          active={view.filter === f}
          onClick={() => setView({ filter: f, page: 1 })}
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
        <Button icon={Plus} to={P.quizzes}>
          {t('hostQuiz')}
        </Button>
      }
    >
      <Tabs
        label={t('title')}
        tabs={[
          { id: 'hosted', label: t('tab.hosted') },
          { id: 'joined', label: t('tab.joined') },
        ]}
        value={tab}
        onChange={(next: ActivityTab) =>
          setParams(next === 'joined' ? { tab: next } : {}, { replace: true })
        }
        fill
        aside={q.state === 'empty' ? undefined : chips}
        asideAlign="start"
        gap={20}
      >
        <Gate
          state={q.state}
          retry={q.retry}
          apiError={q.error}
          error={{ title: t('loadFailed') }}
          loading={<SkelTable heads={[...heads, '']} rows={4} />}
          empty={
            <EmptyState
              illustration={<IllNoHistory size={150} />}
              icon={CalendarDays}
              title={t(`empty.${tab}.title`)}
              text={t(`empty.${tab}.text`)}
              action={
                <Button
                  variant="secondary"
                  to={isHosted ? P.quizzes : P.joinRoom()}
                >
                  {t(`empty.${tab}.action`)}
                </Button>
              }
            />
          }
        >
          {rows.length === 0 ? (
            <p className="muted">{t('noneOfType')}</p>
          ) : (
            <ActivityRows heads={heads} rows={rows} t={t} />
          )}
          {pages > 1 && (
            <div className="page-section-head">
              <span className="sm muted">
                {t('page', { page: view.page, pages })}
              </span>
              <div className="gtools">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={view.page <= 1}
                  onClick={() => setView({ ...view, page: view.page - 1 })}
                >
                  {t('prevPage')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={view.page >= pages}
                  onClick={() => setView({ ...view, page: view.page + 1 })}
                >
                  {t('nextPage')}
                </Button>
              </div>
            </div>
          )}
        </Gate>
      </Tabs>
    </PageShell>
  );
}

/** Máy tính: bảng. Điện thoại: danh sách, bấm cả dòng để mở. */
function ActivityRows({
  heads,
  rows,
  t,
}: {
  heads: string[];
  rows: Row[];
  t: Text;
}) {
  const phone = useIsMobile(768);
  if (phone)
    return (
      <ul className="activity-list">
        {rows.map((r) => {
          const body = (
            <>
              <span className="activity-top">
                <span className="activity-title">{r.title}</span>
                <StatusBadge kind={r.badge} />
              </span>
              <span className="sm muted">
                {r.time
                  ? t('formAndTime', { form: r.form, time: r.time })
                  : r.form}
              </span>
              {r.result && (
                <span className={r.pending ? 'sm muted' : 'sm md num'}>
                  {r.result}
                </span>
              )}
            </>
          );
          return (
            <li key={r.id}>
              {r.go ? (
                <Link to={r.go.to} className="activity-row">
                  {body}
                </Link>
              ) : (
                <div className="activity-row">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">{t('col.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="md">{r.title}</td>
              <td className="muted">{r.form}</td>
              <td>
                <StatusBadge kind={r.badge} />
              </td>
              <td className={r.pending ? 'muted' : 'num'}>{r.result}</td>
              <td className="muted num">{r.time}</td>
              <td>
                {r.go && (
                  <div style={{ display: 'flex', justifyContent: 'end' }}>
                    <Button
                      size="sm"
                      variant={r.go.quiet ? 'ghost' : 'secondary'}
                      to={r.go.to}
                      aria-label={t('actionFor', {
                        action: r.go.label,
                        title: r.title,
                      })}
                    >
                      {r.go.label}
                    </Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
