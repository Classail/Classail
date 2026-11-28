// Nhóm quiz (SCRUM-91) và quiz công khai (BR-GST-06, RB-45).
import type { Id, IsoDate, QuestionForPlayer } from './http';
import type { AnyQuestionInput } from './question-types';
import type {
  QuizStatus,
  QuizVisibility,
  QuizVisibilityChoice,
} from './statuses';

export interface QuestionInput {
  text: string;
  /** Đúng 4 lựa chọn (RB-01). */
  options: [string, string, string, string];
  /** 0 đến 3; null khi còn là nháp (RB-02). */
  correctIndex: number | null;
}

export interface QuizQuery {
  status?: QuizStatus;
  q?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
}

/** Một dòng ở thư viện (T-01). */
export interface QuizSummary {
  id: Id;
  title: string;
  status: QuizStatus;
  visibility: QuizVisibility;
  questionCount: number;
  /** Số hoạt động (live và bài giao) đã mở từ quiz này. */
  runs: number;
  hasRevision: boolean;
  updatedAt: IsoDate;
}

/** Nội dung đầy đủ cho chủ sở hữu, có đáp án (T-02). */
export interface QuizDetail {
  id: Id;
  title: string;
  description: string;
  status: QuizStatus;
  visibility: QuizVisibility;
  plays: number;
  version: number;
  /** Có giá trị khi đây là bản sửa của một quiz đã xuất bản. */
  revisionOfId: Id | null;
  questions: (AnyQuestionInput & { id: Id })[];
  publishedAt: IsoDate | null;
  updatedAt: IsoDate;
  /** Lần kiểm duyệt gần nhất (RB-99); null khi quiz chưa bật Công khai lần nào. */
  moderation: QuizModerationOwnerView | null;
}

// ---------- Kiểm duyệt quiz công khai (BR-21, RB-98, RB-99, DR-28) ----------

/** Nhóm nội dung AI nghi ngờ (RB-99). */
export const QUIZ_MODERATION_CATEGORIES = [
  'VIOLENCE',
  'HATE',
  'SEXUAL',
  'SELF_HARM',
  'DRUGS',
  'SCAM_SPAM',
  'PERSONAL_INFO',
  'OTHER',
] as const;
export type QuizModerationCategory =
  (typeof QUIZ_MODERATION_CATEGORIES)[number];

export type QuizModerationTrigger = 'MAKE_PUBLIC' | 'REVISION';
export type QuizModerationVerdict = 'SAFE' | 'SUSPICIOUS' | 'ERROR';
export type QuizModerationStatus =
  'AUTO_APPROVED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

/** Phần chủ quiz thấy: trạng thái và lý do từ chối; không có lý do của AI. */
export interface QuizModerationOwnerView {
  status: QuizModerationStatus;
  trigger: QuizModerationTrigger;
  checkedAt: IsoDate;
  /** Lý do quản trị nền tảng ghi khi từ chối; null ở trạng thái khác. */
  rejectedReason: string | null;
  decidedAt: IsoDate | null;
}

/** PUT /quizzes/{id} */
export interface SaveQuizRequest {
  title: string;
  description: string;
  questions: AnyQuestionInput[];
  /** Version đang sửa; khác máy chủ thì trả 409 VERSION_CONFLICT. */
  version: number;
}

/** PATCH /quizzes/{id} */
export interface UpdateQuizVisibilityRequest {
  /** PUBLIC qua kiểm duyệt AI: an toàn thì PUBLIC, nghi ngờ hoặc lỗi thì PENDING_REVIEW (RB-99). */
  visibility: QuizVisibilityChoice;
}

/** POST /quizzes/{id}/publish */
export interface PublishQuizRequest {
  visibility: QuizVisibilityChoice;
}

/** POST /quizzes/{id}/duplicate */
export interface DuplicateQuizRequest {
  /** Bỏ trống thì đặt "<tên gốc> (bản sao)". */
  title?: string;
}

export interface QuizIssue {
  /** null: lỗi chung của quiz (ví dụ thiếu tên). */
  questionIndex: number | null;
  field:
    | 'title'
    | 'text'
    | 'options'
    | 'correctIndex'
    | 'questions'
    | 'type'
    | 'correctIndexes'
    | 'correct'
    | 'acceptedAnswers'
    | 'items'
    | 'pairs'
    | 'maxLength';
  message: string;
}

/** GET /quizzes/{id}/validation */
export interface QuizValidation {
  valid: boolean;
  issues: QuizIssue[];
}

// ---------- Quiz công khai ----------

