'use client';

import { Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  CLASS_POST_MAX_LENGTH,
  type ClassPostView,
  type Paginated,
  type SaveClassPostRequest,
} from '@classail/contracts';
import {
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  IllNoAssignments,
  Menu,
  MenuButton,
  MenuItem,
  SkelCards,
  TextArea,
  toast,
} from '@classail/ui';
import { api } from '@classail/web-core/api';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { usePagedQuery, type PagedQuery } from '@classail/web-core/paged-query';
import { useMe } from '@classail/web-core/session';
import { common, useT } from '@classail/web-core/i18n';
import { AccountAvatar } from '../../components/AccountAvatar';
import { LoadMore } from '../../components/LoadMore';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { useIsMobile } from '../../lib/useIsMobile';
import { canEnterLive, Post, postDate, useMemberAttach } from './Post';
import { useAction } from './useAction';

const PAGE_SIZE = 20;
const feedKey = (classId: string) => ['class-posts', classId];

export type Feed = PagedQuery<ClassPostView>;

/** Bảng tin của nhóm mình ở trong, mới nhất trước (RB-147). */
export const useGroupFeed = (classId: string, enabled: boolean): Feed =>
  usePagedQuery(
    feedKey(classId),
    (page) =>
      api<Paginated<ClassPostView>>(`/classes/${classId}/posts`, {
        query: { page, pageSize: PAGE_SIZE },
      }),
    { enabled },
  );

/** Máy chủ chưa có bảng tin thì trả 404: trang nhóm giữ các tab như trước. */
export const hasFeed = (feed: Feed) =>
  !(feed.state === 'error' && feed.error?.status === 404);

/** Nhóm này nhận câu nhắn kèm bài giao chưa, cho form Giao bài. */
export function useFeedReady(classId: string | null): boolean {
  const q = useApiQuery(
    ['class-posts-ready', classId],
    () =>
      api<Paginated<ClassPostView>>(`/classes/${classId}/posts`, {
        query: { pageSize: 1 },
      }),
    { enabled: classId !== null },
  );
  return classId !== null && q.data !== undefined;
}

type Editing = { post: ClassPostView | null };

/**
 * Tab Bảng tin (NH-09, NH-12, NH-21 đến NH-24, RB-147): Chủ nhóm và Admin viết thông báo, sửa xoá theo quyền máy chủ
 * trả ở từng mục; Thành viên chỉ đọc. Bài giao, live và kết quả do hệ thống thêm. `side`: cột phải theo vai trò.
 */
export function GroupFeed({
  group,
  feed,
  manager = false,
  side,
}: {
  group: {
    id: string;
    name: string;
    archived: boolean;
    memberCount: number;
    privacy?: 'PRIVATE' | 'PUBLIC';
  };
  feed: Feed;
  manager?: boolean;
  side: React.ReactNode;
}) {
  const me = useMe();
  const t = useT(eGroups);
  const phone = useIsMobile(768);
  const attach = useMemberAttach(manager, me?.name);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<ClassPostView | null>(null);
  /** Đóng hộp thoại khi viết dở thì mở lại vẫn còn. */
  const [draft, setDraft] = useState('');
  const canWrite = manager && !group.archived;
  const firstLive = feed.items.find(canEnterLive)?.id;

  return (
    <div className="gcols">
      <div>
        {canWrite && (
          <button
            type="button"
            className="composer"
            onClick={() => setEditing({ post: null })}
          >
            <AccountAvatar avatar={me?.avatar} name={me?.name ?? ''} />
            {t('feed.compose')}
          </button>
        )}
        {feed.state === 'loading' ? (
          <SkelCards n={2} />
        ) : feed.state === 'error' ? (
          <ErrorState title={t('feed.loadFailed')} onRetry={feed.retry} />
        ) : feed.items.length === 0 ? (
          <EmptyState
            illustration={<IllNoAssignments size={140} />}
            title={t('feed.emptyTitle')}
            text={t('feed.empty')}
          />
        ) : (
          <>
            <ul className="posts">
              {feed.items.map((post) => (
                <Post
                  key={post.id}
                  post={post}
                  attach={attach(post, post.id === firstLive)}
                  menu={
                    (post.canEdit || post.canDelete) && (
                      <Menu
                        isNonModal
                        trigger={
                          <MenuButton
                            variant="quiet"
                            size={phone ? 'md' : 'sm'}
                            icon={Ellipsis}
                            iconOnly
                            aria-label={t('feed.menu', {
                              date: postDate(post.createdAt),
                            })}
                          />
                        }
                      >
                        {post.canEdit && (
                          <MenuItem
                            id="edit"
                            icon={Pencil}
                            onAction={() => setEditing({ post })}
                          >
                            {t('feed.edit')}
                          </MenuItem>
                        )}
                        {post.canDelete && (
                          <MenuItem
                            id="delete"
                            icon={Trash2}
                            tone="danger"
                            onAction={() => setRemoving(post)}
                          >
                            {t('feed.delete')}
                          </MenuItem>
                        )}
                      </Menu>
                    )
                  }
                />
              ))}
            </ul>
            <LoadMore list={feed} />
          </>
        )}
      </div>
      <aside className="gside community-side">{side}</aside>
      {editing && (
        <PostDialog
          group={group}
          post={editing.post}
          text={editing.post ? undefined : draft}
          onText={editing.post ? undefined : setDraft}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            if (editing.post)
              feed.patch((x) => (x.id === saved.id ? saved : x));
            else {
              feed.prepend(saved);
              setDraft('');
            }
            setEditing(null);
          }}
          onFail={() => void invalidateApiQueries(feedKey(group.id))}
        />
      )}
      {removing && (
        <DeleteDialog
          classId={group.id}
          post={removing}
          onClose={() => setRemoving(null)}
          onDone={() => {
            // Bớt một mục thì các trang sau lùi một chỗ: đã tải nhiều trang thì tải lại từ đầu.
            if (feed.items.length > PAGE_SIZE) feed.reload();
            else {
              feed.patch((x) => (x.id === removing.id ? null : x));
              void invalidateApiQueries(feedKey(group.id));
            }
            setRemoving(null);
          }}
          onFail={() => {
            setRemoving(null);
            void invalidateApiQueries(feedKey(group.id));
          }}
        />
      )}
    </div>
  );
}

