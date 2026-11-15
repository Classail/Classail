'use client';

import { useNavigate } from '@/lib/router';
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
  Skel,
  toast,
} from '../../ui';
import type { NotificationView, Paginated } from '@aquora/contracts';
import { useIsMobile } from '../../mock/demo';
import { api, errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { useMe, useSession } from '../../lib/session';
import { P } from '../../routes';
import { LearnerShell, TeacherShell } from '../../shells';

/** Số thông báo tải một lần (tối đa của API); thông báo cũ hơn không hiện ở N-01. */
const PAGE_SIZE = 100;

const pad = (n: number) => String(n).padStart(2, '0');
function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return `Hôm nay ${hm}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const isResult = (n: NotificationView) =>
  n.title.startsWith('Bài đã đóng') || n.title.startsWith('Kết quả');

type Action = {
  label: string;
  to: string;
  variant: 'primary' | 'secondary' | 'ghost';
};
/** Thông báo không kèm id bài giao nên "Xem kết quả" mở Lịch sử (S-09) thay cho trang kết quả của từng bài. */
function actionFor(n: NotificationView): Action | null {
  if (n.kind === 'INVITE' && n.memberId)
    return {
      label: 'Xem lời mời',
      to: P.invitation(n.memberId),
      variant: 'primary',
    };
  if (isResult(n))
    return { label: 'Xem kết quả', to: P.history, variant: 'ghost' };
  return null;
}
function iconFor(n: NotificationView): LucideIcon {
  if (n.kind === 'INVITE') return Building2;
  if (isResult(n)) return Trophy;
  if (n.title.startsWith('Bài mới')) return FileText;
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
      toast(errorMessage(e, 'Chưa đánh dấu được thông báo.'), 'danger');
    }
  };
  const markAllRead = async () => {
    try {
      await api('/me/notifications/mark-all-read', { method: 'POST' });
      q.setData((list) => (list ?? []).map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch (e) {
      toast(errorMessage(e, 'Chưa đánh dấu được thông báo.'), 'danger');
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
      Đánh dấu đã đọc
    </Button>
  );
  const sub = unread ? `${unread} thông báo mới` : 'Không có thông báo mới';

  const content = (() => {
    if (q.state === 'loading')
      return (
        <ul
          aria-busy="true"
          aria-label="Đang tải"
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
          title="Không tải được thông báo"
          text="Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại; lời mời và bài giao của bạn không bị mất."
          onRetry={q.retry}
        />
      );
    if (q.state === 'empty')
      return (
        <Card>
          <EmptyState
            icon={Bell}
            title="Chưa có thông báo"
            text="Lời mời vào tổ chức, bài mới được giao và kết quả được công bố sẽ hiện ở đây."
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
                  background: n.read ? '#fff' : 'var(--c-primary)',
                  border: '2.5px solid var(--ink)',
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
                  {!n.read && <Badge bg="var(--c-primary)">Mới</Badge>}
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
                      Đánh dấu đã đọc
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
        title="Thông báo"
        right={
          mobile
            ? unread > 0 && (
                <span className="sm md" style={{ color: 'var(--primary)' }}>
                  {unread} mới
                </span>
              )
            : markAll
        }
        footer={
          mobile && (
            <>
              {unread > 0 && (
                <Button
                  variant="secondary"
                  icon={CheckCheck}
                  full
                  onClick={() => void markAllRead()}
                >
                  Đánh dấu đã đọc
                </Button>
              )}
              <Button to={P.learnerHome} variant="secondary" full>
                Về trang chính
              </Button>
            </>
          )
        }
        tabs={false}
        noBell
      >
        {content}
      </LearnerShell>
    );
  return (
    <TeacherShell
      title="Thông báo"
      sub={sub}
      active="Tài khoản"
      actions={markAll}
    >
      <div style={{ maxWidth: 760 }}>{content}</div>
    </TeacherShell>
  );
}
