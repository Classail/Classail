'use client';

import type {
  ClassPostView,
  CompletionStatus,
  PublicClassPostView,
} from '@classail/contracts';
import { Button } from '@classail/ui';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { AccountAvatar } from '../../components/AccountAvatar';
import { LinkedText } from '../../components/LinkedText';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { eCommunity } from '../../lib/i18n/messages/e-community';
import { dueListText } from '../../lib/dueDate';
import { eDue } from '../../lib/i18n/messages/e-due';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';
import { dayClock, dayShort, dayTime, dmy } from '../teacher/format';

/** "Hôm nay 09:00", "22/12"; năm khác thì ngày đầy đủ. */
export function postDate(iso: string, now = Date.now()) {
  const at = Date.parse(iso);
  const [a, b] = [new Date(at), new Date(now)];
  if (a.toDateString() === b.toDateString()) return dayTime(at, now);
  return a.getFullYear() === b.getFullYear() ? dayShort(at, now) : dmy(at);
}
/** Ngày đứng giữa câu: "đóng hôm nay", "đóng 18/12". */
export const closedDate = (iso: string) => postDate(iso).toLocaleLowerCase();

const finished = (s: CompletionStatus | null) =>
  s === 'SUBMITTED' || s === 'AUTO_CLOSED';

/** Mục kết quả của bài đã mở lại: kết quả bị ẩn tới khi bài đóng lần nữa (RB-105). */
const reopened = (post: PublicClassPostView) =>
  post.kind === 'RESULT' && post.assignment?.status === 'OPEN';

/** Phòng live thành viên vào được ngay. */
export const canEnterLive = (post: ClassPostView) =>
  !!post.live && post.live.status !== 'ENDED' && !!post.livePin;

/** Một mục bảng tin (RB-147): người viết, chữ, hoạt động gắn kèm. `attach` là dòng chữ và nút theo người xem. */
export function Post({
  post,
  attach,
  menu,
}: {
  post: PublicClassPostView;
  attach?: { line: string; action?: React.ReactNode };
  menu?: React.ReactNode;
}) {
  const t = useT(eGroups);
  const { author } = post;
  const name = author?.name ?? t('feed.deletedAuthor');
  const text =
    post.text ??
    (post.kind === 'RESULT'
      ? t(reopened(post) ? 'feed.reopened' : 'feed.result')
      : null);
  const title = post.assignment
    ? post.assignment.title
    : post.live && t('feed.live', { title: post.live.title });
  return (
    <li className="post">
      <AccountAvatar avatar={author?.avatar} name={name} size={40} />
      <div className="post-main">
        <div className="post-top">
          <div className="post-who">
            <span className="md">{name}</span>
            {author?.role && (
              <span className="badge chip-owner">
                {t(author.role === 'OWNER' ? 'role.owner' : 'role.admin')}
              </span>
            )}
            <span className="muted">
              <time
                dateTime={post.createdAt}
                title={dayClock(Date.parse(post.createdAt))}
              >
                {postDate(post.createdAt)}
              </time>
              {post.editedAt && `, ${t('feed.edited')}`}
            </span>
          </div>
          {menu}
        </div>
        {text && (
          <p className="post-text">
            <LinkedText text={text} />
          </p>
        )}
        {title && attach && (
          <div className="post-attach">
            <span className="row-text">
              <span className="md">{title}</span>
              <span className="sm muted">{attach.line}</span>
            </span>
            {attach.action}
          </div>
        )}
      </div>
    </li>
  );
}

/** Dòng chữ và nút của hoạt động gắn kèm, cho người trong nhóm. */
export function useMemberAttach(manager: boolean, name?: string) {
  const t = useT(eGroups);
  const tc = useT(eCommunity);
  const tl = useT(cLearner);
  const td = useT(eDue);
  const tag = useLocaleTag();
  const grade = (value: number) =>
    t('feed.yourGrade', {
      grade: value.toLocaleString(tag, { minimumFractionDigits: 1 }),
    });

  return (post: ClassPostView, first: boolean) => {
    const { assignment: a, live } = post;
    const button = (
      to: string,
      label: string,
      variant: 'primary' | 'secondary' | 'ghost',
    ) => (
      <Button size="sm" variant={variant} to={to}>
        {label}
      </Button>
    );
    if (a) {
      const closed = a.status === 'CLOSED';
      const dueLine =
        !closed && a.dueAt
          ? [td('inline', { text: dueListText(Date.parse(a.dueAt)) })]
          : [];
      const closedOn =
        closed && a.closedAt
          ? [tc('group.closedOn', { date: closedDate(a.closedAt) })]
          : [];
      if (manager) {
        const done =
          post.recipientCount === null
            ? tc('group.done', { count: a.submittedCount })
            : t('home.submitted', {
                done: a.submittedCount,
                total: post.recipientCount,
              });
        return {
          line: [
            ...(post.kind === 'RESULT' && closed
              ? []
              : [tc('group.questions', { count: a.questionCount })]),
            done,
            ...dueLine,
            ...closedOn,
          ].join(', '),
          action: closed
            ? button(P.report(a.id), t('work.report'), 'ghost')
            : button(P.assignment(a.id), t('home.track'), 'secondary'),
        };
      }
      const status = post.myAssignmentStatus;
      const mine =
        status === 'IN_PROGRESS' && !closed
          ? [t('feed.youAnswered', { count: post.myAnsweredCount ?? 0 })]
          : finished(status)
            ? [t('feed.youSubmitted')]
            : status === 'NOT_STARTED' && !closed
              ? [t('feed.youNotStarted')]
              : [];
      const action =
        status === null
          ? undefined
          : closed || finished(status)
            ? button(
                P.attemptResult(a.id),
                tl(
                  closed && finished(status)
                    ? 'card.viewResult'
                    : 'card.viewDetails',
                ),
                'ghost',
              )
            : button(
                P.attempt(a.id),
                t(status === 'IN_PROGRESS' ? 'home.resume' : 'home.start'),
                'secondary',
              );
      return {
        line:
          post.kind === 'RESULT' && closed
            ? post.myGrade10 === null
              ? t('feed.noGrade')
              : grade(post.myGrade10)
            : [
                tc('group.questions', { count: a.questionCount }),
                ...(a.timeLimitMinutes
                  ? [tc('group.minutes', { count: a.timeLimitMinutes })]
                  : []),
                ...dueLine,
                ...mine,
                ...closedOn,
              ].join(', '),
        action,
      };
    }
    if (!live) return undefined;
    if (live.status === 'ENDED')
      return {
        line:
          !manager && post.kind === 'RESULT' && post.myGrade10 !== null
            ? grade(post.myGrade10)
            : t('feed.liveEnded', { count: live.participantCount }),
        action: manager
          ? button(P.report(live.id), t('work.report'), 'ghost')
          : undefined,
      };
    return {
      line: t(live.status === 'WAITING' ? 'feed.liveWaiting' : 'feed.liveOn', {
        count: live.participantCount,
      }),
      action: manager
        ? // Chỉ người mở phiên vào được màn điều khiển phòng.
          post.isMine &&
          button(P.host(live.id), t('work.enterRoom'), 'secondary')
        : canEnterLive(post) &&
          button(
            P.joinRoom(post.livePin ?? undefined, name),
            t('work.enterRoom'),
            // Mỗi màn một nút nổi: phòng mới nhất đang mở.
            first ? 'primary' : 'secondary',
          ),
    };
  };
}
