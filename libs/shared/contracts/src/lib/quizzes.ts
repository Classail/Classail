// Nhóm quiz (SCRUM-91), quiz công khai (BR-GST-06, RB-45), ảnh bìa (BR-22, RB-101), đánh giá sao (BR-23, RB-102) và
// giải thích đáp án (BR-24, RB-103: trường `explanation` ở question-types.ts).
import type { Id, IsoDate } from './http';
import type {
  AnswerGrade,
  AnswerValue,
  AnyQuestionForPlayer,
  AnyQuestionInput,
  CorrectAnswer,
  QuestionDraft,
  QuestionImageOwnerView,
} from './question-types';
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
  /** URL ký có hạn của ảnh bìa (RB-101); null khi chưa có ảnh. Hết hạn thì tải lại danh sách. */
  coverImageUrl: string | null;
  coverImageUrlExpiresAt: IsoDate | null;
  /** Trung bình sao làm tròn 1 chữ số (RB-102); null khi ít hơn QUIZ_RATING_MIN_COUNT_TO_SHOW lượt. */
  ratingAverage: number | null;
  /** Số lượt đánh giá hiện có, kể cả khi chưa đủ để hiện trung bình. */
  ratingCount: number;
  /**
   * Lý do quản trị nền tảng ghi khi từ chối công khai (RB-98, RB-99): có khi quiz đang Riêng tư và lần kiểm duyệt
   * gần nhất bị từ chối; null ở mọi trường hợp khác. Chi tiết quiz có đủ trạng thái ở QuizDetail.moderation.
   */
  rejectedReason: string | null;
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
  questions: (AnyQuestionInput & QuestionMediaOwnerView & { id: Id })[];
  publishedAt: IsoDate | null;
  updatedAt: IsoDate;
  /** Lần kiểm duyệt gần nhất (RB-99); null khi quiz chưa bật Công khai lần nào. */
  moderation: QuizModerationOwnerView | null;
  /** URL ký có hạn của ảnh bìa (RB-101); null khi chưa có ảnh. Bản sửa dùng ảnh bìa của quiz gốc. */
  coverImageUrl: string | null;
  coverImageUrlExpiresAt: IsoDate | null;
  /**
   * Số bài tự làm đang MỞ cộng số phiên live chưa KẾT THÚC dùng quiz này (bản sửa tính theo quiz gốc). Chỉ chủ quiz
   * thấy (QuizDetail chỉ trả cho chủ quiz). Lớn hơn 0 thì web cảnh báo khi bật Công khai vì trang tự chơi hiện đáp
   * án; không chặn (RB-45).
   */
  openActivityCount: number;
}

/** Ảnh của câu trong QuizDetail. Khi lưu chỉ gửi lại `imageId` và `alt` (QuestionMediaInput). */
export interface QuestionMediaOwnerView {
  image?: QuestionImageOwnerView | null;
  optionImages?: (QuestionImageOwnerView | null)[] | null;
}

// ---------- Ảnh bìa quiz (BR-22, RB-101) ----------

/** Dung lượng tối đa của tệp gửi lên `PUT /quizzes/{id}/cover`. */
export const QUIZ_COVER_MAX_BYTES = 2 * 1024 * 1024;

/** Loại tệp nhận cho ảnh bìa; máy chủ đọc lại bằng thư viện ảnh nên đổi đuôi tệp không qua được. */
export const QUIZ_COVER_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type QuizCoverMimeType = (typeof QUIZ_COVER_MIME_TYPES)[number];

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

/** ADMIN_HIDE, ADMIN_UNHIDE: dòng lịch sử ghi thao tác ẩn, bỏ ẩn của quản trị nền tảng (RB-68), không gọi AI. */
export type QuizModerationTrigger =
  'MAKE_PUBLIC' | 'REVISION' | 'ADMIN_HIDE' | 'ADMIN_UNHIDE';
export type QuizModerationVerdict = 'SAFE' | 'SUSPICIOUS' | 'ERROR';
/** HIDDEN, UNHIDDEN đi cùng trigger ADMIN_HIDE, ADMIN_UNHIDE. */
export type QuizModerationStatus =
  | 'AUTO_APPROVED'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'HIDDEN'
  | 'UNHIDDEN';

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
  questions: QuestionDraft[];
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
    | 'maxLength'
    | 'image'
    | 'optionImages';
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
  /** Địa chỉ trang tự chơi theo tên quiz (RB-152); null thì dùng `id`. */
  slug: string | null;
  title: string;
  description: string;
  authorName: string;
  questionCount: number;
  plays: number;
  updatedAt: IsoDate;
  /** URL ký có hạn của ảnh bìa (RB-101); null khi chưa có ảnh. */
  coverImageUrl: string | null;
  coverImageUrlExpiresAt: IsoDate | null;
  /** Trung bình sao làm tròn 1 chữ số; null khi ít hơn QUIZ_RATING_MIN_COUNT_TO_SHOW lượt (web hiện "Chưa đủ đánh giá"). */
  ratingAverage: number | null;
  ratingCount: number;
}

