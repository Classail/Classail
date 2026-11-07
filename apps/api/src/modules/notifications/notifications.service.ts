import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { NotificationView, Paginated } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type AssignmentClosedEvent,
  type InvitationCreatedEvent,
} from '../../common/events';
import type { Notification } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  NotificationQueryDto,
  UpdateNotificationDto,
} from './notifications.dto';
import { NotificationsPolicy } from './notifications.policy';
import {
  NOTIFICATIONS_REPOSITORY,
  type NotificationsRepository,
} from './notifications.repository';

/**
 * Use case của thông báo trong ứng dụng (E2, SCRUM-90). Đặc tả sống: hành động markRead, markAllRead và phần tạo
 * thông báo trong invite ở apps/web/src/mock/store.ts; màn N-01 (NotificationsPage.tsx); mẫu nội dung ở mock/seed.ts.
 *
 * Mô-đun không được gọi trực tiếp: organizations và assignments phát sự kiện (common/events.ts), service này nghe
 * bằng @OnEvent. Listener lỗi chỉ ghi log (suppressErrors mặc định của @nestjs/event-emitter), không làm hỏng
 * thao tác phát sự kiện. Mẫu cách viết: QuizzesService.list() và get() ở modules/quizzes.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(NOTIFICATIONS_REPOSITORY)
    private readonly repo: NotificationsRepository,
    private readonly policy: NotificationsPolicy,
    private readonly clock: ClockService,
  ) {}

  /**
   * GET /me/notifications — thông báo của tôi (N-01).
   * Quy tắc:
   * - Chỉ thông báo của user.id; không ai đọc được thông báo của người khác (RB-19).
   * - unread = true thì chỉ lấy readAt null; không truyền thì lấy tất cả.
   * - Mới nhất trước: toOrderBy(query.sort, ['createdAt'], { createdAt: 'desc' }); phân trang bằng
   *   toSkipTake/paginate ở common/http/paginated.ts, đổi bằng toNotificationView.
   */
  async list(
    user: AuthUser,
    query: NotificationQueryDto,
  ): Promise<Paginated<NotificationView>> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): liệt kê thông báo của ${user.id}${query.unread ? ' (chỉ chưa đọc)' : ''}, trang ${query.page ?? 1}`,
    );
  }

  /**
   * PATCH /me/notifications/{id} — đánh dấu đã đọc hoặc chưa đọc (N-01).
   * Quy tắc:
   * - findOwned: không có thì NOT_FOUND; không phải người nhận thì NOT_OWNER (RB-19).
   * - read = true: readAt = clock.now(); đã đọc rồi thì giữ readAt cũ (gọi lặp ra cùng kết quả).
   * - read = false: readAt = null.
   * - Trả toNotificationView của bản ghi mới.
   */
  async update(
    user: AuthUser,
    notificationId: string,
    dto: UpdateNotificationDto,
  ): Promise<NotificationView> {
    const notification = await this.findOwned(user, notificationId);
    throw new NotImplementedException(
      `TODO(SCRUM-90): đặt read = ${dto.read} cho thông báo ${notification.id} của ${user.id}`,
    );
  }

  /**
   * POST /me/notifications/mark-all-read — đánh dấu tất cả đã đọc (N-01).
   * Quy tắc:
   * - Chỉ thông báo chưa đọc của user.id; thông báo của người khác không đổi.
   * - readAt = clock.now(); gọi lặp không lỗi (không còn gì để đổi thì thôi).
   */
  async markAllRead(user: AuthUser): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): đánh dấu mọi thông báo chưa đọc của ${user.id} là đã đọc lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * Nghe EVENTS.invitationCreated (organizations phát khi mời hoặc mời lại) — thông báo lời mời (N-01, BR-ORG-04).
   * Quy tắc:
   * - Chỉ TH1 (event.accountId khác null) có thông báo trong ứng dụng; TH2 chỉ có email kích hoạt, không tạo gì.
   * - kind INVITE, accountId = event.accountId, memberId = event.memberId để nút "Xem lời mời" mở I-01.
   * - title "Lời mời vào <orgName>"; text "<invitedByName> mời bạn tham gia với vai trò <Quản trị | Giảng viên |
   *   Người học>. Lời mời hết hạn sau 7 ngày." (RB-32, giống invite ở mock/store.ts).
   * - Tạo bằng repo.createMany([...]).
   */
  @OnEvent(EVENTS.invitationCreated)
  async onInvitationCreated(event: InvitationCreatedEvent): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): tạo thông báo INVITE cho ${event.accountId ?? '(TH2: không tạo)'} về lời mời ${event.memberId} vào ${event.orgName} (${event.role}) do ${event.invitedByName} gửi`,
    );
  }

  /**
   * Nghe EVENTS.assignmentClosed (assignments phát khi đóng bài) — báo người học bài đã đóng (N-01, RB-12).
   * Quy tắc:
   * - Mỗi accountId trong event.recipientIds một thông báo SYSTEM, memberId null.
   * - title "Bài đã đóng: <title>"; text "Kết quả của bạn đã được công bố." (giống mock/seed.ts).
   * - Tạo một lần bằng repo.createMany; recipientIds rỗng thì không gọi repository.
   */
  @OnEvent(EVENTS.assignmentClosed)
  async onAssignmentClosed(event: AssignmentClosedEvent): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): tạo ${event.recipientIds.length} thông báo SYSTEM "Bài đã đóng: ${event.title}" cho bài ${event.assignmentId}`,
    );
  }

  /** Mẫu đã làm (giống QuizzesService.findOwned): tìm thông báo, không có thì 404, không phải của mình thì 403. */
  private async findOwned(
    user: AuthUser,
    notificationId: string,
  ): Promise<Notification> {
    const notification = await this.repo.findById(notificationId);
    if (!notification)
      throw new AppError('NOT_FOUND', 'Không tìm thấy thông báo.');
    this.policy.assertOwner(user, notification);
    return notification;
  }
}
