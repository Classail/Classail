import { Injectable } from '@nestjs/common';
import type { EssayScriptStatus } from '@aquora/contracts';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  EssayExamListFilter,
  EssayExamPatch,
  EssayExamsRepository,
  EssayExamWithQuestions,
  EssayQuestionData,
  EssayRosterStudent,
  EssaySuggestionData,
  NewAiCall,
  NewEssayExam,
  NewEssayPage,
  ScriptForGrading,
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

  findPageByClientUploadId(examId: string, clientUploadId: string) {
    return this.prisma.db.essayPage.findUnique({
      where: { examId_clientUploadId: { examId, clientUploadId } },
    });
  }

  findOrCreateScript(
    examId: string,
    studentId: string,
    accountId: string | null,
  ) {
    return this.prisma.db.essayScript.upsert({
      where: { examId_studentId: { examId, studentId } },
      create: { examId, studentId, accountId },
      update: accountId ? { accountId } : {},
    });
  }

  createPage(data: NewEssayPage) {
    return this.prisma.db.essayPage.create({ data });
  }

  async upsertAnswerRegion(
    scriptId: string,
    questionIndex: number,
    regionPath: string,
  ): Promise<string | null> {
    const existing = await this.prisma.db.essayAnswer.findUnique({
      where: { scriptId_questionIndex: { scriptId, questionIndex } },
      select: { regionPath: true },
    });
    const reset = {
      regionPath,
      transcript: null,
      aiScores: Prisma.DbNull,
      aiComment: null,
      aiConfidence: null,
      needsManual: false,
    };
    await this.prisma.db.essayAnswer.upsert({
      where: { scriptId_questionIndex: { scriptId, questionIndex } },
      create: { scriptId, questionIndex, regionPath },
      update: reset,
    });
    return existing?.regionPath ?? null;
  }

  async countMatchedPages(scriptId: string): Promise<number> {
    const rows = await this.prisma.db.essayPage.findMany({
      where: { scriptId, status: 'MATCHED', pageNumber: { not: null } },
      select: { pageNumber: true },
      distinct: ['pageNumber'],
    });
    return rows.length;
  }

  async setScriptStatus(
    scriptId: string,
    status: EssayScriptStatus,
  ): Promise<void> {
    await this.prisma.db.essayScript.update({
      where: { id: scriptId },
      data: { status },
    });
  }

  findScriptForGrading(scriptId: string): Promise<ScriptForGrading | null> {
    return this.prisma.db.essayScript.findUnique({
      where: { id: scriptId },
      include: {
        exam: { include: { questions: { orderBy: { position: 'asc' } } } },
        answers: { orderBy: { questionIndex: 'asc' } },
      },
    });
  }

  async saveSuggestion(
    answerId: string,
    data: EssaySuggestionData,
  ): Promise<void> {
    await this.prisma.db.essayAnswer.update({
      where: { id: answerId },
      data: {
        ...data,
        aiScores: data.aiScores as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async markManual(answerIds: string[]): Promise<void> {
    if (!answerIds.length) return;
    await this.prisma.db.essayAnswer.updateMany({
      where: { id: { in: answerIds } },
      data: { needsManual: true },
    });
  }

  async recordAiCall(data: NewAiCall): Promise<void> {
    await this.prisma.db.aiCall.create({ data });
  }

  async sumAiCost(examId: string): Promise<number> {
    const r = await this.prisma.db.aiCall.aggregate({
      where: { examId },
      _sum: { costUsd: true },
    });
    return r._sum.costUsd ?? 0;
  }

  async sumAiCostSince(since: Date): Promise<number> {
    const r = await this.prisma.db.aiCall.aggregate({
      where: { at: { gte: since } },
      _sum: { costUsd: true },
    });
    return r._sum.costUsd ?? 0;
  }

  async listScriptIdsByStatus(status: EssayScriptStatus): Promise<string[]> {
    const rows = await this.prisma.db.essayScript.findMany({
      where: { status },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async resetSuggestions(examId: string): Promise<string[]> {
    return this.prisma.db.$transaction(async (tx) => {
      const scripts = await tx.essayScript.findMany({
        where: { examId, status: { in: ['AI_PENDING', 'NEEDS_REVIEW'] } },
        select: { id: true },
      });
      const ids = scripts.map((s) => s.id);
      if (!ids.length) return [];
      await tx.essayAnswer.updateMany({
        where: { scriptId: { in: ids }, reviewedAt: null },
        data: {
          transcript: null,
          aiScores: Prisma.DbNull,
          aiComment: null,
          aiConfidence: null,
          needsManual: false,
        },
      });
      await tx.essayScript.updateMany({
        where: { id: { in: ids } },
        data: { status: 'AI_PENDING' },
      });
      return ids;
    });
  }
}