export interface PublicQuizQuery {
  /** Tìm trong tên quiz, mô tả và tên tác giả; không phân biệt hoa thường và dấu tiếng Việt. */
  q?: string;
  /** Mặc định "-plays". */
  sort?: string;
  page?: number;
  pageSize?: number;
}

/** GET /public-quizzes (C-01, P-01). Chỉ tên hiển thị của tác giả, không có email (RB-45). */
export interface PublicQuizSummary {
  id: Id;
  title: string;
  description: string;
  authorName: string;
  questionCount: number;
  plays: number;
  updatedAt: IsoDate;
}

/** GET /public-quizzes/{id}: câu hỏi không có đáp án. */
export interface PublicQuizDetail extends PublicQuizSummary {
  questions: QuestionForPlayer[];
}

/** POST /public-quizzes/{id}/practice-answers */
export interface PracticeAnswerRequest {
  questionIndex: number;
  choice: number;
}

export interface PracticeAnswerResponse {
  correct: boolean;
  correctIndex: number;
}

// ---------- Báo cáo quiz công khai vi phạm (BR-15, RB-67, RB-68, F38) ----------

export const QUIZ_REPORT_REASONS = [
  'SPAM',
  'INAPPROPRIATE',
  'COPYRIGHT',
  'INCORRECT',
  'OTHER',
] as const;
export type QuizReportReason = (typeof QUIZ_REPORT_REASONS)[number];

/** Nhãn hiện ở hộp báo cáo; thứ tự như QUIZ_REPORT_REASONS. */
export const QUIZ_REPORT_REASON_LABELS: Record<QuizReportReason, string> = {
  SPAM: 'Spam hoặc quảng cáo',
  INAPPROPRIATE: 'Nội dung không phù hợp',
  COPYRIGHT: 'Vi phạm bản quyền',
  INCORRECT: 'Sai kiến thức',
  OTHER: 'Lý do khác',
};

export const QUIZ_REPORT_NOTE_MAX_LENGTH = 500;

/** POST /public-quizzes/{quizId}/reports — cần đăng nhập. */
export interface ReportQuizRequest {
  reason: QuizReportReason;
  /** Tuỳ chọn, tối đa QUIZ_REPORT_NOTE_MAX_LENGTH ký tự sau khi trim. */
  note?: string;
}

export interface QuizReportReceipt {
  reportedAt: IsoDate;
}

// ---------- Nhập câu hỏi từ file (F9, BRD v0.7 BR-TEA-14, RB-61) ----------

export const QUESTION_IMPORT_FORMATS = ['json', 'csv', 'xlsx'] as const;
export type QuestionImportFormat = (typeof QUESTION_IMPORT_FORMATS)[number];

/** Giới hạn mỗi lần nhập (RB-61). */
export const QUESTION_IMPORT_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  maxQuestions: 200,
} as const;

/**
 * Cột của file CSV, Excel (dòng đầu là tiêu đề, đúng tên dưới đây). JSON là mảng AnyQuestionInput.
 * - `type`: SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, FILL_IN, ORDERING, MATCHING, POLL, OPEN_ENDED; bỏ trống là SINGLE_CHOICE.
 * - `text`: nội dung câu.
 * - `option1` … `option6`: lựa chọn; ORDERING là các mục theo thứ tự đúng; MATCHING là "vế trái | vế phải".
 * - `answer`: SINGLE_CHOICE "B" hoặc "2"; MULTIPLE_CHOICE "A,C"; TRUE_FALSE "Đúng" hoặc "Sai";
 *   FILL_IN các đáp án chấp nhận cách nhau bằng "|"; dạng khác bỏ trống.
 * Đặc tả đầy đủ và file mẫu: docs/backend/question-types.md mục 6.
 */
export const QUESTION_IMPORT_COLUMNS = [
  'type',
  'text',
  'option1',
  'option2',
  'option3',
  'option4',
  'option5',
  'option6',
  'answer',
] as const;

export interface QuestionImportIssue {
  /** Dòng trong file, tính cả dòng tiêu đề (dòng dữ liệu đầu tiên là 2); JSON là vị trí trong mảng, từ 1. */
  row: number;
  field?: string;
  message: string;
}

/** POST /quizzes/import/preview (multipart `file`): đọc và kiểm tra, chưa ghi gì. */
export interface QuestionImportPreview {
  format: QuestionImportFormat;
  /** Câu đọc được, theo thứ tự file; rỗng nếu file không đọc được. */
  questions: AnyQuestionInput[];
  /** Có phần tử nào thì nhập bị từ chối toàn bộ (RB-61). */
  issues: QuestionImportIssue[];
}
