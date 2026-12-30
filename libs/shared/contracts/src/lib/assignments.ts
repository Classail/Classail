// Nhóm bài tự làm (SCRUM-93).
import type { Id, IsoDate } from './http';
import type {
  AnswerGrade,
  AnswerValue,
  AnyQuestionForPlayer,
  CorrectAnswer,
  QuestionImage,
  QuestionType,
} from './question-types';
import type {
  AssignmentStatus,
  AttemptStatus,
  CompletionStatus,
} from './statuses';

// ---------- Giới hạn thời gian và chống gian lận (BRD v1.0 RB-107 đến RB-109, khung SCRUM-273) ----------

/** Giới hạn thời gian mỗi lượt, phút (RB-109). */
export const ASSIGNMENT_TIME_LIMIT_MIN_MINUTES = 1;
export const ASSIGNMENT_TIME_LIMIT_MAX_MINUTES = 300;
/** Nhắc người học khi còn các mốc này (giây) trước hạn (RB-109). */
export const ATTEMPT_DEADLINE_REMINDERS_SECONDS = [300, 60] as const;

/** Số lần vi phạm tối đa giảng viên đặt được (RB-107 mục f). */
export const ANTI_CHEAT_MAX_VIOLATIONS_MIN = 1;
export const ANTI_CHEAT_MAX_VIOLATIONS_MAX = 20;
/** Sự kiện cùng loại cách nhau dưới khoảng này (ms) tính một lần (RB-108). */
export const VIOLATION_DEDUP_WINDOW_MS = 2000;

/**
 * Cài đặt chống gian lận của một bài giao (RB-107), chốt lúc giao. null ở bài giao: không bật biện pháp nào.
 * Mọi cờ mặc định false.
 */
export interface AntiCheatSettings {
  /** (a) Ghi nhận rời trang: chuyển tab, thu nhỏ, cửa sổ mất focus. */
  detectLeavePage: boolean;
  /** (b) Yêu cầu toàn màn hình trên máy tính; trình duyệt không hỗ trợ thì chỉ áp dụng (a). */
  requireFullscreen: boolean;
  /** (c) Chặn sao chép, cắt, dán và chuột phải trong đề. */
  blockCopy: boolean;
  /** (d) Làm mờ đề khi rời trang hoặc mất focus. */
  blurOnLeave: boolean;
  /** (e) Hình mờ họ tên và MSSV của người làm trên đề. */
  watermark: boolean;
  /** (f) ANTI_CHEAT_MAX_VIOLATIONS_MIN đến _MAX; vượt thì máy chủ chốt lượt. null: chỉ ghi nhận. */
  maxViolations: number | null;
}

/** Loại vi phạm (RB-108); khớp enum AttemptViolationType ở schema. */
export const ATTEMPT_VIOLATION_TYPES = [
  'LEAVE_PAGE',
  'FULLSCREEN_EXIT',
  'SCREENSHOT_KEY',
  'COPY',
  'PASTE',
  'CONTEXT_MENU',
] as const;
export type AttemptViolationType = (typeof ATTEMPT_VIOLATION_TYPES)[number];
/** Loại tính vào giới hạn maxViolations; các loại còn lại chỉ ghi nhận (RB-108). */
export const COUNTED_VIOLATION_TYPES: readonly AttemptViolationType[] = [
  'LEAVE_PAGE',
  'FULLSCREEN_EXIT',
  'SCREENSHOT_KEY',
];

/**
 * Lý do lượt bị chốt (AUTO_CLOSED, RB-15); khớp enum AttemptCloseReason ở schema. DUE_DATE: bài tự đóng khi tới hạn nộp
 * (RB-154), schema chưa có giá trị này.
 */
export type AttemptCloseReason =
  'ASSIGNMENT_CLOSED' | 'TIME_UP' | 'VIOLATIONS' | 'DUE_DATE';

// ---------- Hạn nộp (BRD v1.0 RB-153, RB-154; khung API ở docs/backend/due-date-and-question-images.md) ----------

