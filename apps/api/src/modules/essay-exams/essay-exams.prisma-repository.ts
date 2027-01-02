import { Injectable } from '@nestjs/common';
import type {
  EssayManualReason,
  EssayPageStatus,
  EssayScriptStatus,
} from '@classail/contracts';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  EssayExamListFilter,
  EssayExamPatch,
  EssayExamsRepository,
  EssayExamWithQuestions,
  EssayQuestionData,
  EssayReviewData,
  EssayRosterStudent,
  EssayScriptFull,
  EssayScriptRow,
  EssaySuggestionData,
  NewAiCall,
  NewEssayExam,
  NewEssayPage,
  ScriptForGrading,
} from './essay-exams.repository';

const examInclude = {
  classroom: { select: { name: true, orgId: true } },
  questions: { orderBy: { position: 'asc' } },
  _count: { select: { scripts: true, pages: true } },
} satisfies Prisma.EssayExamInclude;

const scriptRowInclude = {
  account: { select: { name: true } },
  pages: {
    where: { status: 'MATCHED', pageNumber: { not: null } },
    select: { pageNumber: true },
  },
} satisfies Prisma.EssayScriptInclude;

const scriptFullInclude = {
  ...scriptRowInclude,
  exam: { include: examInclude },
  answers: { orderBy: { questionIndex: 'asc' } },
  scoreEvents: {
    orderBy: { at: 'asc' },
    include: { actor: { select: { name: true } } },
  },
} satisfies Prisma.EssayScriptInclude;

/** Cột gợi ý AI và cờ chấm tay về trống (chụp lại trang, gỡ trang, sửa rubric). */
const clearedSuggestion = {
  transcript: null,
  aiScores: Prisma.DbNull,
  aiComment: null,
  aiConfidence: null,
  needsManual: false,
  manualReason: null,
};

/** Câu đã có gợi ý AI hoặc cờ chấm tay: bỏ đi thì ghi SUGGESTION_CLEARED vào lịch sử (RB-82). */
const hasSuggestion = (a: {
  transcript: string | null;
  aiScores: unknown;
  needsManual: boolean;
}) => a.transcript !== null || a.aiScores !== null || a.needsManual;

const json = (v: unknown) => v as Prisma.InputJsonValue;

const questionRows = (questions: EssayQuestionData[]) =>
  questions.map((q, position) => ({
    position,
    text: q.text,
    maxPoints: q.maxPoints,
    sampleAnswer: q.sampleAnswer,
    rubric: q.rubric as unknown as Prisma.InputJsonValue,
    answerLines: q.answerLines,
  }));

/** Bài không có lượt chấm AI nào giữ. */
const releasedLease = { gradingLease: null, gradingLeaseUntil: null };

