import type { Account, Question, Quiz } from '../../generated/prisma/client';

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
  /** Quiz PUBLISHED và PUBLIC; `q` tìm theo tên quiz hoặc tên tác giả, không phân biệt hoa thường (BR-GST-06). */
  listPublic(
    filter: PublicQuizListFilter,
  ): Promise<{ items: PublicQuizListItem[]; total: number }>;

  /** Quiz theo id kèm tên tác giả và câu hỏi, chưa lọc trạng thái (service kiểm tra qua policy). */
  findById(id: string): Promise<PublicQuizWithQuestions | null>;

  /** Tăng plays thêm 1 bằng một câu lệnh nguyên tử (nhiều người chơi xong cùng lúc không mất lượt). */
  incrementPlays(id: string): Promise<void>;
}
