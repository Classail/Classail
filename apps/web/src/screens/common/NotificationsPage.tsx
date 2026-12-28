'use client';

import { useNavigate } from '@classail/web-core/router';
import { Bell, CheckCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ic,
  IllNoNotifications,
  Skel,
} from '@classail/ui';
import { useSession } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { useIsMobile } from '../../lib/useIsMobile';
import {
  noticeAction,
  noticeIcon,
  noticeTime,
  useNotifications,
} from '../../lib/notifications';
import { P } from '../../routes';
import { aAccount } from '../../lib/i18n/messages/a-account';
import { PageShell } from '../../shells';

/** Số thông báo tải một lần (tối đa của API); thông báo cũ hơn không hiện ở N-01. */
const PAGE_SIZE = 100;

/**
 * N-01 Thông báo: lời mời vào tổ chức (TH1), thông báo hệ thống; đánh dấu đã đọc. Mọi tài khoản dùng đầu trang năm tab,
 * không thanh bên (chốt 28/12/2026). Năm thông báo mới nhất xem ngay ở chuông (NotificationBell).
 */
export function NotificationsPage() {
  const nav = useNavigate();
  const unread = useSession((s) => s.unread);
  const { query: q, markRead, markAllRead } = useNotifications(PAGE_SIZE);
  const phone = useIsMobile(768);
  const t = useT(aAccount);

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
          const a = noticeAction(n);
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
                <Ic i={noticeIcon(n)} size={18} />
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
                <span className="cap muted">{noticeTime(n.createdAt)}</span>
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

  const markAll = (
    <Button
      variant="secondary"
      size={phone ? 'md' : 'sm'}
      icon={CheckCheck}
      full={phone}
      disabled={unread === 0}
      onClick={() => void markAllRead()}
    >
      {t('notifications.markAllRead')}
    </Button>
  );
  return (
    <PageShell
      title={t('notifications.title')}
      width={840}
      sub={
        phone
          ? undefined
          : unread
            ? t('notifications.unreadCount', { count: unread })
            : t('notifications.noUnread')
      }
      actions={phone ? undefined : markAll}
      phoneEnd={
        <span className="sm md" style={{ color: 'var(--primary)' }}>
          {unread > 0 && t('notifications.newCount', { count: unread })}
        </span>
      }
      phoneFooter={
        // Hai nút xếp dọc, trải ngang; nút chính "Về trang chính" ở trên (chốt 18/12).
        <>
          <Button to={P.enter} full>
            {t('notifications.home')}
          </Button>
          {unread > 0 && markAll}
        </>
      }
    >
      {content}
    </PageShell>
  );
}
