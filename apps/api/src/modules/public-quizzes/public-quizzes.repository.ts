import type { QuizReportReason } from '@aquora/contracts';
import type {
  Account,
  Question,
  Quiz,
  QuizReport,
} from '../../generated/prisma/client';

/** Một dòng danh sách công khai: chỉ tên hiển thị của tác giả (không email, RB-45) và số câu. */
export type PublicQuizListItem = Quiz & {
  owner: Pick<Account, 'name'>;
  _count: { questions: number };
};

/** Quiz kèm tên tác giả và câu hỏi đã sắp theo position. Có correctIndex: chỉ dùng trong service, không trả thẳng ra ngoài. */
export type PublicQuizWithQuestions = Quiz & {
  owner: Pick<Account, 'name'>;
  questions: Question[];
};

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
   * Quiz PUBLISHED, PUBLIC và không bị ẩn. `q` tìm trong tên quiz, mô tả, tên tác giả, không phân biệt hoa thường
   * và dấu tiếng Việt (BR-GST-06). Thứ tự theo `orderBy` rồi theo id để phân trang không trùng, không sót.
   */
  listPublic(
    filter: PublicQuizListFilter,
  ): Promise<{ items: PublicQuizListItem[]; total: number }>;

  /** Quiz theo id kèm tên tác giả và câu hỏi, chưa lọc trạng thái (service kiểm tra qua policy). */
  findById(id: string): Promise<PublicQuizWithQuestions | null>;

  /** Tăng plays thêm 1 bằng một câu lệnh nguyên tử (nhiều người chơi xong cùng lúc không mất lượt). */
  incrementPlays(id: string): Promise<void>;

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
}
