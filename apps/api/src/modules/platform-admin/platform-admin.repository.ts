import type {
  AuditLog,
  Locale,
  Question,
  Quiz,
  QuizModeration,
  QuizReport,
} from '../../generated/prisma/client';

/** Một lần kiểm duyệt đang chờ, kèm quiz và tên chủ quiz (hàng chờ duyệt, RB-98). */
export type PendingModerationRow = QuizModeration & {
  quiz: Quiz & { owner: { name: string }; _count: { questions: number } };
};

/** Một quiz có báo cáo chưa xử lý (hàng báo cáo, RB-67, RB-98). */
export interface ReportQueueRow {
  quiz: Quiz & { owner: { name: string } };
  reports: Pick<QuizReport, 'reason' | 'createdAt'>[];
}

/** Quiz đầy đủ cho quản trị nền tảng xem: câu hỏi, lịch sử kiểm duyệt (kèm tên người quyết), báo cáo. */
export type PlatformQuizRecord = Quiz & {
  owner: { id: string; name: string; locale: Locale };
  questions: Question[];
  moderations: (QuizModeration & { decidedByName: string | null })[];
  reports: Pick<QuizReport, 'reason' | 'note' | 'createdAt' | 'resolvedAt'>[];
};

/** Lần kiểm kèm quiz và ngôn ngữ của chủ quiz (để viết thông báo theo ngôn ngữ người nhận). */
export type ModerationWithQuiz = QuizModeration & {
  quiz: Quiz & { owner: { locale: Locale } };
};

/** Thông báo trong ứng dụng gửi chủ quiz khi quản trị nền tảng quyết định (RB-98). */
export interface OwnerNotice {
  accountId: string;
  title: string;
  text: string;
}

/** Bộ lọc nhật ký thao tác đã đổi kiểu; trường bỏ trống thì không lọc. */
export interface AuditLogFilter {
  action?: string;
  orgId?: string;
  /** Tính cả mốc. */
  from?: Date;
  /** Không tính mốc. */
  to?: Date;
  skip: number;
  take: number;
}

export const PLATFORM_ADMIN_REPOSITORY = Symbol('PLATFORM_ADMIN_REPOSITORY');

/**
 * Truy cập dữ liệu cho quản trị nền tảng. Mỗi hàm ghi chạy trong một giao dịch và kèm thông báo cho chủ quiz;
 * service quyết định quy tắc (trạng thái hợp lệ). Repository ghi có điều kiện theo trạng thái service đã đọc để hai
 * quản trị cùng thao tác thì người sau không ghi đè (thao tác sau thấy trạng thái đã đổi).
 */
export interface PlatformAdminRepository {
  /** Lần kiểm PENDING, cũ nhất trước. */
  listPendingModerations(
    skip: number,
    take: number,
  ): Promise<{ items: PendingModerationRow[]; total: number }>;

  /** Quiz có báo cáo chưa xử lý, nhiều báo cáo trước rồi mới nhất trước; gom và phân trang ở database. */
  listReportQueue(
    skip: number,
    take: number,
  ): Promise<{ items: ReportQueueRow[]; total: number }>;

  findQuiz(quizId: string): Promise<PlatformQuizRecord | null>;

  findModeration(id: string): Promise<ModerationWithQuiz | null>;

  /**
   * Duyệt: lần kiểm APPROVED; `publish` thì quiz sang PUBLIC. Lần kiểm không còn PENDING thì
   * MODERATION_ALREADY_DECIDED; `publish` mà quiz không còn PENDING_REVIEW, khác `quizVersion` hay đã bị ẩn thì
   * MODERATION_OUTDATED. Lỗi thì không ghi gì.
   */
  approve(input: {
    moderationId: string;
    quizId: string;
    /** Phiên bản nội dung đã kiểm; chỉ dùng khi `publish`. */
    quizVersion: number;
    publish: boolean;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void>;

  /** Từ chối: lần kiểm REJECTED kèm lý do, quiz về PRIVATE. Lần kiểm không còn PENDING thì MODERATION_ALREADY_DECIDED, không ghi gì. */
  reject(input: {
    moderationId: string;
    quizId: string;
    reason: string;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<void>;

  /**
   * Ẩn: publicHiddenAt, PRIVATE, báo cáo chưa xử lý thành đã xử lý, lần kiểm PENDING thành WITHDRAWN; thêm một dòng
   * lịch sử kiểm duyệt ADMIN_HIDE/HIDDEN kèm người ẩn, giờ, lý do. Quiz đã bị ẩn (quản trị khác vừa ẩn) thì không ghi gì
   * và trả false.
   */
  hide(input: {
    quizId: string;
    quizVersion: number;
    adminId: string;
    reason: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<boolean>;

  /**
   * Bỏ ẩn: publicHiddenAt null; quiz vẫn PRIVATE, chủ quiz bật lại thì kiểm duyệt lại. Thêm một dòng lịch sử kiểm duyệt
   * ADMIN_UNHIDE/UNHIDDEN kèm người bỏ ẩn, giờ. Quiz không còn bị ẩn thì không ghi gì và trả false.
   */
  unhide(input: {
    quizId: string;
    quizVersion: number;
    adminId: string;
    at: Date;
    notice: OwnerNotice;
  }): Promise<boolean>;

  /** Bỏ qua báo cáo: báo cáo chưa xử lý thành đã xử lý; trả số báo cáo đã xử lý. */
  dismissReports(quizId: string, at: Date): Promise<number>;

  /** Nhật ký thao tác theo bộ lọc, mới nhất trước (RB-69). */
  listAuditLogs(
    filter: AuditLogFilter,
  ): Promise<{ items: AuditLog[]; total: number }>;
}
