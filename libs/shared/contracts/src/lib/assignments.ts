// Nhóm bài tự làm (SCRUM-93).
import type { Id, IsoDate } from './http';
import type {
  AnswerGrade,
  AnswerValue,
  AnyQuestionForPlayer,
  CorrectAnswer,
  QuestionType,
} from './question-types';
import type {
  AssignmentStatus,
  AttemptStatus,
  CompletionStatus,
} from './statuses';

/** POST /assignments */
export interface CreateAssignmentRequest {
  quizId: Id;
  /** null: giao bằng link (ai có tài khoản và link đều làm được). */
  classId: Id | null;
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
}

/** Độ dài tối đa của tên bài giao (bằng tên quiz). */
export const ASSIGNMENT_TITLE_MAX_LENGTH = 120;

/** GET /assignments (T-10) */
export interface AssignmentSummary {
  id: Id;
  title: string;
  classId: Id | null;
  className: string | null;
  status: AssignmentStatus;
  recipientCount: number;
  submittedCount: number;
  openedAt: IsoDate;
  closedAt: IsoDate | null;
}

export interface RecipientProgress {
  accountId: Id;
  name: string;
  status: CompletionStatus;
  /** false: sinh viên do giảng viên nhập chưa kích hoạt tài khoản (F15, RB-59); hiện "Chưa kích hoạt". */
  activated?: boolean;
  answeredCount: number;
  submittedAt: IsoDate | null;
}

/** GET /assignments/{id} (T-08) */
export interface AssignmentDetail extends AssignmentSummary {
  quizId: Id;
  questionCount: number;
  /** Hoàn tất = lượt chốt / danh sách được giao (RB-30). */
  completionRate: number;
  recipients: RecipientProgress[];
}

/** GET /me/assignments (S-01) */
export interface MyAssignmentView {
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
  }[];
}
