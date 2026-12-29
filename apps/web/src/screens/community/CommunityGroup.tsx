'use client';

import { useState } from 'react';
import { Check, Clock, Flag, KeyRound, Lock } from 'lucide-react';
import type { ClassViewerState, PublicClassDetail } from '@classail/contracts';
import {
  Button,
  EmptyState,
  ErrorState,
  Ic,
  IllNoClasses,
  Notice,
  SkelCards,
  StatusBadge,
  Tabs,
} from '@classail/ui';
import { useParams } from '@classail/web-core/router';
import { useApiQuery } from '@classail/web-core/query';
import { isAdminAccount, useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { PageShell } from '../../shells';
import { AccountAvatar } from '../../components/AccountAvatar';
import { LoadMore } from '../../components/LoadMore';
import { usePageName } from '../../lib/pageTitle';
import { usePagedQuery } from '@classail/web-core/paged-query';
import { eCommunity } from '../../lib/i18n/messages/e-community';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { report } from '../../lib/i18n/messages/report';
import { P } from '../../routes';
import { ReportDialog } from '../common/ReportDialog';
import { GroupHeading } from '../groups/GroupHeading';
import { dayClock, dmy } from '../teacher/format';
import { JoinAction } from './JoinAction';
import { fetchCommunityAssignments, fetchCommunityGroup } from './data';

/**
 * Trang giới thiệu nhóm cho người ngoài (NH-04 đến NH-06, RB-145). Riêng tư: chỉ phần đầu trang và cách vào nhóm. Công
 * khai: thêm danh sách bài và người quản lý. Nhóm bị ẩn, đã xoá hay sai địa chỉ đều báo "Không có nhóm này".
 */
export default function CommunityGroup() {
  const { classId = '' } = useParams();
  const me = useMe();
  const t = useT(eCommunity);
  const q = useApiQuery(
    ['community-group', classId],
    () => fetchCommunityGroup(classId),
    { enabled: !!classId },
  );
  const group = q.data;
  usePageName(group?.name);

  if (!group)
    return (
      <PageShell title={t('title')}>
        {q.state === 'loading' ? (
          <SkelCards n={3} />
        ) : q.error?.status === 404 ? (
          <EmptyState
            illustration={<IllNoClasses size={160} />}
            title={t('group.gone')}
            text={t('group.goneText')}
            action={<Button to={P.explore}>{t('group.findOther')}</Button>}
          />
        ) : (
          <ErrorState title={t('group.loadFailed')} onRetry={q.retry} />
        )}
      </PageShell>
    );

  const setViewer = (viewer: ClassViewerState) =>
    q.setData((cur) => ({ ...(cur ?? group), viewer }));
  return (
    <PageShell
      title={group.name}
      crumb={{ label: t('title'), to: P.explore }}
      heading={<GroupHeading group={group} description={group.description} />}
      actions={
        <JoinAction group={group} page onChange={setViewer} onFail={q.retry} />
      }
    >
      {group.viewer.pendingSince && (
        <Notice
          tone="info"
          icon={Clock}
          title={t('group.sentAt', {
            time: dayClock(
              Date.parse(group.viewer.pendingSince),
            ).toLocaleLowerCase(),
          })}
        />
      )}
      <div className="gcols community-cols">
        {group.privacy === 'PRIVATE' ? (
          <Locked group={group} />
        ) : (
          <Tabs
            variant="line"
            label={t('group.sections')}
            tabs={[{ id: 'work', label: t('group.assignments') }]}
            value="work"
            onChange={() => undefined}
            gap={24}
          >
            <Assignments id={group.id} />
          </Tabs>
        )}
        <aside className="gside community-side">
          <Staff group={group} />
          {group.privacy === 'PUBLIC' && !group.viewer.role && (
            <section aria-labelledby="community-join">
              <h2 id="community-join" className="h3">
                {t('group.whenJoin')}
              </h2>
              <p className="sm muted">{t('group.whenJoinText')}</p>
            </section>
          )}
          {me && group.viewer.role !== 'OWNER' && (
            <ReportGroup
              group={group}
              onDone={(reportedAt) =>
                setViewer({ ...group.viewer, reportedAt })
              }
            />
          )}
        </aside>
      </div>
    </PageShell>
  );
}

/** Báo cáo nhóm (NH-27, NH-28, RB-148): đã đăng nhập, không phải Chủ nhóm, mỗi nhóm một lần. */
function ReportGroup({
  group,
  onDone,
}: {
  group: PublicClassDetail;
  onDone: (reportedAt: string) => void;
}) {
  const t = useT(report);
  const [open, setOpen] = useState(false);
  if (group.viewer.reportedAt)
    return (
      <p className="report-group sm muted" role="status">
        <Ic i={Check} size={16} />
        {t('group.reported')}
      </p>
    );
  return (
    <div className="report-group">
      <Button
        variant="ghost"
        size="sm"
        icon={Flag}
        onClick={() => setOpen(true)}
      >
        {t('group.button')}
      </Button>
      {open && (
        <ReportDialog
          target="group"
          id={group.id}
          onClose={() => setOpen(false)}
          onDone={(reportedAt) => {
            setOpen(false);
            onDone(reportedAt);
          }}
        />
      )}
    </div>
  );
}

/** Nhóm Riêng tư: nói rõ phần bị ẩn và lối vào ngay bằng mã. */
function Locked({ group }: { group: PublicClassDetail }) {
  const me = useMe();
  const t = useT(eCommunity);
  const tg = useT(eGroups);
  if (group.viewer.role) return <div />;
  return (
    <section className="community-lock" aria-labelledby="community-lock">
      <h2 id="community-lock" className="h2">
        <Ic i={Lock} size={20} />
        {t('group.lockedTitle')}
      </h2>
      <p className="muted">
        {t(group.viewer.pendingSince ? 'group.lockedPending' : 'group.locked')}
      </p>
      {!isAdminAccount(me) && (
        <Button to={P.joinClass()} variant="secondary" icon={KeyRound}>
          {tg('join')}
        </Button>
      )}
    </section>
  );
}

/** Nhóm Công khai hiện cả Admin; nhóm Riêng tư chỉ có tên Chủ nhóm. */
function Staff({ group }: { group: PublicClassDetail }) {
  const t = useT(eCommunity);
  const tg = useT(eGroups);
  return (
    <section aria-labelledby="community-staff">
      <h2 id="community-staff" className="h3">
        {t(group.staff ? 'group.staff' : 'group.owner')}
      </h2>
      <ul className="staff-list">
        {(
          group.staff ?? [
            { name: group.ownerName, role: 'OWNER' as const, avatar: null },
          ]
        ).map((person, i) => (
          <li key={i}>
            <AccountAvatar avatar={person.avatar} name={person.name} />
            <span className="md">{person.name}</span>
            {group.staff && (
              <span className="sm muted">
                {tg(person.role === 'OWNER' ? 'role.owner' : 'role.admin')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Danh sách bài của nhóm Công khai: tên, số câu, thời gian, trạng thái, số người đã làm (RB-145). */
function Assignments({ id }: { id: string }) {
  const t = useT(eCommunity);
  const list = usePagedQuery(['community-assignments', id], (page) =>
    fetchCommunityAssignments(id, page),
  );
  if (list.state === 'loading') return <SkelCards n={2} />;
  if (list.state === 'error')
    return (
      <ErrorState title={t('group.assignmentsFailed')} onRetry={list.retry} />
    );
  if (list.items.length === 0)
    return (
      <EmptyState
        illustration={<IllNoClasses size={120} />}
        title={t('group.noAssignments')}
        text={t('group.noAssignmentsText')}
      />
    );
  return (
    <div className="page-section">
      <ul className="rows">
        {list.items.map((a) => (
          <li key={a.id} className="row">
            <span className="row-text">
              <span className="row-title">{a.title}</span>
              <span className="sm muted">
                {[
                  t('group.questions', { count: a.questionCount }),
                  a.timeLimitMinutes
                    ? t('group.minutes', { count: a.timeLimitMinutes })
                    : t('group.noLimit'),
                  t('group.done', { count: a.submittedCount }),
                  ...(a.closedAt
                    ? [
                        t('group.closedOn', {
                          date: dmy(Date.parse(a.closedAt)),
                        }),
                      ]
                    : []),
                ].join(', ')}
              </span>
            </span>
            <StatusBadge
              kind={a.status === 'OPEN' ? 'assign-open' : 'assign-closed'}
            />
          </li>
        ))}
      </ul>
      <LoadMore list={list} />
    </div>
  );
}
