'use client';

import { useRef } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  Button,
  Ic,
  IllNoNotifications,
  IllServerError,
  MenuButton,
  PopoverPanel,
} from '@classail/ui';
import type { NotificationView } from '@classail/contracts';
import { useNavigate } from '@classail/web-core/router';
import { useSession } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { common } from '@classail/web-core/i18n/messages/common';
import { P } from '../routes';
import { aAccount } from '../lib/i18n/messages/a-account';
import {
  noticeAction,
  noticeIcon,
  noticeTime,
  useNotifications,
} from '../lib/notifications';

/** Số thông báo mới nhất hiện trong danh sách xổ xuống; xem hết thì sang trang Thông báo. */
const PANEL_SIZE = 5;

/**
 * Chuông thông báo, có số chưa đọc. Bấm thì xổ danh sách tại chỗ (artboard N01-panel, chốt 28/12/2026), không chuyển
 * trang; "Xem tất cả thông báo" mới sang N-01. `mobile`: nút phẳng tròn 44×44 ở đầu trang có ☰ (artboard MobileHeader).
 */
export function NotificationBell({ mobile }: { mobile?: boolean }) {
  const unread = useSession((s) => s.unread);
  const t = useT(aShell);
  return (
    <PopoverPanel
      label={t('bell.label')}
      maxHeight={600}
      className="npanel"
      trigger={
        <MenuButton
          variant={mobile ? 'secondary' : 'ghost'}
          size={mobile ? 'md' : 'sm'}
          iconOnly
          className={mobile ? 'mbell' : undefined}
          aria-haspopup="dialog"
          aria-label={
            unread ? t('bell.unread', { count: unread }) : t('bell.label')
          }
          style={{ position: 'relative', overflow: 'visible' }}
        >
          <Ic i={Bell} size={18} />
          {unread > 0 && (
            <span aria-hidden="true" className="notify-count">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </MenuButton>
      }
    >
      {(close) => <NotificationPanel close={close} />}
    </PopoverPanel>
  );
}

function NotificationPanel({ close }: { close: () => void }) {
  const { query, markRead, markAllRead } = useNotifications(PANEL_SIZE);
  const unread = useSession((s) => s.unread);
  const nav = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const t = useT(aAccount);
  const tc = useT(common);

  const open = (n: NotificationView) => {
    if (!n.read) void markRead(n.id);
    const to = noticeAction(n)?.to;
    if (!to) return;
    close();
    nav(to);
  };

  return (
    <>
      <div className="npanel-head">
        <h2 ref={heading} tabIndex={-1}>
          {t('notifications.title')}
        </h2>
        {query.state === 'ready' && unread > 0 && (
          <Button
            variant="ghost"
            size="sm"
            icon={CheckCheck}
            onClick={() => {
              // Đọc hết thì nút này biến mất: chuyển focus trước để không rơi ra ngoài bảng.
              heading.current?.focus();
              void markAllRead();
            }}
          >
            {t('notifications.markAllRead')}
          </Button>
        )}
      </div>
      {query.state === 'loading' && (
        <div
          className="npanel-list"
          role="status"
          aria-label={t('notifications.loading')}
        >
          {['90%', '75%', '85%', '70%'].map((w) => (
            <div key={w} className="nitem-skel">
              <span className="skel skel-pulse nitem-skel-ic" />
              <span className="nitem-main">
                <span className="skel skel-pulse" style={{ width: w }} />
                <span
                  className="skel skel-pulse"
                  style={{ width: '50%', height: 10 }}
                />
              </span>
            </div>
          ))}
        </div>
      )}
      {query.state === 'error' && (
        <div className="npanel-state" role="alert">
          <IllServerError size={96} />
          <p className="md">{t('notifications.loadFailedTitle')}</p>
          <p className="sm muted">{t('notifications.loadFailedShort')}</p>
          <Button variant="secondary" size="sm" onClick={query.retry}>
            {tc('action.retry')}
          </Button>
        </div>
      )}
      {query.state === 'empty' && (
        <div className="npanel-state">
          <IllNoNotifications size={96} />
          <p className="md">{t('notifications.emptyTitle')}</p>
          <p className="sm muted">{t('notifications.emptyText')}</p>
        </div>
      )}
      {query.state === 'ready' && (
        <ul className="npanel-list">
          {query.data?.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={`nitem${n.read ? '' : ' nitem-new'}`}
                // Đã đọc và không có nơi để mở: giữ là nút để focus không mất sau khi bấm.
                aria-disabled={(n.read && !noticeAction(n)) || undefined}
                onClick={() => open(n)}
              >
                <span className="nitem-ic">
                  <Ic i={noticeIcon(n)} size={18} />
                </span>
                <span className="nitem-main">
                  <span className="nitem-title">{n.title}</span>
                  <span className="sm muted">{n.text}</span>
                  <span className="cap muted">{noticeTime(n.createdAt)}</span>
                </span>
                {!n.read && (
                  <span className="nitem-dot">
                    <span className="sr-only">{t('notifications.unread')}</span>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(query.state === 'ready' || query.state === 'loading') && (
        <div className="npanel-foot">
          <Button
            to={P.notifications}
            variant="ghost"
            size="sm"
            full
            onClick={close}
          >
            {t('notifications.viewAll')}
          </Button>
        </div>
      )}
    </>
  );
}
