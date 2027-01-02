import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { NotificationView, Paginated } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type ActivityRegradedEvent,
  type AssignmentClosedEvent,
  type ClassAdminSetEvent,
  type ClassMemberAddedEvent,
  type EssayAiBudgetReachedEvent,
  type InvitationCreatedEvent,
} from '../../common/events';
import type { Locale, Notification } from '../../generated/prisma/client';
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

/** Tiêu đề và nội dung một thông báo. */
interface NoticeText {
  title: string;
  text: string;
}

/**
 * Chữ của thông báo theo ngôn ngữ giao diện người nhận (Account.locale). Thông báo lưu sẵn title, text nên phải viết
 * đúng ngôn ngữ lúc tạo; tên lớp, tổ chức, bài do người dùng đặt giữ nguyên.
 */
const NOTICE: Record<
  Locale,
  {
    roles: Record<InvitationCreatedEvent['role'], string>;
    invitation: (e: InvitationCreatedEvent, role: string) => NoticeText;
    assignmentClosed: (title: string) => NoticeText;
    activityRegraded: (title: string) => NoticeText;
    classMemberAdded: (e: ClassMemberAddedEvent) => NoticeText;
    classAdminSet: (e: ClassAdminSetEvent) => NoticeText;
    essayAiBudgetReached: (e: EssayAiBudgetReachedEvent) => NoticeText;
  }
> = {
  VI: {
    roles: { ADMIN: 'Quản trị', TEACHER: 'Giảng viên', LEARNER: 'Người học' },
    invitation: (e, role) => ({
      title: `Lời mời vào ${e.orgName}`,
      text: `${e.invitedByName} mời bạn tham gia với vai trò ${role}. Lời mời hết hạn sau 7 ngày.`,
    }),
    assignmentClosed: (title) => ({
      title: `Bài đã đóng: ${title}`,
      text: 'Kết quả của bạn đã được công bố.',
    }),
    activityRegraded: (title) => ({
      title: `Điểm đã được cập nhật: ${title}`,
      text: 'Giảng viên đã chấm lại bài, điểm của bạn đã tăng.',
    }),
    classMemberAdded: (e) => ({
      title: `Bạn được thêm vào lớp ${e.className}`,
      text: `Giảng viên ${e.teacherName} đã thêm bạn vào lớp ${e.className}${e.orgName ? ` thuộc ${e.orgName}` : ''}.`,
    }),
    classAdminSet: (e) => ({
      title: `Bạn là Admin của nhóm ${e.className}`,
      text: `${e.ownerName} đã đặt bạn làm Admin. Bạn giao bài, mở live và quản lý thành viên được ngay, nhưng không làm bài của nhóm này nữa.`,
    }),
    essayAiBudgetReached: (e) => ({
      title: `AI dừng gợi ý: ${e.examTitle}`,
      text: `Đã chạm ${
        e.scope === 'EXAM'
          ? 'hạn mức chi phí của bài'
          : 'hạn mức chi phí AI của tháng'
      }. Các câu chưa có gợi ý chuyển "Cần chấm tay"; bạn vẫn chấm và duyệt bình thường.`,
    }),
  },
  EN: {
    roles: { ADMIN: 'Admin', TEACHER: 'Teacher', LEARNER: 'Learner' },
    invitation: (e, role) => ({
      title: `Invitation to ${e.orgName}`,
      text: `${e.invitedByName} invited you to join as ${role}. The invitation expires in 7 days.`,
    }),
    assignmentClosed: (title) => ({
      title: `Assignment closed: ${title}`,
      text: 'Your results have been released.',
    }),
    activityRegraded: (title) => ({
      title: `Score updated: ${title}`,
      text: 'Your teacher regraded the activity and your score increased.',
    }),
    classMemberAdded: (e) => ({
      title: `You were added to class ${e.className}`,
      text: `Teacher ${e.teacherName} added you to class ${e.className}${e.orgName ? ` at ${e.orgName}` : ''}.`,
    }),
    classAdminSet: (e) => ({
      title: `You are now an admin of ${e.className}`,
      text: `${e.ownerName} made you an admin. You can assign work, host live sessions and manage members right away, but you no longer take this group's assignments.`,
    }),
    essayAiBudgetReached: (e) => ({
      title: `AI suggestions stopped: ${e.examTitle}`,
      text: `${
        e.scope === 'EXAM'
          ? "The exam's cost limit"
          : 'The monthly AI cost limit'
      } was reached. Answers without a suggestion are now "Needs manual grading"; you can still grade and review as usual.`,
    }),
  },
};

