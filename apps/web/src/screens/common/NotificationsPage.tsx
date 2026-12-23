'use client';

import { useNavigate } from '@classail/web-core/router';
import {
  Bell,
  Building2,
  CheckCheck,
  FileText,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ic,
  IllNoNotifications,
  Skel,
  toast,
} from '@classail/ui';
import type { NotificationView, Paginated } from '@classail/contracts';
import { useIsMobile } from '../../lib/useIsMobile';
import { api, errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe, useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { localeTag, tr, useT } from '@classail/web-core/i18n';
import { aAccount } from '../../lib/i18n/messages/a-account';
import { LearnerShell, TeacherShell } from '../../shells';

/** Số thông báo tải một lần (tối đa của API); thông báo cũ hơn không hiện ở N-01. */
const PAGE_SIZE = 100;

const pad = (n: number) => String(n).padStart(2, '0');
function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString())
    return tr(aAccount, 'notifications.today', { time: hm });
  return d.toLocaleDateString(localeTag(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

// Tiêu đề thông báo do máy chủ tạo theo ngôn ngữ người nhận (tiếng Việt hoặc tiếng Anh): so khớp đầu câu để chọn
// icon, nút; không phải chữ hiển thị.
const RESULT_PREFIXES = ['Bài đã đóng', 'Kết quả', 'Assignment closed']; // i18n-ignore

/** Thông báo bài đã đóng, kết quả được công bố: có nút "Xem kết quả". */
export const isResultNotice = (n: Pick<NotificationView, 'title'>) =>
  RESULT_PREFIXES.some((p) => n.title.startsWith(p));

type Action = {
  label: string;
  to: string;
  variant: 'primary' | 'secondary' | 'ghost';
};
/** Thông báo không kèm id bài giao nên "Xem kết quả" mở Lịch sử (S-09) thay cho trang kết quả của từng bài. */
function actionFor(n: NotificationView): Action | null {
  if (n.kind === 'INVITE' && n.memberId)
    return {
      label: tr(aAccount, 'notifications.viewInvite'),
      to: P.invitation(n.memberId),
      variant: 'secondary',
    };
  if (isResultNotice(n))
    return {
      label: tr(aAccount, 'notifications.viewResult'),
      to: P.history,
      variant: 'ghost',
    };
  return null;
}
function iconFor(n: NotificationView): LucideIcon {
  if (n.kind === 'INVITE') return Building2;
  if (isResultNotice(n)) return Trophy;
  if (n.title.startsWith('Bài mới')) return FileText; // i18n-ignore
  return Bell;
}

/** N-01 Thông báo: lời mời vào tổ chức (TH1), thông báo hệ thống; đánh dấu đã đọc. */
export function NotificationsPage() {
  const nav = useNavigate();
  const me = useMe();
  const mode = useSession((s) => s.mode);
  const unread = useSession((s) => s.unread);
  const setUnread = useSession((s) => s.setUnread);
  const loadUnread = useSession((s) => s.loadUnread);
  const q = useApiQuery(
    ['notifications', me?.id],
    async () => {
      const page = await api<Paginated<NotificationView>>('/me/notifications', {
        query: { pageSize: PAGE_SIZE },
      });
      // Đồng bộ chuông với số chưa đọc thật trên máy chủ (kể cả thông báo ngoài trang đã tải).
      void loadUnread();
      return page.data;
    },
    { enabled: !!me, isEmpty: (d) => d.length === 0 },
  );
  const mobile = useIsMobile();
  const t = useT(aAccount);

  const markRead = async (id: string) => {
    const wasUnread = q.data?.some((n) => n.id === id && !n.read);
    try {
      const updated = await api<NotificationView>(`/me/notifications/${id}`, {
        method: 'PATCH',
        body: { read: true },
      });
      q.setData((list) => (list ?? []).map((n) => (n.id === id ? updated : n)));
      if (wasUnread) setUnread(Math.max(0, useSession.getState().unread - 1));
    } catch (e) {
      toast(
        errorMessage(e, tr(aAccount, 'notifications.markFailed')),
        'danger',
      );
    }
  };
  const markAllRead = async () => {
    try {
      await api('/me/notifications/mark-all-read', { method: 'POST' });
      q.setData((list) => (list ?? []).map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch (e) {
      toast(
        errorMessage(e, tr(aAccount, 'notifications.markFailed')),
        'danger',
      );
    }
  };

  const markAll = (
    <Button
      variant="secondary"
      size="sm"
      icon={CheckCheck}
      disabled={unread === 0}
      onClick={() => void markAllRead()}
    >
      {t('notifications.markRead')}
    </Button>
  );
  const sub = unread
    ? t('notifications.unreadCount', { count: unread })
    : t('notifications.noUnread');

  const content = (() => {
    if (q.state === 'loading')
      return (
        <ul
          aria-busy="true"
          aria-label={t('notifications.loading')}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          {[200, 160, 220].map((w, i) => (
            <li
              key={i}
              className="card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                gap: 12,
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <span
                className="skel skel-pulse"
                style={{ width: 40, height: 40, flex: 'none' }}
              />
              <span
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <Skel w={w} />
                <Skel w="90%" />
                <Skel w="40%" />
              </span>
            </li>
          ))}
        </ul>
      );
    if (q.state === 'error')
      return (
        <ErrorState
          title={t('notifications.loadFailedTitle')}
          text={t('notifications.loadFailedText')}
          onRetry={q.retry}
        />
      );
    if (q.state === 'empty')
      return (
        <Card>
          <EmptyState
            illustration={<IllNoNotifications size={120} />}
            icon={Bell}
            title={t('notifications.emptyTitle')}
            text={t('notifications.emptyText')}
          />
        </Card>
      );
    return (
      <ul style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {(q.data ?? []).map((n) => {
          const a = actionFor(n);
          return (
            <li
              key={n.id}
              className="card"
              style={{
                padding: '14px 16px',
                display: 'flex',
                gap: 12,
                alignItems: 'flex-start',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <span
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 999,
                  background: n.read ? 'var(--muted)' : 'var(--c-primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flex: 'none',
                }}
              >
                <Ic i={iconFor(n)} size={18} />
              </span>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <span
                  style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="md">{n.title}</span>
                  {!n.read && (
                    <Badge bg="var(--c-primary)">
                      {t('notifications.new')}
                    </Badge>
                  )}
                </span>
                <span className="sm muted">{n.text}</span>
                <span className="cap muted">{when(n.createdAt)}</span>
                <span
                  style={{
                    marginTop: 8,
                    display: 'flex',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  {a && (
                    <Button
                      size="sm"
                      variant={a.variant}
                      onClick={() => {
                        if (!n.read) void markRead(n.id);
                        nav(a.to);
                      }}
                    >
                      {a.label}
                    </Button>
                  )}
                  {!n.read && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void markRead(n.id)}
                    >
                      {t('notifications.markRead')}
                    </Button>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    );
  })();

  if (mode === 'learner')
    return (
      <LearnerShell
        title={t('notifications.title')}
        right={
          mobile
            ? unread > 0 && (
                <span className="sm md" style={{ color: 'var(--primary)' }}>
                  {t('notifications.newCount', { count: unread })}
                </span>
              )
            : markAll
        }
        footer={
          // Điện thoại: hai nút xếp dọc, trải ngang; nút chính "Về trang chính" ở trên (chốt 18/12).
          mobile && (
            <>
              <Button to={P.learnerHome} full>
                {t('notifications.home')}
              </Button>
              {unread > 0 && (
                <Button
                  variant="secondary"
                  icon={CheckCheck}
                  full
                  onClick={() => void markAllRead()}
                >
                  {t('notifications.markRead')}
                </Button>
              )}
            </>
          )
        }
        active={null}
        noBell
      >
        {content}
      </LearnerShell>
    );
  return (
    <TeacherShell title={t('notifications.title')} sub={sub} actions={markAll}>
      <div style={{ maxWidth: 760 }}>{content}</div>
    </TeacherShell>
  );
}
