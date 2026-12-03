import type {
  Locale,
  Notification,
  NotificationKind,
} from '../../generated/prisma/client';

export interface NotificationListFilter {
  accountId: string;
  /** true: chỉ thông báo chưa đọc (readAt null). */
  unread?: boolean;
  skip: number;
  take: number;
  orderBy: Partial<Record<'createdAt', 'asc' | 'desc'>>;
}

/** Dữ liệu để tạo một thông báo (từ listener sự kiện). */
export interface NotificationData {
  accountId: string;
  kind: NotificationKind;
  title: string;
  text: string;
  /** Có ở thông báo lời mời (INVITE), trỏ tới org_members để mở I-01. */
  memberId: string | null;
}

/** Token để Nest tiêm cài đặt (NotificationsPrismaRepository) vào service. */
export const NOTIFICATIONS_REPOSITORY = Symbol('NOTIFICATIONS_REPOSITORY');

/**
 * Truy cập dữ liệu thông báo. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (ai được đọc, khi nào tạo thông báo) — việc đó ở service và policy.
 */
export interface NotificationsRepository {
  /** Thông báo của một tài khoản, có lọc chưa đọc, kèm tổng để phân trang. */
  listByAccount(
    filter: NotificationListFilter,
  ): Promise<{ items: Notification[]; total: number }>;

  /** Một thông báo theo id; null khi không có. */
  findById(id: string): Promise<Notification | null>;

  /** Đặt readAt (Date: đã đọc, null: chưa đọc), trả bản ghi mới. */
  setReadAt(id: string, readAt: Date | null): Promise<Notification>;

  /** Đặt readAt = `at` cho mọi thông báo chưa đọc của tài khoản; trả số dòng đã đổi. */
  markAllRead(accountId: string, at: Date): Promise<number>;

  /** Ngôn ngữ giao diện của các tài khoản (để viết thông báo theo ngôn ngữ người nhận); id không có thì bỏ qua. */
  localesOf(accountIds: string[]): Promise<Map<string, Locale>>;

  /** Tạo nhiều thông báo trong một lệnh; trả số dòng đã tạo. */
  createMany(data: NotificationData[]): Promise<number>;
}