/** Hạn nộp phải sau giờ máy chủ ít nhất bấy nhiêu phút, lúc giao, sửa hay mở lại bài. */
export const ASSIGNMENT_DUE_MIN_LEAD_MINUTES = 5;

/**
 * Hạn nộp của một bài. Các trường tuỳ chọn cho tới khi API được merge: thiếu `dueAt` nghĩa là máy chủ chưa có hạn nộp,
 * null là bài không đặt hạn.
 */
export interface AssignmentDue {
  dueAt?: IsoDate | null;
  /** true: bài đóng vì tới hạn, không phải vì người giao bấm Đóng bài. */
  closedByDue?: boolean;
}

/** POST /attempts/{attemptId}/violations (RB-108) */
export interface RecordViolationRequest {
  /** Mã do trình duyệt sinh (UUID) cho mỗi sự kiện; gửi lặp cùng mã không đếm thêm. */
  eventId: string;
  type: AttemptViolationType;
  /** Giờ thiết bị lúc xảy ra, chỉ để tham khảo khi gửi lại sau mất mạng. */
  clientAt?: IsoDate;
}

export interface RecordViolationResponse {
  /** false: loại chỉ ghi nhận, trùng loại trong VIOLATION_DEDUP_WINDOW_MS hoặc gửi lặp. */
  counted: boolean;
  /** Số vi phạm tính giới hạn sau sự kiện này, do máy chủ đếm. */
  violationCount: number;
  maxViolations: number | null;
  /** maxViolations − violationCount (không âm); null khi chỉ ghi nhận. */
  remaining: number | null;
  /** AUTO_CLOSED khi vừa vượt giới hạn. */
  status: AttemptStatus;
  closeReason: AttemptCloseReason | null;
}

/** Số vi phạm theo loại của một người (trang theo dõi, báo cáo, tệp Excel; RB-108). */
export type ViolationCounts = Partial<Record<AttemptViolationType, number>>;

/** Số dòng vi phạm của một lượt theo loại và cờ `counted` (một dòng kết quả groupBy ở máy chủ). */
export interface ViolationGroupCount {
  attemptId: string;
  type: AttemptViolationType;
  counted: boolean;
  count: number;
}

const COUNTED_VIOLATION_SET = new Set<AttemptViolationType>(
  COUNTED_VIOLATION_TYPES,
);

/**
 * Gom số vi phạm theo từng lượt và từng loại (RB-108, AC-47). Trang theo dõi bài giao và CSV báo cáo cùng dùng hàm
 * này để hai nơi luôn ra cùng số:
 * - Loại tính vào giới hạn (COUNTED_VIOLATION_TYPES): chỉ đếm dòng `counted = true`, để sự kiện trùng trong
 *   VIOLATION_DEDUP_WINDOW_MS (`counted = false`) không đội số và tổng khớp `Attempt.violationCount`.
 * - Loại chỉ ghi nhận (COPY, PASTE, CONTEXT_MENU): luôn lưu `counted = false`, đếm tất cả dòng.
 */
export function aggregateViolationCounts(
  rows: readonly ViolationGroupCount[],
): Map<string, ViolationCounts> {
  const byAttempt = new Map<string, ViolationCounts>();
  for (const row of rows) {
    if (COUNTED_VIOLATION_SET.has(row.type) && !row.counted) continue;
    const counts = byAttempt.get(row.attemptId) ?? {};
    counts[row.type] = (counts[row.type] ?? 0) + row.count;
    byAttempt.set(row.attemptId, counts);
  }
  return byAttempt;
}

/** POST /assignments */
export interface CreateAssignmentRequest {
  quizId: Id;
  /** null: giao bằng link (ai có tài khoản và link đều làm được). */
  classId: Id | null;
  /** ASSIGNMENT_TIME_LIMIT_MIN_MINUTES đến _MAX; null hoặc bỏ trống: không giới hạn (RB-109). */
  timeLimitMinutes?: number | null;
  /** null hoặc bỏ trống: không bật biện pháp nào (RB-107). */
  antiCheat?: AntiCheatSettings | null;
  /** Hạn nộp; null hoặc bỏ trống: mở đến khi người giao bấm Đóng bài (RB-153). */
  dueAt?: IsoDate | null;
  /** Câu nhắn vào mục giao bài trên bảng tin nhóm, tối đa CLASS_POST_MAX_LENGTH ký tự (đợt 4, RB-147). */
  note?: string;
}

