'use client';

import {
  Bell,
  Building2,
  FileText,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationView, Paginated } from '@classail/contracts';
import { toast } from '@classail/ui';
import { api, errorMessage } from '@classail/web-core/api';
import { localeTag, tr } from '@classail/web-core/i18n';
import { invalidateApiQueries, useApiQuery } from '@classail/web-core/query';
import { useMe, useSession } from '@classail/web-core/session';
import { P } from '../routes';
import { aAccount } from './i18n/messages/a-account';

const pad = (n: number) => String(n).padStart(2, '0');

/** Thời điểm nhận: Hôm nay, Hôm qua kèm giờ; xa hơn thì ghi ngày. */
export function noticeTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString())
    return tr(aAccount, 'notifications.today', { time });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString())
    return tr(aAccount, 'notifications.yesterday', { time });
  return d.toLocaleDateString(localeTag(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

// Tiêu đề thông báo do máy chủ tạo theo ngôn ngữ người nhận (NOTICE ở notifications.service.ts): so khớp đầu câu để chọn
// icon, nơi mở; không phải chữ hiển thị.
const RESULT_PREFIXES = [
  'Bài đã đóng', // i18n-ignore
  'Kết quả', // i18n-ignore
  'Điểm đã được cập nhật', // i18n-ignore
  'Assignment closed',
  'Score updated',
];
const GROUP_PREFIXES = ['Bạn được thêm vào lớp', 'You were added to class']; // i18n-ignore

const startsWithAny = (title: string, prefixes: string[]) =>
  prefixes.some((p) => title.startsWith(p));

/** Thông báo bài đã đóng, kết quả được công bố, điểm được chấm lại: có nút "Xem kết quả". */
export const isResultNotice = (n: Pick<NotificationView, 'title'>) =>
  startsWithAny(n.title, RESULT_PREFIXES);

const isGroupNotice = (n: Pick<NotificationView, 'title'>) =>
  startsWithAny(n.title, GROUP_PREFIXES);

export type NoticeAction = {
  label: string;
  to: string;
  variant: 'secondary' | 'ghost';
};

/**
 * Nơi liên quan tới thông báo; null khi không có. Thông báo không kèm id bài giao hay id lớp nên "Xem kết quả" mở Lịch
 * sử (S-09), "Xem nhóm" mở danh sách nhóm.
 */
export function noticeAction(n: NotificationView): NoticeAction | null {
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
  if (isGroupNotice(n))
    return {
      label: tr(aAccount, 'notifications.viewGroups'),
      to: P.groups,
      variant: 'ghost',
    };
  return null;
}

export function noticeIcon(n: NotificationView): LucideIcon {
  if (n.kind === 'INVITE') return Building2;
  if (isResultNotice(n)) return Trophy;
  if (isGroupNotice(n)) return Users;
  if (n.title.startsWith('Bài mới')) return FileText; // i18n-ignore
  return Bell;
}

/**
 * Thông báo mới nhất của người đang đăng nhập, dùng chung cho trang Thông báo (N-01) và danh sách xổ từ chuông. Tải xong
 * thì đồng bộ số trên chuông; đánh dấu đã đọc ở một nơi thì nơi còn lại đang hiện cũng tải lại.
 */
export function useNotifications(pageSize: number) {
  const me = useMe();
  const setUnread = useSession((s) => s.setUnread);
  const loadUnread = useSession((s) => s.loadUnread);
  const query = useApiQuery(
    ['notifications', me?.id, pageSize],
    async () => {
      const page = await api<Paginated<NotificationView>>('/me/notifications', {
        query: { pageSize },
      });
      // Số chưa đọc thật trên máy chủ, kể cả thông báo ngoài phần đã tải.
      void loadUnread();
      return page.data;
    },
    { enabled: !!me, isEmpty: (d) => d.length === 0 },
  );

  const write = async (run: () => Promise<void>) => {
    try {
      await run();
      void invalidateApiQueries(['notifications']);
    } catch (e) {
      toast(
        errorMessage(e, tr(aAccount, 'notifications.markFailed')),
        'danger',
      );
    }
  };
  const markRead = (id: string) =>
    write(async () => {
      const wasUnread = query.data?.some((n) => n.id === id && !n.read);
      const updated = await api<NotificationView>(`/me/notifications/${id}`, {
        method: 'PATCH',
        body: { read: true },
      });
      query.setData((list) =>
        (list ?? []).map((n) => (n.id === id ? updated : n)),
      );
      if (wasUnread) setUnread(Math.max(0, useSession.getState().unread - 1));
    });
  const markAllRead = () =>
    write(async () => {
      await api('/me/notifications/mark-all-read', { method: 'POST' });
      query.setData((list) => (list ?? []).map((n) => ({ ...n, read: true })));
      setUnread(0);
    });

  return { query, markRead, markAllRead };
}
