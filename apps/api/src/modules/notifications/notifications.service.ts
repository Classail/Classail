import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { NotificationView, Paginated } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type ActivityRegradedEvent,
  type AssignmentClosedEvent,
  type ClassMemberAddedEvent,
  type EssayAiBudgetReachedEvent,
  type InvitationCreatedEvent,
} from '../../common/events';
import type { Notification } from '../../generated/prisma/client';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  NotificationQueryDto,
  UpdateNotificationDto,
} from './notifications.dto';
import { toNotificationView } from './notifications.mapper';
import { NotificationsPolicy } from './notifications.policy';
import {
  NOTIFICATIONS_REPOSITORY,
  type NotificationData,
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
    const { items, total } = await this.repo.listByAccount({
      accountId: user.id,
      unread: query.unread,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['createdAt'], { createdAt: 'desc' }),
    });
    return paginate(items.map(toNotificationView), total, query);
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
    let updated: Notification;
    if (dto.read) {
      if (notification.readAt) {
        updated = notification;
      } else {
        updated = await this.repo.setReadAt(notification.id, this.clock.now());
      }
    } else {
      updated = await this.repo.setReadAt(notification.id, null);
    }
    return toNotificationView(updated);
  }

  /**
   * POST /me/notifications/mark-all-read — đánh dấu tất cả đã đọc (N-01).
   * Quy tắc:
   * - Chỉ thông báo chưa đọc của user.id; thông báo của người khác không đổi.
   * - readAt = clock.now(); gọi lặp không lỗi (không còn gì để đổi thì thôi).
   */
  async markAllRead(user: AuthUser): Promise<void> {
    await this.repo.markAllRead(user.id, this.clock.now());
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
    if (!event.accountId) return;

    const roleLabel =
      event.role === 'ADMIN'
        ? 'Quản trị'
        : event.role === 'TEACHER'
          ? 'Giảng viên'
          : 'Người học';

    await this.repo.createMany([
      {
        accountId: event.accountId,
        kind: 'INVITE',
        title: `Lời mời vào ${event.orgName}`,
        text: `${event.invitedByName} mời bạn tham gia với vai trò ${roleLabel}. Lời mời hết hạn sau 7 ngày.`,
        memberId: event.memberId,
      },
    ]);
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
    if (!event.recipientIds || event.recipientIds.length === 0) return;

    const notifications: NotificationData[] = event.recipientIds.map(
      (recipientId) => ({
        accountId: recipientId,
        kind: 'SYSTEM',
        title: `Bài đã đóng: ${event.title}`,
        text: 'Kết quả của bạn đã được công bố.',
        memberId: null,
      }),
    );
    await this.repo.createMany(notifications);
  }

  /**
   * Nghe EVENTS.classMemberAdded (classes phát khi nhập danh sách lớp có sinh viên đã có tài khoản) — báo người đó
   * được thêm vào lớp; không có email (RB-56, RB-95). Mỗi người một thông báo SYSTEM, memberId null.
   */
  @OnEvent(EVENTS.classMemberAdded)
  async onClassMemberAdded(event: ClassMemberAddedEvent): Promise<void> {
    if (event.recipientIds.length === 0) return;
    await this.repo.createMany(
      event.recipientIds.map((accountId) => ({
        accountId,
        kind: 'SYSTEM' as const,
        title: `Bạn được thêm vào lớp ${event.className}`,
        text: `Giảng viên ${event.teacherName} đã thêm bạn vào lớp ${event.className} thuộc ${event.orgName}.`,
        memberId: null,
      })),
    );
  }

  /**
   * Nghe EVENTS.essayAiBudgetReached (hàng đợi gợi ý điểm tự luận phát) — báo chủ bài AI đã dừng vì chạm hạn mức chi
   * phí, các câu còn lại cần chấm tay (RB-81, SCRUM-182). Một thông báo SYSTEM, memberId null.
   */
  @OnEvent(EVENTS.essayAiBudgetReached)
  async onEssayAiBudgetReached(
    event: EssayAiBudgetReachedEvent,
  ): Promise<void> {
    const limit =
      event.scope === 'EXAM'
        ? 'hạn mức chi phí của bài'
        : 'hạn mức chi phí AI của tháng';
    await this.repo.createMany([
      {
        accountId: event.accountId,
        kind: 'SYSTEM',
        title: `AI dừng gợi ý: ${event.examTitle}`,
        text: `Đã chạm ${limit}. Các câu chưa có gợi ý chuyển "Cần chấm tay"; bạn vẫn chấm và duyệt bình thường.`,
        memberId: null,
      },
    ]);
  }

  /**
   * Nghe EVENTS.activityRegraded (assignments, live phát sau khi thêm đáp án chấp nhận cho câu điền, RB-104) — báo
   * người có điểm vừa tăng. Chỉ phát sau khi chấm lại xong; trước khi điền TODO ở hai service đó sự kiện không phát.
   * Quy tắc:
   * - Mỗi tài khoản trong recipientIds một thông báo SYSTEM, memberId null; recipientIds rỗng thì không gọi repository.
   * - title "Điểm đã được cập nhật: <title>"; text "Giảng viên đã chấm lại bài, điểm của bạn đã tăng." Không ghi đáp án
   *   hay số điểm.
   */
  @OnEvent(EVENTS.activityRegraded)
  async onActivityRegraded(event: ActivityRegradedEvent): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-249): tạo thông báo "Điểm đã được cập nhật" cho ${event.recipientIds.length} người của ${event.type} ${event.activityId}`,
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
