'use client';

import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Globe, Lock } from 'lucide-react';
import {
  PLATFORM_DECISION_REASON_MAX_LENGTH,
  type PlatformClassView,
  type PublicClassPostView,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  ErrorState,
  Ic,
  IllForbidden,
  Notice,
  Skel,
  TextArea,
  toast,
} from '@classail/ui';
import { errorMessage, isApiError } from '@classail/web-core/api';
import { usePagedQuery } from '@classail/web-core/paged-query';
import { useApiQuery } from '@classail/web-core/query';
import { useParams } from '@classail/web-core/router';
import { initials } from '@classail/web-core/session';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { platform } from '../../messages/platform';
import { P } from '../../routes';
import { AdminShell } from '../../components/AdminShell';
import { platformApi } from './api';
import { shortDate, shortTime } from './format';

/**
 * Xem một nhóm bị báo cáo rồi ẩn, bỏ ẩn hay bỏ qua báo cáo (X-04 đến X-06, RB-148, AC-84). Chỉ có tên, mô tả, bảng
 * tin; không có bài làm, điểm hay danh sách thành viên.
 */
export default function PlatformGroup() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const t = useT(platform);
  const q = useApiQuery(['platform-group', groupId], () =>
    platformApi.group(groupId),
  );

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <Card style={{ padding: 24, display: 'grid', gap: 12 }}>
        <Skel w="60%" />
        <Skel />
        <Skel w="80%" />
      </Card>
    );
  else if (q.state === 'error')
    body = isApiError(q.error, 'PLATFORM_ADMIN_ONLY') ? (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={t('forbidden.title')}
        text={t('forbidden.text')}
      />
    ) : (
      <ErrorState title={t('group.loadFailed')} onRetry={q.retry} />
    );
  else if (q.data)
    body = (
      <GroupReview
        group={q.data}
        onChange={(next) => q.setData(next)}
        onFail={() => void q.reload()}
      />
    );

  return (
    <AdminShell
      active="platform"
      title={q.data?.name ?? t('title')}
      sub={
        q.data ? t('group.ownerLine', { name: q.data.ownerName }) : undefined
      }
      actions={
        <Button variant="ghost" icon={ArrowLeft} to={P.platform}>
          {t('quiz.back')}
        </Button>
      }
    >
      {body}
    </AdminShell>
  );
}

function GroupReview({
  group,
  onChange,
  onFail,
}: {
  group: PlatformClassView;
  onChange: (next: PlatformClassView) => void;
  /** Người khác vừa quyết định trước: tải lại để thấy trạng thái thật. */
  onFail: () => void;
}) {
  const t = useT(platform);
  const tag = useLocaleTag();
  const [busy, setBusy] = useState(false);
  const [hiding, setHiding] = useState(false);
  const pending = group.reports.filter((r) => !r.resolved);
  const handled = group.reports.filter((r) => r.resolved);

  const run = async (
    action: () => Promise<PlatformClassView>,
    done: 'hidden' | 'unhidden' | 'dismissed',
  ) => {
    setBusy(true);
    try {
      onChange(await action());
      setHiding(false);
      toast(t(`group.done.${done}`));
    } catch (e) {
      toast(errorMessage(e, t('toast.failed')), 'danger');
      onFail();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="review">
      {group.hiddenAt && (
        <Notice
          tone="warning"
          icon={EyeOff}
          title={t('group.hiddenSince', {
            at: shortTime(group.hiddenAt, tag),
          })}
        >
          {group.hiddenReason && (
            <span className="user-text">
              {t('group.hiddenReason', { reason: group.hiddenReason })}
            </span>
          )}
        </Notice>
      )}
      <div className="gcols">
        <div className="review">
          <section>
            <h2 className="h2">{t('group.intro')}</h2>
            <p className={group.description ? 'gdesc' : 'muted'}>
              {group.description || t('group.noDescription')}
            </p>
            <div className="gmeta">
              <span>
                <Ic i={group.privacy === 'PUBLIC' ? Globe : Lock} size={16} />
                {t(`group.${group.privacy}`)}
              </span>
              <span>{t('group.class')}</span>
              <span>{t('group.members', { count: group.memberCount })}</span>
              <span>
                {t('group.created', { date: shortDate(group.createdAt, tag) })}
              </span>
            </div>
          </section>
          <Feed id={group.id} />
          <p className="sm muted">{t('group.scope')}</p>
        </div>

        <aside className="gside review-side">
          <section aria-labelledby="group-decide">
            <h2 id="group-decide" className="h2">
              {t('group.decide')}
            </h2>
            {group.hiddenAt ? (
              <>
                <Button
                  variant="secondary"
                  icon={Eye}
                  full
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => platformApi.unhideGroup(group.id),
                      'unhidden',
                    )
                  }
                >
                  {t('group.unhide')}
                </Button>
                <p className="sm muted">{t('group.unhideNote')}</p>
              </>
            ) : (
              <>
                <Button
                  variant="danger-flat"
                  icon={EyeOff}
                  full
                  disabled={busy}
                  onClick={() => setHiding(true)}
                >
                  {t('group.hide')}
                </Button>
                {pending.length > 0 && (
                  <>
                    <Button
                      variant="secondary"
                      full
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => platformApi.dismissGroupReports(group.id),
                          'dismissed',
                        )
                      }
                    >
                      {t('group.dismiss')}
                    </Button>
                    <p className="sm muted">
                      {t('group.dismissNote', { count: pending.length })}
                    </p>
                  </>
                )}
              </>
            )}
          </section>
          {pending.length > 0 || handled.length === 0 ? (
            <Reports
              title={t('group.reportsOpen', { count: pending.length })}
              reports={pending}
            />
          ) : null}
          {handled.length > 0 && (
            <Reports
              title={t('group.reportsDone', { count: handled.length })}
              reports={handled}
            />
          )}
          <section>
            <h2 className="h2">{t('group.history')}</h2>
            {group.decisions.length === 0 ? (
              <p className="sm muted review-item">{t('group.historyEmpty')}</p>
            ) : (
              group.decisions.map((d) => (
                <div key={d.decidedAt} className="review-item">
                  <span className="md">{t(`group.${d.action}`)}</span>
                  <span className="sm muted">
                    {t('group.by', {
                      name: d.decidedByName ?? t('group.deleted'),
                      at: shortTime(d.decidedAt, tag),
                    })}
                  </span>
                </div>
              ))
            )}
          </section>
        </aside>
      </div>
      {hiding && (
        <HideDialog
          members={group.memberCount}
          busy={busy}
          onClose={() => setHiding(false)}
          onSubmit={(reason) =>
            void run(() => platformApi.hideGroup(group.id, reason), 'hidden')
          }
        />
      )}
    </div>
  );
}

