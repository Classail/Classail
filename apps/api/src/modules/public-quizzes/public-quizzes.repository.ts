import type { QuizReportReason } from '@classail/contracts';
import type {
  Account,
  Question,
  Quiz,
  QuizRating,
  QuizReport,
} from '../../generated/prisma/client';

/** Một dòng danh sách công khai: chỉ tên hiển thị của tác giả (không email, RB-45) và số câu. */
export type PublicQuizListItem = Quiz & {
  owner: Pick<Account, 'name'>;
  _count: { questions: number };
};

/**
 * Quiz kèm tên tác giả, thời điểm tác giả bị khoá (RB-118, chỉ để policy chặn, không trả ra ngoài) và câu hỏi đã sắp
 * theo position. Có correctIndex: chỉ dùng trong service, không trả thẳng ra ngoài.
 */
export type PublicQuizWithQuestions = Quiz & {
  owner: Pick<Account, 'name' | 'suspendedAt'>;
  questions: Question[];
};

/** Trung bình sao chưa làm tròn và số lượt đánh giá của một quiz (RB-102). */
export interface QuizRatingStats {
  average: number;
  count: number;
}

export interface PublicQuizListFilter {
  q?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'plays' | 'updatedAt' | 'title', 'asc' | 'desc'>>;
}

/** Token để Nest tiêm cài đặt (PublicQuizzesPrismaRepository) vào service. */
export const PUBLIC_QUIZZES_REPOSITORY = Symbol('PUBLIC_QUIZZES_REPOSITORY');

/**
 * Truy cập dữ liệu quiz công khai. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (quiz có chơi được không) — việc đó ở service và policy.
 */
export interface PublicQuizzesRepository {
  /**
   * Quiz PUBLISHED, PUBLIC, không bị ẩn và tác giả không bị khoá (RB-118). `q` tìm trong tên quiz, mô tả, tên tác giả, không phân biệt hoa thường
   * và dấu tiếng Việt (BR-GST-06). Thứ tự theo `orderBy` rồi theo id để phân trang không trùng, không sót.
   */
  listPublic(
    filter: PublicQuizListFilter,
  ): Promise<{ items: PublicQuizListItem[]; total: number }>;

  /** Quiz theo id kèm tên tác giả và câu hỏi, chưa lọc trạng thái (service kiểm tra qua policy). */
  findById(id: string): Promise<PublicQuizWithQuestions | null>;

  /** Như findById, tìm theo địa chỉ trang tự chơi (RB-152). */
  findBySlug(slug: string): Promise<PublicQuizWithQuestions | null>;

  /**
   * Tăng plays thêm 1 bằng một câu lệnh nguyên tử (nhiều người chơi xong cùng lúc không mất lượt); quiz không còn
   * công khai, bị ẩn hay tác giả bị khoá thì QUIZ_NOT_PUBLIC.
   */
  incrementPlays(id: string): Promise<void>;

  /**
   * Ghi tài khoản đã tự chơi xong quiz (bảng quiz_plays, RB-102, DR-30): upsert theo unique quiz_id + account_id, lần
   * đầu tạo dòng với completedAt = `at`, các lần sau chỉ cập nhật completedAt. Gửi đồng thời không tạo hai dòng.
   */
  recordAccountPlay(data: {
    quizId: string;
    accountId: string;
    at: Date;
  }): Promise<void>;

  /**
   * Ghi một báo cáo vi phạm (RB-67, DR-18). Trả null khi tài khoản đã báo cáo quiz này (vi phạm unique
   * quiz_id + reporter_id, mã Prisma P2002), để service trả QUIZ_ALREADY_REPORTED.
   */
  createReport(data: {
    quizId: string;
    reporterId: string;
    reason: QuizReportReason;
    note: string;
    createdAt: Date;
  }): Promise<QuizReport | null>;

  /**
   * Trung bình sao (chưa làm tròn) và số lượt đánh giá của từng quiz trong `quizIds`, một câu GROUP BY (RB-102).
   * Quiz chưa có đánh giá thì không có trong Map.
   */
  ratingStats(quizIds: string[]): Promise<Map<string, QuizRatingStats>>;

  /** Đánh giá của một tài khoản cho một quiz, null khi chưa chấm. */
  findRating(quizId: string, accountId: string): Promise<QuizRating | null>;

  /**
   * Tạo hoặc thay số sao (upsert theo unique quiz_id + account_id, nên gửi đồng thời không tạo hai dòng); `at` là
   * createdAt khi tạo, updatedAt khi thay.
   */
  upsertRating(data: {
    quizId: string;
    accountId: string;
    stars: number;
    at: Date;
  }): Promise<QuizRating>;

  /** Xoá đánh giá của tài khoản cho quiz; trả false khi không có dòng nào để xoá. */
  deleteRating(quizId: string, accountId: string): Promise<boolean>;

  /**
   * Tài khoản đã tự chơi xong quiz này chưa (điều kiện đánh giá, RB-102): có dòng quiz_plays của quiz và tài khoản
   * (ghi bởi recordAccountPlay khi POST /public-quizzes/{id}/plays có đăng nhập).
   */
  hasCompletedPlay(quizId: string, accountId: string): Promise<boolean>;
}