function PostDialog({
  group,
  post,
  text: draft,
  onText,
  onClose,
  onSaved,
  onFail,
}: {
  group: { id: string; name: string; memberCount: number; privacy?: string };
  /** null: viết mới. */
  post: ClassPostView | null;
  text?: string;
  onText?: (text: string) => void;
  onClose: () => void;
  onSaved: (post: ClassPostView) => void;
  onFail: () => void;
}) {
  const t = useT(eGroups);
  const tc = useT(common);
  const [own, setOwn] = useState(post?.text ?? '');
  const [error, setError] = useState('');
  const text = draft ?? own;
  const { busy, run } = useAction(onFail);
  const path = `/classes/${group.id}/posts`;
  const save = () => {
    const value = text.trim();
    if (!value) {
      setError(t('feed.textRequired'));
      return;
    }
    void run(
      async () => {
        const saved = await api<ClassPostView>(
          post ? `${path}/${post.id}` : path,
          {
            method: post ? 'PATCH' : 'POST',
            body: { text: value } satisfies SaveClassPostRequest,
          },
        );
        toast(t(post ? 'feed.saved' : 'feed.posted'));
        onSaved(saved);
      },
      t(post ? 'feed.saveFailed' : 'feed.postFailed'),
    );
  };
  const lead = post
    ? [t('feed.editText')]
    : [
        group.memberCount > 0
          ? t('feed.audience', { count: group.memberCount, name: group.name })
          : t('feed.audienceNone'),
        ...(group.privacy
          ? [
              t(
                group.privacy === 'PUBLIC'
                  ? 'feed.audiencePublic'
                  : 'feed.audiencePrivate',
              ),
            ]
          : []),
      ];
  return (
    <Dialog
      title={t(post ? 'feed.editTitle' : 'feed.writeTitle')}
      width={560}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button disabled={busy} onClick={save}>
            {t(post ? 'settings.save' : 'feed.post')}
          </Button>
        </>
      }
    >
      <p className="sm muted" style={{ marginBottom: 12 }}>
        {lead.join(' ')}
      </p>
      <TextArea
        label={t('feed.content')}
        hint={t('feed.contentHint')}
        error={error}
        value={text}
        maxLength={CLASS_POST_MAX_LENGTH}
        counter
        rows={5}
        onChange={(e) => {
          (onText ?? setOwn)(e.target.value);
          setError('');
        }}
      />
    </Dialog>
  );
}

function DeleteDialog({
  classId,
  post,
  onClose,
  onDone,
  onFail,
}: {
  classId: string;
  post: ClassPostView;
  onClose: () => void;
  onDone: () => void;
  onFail: () => void;
}) {
  const t = useT(eGroups);
  const tc = useT(common);
  const { busy, run } = useAction(onFail);
  const remove = () =>
    void run(async () => {
      await api<void>(`/classes/${classId}/posts/${post.id}`, {
        method: 'DELETE',
      });
      toast(t('feed.deleted'));
      onDone();
    }, t('feed.deleteFailed'));
  return (
    <Dialog
      title={t('feed.deleteTitle')}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button variant="danger" disabled={busy} onClick={remove}>
            {t('feed.deleteConfirm')}
          </Button>
        </>
      }
    >
      <p>
        {t('feed.deleteText', {
          name: post.author?.name ?? t('feed.deletedAuthor'),
          date: postDate(post.createdAt).toLocaleLowerCase(),
        })}
      </p>
      <blockquote className="post-quote">{post.text}</blockquote>
    </Dialog>
  );
}
