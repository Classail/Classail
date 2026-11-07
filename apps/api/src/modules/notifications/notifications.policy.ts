import { Injectable } from '@nestjs/common';
import { requireOwner } from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Notification } from '../../generated/prisma/client';

/**
 * Quyền với thông báo. Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc.
 */
@Injectable()
export class NotificationsPolicy {
  /** Chỉ người nhận đọc, đánh dấu được thông báo của mình (RB-19); sai thì NOT_OWNER. */
  assertOwner(
    user: AuthUser,
    notification: Pick<Notification, 'accountId'>,
  ): void {
    requireOwner(user, notification.accountId);
  }
}
