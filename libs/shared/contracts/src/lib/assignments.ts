// Nhóm bài tự làm (SCRUM-93).
import type { Id, IsoDate, QuestionForPlayer } from './http';
import type { AnswerValue } from './question-types';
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
  questions: QuestionForPlayer[];
  /** answers[i] là lựa chọn của câu i; null là chưa chọn. */
  answers: (number | null)[];
  currentIndex: number;
  version: number;
  startedAt: IsoDate;
  submittedAt: IsoDate | null;
}

/** PUT /attempts/{id}/answers/{questionIndex} */
export interface SaveAnswerRequest {
  /** SINGLE_CHOICE, TRUE_FALSE, POLL; null: bỏ chọn. */
  choice: number | null;
  /** Dạng khác (F20 chuyển sang). Đặc tả: docs/backend/question-types.md mục 4. */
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
  items: {
    index: number;
    text: string;
    options: [string, string, string, string];
    choice: number | null;
    correctIndex: number;
  }[];
}
