import type { QuestionData } from '../../common/questions';
import type {
  Question,
  Quiz,
  QuizModeration,
  QuizModerationStatus,
  QuizModerationTrigger,
  QuizModerationVerdict,
  QuizStatus,
  QuizVisibility,
} from '../../generated/prisma/client';

/** Quiz kèm câu hỏi đã sắp theo position. */
export type QuizWithQuestions = Quiz & { questions: Question[] };

/** Một dòng thư viện: kèm số câu, số hoạt động đã mở và bản sửa (nếu có). */
export type QuizListItem = Quiz & {
  _count: { questions: number; assignments: number; liveSessions: number };
  revision: { id: string } | null;
  /** Lần kiểm duyệt gần nhất (tối đa một phần tử), để danh sách báo quiz bị từ chối công khai kèm lý do. */
  moderations: Pick<QuizModeration, 'status' | 'decisionReason'>[];
};

/** Một lần kiểm duyệt mới (DR-28). */
export interface NewQuizModeration {
  quizId: string;
  quizVersion: number;
  trigger: QuizModerationTrigger;
  verdict: QuizModerationVerdict;
  categories: string[];
  aiReason: string;
  aiModel: string | null;
  checkedAt: Date;
  status: QuizModerationStatus;
}

/** Chi phí một lần gọi AI kiểm duyệt, ghi vào ai_calls như chấm tự luận (RB-81, RB-119). */
export interface ModerationAiCall {
  model: string;
  units: number;
  costUsd: number;
  ok: boolean;
  errorCode: string | null;
  /** Chủ quiz: tài khoản phát sinh lượt gọi. Quiz không thuộc tổ chức nên orgId để null. */
  accountId: string;
  /** Token vào, token ra, thời gian phản hồi; null khi lỗi trước khi biết. */
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number | null;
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

  /**
   * Số bài giao đang OPEN cộng số phiên live chưa ENDED (WAITING, RUNNING) của quiz `quizId` (RB-45): dùng để cảnh báo
   * khi bật Công khai. Truyền id quiz gốc (hoạt động không gắn với bản sửa).
   */
  countOpenActivities(quizId: string): Promise<number>;

  /**
   * Tạo quiz nháp riêng tư; truyền revisionOfId khi tạo bản sửa. Không có revisionOfId thì ảnh trong `content` là của quiz
   * khác (nhân bản): trong cùng giao dịch tạo bản ghi ảnh mới dùng chung tệp và đổi imageId theo; ảnh không còn dòng thì
   * bỏ khỏi câu.
   */
  createDraft(
    ownerId: string,
    content: QuizContent,
    revisionOfId?: string,
  ): Promise<QuizWithQuestions>;

  /**
   * Ghi đè nội dung nháp nếu version trên database bằng `expectedVersion`, rồi tăng version.
   * Trả null khi version đã đổi (người khác hoặc tab khác vừa lưu). Trong cùng giao dịch: làm mới last_used_at của mọi
   * ảnh thuộc quiz gốc, rồi kiểm ảnh trong `content` thuộc quiz gốc; sai thì QUESTION_IMAGE_NOT_FOUND, không đổi gì.
   */
  saveDraft(
    id: string,
    expectedVersion: number,
    content: QuizContent,
  ): Promise<QuizWithQuestions | null>;

  /** PUBLIC, PENDING_REVIEW chỉ đặt được cho quiz gốc đã xuất bản; không thì QUIZ_NOT_PUBLISHED. */
  setVisibility(id: string, visibility: QuizVisibility): Promise<void>;

  /** Lần kiểm duyệt gần nhất của quiz, null khi chưa có (RB-99). */
  latestModeration(quizId: string): Promise<QuizModeration | null>;

  /** Ghi một lần kiểm duyệt; trước đó chuyển các lần PENDING cũ của quiz sang WITHDRAWN. */
  recordModeration(data: NewQuizModeration): Promise<QuizModeration>;

  /**
   * Ghi kết quả AI kiểm duyệt (RB-99) trong một giao dịch: đặt `visibility` rồi ghi lần kiểm như recordModeration,
   * chỉ khi quiz còn đúng trạng thái `expected` đã đọc trước khi gọi AI (cùng version, visibility, updatedAt), vẫn là
   * quiz gốc đã xuất bản và chưa bị quản trị nền tảng ẩn. Quiz đổi trong lúc AI chạy (chủ quiz sửa nội dung, tắt Công
   * khai, quản trị ẩn) thì không ghi gì và trả false.
   */
  applyModerationResult(input: {
    quizId: string;
    expected: Pick<Quiz, 'version' | 'visibility' | 'updatedAt'>;
    visibility: QuizVisibility;
    moderation: NewQuizModeration;
  }): Promise<boolean>;

  /** Chủ quiz tắt Công khai khi đang chờ duyệt: các lần PENDING chuyển WITHDRAWN. */
  withdrawPendingModerations(quizId: string): Promise<void>;

  /** Ghi nhật ký chi phí AI (ai_calls, feature QUIZ_MODERATION, exam_id null, question_index -1). */
  logModerationCall(call: ModerationAiCall): Promise<void>;

  /**
   * Chuyển quiz gốc DRAFT sang PUBLISHED, tăng version. Quiz đã xuất bản, là bản sửa hay vừa đổi trạng thái thì
   * VERSION_CONFLICT, không có thì QUIZ_NOT_FOUND.
   */
  publish(id: string, visibility: QuizVisibility, at: Date): Promise<void>;

  /** Trong một giao dịch: chép nội dung (kèm ảnh) bản sửa vào quiz gốc rồi xoá bản sửa (RB-04), làm mới last_used_at. */
  applyRevision(revisionId: string, targetId: string, at: Date): Promise<void>;

  /** Ảnh câu hỏi của quiz không bị xoá theo: liên kết về null, last_used_at làm mới, tệp chờ việc dọn ảnh. */
  delete(id: string): Promise<void>;

  /**
   * Đặt hoặc xoá (null) đường dẫn ảnh bìa trong bucket `quiz-covers` (RB-101); trả quiz sau khi đổi. Không tăng
   * version: ảnh bìa không phải nội dung soạn, không làm hỏng bản nháp đang mở ở tab khác.
   */
  setCoverImagePath(
    id: string,
    path: string | null,
  ): Promise<QuizWithQuestions>;

  /**
   * Trung bình sao (chưa làm tròn) và số lượt đánh giá của từng quiz trong `quizIds` (RB-102), một câu GROUP BY.
   * Quiz chưa có đánh giá thì không có trong Map (coi như { average: null, count: 0 }).
   */
  ratingStats(
    quizIds: string[],
  ): Promise<Map<string, { average: number; count: number }>>;
}
