import { Injectable, NotImplementedException } from '@nestjs/common';
import type { QuizVisibility } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  QuizContent,
  QuizListFilter,
  QuizListItem,
  QuizWithQuestions,
  QuizzesRepository,
} from './quizzes.repository';

const withQuestions = {
  questions: { orderBy: { position: 'asc' } },
} as const;

@Injectable()
export class QuizzesPrismaRepository implements QuizzesRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Mẫu đã làm: truy vấn có lọc, phân trang, đếm tổng trong một giao dịch.
  async listByOwner(
    filter: QuizListFilter,
  ): Promise<{ items: QuizListItem[]; total: number }> {
    const where = {
      ownerId: filter.ownerId,
      revisionOfId: null,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? { title: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await this.prisma.db.$transaction([
      this.prisma.db.quiz.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: {
          _count: {
            select: { questions: true, assignments: true, liveSessions: true },
          },
          revision: { select: { id: true } },
        },
      }),
      this.prisma.db.quiz.count({ where }),
    ]);
    return { items, total };
  }

  // Mẫu đã làm.
  findById(id: string): Promise<QuizWithQuestions | null> {
    return this.prisma.db.quiz.findUnique({
      where: { id },
      include: withQuestions,
    });
  }

  findRevisionOf(quizId: string): Promise<QuizWithQuestions | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): tìm quiz có revisionOfId = ${quizId}, kèm câu hỏi`,
    );
  }

  countActivities(quizId: string): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): đếm assignments và liveSessions của quiz ${quizId}`,
    );
  }

  createDraft(
    ownerId: string,
    content: QuizContent,
    revisionOfId?: string,
  ): Promise<QuizWithQuestions> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): tạo quiz nháp của ${ownerId} (${content.questions.length} câu, revisionOf ${revisionOfId ?? 'không'}) bằng nested create questions`,
    );
  }

  saveDraft(
    id: string,
    expectedVersion: number,
    content: QuizContent,
  ): Promise<QuizWithQuestions | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): trong một giao dịch, updateMany quiz ${id} where version = ${expectedVersion} (count 0 thì trả null), xoá rồi tạo lại ${content.questions.length} câu, tăng version`,
    );
  }

  setVisibility(id: string, visibility: QuizVisibility): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): cập nhật visibility = ${visibility} cho quiz ${id}`,
    );
  }

  publish(id: string, visibility: QuizVisibility, at: Date): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): đặt status PUBLISHED, visibility ${visibility}, publishedAt ${at.toISOString()} cho quiz ${id}`,
    );
  }

  applyRevision(revisionId: string, targetId: string, at: Date): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-91): trong một giao dịch, chép tên, mô tả, câu hỏi của ${revisionId} sang ${targetId} (publishedAt ${at.toISOString()}, tăng version) rồi xoá ${revisionId}`,
    );
  }

  delete(id: string): Promise<void> {
    throw new NotImplementedException(`TODO(SCRUM-91): xoá quiz ${id}`);
  }
}
