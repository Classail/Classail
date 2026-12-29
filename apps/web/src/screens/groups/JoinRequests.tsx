'use client';

import type {
  ApproveAllJoinRequestsResponse,
  ClassDetail,
  ClassJoinRequestView,
  ClassMemberView,
  Paginated,
} from '@classail/contracts';
import { Button, ErrorState, SkelTable, toast } from '@classail/ui';
import { api } from '@classail/web-core/api';
import { invalidateApiQueries } from '@classail/web-core/query';
import { useT } from '@classail/web-core/i18n';
import { AccountAvatar } from '../../components/AccountAvatar';
import { LoadMore } from '../../components/LoadMore';
import { refreshPlan } from '../../lib/plan';
import { useIsMobile } from '../../lib/useIsMobile';
import { usePagedQuery } from '@classail/web-core/paged-query';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { classQueryKey } from '../teacher/classApi';
import { dayClock } from '../teacher/format';
import { useAction } from './useAction';

/** Số yêu cầu tải mỗi lần; "Duyệt cả" tính trên mọi yêu cầu, không chỉ phần đang hiện. */
const PAGE_SIZE = 50;

/** Người đang chờ duyệt vào nhóm, gửi trước hiện trước (NH-10, RB-144): Chủ nhóm và Admin duyệt hoặc từ chối. */
export function JoinRequests({
  cls,
  onChange,
}: {
  cls: ClassDetail;
  onChange: (next: Partial<ClassDetail>) => void;
}) {
  const t = useT(eGroups);
  const phone = useIsMobile(768);
  const path = `/classes/${cls.id}/join-requests`;
  const list = usePagedQuery(['join-requests', cls.id], (page) =>
    api<Paginated<ClassJoinRequestView>>(path, {
      query: { page, pageSize: PAGE_SIZE },
    }),
  );
  // Yêu cầu có thể vừa được người khác xử lý hoặc người xin tự huỷ: tải lại để thấy danh sách thật.
  const refresh = () => {
    list.reload();
    void invalidateApiQueries(classQueryKey(cls.id));
  };
  const { busy, run } = useAction(refresh);
  const settle = (request: ClassJoinRequestView, approve: boolean) =>
    void run(
      async () => {
        await api<ClassMemberView | void>(
          `${path}/${request.id}/${approve ? 'approve' : 'reject'}`,
          { method: 'POST' },
        );
        list.patch((x) => (x.id === request.id ? null : x));
        onChange({ pendingRequestCount: Math.max(0, list.total - 1) });
        if (approve) void refreshPlan();
        refresh();
        toast(
          t(approve ? 'requests.approved' : 'requests.rejected', {
            name: request.name,
          }),
        );
      },
      t(approve ? 'requests.approveFailed' : 'requests.rejectFailed'),
    );
  const approveAll = () =>
    void run(async () => {
      const done = await api<ApproveAllJoinRequestsResponse>(
        `${path}/approve-all`,
        { method: 'POST' },
      );
      onChange({ pendingRequestCount: done.remainingCount });
      void refreshPlan();
      refresh();
      if (done.remainingCount > 0)
        toast(
          t('requests.approvedSome', {
            count: done.approvedCount,
            left: done.remainingCount,
          }),
          'info',
        );
      else toast(t('requests.approvedAll', { count: done.approvedCount }));
    }, t('requests.approveFailed'));

  if (list.state === 'error')
    return <ErrorState title={t('requests.loadFailed')} onRetry={list.retry} />;
  const total = list.total || (cls.pendingRequestCount ?? 0);
  const heads = [
    t('requests.col.name'),
    t('requests.col.message'),
    t('requests.col.sent'),
    '',
  ];
  const all = total > 1 && !cls.hiddenAt && (
    <Button
      size={phone ? 'md' : 'sm'}
      variant="secondary"
      full={phone}
      disabled={busy}
      onClick={approveAll}
    >
      {t('requests.approveAll', { count: total })}
    </Button>
  );
  const buttons = (r: ClassJoinRequestView) => (
    <span className="request-actions">
      <Button
        size={phone ? 'md' : 'sm'}
        variant="secondary"
        disabled={busy || !!cls.hiddenAt}
        aria-label={t('requests.approveOne', { name: r.name })}
        onClick={() => settle(r, true)}
      >
        {t('requests.approve')}
      </Button>
      <Button
        size={phone ? 'md' : 'sm'}
        variant="ghost"
        disabled={busy}
        aria-label={t('requests.rejectOne', { name: r.name })}
        onClick={() => settle(r, false)}
      >
        {t('requests.reject')}
      </Button>
    </span>
  );
  const sent = (r: ClassJoinRequestView) => dayClock(Date.parse(r.requestedAt));

  return (
    <section className="page-section" aria-labelledby="group-requests">
      <div className="page-section-head">
        <h2 id="group-requests" className="h2">
          {t('requests.title', { count: total })}
        </h2>
        {!phone && all}
      </div>
      {cls.hiddenAt && <p className="sm muted">{t('hidden.requests')}</p>}
      {list.state === 'loading' ? (
        <SkelTable heads={heads} rows={2} />
      ) : phone ? (
        <ul className="request-list">
          {list.items.map((r) => (
            <li key={r.id}>
              <span className="member-cell">
                <AccountAvatar avatar={r.avatar} name={r.name} size={40} />
                <span className="row-text">
                  <span className="md">{r.name}</span>
                  <span className="sm muted">{r.email}</span>
                  <span className="sm muted">{sent(r)}</span>
                </span>
              </span>
              {r.message && <p className="request-note">{r.message}</p>}
              {buttons(r)}
            </li>
          ))}
        </ul>
      ) : (
        <table className="table request-table">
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
            {list.items.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="member-cell">
                    <AccountAvatar avatar={r.avatar} name={r.name} />
                    <span className="row-text">
                      <span className="md">{r.name}</span>
                      <span className="sm muted">{r.email}</span>
                    </span>
                  </span>
                </td>
                <td className="request-note">
                  {r.message ?? (
                    <span className="muted">{t('requests.noMessage')}</span>
                  )}
                </td>
                <td className="muted">{sent(r)}</td>
                <td>{buttons(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <LoadMore list={list} />
      {phone && all}
    </section>
  );
}
