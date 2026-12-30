'use client';

import { useState } from 'react';
import type {
  ClassDetail,
  ClassJoinRequestView,
  ClassMemberView,
  MyClassView,
  Paginated,
} from '@classail/contracts';
import { Button, toast } from '@classail/ui';
import { api } from '@classail/web-core/api';
import { Link } from '@classail/web-core/router';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { AccountAvatar } from '../../components/AccountAvatar';
import { eCommunity } from '../../lib/i18n/messages/e-community';
import { dueListText } from '../../lib/dueDate';
import { eDue } from '../../lib/i18n/messages/e-due';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { refreshPlan } from '../../lib/plan';
import { P } from '../../routes';
import {
  cardTarget,
  fetchMyAssignments,
  inClass,
  phaseOf,
} from '../learner/data';
import { classQueryKey } from '../teacher/classApi';
import { isTodo } from './data';
import { JoinCode, JoinQrDialog } from './JoinCode';
import { StaffList } from './StaffList';
import { useAction } from './useAction';

/** Số người chờ duyệt và số bài hiện ở cột phải; phần còn lại xem ở tab tương ứng. */
const SHOWN_REQUESTS = 2;
const SHOWN_TODO = 5;

/** Cột phải của bảng tin cho Chủ nhóm và Admin (NH-09): mã tham gia, người chờ duyệt. */
export function ManagerSide({
  cls,
  onChange,
  onFail,
  onRequests,
}: {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
  onFail: () => void;
  /** Mở tab Thành viên. */
  onRequests: () => void;
}) {
  const [qr, setQr] = useState(false);
  if (cls.archived) return null;
  return (
    <>
      <JoinCode
        cls={cls}
        onChange={onChange}
        onFail={onFail}
        onShowQr={() => setQr(true)}
        canRotate={false}
      />
      {(cls.pendingRequestCount ?? 0) > 0 && (
        <Waiting cls={cls} onChange={onChange} onAll={onRequests} />
      )}
      {qr && <JoinQrDialog cls={cls} onClose={() => setQr(false)} />}
    </>
  );
}

function Waiting({
  cls,
  onChange,
  onAll,
}: {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
  onAll: () => void;
}) {
  const t = useT(eGroups);
  const count = cls.pendingRequestCount ?? 0;
  const path = `/classes/${cls.id}/join-requests`;
  const q = useApiQuery([...classQueryKey(cls.id), 'waiting'], () =>
    api<Paginated<ClassJoinRequestView>>(path, {
      query: { page: 1, pageSize: SHOWN_REQUESTS },
    }),
  );
  const refresh = () => void invalidateApiQueries(classQueryKey(cls.id));
  const { busy, run } = useAction(refresh);
  const approve = (r: ClassJoinRequestView) =>
    void run(async () => {
      await api<ClassMemberView>(`${path}/${r.id}/approve`, { method: 'POST' });
      onChange({ pendingRequestCount: Math.max(0, count - 1) });
      void refreshPlan();
      refresh();
      toast(t('requests.approved', { name: r.name }));
    }, t('requests.approveFailed'));
  return (
    <section aria-labelledby="feed-waiting">
      <h2 id="feed-waiting" className="h3 gtools">
        {t('feed.waiting')}
        <span className="badge tone-warning num">{count}</span>
      </h2>
      {q.data && (
        <ul className="staff-list">
          {q.data.data.map((r) => (
            <li key={r.id}>
              <AccountAvatar avatar={r.avatar} name={r.name} />
              <span className="md">{r.name}</span>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || !!cls.hiddenAt}
                aria-label={t('requests.approveOne', { name: r.name })}
                onClick={() => approve(r)}
              >
                {t('requests.approve')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="link-button tap-link" onClick={onAll}>
        {t('feed.allRequests', { count })}
      </button>
    </section>
  );
}

/** Cột phải của bảng tin cho Thành viên (NH-12): bài còn phải làm ở nhóm này, người quản lý. */
export function MemberSide({ group }: { group: MyClassView }) {
  const me = useMe();
  const td = useT(eDue);
  const t = useT(eGroups);
  const tc = useT(eCommunity);
  const q = useApiQuery(
    ['my-group-todo', me?.id, group.id],
    async () =>
      (await fetchMyAssignments()).filter(
        (r) => inClass(r, group) && isTodo(r),
      ),
    { enabled: !!me },
  );
  return (
    <>
      {q.data && !group.archived && (
        <section aria-labelledby="feed-todo">
          <h2 id="feed-todo" className="h3">
            {t('home.todo')}
          </h2>
          {q.data.length === 0 ? (
            <p className="sm muted">{t('home.todoEmpty')}</p>
          ) : (
            <ul className="side-list">
              {q.data.slice(0, SHOWN_TODO).map((r) => (
                <li key={r.id}>
                  <span className="row-text">
                    <Link to={cardTarget(r)} className="md tap-link">
                      {r.title}
                    </Link>
                    <span className="sm muted">
                      {[
                        phaseOf(r) === 'doing'
                          ? t('home.progress', {
                              done: r.answeredCount,
                              total: r.questionCount,
                            })
                          : t('home.notStarted', { total: r.questionCount }),
                        ...(r.dueAt
                          ? [
                              td('inline', {
                                text: dueListText(Date.parse(r.dueAt)),
                              }),
                            ]
                          : []),
                      ].join(', ')}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {q.data.length > SHOWN_TODO && (
            <Link to={P.group(group.id, 'mine')} className="sm tap-link">
              {t('feed.allTodo', { count: q.data.length })}
            </Link>
          )}
        </section>
      )}
      {group.staff && group.staff.length > 0 && (
        <section aria-labelledby="feed-staff">
          <h2 id="feed-staff" className="h3">
            {tc('group.staff')}
          </h2>
          <StaffList staff={group.staff} />
        </section>
      )}
    </>
  );
}
