import { Injectable, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  PublicQuizListFilter,
  PublicQuizListItem,
  PublicQuizWithQuestions,
  PublicQuizzesRepository,
} from './public-quizzes.repository';

@Injectable()
export class PublicQuizzesPrismaRepository implements PublicQuizzesRepository {
  // `protected` thay cho `private` (khác quizzes): khi mọi hàm còn TODO, tsc (noUnusedLocals) báo lỗi thuộc tính private chưa đọc.
  constructor(protected readonly prisma: PrismaService) {}

  listPublic(
    filter: PublicQuizListFilter,
  ): Promise<{ items: PublicQuizListItem[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): trong một $transaction, findMany + count quiz where status PUBLISHED, visibility PUBLIC và (nếu có q "${filter.q ?? ''}") OR title / owner.name contains q mode insensitive; orderBy ${JSON.stringify(filter.orderBy)}, skip ${filter.skip}, take ${filter.take}; include owner select { name } (không lấy email, RB-45) và _count select { questions }`,
    );
  }

  findById(id: string): Promise<PublicQuizWithQuestions | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): findUnique quiz ${id}, include owner select { name } và questions orderBy position asc (dùng this.prisma.db)`,
    );
  }

  incrementPlays(id: string): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): tăng plays của quiz ${id} thêm 1 bằng một câu lệnh. Lưu ý quiz.update({ plays: { increment: 1 } }) làm đổi updatedAt (@updatedAt) khiến quiz thành "mới sửa" ở T-01; dùng $executeRaw UPDATE quizzes SET plays = plays + 1 WHERE id = ${id}`,
    );
  }
}
