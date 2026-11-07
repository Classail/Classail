// Nhóm quiz (SCRUM-91) và quiz công khai (BR-GST-06, RB-45).
import type { Id, IsoDate, QuestionForPlayer } from './http.js';
import type { QuizStatus, QuizVisibility } from './statuses.js';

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
  questions: (QuestionInput & { id: Id })[];
  publishedAt: IsoDate | null;
  updatedAt: IsoDate;
}

/** PUT /quizzes/{id} */
export interface SaveQuizRequest {
  title: string;
  description: string;
  questions: QuestionInput[];
  /** Version đang sửa; khác máy chủ thì trả 409 VERSION_CONFLICT. */
  version: number;
}

/** PATCH /quizzes/{id} */
export interface UpdateQuizVisibilityRequest {
  visibility: QuizVisibility;
}

/** POST /quizzes/{id}/publish */
export interface PublishQuizRequest {
  visibility: QuizVisibility;
}

/** POST /quizzes/{id}/duplicate */
export interface DuplicateQuizRequest {
  /** Bỏ trống thì đặt "<tên gốc> (bản sao)". */
  title?: string;
}

export interface QuizIssue {
  /** null: lỗi chung của quiz (ví dụ thiếu tên). */
  questionIndex: number | null;
  field: 'title' | 'text' | 'options' | 'correctIndex' | 'questions';
  message: string;
}

/** GET /quizzes/{id}/validation */
export interface QuizValidation {
  valid: boolean;
  issues: QuizIssue[];
}

// ---------- Quiz công khai ----------

export interface PublicQuizQuery {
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