/**
 * GET /public-quizzes/{id hoặc slug}: câu hỏi không có đáp án (RB-16), mọi dạng câu. Câu Sắp xếp, Ghép cặp đã trộn; thứ tự trộn
 * cố định cho mỗi câu nên practice-answers chấm theo đúng thứ tự trên màn hình. Câu Một đáp án giữ dạng cũ (không có
 * `type`).
 */
export interface PublicQuizDetail extends PublicQuizSummary {
  questions: AnyQuestionForPlayer[];
  /** Số sao tài khoản đang đăng nhập đã chấm (RB-102); null với khách hoặc khi chưa chấm. */
  myRating: number | null;
}

/** POST /public-quizzes/{id}/practice-answers. Gửi `choice` hoặc `response`; có `response` thì bỏ qua `choice`. */
export interface PracticeAnswerRequest {
  questionIndex: number;
  /** SINGLE_CHOICE, TRUE_FALSE (0 Đúng, 1 Sai), POLL. */
  choice?: number;
  /** Mọi dạng, theo AnswerValue (vị trí trên màn hình như GET /public-quizzes/{id} trả). */
  response?: AnswerValue;
}

export interface PracticeAnswerResponse {
  /** grade === 'CORRECT'. Dạng không chấm (POLL, OPEN_ENDED) luôn false. */
  correct: boolean;
  grade: AnswerGrade;
  /** Đáp án đúng của câu chọn một và Đúng/Sai (0 Đúng, 1 Sai); dạng khác null, đọc correctAnswer. */
  correctIndex: number | null;
  /** Đáp án đúng theo vị trí trên màn hình (correctAnswerOf); null với dạng không chấm. */
  correctAnswer: CorrectAnswer | null;
  /** Giải thích của câu, hiện cùng đáp án đúng (RB-103); null khi câu không có giải thích. */
  explanation: string | null;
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

// ---------- Đánh giá sao quiz công khai (BR-23, RB-102) ----------

/** Thang sao: số nguyên từ min đến max. */
export const QUIZ_RATING_STARS = { min: 1, max: 5 } as const;

/** Dưới ngưỡng này API trả ratingAverage null, web hiện "Chưa đủ đánh giá" (RB-102). */
export const QUIZ_RATING_MIN_COUNT_TO_SHOW = 3;

/** PUT /public-quizzes/{quizId}/rating — cần đăng nhập. Gửi lại thì thay số sao cũ. */
export interface RateQuizRequest {
  /** Số nguyên QUIZ_RATING_STARS.min..max. */
  stars: number;
}

/** Response của PUT và DELETE /public-quizzes/{quizId}/rating: đánh giá của mình và số liệu mới của quiz. */
export interface QuizRatingState {
  /** null sau khi gỡ đánh giá. */
  myRating: number | null;
  ratingAverage: number | null;
  ratingCount: number;
}

/**
 * Trung bình hiển thị theo RB-102: làm tròn 1 chữ số thập phân; null khi `count` dưới QUIZ_RATING_MIN_COUNT_TO_SHOW
 * hoặc chưa có trung bình. Dùng chung API và web để hai bên không làm tròn khác nhau.
 */
export function displayRatingAverage(
  average: number | null,
  count: number,
): number | null {
  if (average === null || count < QUIZ_RATING_MIN_COUNT_TO_SHOW) return null;
  return Math.round(average * 10) / 10;
}

// ---------- Nhập câu hỏi từ file (F9, BRD v0.7 BR-TEA-14, RB-61) ----------

export const QUESTION_IMPORT_FORMATS = ['json', 'csv', 'xlsx'] as const;
export type QuestionImportFormat = (typeof QUESTION_IMPORT_FORMATS)[number];

/** Số câu tối đa của một quiz (RB-01). */
export const QUIZ_MAX_QUESTIONS = 100;

/**
 * Giới hạn mỗi lần nhập (RB-61). Mỗi lần nhập chỉ ghi vào một quiz nên số câu mỗi file bằng giới hạn một quiz:
 * file nhiều câu hơn bị báo lỗi ngay ở bước xem trước, không đợi tới lúc nhập.
 */
export const QUESTION_IMPORT_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  maxQuestions: QUIZ_MAX_QUESTIONS,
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
