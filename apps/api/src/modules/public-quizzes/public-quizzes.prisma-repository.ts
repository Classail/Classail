import { Injectable, NotImplementedException } from '@nestjs/common';
import type { QuizReportReason } from '@aquora/contracts';
import { AppError } from '../../common/errors/app-error';
import type { Prisma, QuizReport } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  PublicQuizListFilter,
  PublicQuizListItem,
  PublicQuizWithQuestions,
  PublicQuizzesRepository,
} from './public-quizzes.repository';

@Injectable()
export class PublicQuizzesPrismaRepository implements PublicQuizzesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic(
    filter: PublicQuizListFilter,
  ): Promise<{ items: PublicQuizListItem[]; total: number }> {
    const where: Prisma.QuizWhereInput = {
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      ...(filter.q
        ? {
            OR: [
              { title: { contains: filter.q, mode: 'insensitive' } },
              { owner: { name: { contains: filter.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
      this.prisma.db.quiz.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: {
          owner: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      }),
      this.prisma.db.quiz.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<PublicQuizWithQuestions | null> {
    return this.prisma.db.quiz.findUnique({
      where: { id },
      include: {
        owner: { select: { name: true } },
        questions: { orderBy: { position: 'asc' } },
      },
    });
  }

  async incrementPlays(id: string): Promise<void> {
    const updatedRows = await this.prisma.db.$executeRaw`
      UPDATE quizzes
      SET plays = plays + 1
      WHERE id = ${id}::uuid
        AND status = 'PUBLISHED'::"QuizStatus"
        AND visibility = 'PUBLIC'::"QuizVisibility"
    `;
    if (updatedRows === 0)
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
  }

  createReport(data: {
    quizId: string;
    reporterId: string;
    reason: QuizReportReason;
    note: string;
    createdAt: Date;
  }): Promise<QuizReport | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-176): quizReport.create quiz ${data.quizId} lý do ${data.reason}; bắt P2002 trả null`,
    );
  }
}
