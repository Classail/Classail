// Quản trị nền tảng (F52, BRD v1.0 BR-15, BR-21, RB-67, RB-68, RB-98, DR-27, Q15). Khác quản trị tổ chức: một cờ
// trên tài khoản do đội vận hành đặt trong database; xem hàng chờ duyệt (AI nghi ngờ) và hàng báo cáo vi phạm.
import type { Id, IsoDate } from './http';
import type { AnyQuestionInput } from './question-types';
import type {
  QuizModerationCategory,
  QuizModerationStatus,
  QuizModerationTrigger,
  QuizModerationVerdict,
  QuizReportReason,
  QuestionMediaOwnerView,
} from './quizzes';
import type { QuizVisibility } from './statuses';

/** Lý do từ chối, ẩn quiz gửi chủ quiz: 1 đến 500 ký tự sau khi trim. */
export const PLATFORM_DECISION_REASON_MAX_LENGTH = 500;

/** GET /platform-admin/moderation-queue — một quiz đang chờ duyệt (cũ nhất trước). */
export interface ModerationQueueItem {
  moderationId: Id;
  quizId: Id;
  quizTitle: string;
  ownerName: string;
  visibility: QuizVisibility;
  trigger: QuizModerationTrigger;
  verdict: QuizModerationVerdict;
  categories: QuizModerationCategory[];
  aiReason: string;
  checkedAt: IsoDate;
  questionCount: number;
}

/** GET /platform-admin/report-queue — một quiz có báo cáo chưa xử lý (nhiều báo cáo trước). */
export interface ReportQueueItem {
  quizId: Id;
  quizTitle: string;
  ownerName: string;
  visibility: QuizVisibility;
  hidden: boolean;
  openReports: number;
  /** Số báo cáo chưa xử lý theo lý do. */
  reasons: Partial<Record<QuizReportReason, number>>;
  lastReportedAt: IsoDate;
}

/**
 * Một dòng lịch sử kiểm duyệt: lần AI kiểm (MAKE_PUBLIC, REVISION) hoặc thao tác ẩn, bỏ ẩn của quản trị nền tảng
 * (ADMIN_HIDE, ADMIN_UNHIDE; verdict null, decisionReason là lý do ẩn).
 */
export interface PlatformModerationView {
  id: Id;
  trigger: QuizModerationTrigger;
  verdict: QuizModerationVerdict | null;
  categories: QuizModerationCategory[];
  aiReason: string;
  aiModel: string | null;
  checkedAt: IsoDate;
  status: QuizModerationStatus;
  decidedByName: string | null;
  decidedAt: IsoDate | null;
  decisionReason: string | null;
}

/** Báo cáo vi phạm; không có danh tính người báo cáo (RB-67). */
export interface PlatformReportView {
  reason: QuizReportReason;
  note: string;
  createdAt: IsoDate;
  resolved: boolean;
}

/** GET /platform-admin/quizzes/{quizId} — nội dung quiz để quản trị nền tảng xem trước khi quyết định. */
export interface PlatformQuizView {
  id: Id;
  title: string;
  description: string;
  ownerName: string;
  visibility: QuizVisibility;
  hiddenAt: IsoDate | null;
  version: number;
  publishedAt: IsoDate | null;
  /** Có ảnh của câu và lựa chọn (RB-155): ảnh không qua AI nên quản trị xem ở đây khi xét báo cáo. */
  questions: (AnyQuestionInput & QuestionMediaOwnerView & { id: Id })[];
  /** Mới nhất trước. */
  moderations: PlatformModerationView[];
  /** Mới nhất trước. */
  reports: PlatformReportView[];
}

/** POST /platform-admin/moderations/{id}/reject, POST /platform-admin/quizzes/{id}/hide */
export interface PlatformDecisionRequest {
  reason: string;
}