export interface AssignmentQuery {
  classId?: Id;
  status?: AssignmentStatus;
  page?: number;
  pageSize?: number;
}

/**
 * PATCH /assignments/{id} — sửa cài đặt bài đã giao (BRD v1.0 BR-26, RB-105). Gửi ít nhất một trường.
 * Không đổi được câu hỏi (RB-04) hay lớp được giao (RB-22).
 */
export interface UpdateAssignmentRequest {
  /** Tên hoạt động, 1 đến ASSIGNMENT_TITLE_MAX_LENGTH ký tự sau khi trim. */
  title?: string;
  /**
   * Chỉ nhận 'OPEN': mở lại bài đã đóng (ĐÓNG → MỞ). Lượt đã chốt giữ nguyên; kết quả đã công bố ẩn lại cho tới khi
   * đóng lần nữa (RB-16). Đóng bài vẫn dùng POST /assignments/{id}/close.
   */
  status?: 'OPEN';
  /**
   * Hạn nộp mới, null là bỏ hạn (RB-153). Đổi được khi bài đang mở, hoặc gửi cùng `status: 'OPEN'` lúc mở lại. Mở lại mà
   * không gửi thì bài không có hạn: hạn cũ đã qua.
   */
  dueAt?: IsoDate | null;
}

/** Độ dài tối đa của tên bài giao (bằng tên quiz). */
export const ASSIGNMENT_TITLE_MAX_LENGTH = 120;

/** GET /assignments (T-10) */
export interface AssignmentSummary extends AssignmentDue {
  id: Id;
  title: string;
  classId: Id | null;
  className: string | null;
  status: AssignmentStatus;
  recipientCount: number;
  submittedCount: number;
  openedAt: IsoDate;
  closedAt: IsoDate | null;
  /** Luôn trả; null là không giới hạn (RB-109). */
  timeLimitMinutes?: number | null;
  /** Luôn trả; null là không bật (RB-107). */
  antiCheat?: AntiCheatSettings | null;
  /** Người giao bài; null khi chính người gọi giao (nhóm đợt 2, RB-143). */
  assignedByName?: string | null;
  /** false: Admin xem bài của người khác, chỉ được xem báo cáo (RB-143). Thiếu thì là true. */
  canManage?: boolean;
}

export interface RecipientProgress {
  accountId: Id;
  name: string;
  status: CompletionStatus;
  /** false: sinh viên do giảng viên nhập chưa kích hoạt tài khoản (F15, RB-59); hiện "Chưa kích hoạt". */
  activated?: boolean;
  answeredCount: number;
  submittedAt: IsoDate | null;
  /** Có khi status = AUTO_CLOSED (RB-15). */
  closeReason?: AttemptCloseReason | null;
  /** Số vi phạm tính giới hạn và số theo từng loại khi bài bật chống gian lận (RB-108). */
  violationCount?: number;
  violations?: ViolationCounts;
}

/** GET /assignments/{id} (T-08) */
export interface AssignmentDetail extends AssignmentSummary {
  quizId: Id;
  questionCount: number;
  /** Hoàn tất = lượt chốt / danh sách được giao (RB-30). */
  completionRate: number;
  recipients: RecipientProgress[];
}