/**
 * Use case của thông báo trong ứng dụng (E2, SCRUM-90). Đặc tả sống: hành động markRead, markAllRead và phần tạo
 * thông báo trong invite ở apps/web/src/mock/store.ts; màn N-01 (NotificationsPage.tsx); mẫu nội dung ở mock/seed.ts.
 *
 * Mô-đun không được gọi trực tiếp: organizations và assignments phát sự kiện (common/events.ts), service này nghe
 * bằng @OnEvent. Listener lỗi chỉ ghi log (suppressErrors mặc định của @nestjs/event-emitter), không làm hỏng
 * thao tác phát sự kiện. Mẫu cách viết: QuizzesService.list() và get() ở modules/quizzes.
 *
 * Chữ của thông báo viết theo ngôn ngữ của từng người nhận (NOTICE, Account.locale); các câu tiếng Việt ghi trong
 * JSDoc từng listener là bản VI.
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

    const locale = await this.localeOf(event.accountId);
    const notice = NOTICE[locale];
    await this.repo.createMany([
      {
        accountId: event.accountId,
        kind: 'INVITE',
        ...notice.invitation(event, notice.roles[event.role]),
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

    await this.createForEach(event.recipientIds, (locale) =>
      NOTICE[locale].assignmentClosed(event.title),
    );
  }

  /**
   * Nghe EVENTS.classMemberAdded (classes phát khi nhập danh sách lớp có sinh viên đã có tài khoản) — báo người đó
   * được thêm vào lớp; không có email (RB-56, RB-95). Mỗi người một thông báo SYSTEM, memberId null.
   */
  @OnEvent(EVENTS.classMemberAdded)
  async onClassMemberAdded(event: ClassMemberAddedEvent): Promise<void> {
    if (event.recipientIds.length === 0) return;
    await this.createForEach(event.recipientIds, (locale) =>
      NOTICE[locale].classMemberAdded(event),
    );
  }

  /** Nghe EVENTS.classAdminSet (classes phát khi Chủ nhóm đặt Admin) — báo người được đặt (RB-142). */
  @OnEvent(EVENTS.classAdminSet)
  async onClassAdminSet(event: ClassAdminSetEvent): Promise<void> {
    await this.createForEach([event.accountId], (locale) =>
      NOTICE[locale].classAdminSet(event),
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
    await this.createForEach([event.accountId], (locale) =>
      NOTICE[locale].essayAiBudgetReached(event),
    );
  }

  /** Ngôn ngữ giao diện của một tài khoản; không tìm thấy thì tiếng Việt (mặc định của Account.locale). */
  private async localeOf(accountId: string): Promise<Locale> {
    return (await this.repo.localesOf([accountId])).get(accountId) ?? 'VI';
  }

  /** Mỗi người nhận một thông báo SYSTEM (memberId null), chữ theo ngôn ngữ của người đó; tạo một lần bằng createMany. */
  private async createForEach(
    accountIds: string[],
    build: (locale: Locale) => NoticeText,
  ): Promise<void> {
    const locales = await this.repo.localesOf(accountIds);
    const notifications: NotificationData[] = accountIds.map((accountId) => ({
      accountId,
      kind: 'SYSTEM',
      ...build(locales.get(accountId) ?? 'VI'),
      memberId: null,
    }));
    await this.repo.createMany(notifications);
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
    const recipientIds = [...new Set(event.recipientIds)];
    if (recipientIds.length === 0) return;
    await this.createForEach(recipientIds, (locale) =>
      NOTICE[locale].activityRegraded(event.title),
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
