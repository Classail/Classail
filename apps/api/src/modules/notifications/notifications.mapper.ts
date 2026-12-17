import type { NotificationView } from '@classail/contracts';
import type { Notification } from '../../generated/prisma/client';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.

/** read suy từ readAt; không trả accountId ra ngoài. */
export function toNotificationView(n: Notification): NotificationView {
  return {
    id: n.id,
    kind: n.kind,
    title: n.title,
    text: n.text,
    memberId: n.memberId,
    read: n.readAt !== null,
    createdAt: n.createdAt.toISOString(),
  };
}