/** Điều kiện nhận được lượt chấm: chưa ai giữ hoặc lượt giữ đã hết hạn. */
const leaseFree = (now: Date) => ({
  OR: [{ gradingLeaseUntil: null }, { gradingLeaseUntil: { lt: now } }],
});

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
      where: { classId, removedAt: null, role: 'MEMBER' },
      include: {
        account: {
          select: {
            id: true,
            name: true,
            memberships: {
              where: { orgId: classroom.orgId, removedAt: null },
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
    return this.prisma.db.$transaction(async (tx) => {
      const key = { scriptId_questionIndex: { scriptId, questionIndex } };
      const existing = await tx.essayAnswer.findUnique({ where: key });
      await tx.essayAnswer.upsert({
        where: key,
        create: { scriptId, questionIndex, regionPath },
        update: { regionPath, ...clearedSuggestion },
      });
      if (existing && hasSuggestion(existing))
        await tx.essayScoreEvent.create({
          data: { scriptId, questionIndex, kind: 'SUGGESTION_CLEARED' },
        });
      return existing?.regionPath ?? null;
    });
  }

  async countMatchedPages(scriptId: string): Promise<number> {
    const rows = await this.prisma.db.essayPage.findMany({
      where: { scriptId, status: 'MATCHED', pageNumber: { not: null } },
      select: { pageNumber: true },
      distinct: ['pageNumber'],
    });
    return rows.length;
  }

  findMatchedPage(scriptId: string, pageNumber: number) {
    return this.prisma.db.essayPage.findFirst({
      where: { scriptId, pageNumber, status: 'MATCHED' },
      orderBy: { scannedAt: 'desc' },
    });
  }

  async setScriptStatus(
    scriptId: string,
    status: EssayScriptStatus,
  ): Promise<void> {
    await this.prisma.db.essayScript.update({
      where: { id: scriptId },
      data:
        status === 'APPROVED'
          ? { status, ...releasedLease }
          : {
              status,
              grade10: null,
              approvedBy: null,
              approvedAt: null,
              ...releasedLease,
            },
    });
  }

  findScriptForGrading(scriptId: string): Promise<ScriptForGrading | null> {
    return this.prisma.db.essayScript.findUnique({
      where: { id: scriptId },
      include: {
        exam: {
          include: {
            questions: { orderBy: { position: 'asc' } },
            classroom: { select: { orgId: true } },
          },
        },
        answers: { orderBy: { questionIndex: 'asc' } },
      },
    });
  }

  async saveSuggestion(
    answerId: string,
    data: EssaySuggestionData,
  ): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      const answer = await tx.essayAnswer.update({
        where: { id: answerId },
        data: { ...data, aiScores: json(data.aiScores) },
      });
      await tx.essayScoreEvent.create({
        data: {
          scriptId: answer.scriptId,
          questionIndex: answer.questionIndex,
          kind: 'AI_SUGGESTED',
          scores: json(data.aiScores),
          comment: data.aiComment,
          confidence: data.aiConfidence,
          reason: data.manualReason,
        },
      });
    });
  }

  async markManual(
    answerIds: string[],
    reason: EssayManualReason,
  ): Promise<void> {
    if (!answerIds.length) return;
    await this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.essayAnswer.findMany({
        where: { id: { in: answerIds } },
        select: { scriptId: true, questionIndex: true },
      });
      await tx.essayAnswer.updateMany({
        where: { id: { in: answerIds } },
        data: { needsManual: true, manualReason: reason },
      });
      await tx.essayScoreEvent.createMany({
        data: rows.map((r) => ({
          ...r,
          kind: 'MANUAL_REQUIRED' as const,
          reason,
        })),
      });
    });
  }

  /** Ghi một lượt gọi AI chấm tự luận (RB-81, RB-119): tính năng ESSAY_GRADING, tổ chức là tổ chức của lớp. */
  async recordAiCall(data: NewAiCall): Promise<void> {
    const exam = await this.prisma.db.essayExam.findUnique({
      where: { id: data.examId },
      select: { classroom: { select: { orgId: true } } },
    });
    await this.prisma.db.aiCall.create({
      data: {
        ...data,
        feature: 'ESSAY_GRADING',
        orgId: exam?.classroom.orgId ?? null,
      },
    });
  }

  async markBudgetNotified(examId: string, at: Date): Promise<void> {
    await this.prisma.db.essayExam.update({
      where: { id: examId },
      data: { aiBudgetNotifiedAt: at },
    });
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

  async listScriptsToGrade(now: Date): Promise<string[]> {
    const rows = await this.prisma.db.essayScript.findMany({
      where: { status: 'AI_PENDING', ...leaseFree(now) },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => r.id);
  }

  async claimScript(
    scriptId: string,
    lease: string,
    now: Date,
    until: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.db.essayScript.updateMany({
      where: { id: scriptId, status: 'AI_PENDING', ...leaseFree(now) },
      data: { gradingLease: lease, gradingLeaseUntil: until },
    });
    return count === 1;
  }

  async renewScript(
    scriptId: string,
    lease: string,
    until: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.db.essayScript.updateMany({
      where: { id: scriptId, status: 'AI_PENDING', gradingLease: lease },
      data: { gradingLeaseUntil: until },
    });
    return count === 1;
  }

  async finishGrading(scriptId: string, lease: string): Promise<void> {
    const mine = {
      id: scriptId,
      status: 'AI_PENDING' as const,
      gradingLease: lease,
    };
    const { count } = await this.prisma.db.essayScript.updateMany({
      where: {
        ...mine,
        answers: {
          none: {
            regionPath: { not: null },
            transcript: null,
            needsManual: false,
          },
        },
      },
      data: {
        status: 'NEEDS_REVIEW',
        grade10: null,
        approvedBy: null,
        approvedAt: null,
        ...releasedLease,
      },
    });
    if (count === 0)
      await this.prisma.db.essayScript.updateMany({
        where: mine,
        data: releasedLease,
      });
  }

  async resetSuggestions(examId: string): Promise<string[]> {
    return this.prisma.db.$transaction(async (tx) => {
      const scripts = await tx.essayScript.findMany({
        where: { examId, status: { in: ['AI_PENDING', 'NEEDS_REVIEW'] } },
        select: { id: true },
      });
      const ids = scripts.map((s) => s.id);
      if (!ids.length) return [];
      const where = { scriptId: { in: ids }, reviewedAt: null };
      const cleared = (await tx.essayAnswer.findMany({ where })).filter(
        hasSuggestion,
      );
      await tx.essayAnswer.updateMany({ where, data: clearedSuggestion });
      await tx.essayScoreEvent.createMany({
        data: cleared.map((a) => ({
          scriptId: a.scriptId,
          questionIndex: a.questionIndex,
          kind: 'SUGGESTION_CLEARED' as const,
        })),
      });
      await tx.essayScript.updateMany({
        where: { id: { in: ids } },
        data: { status: 'AI_PENDING', ...releasedLease },
      });
      return ids;
    });
  }

  // ---------- Duyệt và công bố (F30) ----------

  listScripts(examId: string): Promise<EssayScriptRow[]> {
    return this.prisma.db.essayScript.findMany({
      where: { examId },
      include: scriptRowInclude,
      orderBy: [{ studentId: 'asc' }, { createdAt: 'asc' }],
    });
  }

  findScriptById(scriptId: string): Promise<EssayScriptFull | null> {
    return this.prisma.db.essayScript.findUnique({
      where: { id: scriptId },
      include: scriptFullInclude,
    });
  }

  findScriptByAccount(
    examId: string,
    accountId: string,
  ): Promise<EssayScriptFull | null> {
    return this.prisma.db.essayScript.findFirst({
      where: { examId, accountId },
      include: scriptFullInclude,
    });
  }

  listScriptsForApproval(examId: string): Promise<EssayScriptFull[]> {
    return this.prisma.db.essayScript.findMany({
      where: { examId, status: 'NEEDS_REVIEW' },
      include: scriptFullInclude,
    });
  }

  async saveReview(scriptId: string, data: EssayReviewData): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      for (const a of data.answers) {
        const key = {
          scriptId_questionIndex: { scriptId, questionIndex: a.questionIndex },
        };
        const before = await tx.essayAnswer.findUnique({
          where: key,
          select: { finalScores: true, finalComment: true },
        });
        const final = {
          finalScores: json(a.finalScores),
          finalComment: a.finalComment,
          reviewedBy: data.reviewerId,
          reviewedAt: data.at,
        };
        await tx.essayAnswer.upsert({
          where: key,
          create: { scriptId, questionIndex: a.questionIndex, ...final },
          update: final,
        });
        // Lưu lại đúng điểm và nhận xét đang có (chỉ bấm Duyệt) thì không thêm dòng lịch sử.
        if (
          JSON.stringify(before?.finalScores ?? null) !==
            JSON.stringify(a.finalScores) ||
          (before?.finalComment ?? null) !== a.finalComment
        )
          await tx.essayScoreEvent.create({
            data: {
              scriptId,
              questionIndex: a.questionIndex,
              kind: 'LECTURER_SCORED',
              scores: json(a.finalScores),
              comment: a.finalComment,
              actorId: data.reviewerId,
              at: data.at,
            },
          });
      }
      await tx.essayScript.update({
        where: { id: scriptId },
        data: data.approval
          ? {
              status: data.status,
              grade10: data.approval.grade10,
              approvedBy: data.reviewerId,
              approvedAt: data.at,
            }
          : {
              status: data.status,
              grade10: null,
              approvedBy: null,
              approvedAt: null,
            },
      });
    });
  }

  async countPending(
    examId: string,
  ): Promise<{ scripts: number; pages: number }> {
    const [scripts, pages] = await Promise.all([
      this.prisma.db.essayScript.count({
        where: { examId, status: { not: 'APPROVED' } },
      }),
      this.prisma.db.essayPage.count({
        where: { examId, status: 'NEEDS_REVIEW' },
      }),
    ]);
    return { scripts, pages };
  }

  listPages(examId: string, status?: EssayPageStatus) {
    return this.prisma.db.essayPage.findMany({
      where: { examId, ...(status ? { status } : {}) },
      orderBy: { scannedAt: 'asc' },
    });
  }

  findPageById(pageId: string) {
    return this.prisma.db.essayPage.findUnique({
      where: { id: pageId },
      include: { exam: { include: examInclude } },
    });
  }

  updatePage(
    pageId: string,
    data: {
      scriptId: string | null;
      pageNumber: number | null;
      studentIdRead: string | null;
      status: EssayPageStatus;
    },
  ) {
    return this.prisma.db.essayPage.update({ where: { id: pageId }, data });
  }

  async listExamsToPurge(before: Date): Promise<string[]> {
    const rows = await this.prisma.db.essayExam.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { lt: before },
        imagesPurgedAt: null,
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async listImagePaths(examId: string): Promise<string[]> {
    const [pages, answers] = await Promise.all([
      this.prisma.db.essayPage.findMany({
        where: { examId },
        select: { imagePath: true },
      }),
      this.prisma.db.essayAnswer.findMany({
        where: { script: { examId }, regionPath: { not: null } },
        select: { regionPath: true },
      }),
    ]);
    return [
      ...pages.map((p) => p.imagePath),
      ...answers.flatMap((a) => (a.regionPath ? [a.regionPath] : [])),
    ];
  }

  async markImagesPurged(examId: string, at: Date): Promise<void> {
    await this.prisma.db.$transaction([
      this.prisma.db.essayAnswer.updateMany({
        where: { script: { examId } },
        data: { regionPath: null },
      }),
      this.prisma.db.essayExam.update({
        where: { id: examId },
        data: { imagesPurgedAt: at },
      }),
    ]);
  }

  // ---------- Sửa lỗi gom trang, rubric (SCRUM-181) ----------

  async clearAnswerRegions(
    scriptId: string,
    questionIndexes: number[],
  ): Promise<string[]> {
    if (!questionIndexes.length) return [];
    return this.prisma.db.$transaction(async (tx) => {
      const where = { scriptId, questionIndex: { in: questionIndexes } };
      const rows = await tx.essayAnswer.findMany({ where });
      await tx.essayAnswer.updateMany({
        where,
        data: { regionPath: null, ...clearedSuggestion },
      });
      await tx.essayScoreEvent.createMany({
        data: rows.filter(hasSuggestion).map((r) => ({
          scriptId,
          questionIndex: r.questionIndex,
          kind: 'SUGGESTION_CLEARED' as const,
        })),
      });
      return rows.flatMap((r) => (r.regionPath ? [r.regionPath] : []));
    });
  }

  async deleteScriptIfEmpty(scriptId: string): Promise<boolean> {
    return this.prisma.db.$transaction(async (tx) => {
      const [pages, scored] = await Promise.all([
        tx.essayPage.count({ where: { scriptId } }),
        tx.essayAnswer.count({
          where: { scriptId, finalScores: { not: Prisma.DbNull } },
        }),
      ]);
      if (pages > 0 || scored > 0) return false;
      await tx.essayScript.delete({ where: { id: scriptId } });
      return true;
    });
  }

  async resetFinalScores(
    examId: string,
    questionIndexes: number[],
  ): Promise<string[]> {
    if (!questionIndexes.length) return [];
    return this.prisma.db.$transaction(async (tx) => {
      const where = {
        script: { examId },
        questionIndex: { in: questionIndexes },
        finalScores: { not: Prisma.DbNull },
      };
      const rows = await tx.essayAnswer.findMany({
        where,
        select: { scriptId: true, questionIndex: true },
      });
      const ids = [...new Set(rows.map((r) => r.scriptId))];
      if (!ids.length) return [];
      await tx.essayScoreEvent.createMany({
        data: rows.map((r) => ({ ...r, kind: 'FINAL_CLEARED' as const })),
      });
      await tx.essayAnswer.updateMany({
        where,
        data: {
          finalScores: Prisma.DbNull,
          finalComment: null,
          reviewedBy: null,
          reviewedAt: null,
        },
      });
      await tx.essayScript.updateMany({
        where: { id: { in: ids }, status: 'APPROVED' },
        data: {
          status: 'NEEDS_REVIEW',
          grade10: null,
          approvedBy: null,
          approvedAt: null,
        },
      });
      return ids;
    });
  }
}
