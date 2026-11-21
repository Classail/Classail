import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  EssayExamListFilter,
  EssayExamPatch,
  EssayExamsRepository,
  EssayExamWithQuestions,
  EssayQuestionData,
  EssayRosterStudent,
  NewEssayExam,
} from './essay-exams.repository';

const examInclude = {
  classroom: { select: { name: true } },
  questions: { orderBy: { position: 'asc' } },
  _count: { select: { scripts: true, pages: true } },
} satisfies Prisma.EssayExamInclude;

const questionRows = (questions: EssayQuestionData[]) =>
  questions.map((q, position) => ({
    position,
    text: q.text,
    maxPoints: q.maxPoints,
    sampleAnswer: q.sampleAnswer,
    rubric: q.rubric as unknown as Prisma.InputJsonValue,
    answerLines: q.answerLines,
  }));

@Injectable()
export class EssayExamsPrismaRepository implements EssayExamsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listExams(
    filter: EssayExamListFilter,
  ): Promise<{ items: EssayExamWithQuestions[]; total: number }> {
    const where: Prisma.EssayExamWhereInput = {
      ownerId: filter.ownerId,
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? { title: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.essayExam.findMany({
        where,
        include: examInclude,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.db.essayExam.count({ where }),
    ]);
    return { items, total };
  }

  findExamById(id: string): Promise<EssayExamWithQuestions | null> {
    return this.prisma.db.essayExam.findUnique({
      where: { id },
      include: examInclude,
    });
  }

  findClassById(classId: string) {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  async listRoster(classId: string): Promise<EssayRosterStudent[]> {
    const classroom = await this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: { orgId: true },
    });
    if (!classroom) return [];
    const members = await this.prisma.db.classMember.findMany({
      where: { classId, removedAt: null },
      include: {
        account: {
          select: {
            id: true,
            name: true,
            memberships: {
              where: { orgId: classroom.orgId },
              select: { studentId: true },
            },
          },
        },
      },
      orderBy: { account: { name: 'asc' } },
    });
    return members.map((m) => ({
      accountId: m.account.id,
      name: m.account.name,
      studentId: m.account.memberships[0]?.studentId ?? null,
    }));
  }

  createExam(data: NewEssayExam): Promise<EssayExamWithQuestions> {
    return this.prisma.db.essayExam.create({
      data: {
        ownerId: data.ownerId,
        classId: data.classId,
        title: data.title,
        pageCount: data.pageCount,
        questions: { create: questionRows(data.questions) },
      },
      include: examInclude,
    });
  }

  updateExam(
    id: string,
    patch: EssayExamPatch,
  ): Promise<EssayExamWithQuestions> {
    const { questions, ...fields } = patch;
    return this.prisma.db.$transaction(async (tx) => {
      if (questions) {
        await tx.essayQuestion.deleteMany({ where: { examId: id } });
        await tx.essayQuestion.createMany({
          data: questionRows(questions).map((q) => ({ ...q, examId: id })),
        });
      }
      return tx.essayExam.update({
        where: { id },
        data: fields,
        include: examInclude,
      });
    });
  }

  async deleteExam(id: string): Promise<void> {
    await this.prisma.db.essayExam.delete({ where: { id } });
  }
}