function Reports({
  title,
  reports,
}: {
  title: string;
  reports: PlatformClassView['reports'];
}) {
  const t = useT(platform);
  const tag = useLocaleTag();
  return (
    <section>
      <h2 className="h2">{title}</h2>
      {reports.length === 0 && (
        <p className="sm muted review-item">{t('group.reportsNone')}</p>
      )}
      {reports.map((r, i) => (
        <div key={i} className="review-item">
          <span className="review-item-head">
            <span className="badge tone-warning">
              {t(`reportReason.${r.reason}`)}
            </span>
            <span className="sm muted">{shortTime(r.createdAt, tag)}</span>
          </span>
          {r.note && <span className="sm user-text">{r.note}</span>}
        </div>
      ))}
    </section>
  );
}

function HideDialog({
  members,
  busy,
  onClose,
  onSubmit,
}: {
  members: number;
  busy: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const t = useT(platform);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  return (
    <Dialog
      title={t('group.dialogTitle')}
      width={560}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('action.cancel')}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              if (reason.trim()) onSubmit(reason.trim());
              else setError(t('group.reasonRequired'));
            }}
          >
            {t('group.hide')}
          </Button>
        </>
      }
    >
      <p style={{ marginBottom: 16 }}>
        {t('group.dialogText', { count: members })}
      </p>
      <TextArea
        label={t('group.reasonLabel')}
        hint={t('group.reasonHint')}
        value={reason}
        maxLength={PLATFORM_DECISION_REASON_MAX_LENGTH}
        counter
        error={error}
        onChange={(e) => {
          setReason(e.target.value);
          setError('');
        }}
      />
    </Dialog>
  );
}

/** Bảng tin chỉ đọc, liên kết để nguyên chữ. Máy chủ chưa có bảng tin (404) thì không hiện mục này. */
function Feed({ id }: { id: string }) {
  const t = useT(platform);
  const list = usePagedQuery(['platform-group-posts', id], (page) =>
    platformApi.groupPosts(id, page),
  );
  if (list.error?.status === 404) return null;
  return (
    <section>
      <h2 className="h2">{t('group.feed')}</h2>
      {list.state === 'loading' ? (
        <Skel w="80%" />
      ) : list.state === 'error' ? (
        <p>
          {t('group.feedFailed')}{' '}
          <button type="button" className="link-button" onClick={list.retry}>
            {t('group.retry')}
          </button>
        </p>
      ) : list.items.length === 0 ? (
        <p className="muted">{t('group.feedEmpty')}</p>
      ) : (
        <>
          <div>
            {list.items.map((post) => (
              <Post key={post.id} post={post} />
            ))}
          </div>
          {list.items.length < list.total && (
            <div className="load-more">
              {list.moreFailed && (
                <p className="sm" role="alert">
                  {t('group.moreFailed')}
                </p>
              )}
              <Button
                variant="secondary"
                disabled={list.loadingMore}
                onClick={() => void list.loadMore()}
              >
                {t('group.more')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Post({ post }: { post: PublicClassPostView }) {
  const t = useT(platform);
  const tag = useLocaleTag();
  const { author, assignment, live } = post;
  const name = author?.name ?? t('group.deleted');
  const about = assignment
    ? [
        t('group.questions', { count: assignment.questionCount }),
        assignment.status === 'OPEN'
          ? t('group.isOpen')
          : assignment.closedAt
            ? t('group.closedOn', { date: shortDate(assignment.closedAt, tag) })
            : t('group.closed'),
      ].join(', ')
    : live && t('group.players', { count: live.participantCount });
  return (
    <article className="post">
      <span
        className="avatar"
        aria-hidden="true"
        style={{ width: 40, height: 40 }}
      >
        {initials(name)}
      </span>
      <div className="post-main">
        <div className="post-who">
          <span className="md">{name}</span>
          {author?.role && (
            <span className="badge chip-owner">
              {t(`group.${author.role}`)}
            </span>
          )}
          <span className="muted">
            {shortTime(post.createdAt, tag)}
            {post.editedAt && `, ${t('group.edited')}`}
          </span>
        </div>
        <p className="post-text">
          {post.text ??
            (post.kind !== 'ANNOUNCEMENT' && t(`group.kind.${post.kind}`))}
        </p>
        {(assignment ?? live) && (
          <div className="post-attach">
            <span className="row-text">
              <span className="md">{(assignment ?? live)?.title}</span>
              <span className="sm muted">{about}</span>
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
