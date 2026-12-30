// Vận hành bản phát hành (BRD v0.8 NFR-07, NFR-10, RB-69, RB-70; F37, F38).
import type { Id, IsoDate, PageQuery } from './http';

// ---------- Nhật ký thao tác quan trọng (RB-69, DR-19) ----------

/** Hành động được ghi nhật ký. Thêm hành động thì thêm ở đây và cập nhật docs/operations/runbook.md mục 7. */
export const AUDIT_ACTIONS = [
  // Tổ chức
  'org.invite',
  'org.invite_resend',
  'org.invite_accept',
  'org.invite_decline',
  'org.member_role_change',
  'org.member_remove',
  'account.activate',
  // Quiz
  'quiz.publish',
  'quiz.visibility_change',
  'quiz.delete',
  'quiz.public_hide',
  'quiz.public_unhide',
  'quiz.moderation_approve',
  'quiz.moderation_reject',
  'quiz.reports_dismiss',
  // Lớp
  'class.create',
  'class.code_reset',
  'class.archive',
  'class.unarchive',
  'class.learner_remove',
  'class.roster_import',
  'class.learner_add',
  // Bài giao, kiểm tra giấy
  'assignment.create',
  'assignment.close',
  'assignment.update',
  'assignment.reopen',
  'assignment.regrade',
  'attempt.violation_lock',
  'paper_exam.publish',
  // Phòng thi (BRD v1.0 RB-91)
  'exam_seating.finish',
  'exam_seating.reopen',
  // Live
  'live.create',
  'live.start',
  'live.end',
  'live.next_question',
  'live.participant_kick',
  'live.regrade',
  // Giải đấu (RB-111 đến RB-113)
  'tournament.create',
  'tournament.round_add',
  'tournament.round_start',
  'tournament.eliminate',
  'tournament.end',
  // Tài khoản
  'account.delete',
  // Quản trị hệ thống (E16, RB-116 đến RB-120)
  'org.suspend',
  'org.unsuspend',
  'org.plan_assign',
  'account.plan_assign',
  'plan.create',
  'plan.update',
  'account.suspend',
  'account.unsuspend',
  'account.classes_suspend',
  'account.classes_unsuspend',
  'notice.create',
  'notice.update',
  'notice.remove',
  'lti.settings_update',
  'lti.platform_create',
  'lti.platform_update',
  'lti.platform_verify',
  'lti.platform_delete',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * GET /platform-admin/audit-logs — một dòng nhật ký, mới nhất trước (RB-69). Chỉ id chủ thể, hành động, id đối tượng,
 * id tổ chức, thời điểm; không có email, tên, đáp án hay token. Chỉ quản trị nền tảng đọc được.
 */
export interface AuditLogEntry {
  id: Id;
  /** null khi thao tác do hệ thống hoặc đội vận hành chạy script. */
  actorId: Id | null;
  action: AuditAction;
  targetId: Id | null;
  orgId: Id | null;
  at: IsoDate;
}

/** Bộ lọc GET /platform-admin/audit-logs. `from` tính cả mốc đó, `to` không tính (from <= at < to). */
export interface AuditLogQuery extends PageQuery {
  action?: AuditAction;
  orgId?: Id;
  from?: IsoDate;
  to?: IsoDate;
}

// ---------- Giới hạn tần suất (RB-70, NFR-10) ----------

export interface RateLimitRule {
  /** Số lần tối đa trong một cửa sổ. */
  limit: number;
  windowSeconds: number;
  /** Đếm theo IP (khách chưa đăng nhập) hay theo tài khoản. */
  by: 'ip' | 'account';
  /**
   * `failures`: chỉ tính lần gọi bị lỗi 4xx (dò PIN), để cả lớp dùng chung một IP vẫn vào phòng được.
   * `created`: chỉ tính lần gọi thành công với 201 Created; lần trả lại bản ghi đã có (200) không tính.
   */
  countOnly?: 'failures' | 'created';
}

/**
 * Ngưỡng mặc định đề xuất ([Cần chốt] ở BRD v0.8 RB-70). Vượt ngưỡng: 429 RATE_LIMITED, header Retry-After (giây).
 * Đổi ở đây là đổi cho cả web (thông báo) và API.
 */
export const RATE_LIMITS = {
  joinRoom: { limit: 20, windowSeconds: 60, by: 'ip', countOnly: 'failures' },
  importFile: { limit: 10, windowSeconds: 600, by: 'account' },
  uploadPaperSheet: { limit: 120, windowSeconds: 60, by: 'account' },
  resendEmail: { limit: 5, windowSeconds: 3600, by: 'account' },
  reportQuiz: { limit: 10, windowSeconds: 3600, by: 'account' },
  /** Tải ảnh đại diện lên (RB-151): mỗi lần máy chủ xử lý một ảnh. */
  uploadAvatar: { limit: 20, windowSeconds: 3600, by: 'account' },
  /** Tải ảnh của câu hỏi lên (RB-155): đủ cho một quiz nhiều ảnh, mỗi lần máy chủ xử lý một ảnh. */
  uploadQuestionImage: { limit: 200, windowSeconds: 3600, by: 'account' },
  exportData: { limit: 3, windowSeconds: 3600, by: 'account' },
  /** Xuất PDF buổi thi (RB-90, RB-91): dựng PDF chạy trong tiến trình API. */
  exportSeatingPdf: { limit: 30, windowSeconds: 600, by: 'account' },
  /** Tra mã lớp và vào lớp bằng mã: chặn dò mã lớp như dò PIN, cả lớp chung một IP vẫn vào được. */
  joinClass: { limit: 20, windowSeconds: 60, by: 'ip', countOnly: 'failures' },
  /** Xuất bản, xuất bản bản sửa, bật hay tắt công khai: mỗi lần bật công khai gọi AI kiểm duyệt (RB-99). */
  publishQuiz: { limit: 30, windowSeconds: 3600, by: 'account' },
  /**
   * Ghi lượt chơi quiz công khai (route mở): chặn thổi số lượt chơi. Đếm theo tài khoản khi có token để cả lớp chung
   * một IP vẫn ghi được lượt chơi (điều kiện chấm sao, RB-102); khách đếm theo IP.
   */
  recordPlay: { limit: 60, windowSeconds: 600, by: 'account' },
  /** Sự kiện vi phạm của một tài khoản (RB-108); đủ cho 2 sự kiện mỗi 10 giây trong 10 phút. */
  recordViolation: { limit: 120, windowSeconds: 600, by: 'account' },
  /** Mã giải sai (RB-111), như joinRoom. */
  joinTournament: {
    limit: 20,
    windowSeconds: 60,
    by: 'ip',
    countOnly: 'failures',
  },
  /**
   * Route của LTI (/lti/login, /lti/launch, /lti/tickets/redeem, /lti/launches/*): chỉ đếm lần bị từ chối, vì cả lớp mở hoạt động
   * từ LMS cùng lúc qua một IP của trường.
   */
  ltiLaunch: { limit: 30, windowSeconds: 60, by: 'ip', countOnly: 'failures' },
  /** Khai báo, sửa LMS của mình (RB-136): mỗi lần lưu máy chủ tra tên miền của ba địa chỉ. */
  saveLms: { limit: 20, windowSeconds: 600, by: 'account' },
  /**
   * Mở phòng live (POST /live-sessions), mọi loại phòng (RB-70, RB-128, RISK-18): chặn tạo phòng hàng loạt giữ PIN.
   * Chỉ tính lần tạo phòng mới; bấm Chơi lại vào phòng CHỜ cũ (200, `resumed`) không tính. 20 lần mỗi 10 phút đủ
   * cho giảng viên mở liền nhiều phiên trong buổi học.
   */
  createLive: {
    limit: 20,
    windowSeconds: 600,
    by: 'account',
    countOnly: 'created',
  },
} as const satisfies Record<string, RateLimitRule>;
export type RateLimitKey = keyof typeof RATE_LIMITS;