/** GET /me/assignments (S-01), GET /me/assignments/{id} (S-03) */
export interface MyAssignmentView extends AssignmentDue {
  id: Id;
  title: string;
  classId: Id | null;
  className: string | null;
  status: AssignmentStatus;
  questionCount: number;
  attemptId: Id | null;
  attemptStatus: AttemptStatus | null;
  answeredCount: number;
  /** Có sau khi đóng bài (RB-16). */
  correctCount: number | null;
  openedAt: IsoDate;
  /** Lúc bài đóng; null khi đang mở. Thiếu khi máy chủ chưa có hạn nộp. */
  closedAt?: IsoDate | null;
  /** Hiện trước khi bắt đầu lượt (RB-107, RB-109). */
  timeLimitMinutes?: number | null;
  antiCheat?: AntiCheatSettings | null;
}

/** GET /attempts/{id} (S-04) */
export interface AttemptView {
  id: Id;
  assignmentId: Id;
  title: string;
  status: AttemptStatus;
  assignmentStatus: AssignmentStatus;
  questions: AnyQuestionForPlayer[];
  /** answers[i] là AnswerValue của câu i; số là dữ liệu cũ của câu chọn một. */
  answers: (AnswerValue | number | null)[];
  currentIndex: number;
  version: number;
  startedAt: IsoDate;
  submittedAt: IsoDate | null;
  /**
   * Hạn của lượt theo giờ máy chủ, là mốc tới trước giữa giới hạn thời gian (RB-109) và hạn nộp của bài (RB-154);
   * null: không có mốc nào.
   */
  deadlineAt?: IsoDate | null;
  /** Hạn nộp của bài (RB-153). Bằng `deadlineAt` khi hạn nộp là mốc tới trước. */
  dueAt?: IsoDate | null;
  /** Giờ máy chủ lúc trả để web đếm ngược không phụ thuộc đồng hồ máy (NFR-09). */
  serverTime?: IsoDate;
  /** Có khi status = AUTO_CLOSED (RB-15). */
  closeReason?: AttemptCloseReason | null;
  /** Cài đặt chống gian lận của bài và số vi phạm đã tính (RB-107, RB-108). */
  antiCheat?: AntiCheatSettings | null;
  violationCount?: number;
}

/** PUT /attempts/{id}/answers/{questionIndex} */
export interface SaveAnswerRequest {
  /** SINGLE_CHOICE, TRUE_FALSE, POLL: chỉ số trong [0, số lựa chọn của câu); null: bỏ chọn. */
  choice?: number | null;
  /**
   * Câu trả lời của các dạng MULTIPLE, FILL_IN, ORDERING, MATCHING, OPEN_ENDED. null: xoá câu trả lời đã lưu (bỏ
   * chọn); không gửi: giữ nguyên. Sai cấu trúc theo dạng câu thì 400 VALIDATION_FAILED.
   */
  response?: AnswerValue | null;
  version: number;
}

export interface SaveAnswerResponse {
  version: number;
  savedAt: IsoDate;
}

/** PATCH /attempts/{id} */
export interface UpdateAttemptRequest {
  currentIndex: number;
}

/** GET /attempts/{id}/result (S-06, S-07), chỉ sau khi công bố */
export interface AttemptResult {
  attemptId: Id;
  title: string;
  status: AttemptStatus;
  /** Có khi status = AUTO_CLOSED (RB-15). */
  closeReason?: AttemptCloseReason | null;
  correctCount: number;
  questionCount: number;
  /** POINTS_PER_CORRECT x số câu đúng (RB-17). */
  score: number;
  /** Tỷ lệ đúng, làm tròn 2 chữ số (RB-18). */
  accuracy: number;
  /** Số câu có chấm; POLL và OPEN_ENDED không tính vào accuracy. */
  gradedQuestionCount?: number;
  items: {
    index: number;
    text: string;
    type?: QuestionType;
    options?: [string, string, string, string] | string[];
    choice?: number | null;
    answer?: AnswerValue | null;
    grade?: AnswerGrade;
    correctAnswer?: CorrectAnswer | null;
    correctIndex?: number;
    /** Giải thích của câu trong bản chụp (RB-103); thiếu hoặc null khi không có. */
    explanation?: string | null;
    image?: QuestionImage | null;
    optionImages?: (QuestionImage | null)[] | null;
  }[];
}
