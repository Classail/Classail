import type {
  Question,
  Quiz,
  QuizStatus,
  QuizVisibility,
} from '../../generated/prisma/client';

/** Quiz kèm câu hỏi đã sắp theo position. */
export type QuizWithQuestions = Quiz & { questions: Question[] };

/** Một dòng thư viện: kèm số câu, số hoạt động đã mở và bản sửa (nếu có). */
export type QuizListItem = Quiz & {
  _count: { questions: number; assignments: number; liveSessions: number };
  revision: { id: string } | null;
};

export interface QuestionData {
  text: string;
  options: string[];
  correctIndex: number | null;
}

export interface QuizContent {
  title: string;
  description: string;
  questions: QuestionData[];
}

export interface QuizListFilter {
  ownerId: string;
  status?: QuizStatus;
  q?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'updatedAt' | 'title' | 'createdAt', 'asc' | 'desc'>>;
}

/** Token để Nest tiêm cài đặt (QuizzesPrismaRepository) vào service. */
export const QUIZZES_REPOSITORY = Symbol('QUIZZES_REPOSITORY');

/**
 * Truy cập dữ liệu quiz. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (quyền, trạng thái) — việc đó ở service và policy.
 */
export interface QuizzesRepository {
  /** Thư viện của một người, không gồm bản sửa (revisionOfId khác null). */
  listByOwner(
    filter: QuizListFilter,
  ): Promise<{ items: QuizListItem[]; total: number }>;

  findById(id: string): Promise<QuizWithQuestions | null>;

  /** Bản sửa của quiz `quizId`, nếu có. */
  findRevisionOf(quizId: string): Promise<QuizWithQuestions | null>;

  /** Số live và bài giao đã mở từ quiz. */
  countActivities(quizId: string): Promise<number>;

  /** Tạo quiz nháp riêng tư; truyền revisionOfId khi tạo bản sửa. */
  createDraft(
    ownerId: string,
    content: QuizContent,
    revisionOfId?: string,
  ): Promise<QuizWithQuestions>;

  /**
   * Ghi đè nội dung nháp nếu version trên database bằng `expectedVersion`, rồi tăng version.
   * Trả null khi version đã đổi (người khác hoặc tab khác vừa lưu).
   */
  saveDraft(
    id: string,
    expectedVersion: number,
    content: QuizContent,
  ): Promise<QuizWithQuestions | null>;

  setVisibility(id: string, visibility: QuizVisibility): Promise<void>;

  publish(id: string, visibility: QuizVisibility, at: Date): Promise<void>;

  /** Trong một giao dịch: chép nội dung bản sửa vào quiz gốc rồi xoá bản sửa (RB-04). */
  applyRevision(revisionId: string, targetId: string, at: Date): Promise<void>;

  delete(id: string): Promise<void>;
}
