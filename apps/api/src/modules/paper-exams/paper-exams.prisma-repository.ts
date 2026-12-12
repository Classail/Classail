import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type {
  Classroom,
  PaperExamVersion,
  PaperSheet,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NewPaperExam,
  NewPaperSheet,
  PaperExamListFilter,
  PaperExamListItem,
  PaperExamPatch,
  PaperExamsRepository,
  PaperExamWithVersions,
  PaperSheetListFilter,
  PaperSheetPatch,
  PaperSheetWithExam,
  QuizForPaper,
  RosterStudent,
  SeatAssignment,
} from './paper-exams.repository';

const examInclude = {
  classroom: { select: { name: true, orgId: true } },
  _count: { select: { versions: true, sheets: true } },
  versions: { orderBy: { code: 'asc' } },
} satisfies Prisma.PaperExamInclude;

const sheetInclude = {
  exam: {
    include: {
      classroom: { select: { orgId: true } },
      versions: { orderBy: { code: 'asc' } },
    },
  },
  account: { select: { name: true } },
} satisfies Prisma.PaperSheetInclude;

@Injectable()
export class PaperExamsPrismaRepository implements PaperExamsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Số phiếu NEEDS_REVIEW của từng bài, một câu SQL cho cả trang. */
  private async needsReview(examIds: string[]): Promise<Map<string, number>> {
    if (examIds.length === 0) return new Map();
    const rows = await this.prisma.db.paperSheet.groupBy({
      by: ['examId'],
      where: { examId: { in: examIds }, status: 'NEEDS_REVIEW' },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.examId, r._count._all]));
  }

  async listExams(
    filter: PaperExamListFilter,
  ): Promise<{ items: PaperExamListItem[]; total: number }> {
    const where: Prisma.PaperExamWhereInput = {
      ownerId: filter.ownerId,
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? { title: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.db.paperExam.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: {
          classroom: { select: { name: true, orgId: true } },
          _count: { select: { versions: true, sheets: true } },
        },
      }),
      this.prisma.db.paperExam.count({ where }),
    ]);
    const counts = await this.needsReview(rows.map((r) => r.id));
    return {
      items: rows.map((r) => ({
        ...r,
        needsReviewCount: counts.get(r.id) ?? 0,
      })),
      total,
    };
  }

  async findExamById(id: string): Promise<PaperExamWithVersions | null> {
    const exam = await this.prisma.db.paperExam.findUnique({
      where: { id },
      include: examInclude,
    });
    if (!exam) return null;
    const counts = await this.needsReview([exam.id]);
    return { ...exam, needsReviewCount: counts.get(exam.id) ?? 0 };
  }

  findQuizForPaper(quizId: string): Promise<QuizForPaper | null> {
    return this.prisma.db.quiz.findUnique({
      where: { id: quizId },
      select: {
        id: true,
        ownerId: true,
        title: true,
        status: true,
        questions: { orderBy: { position: 'asc' } },
      },
    });
  }

  findClassById(classId: string): Promise<Classroom | null> {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  async createExam(data: NewPaperExam): Promise<PaperExamWithVersions> {
    const { versions, ...exam } = data;
    const created = await this.prisma.db.paperExam.create({
      data: { ...exam, versions: { create: versions } },
      include: examInclude,
    });
    return { ...created, needsReviewCount: 0 };
  }

  async updateExam(
    id: string,
    patch: PaperExamPatch,
  ): Promise<PaperExamWithVersions> {
    const { versions, ...data } = patch;
    const updated = await this.prisma.db.$transaction(async (tx) => {
      if (versions) {
        await tx.paperExamVersion.deleteMany({ where: { examId: id } });
        await tx.paperExamVersion.createMany({
          data: versions.map((v) => ({ ...v, examId: id })),
        });
      }
      return tx.paperExam.update({ where: { id }, data, include: examInclude });
    });
    const counts = await this.needsReview([id]);
    return { ...updated, needsReviewCount: counts.get(id) ?? 0 };
  }

  async deleteExam(id: string): Promise<void> {
    await this.prisma.db.paperExam.delete({ where: { id } });
  }

  async listRoster(classId: string): Promise<RosterStudent[]> {
    const classroom = await this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: { orgId: true },
    });
    if (!classroom) return [];
    const members = await this.prisma.db.classMember.findMany({
      where: {
        classId,
        removedAt: null,
        account: {
          memberships: { some: { orgId: classroom.orgId, removedAt: null } },
        },
      },
      select: {
        accountId: true,
        account: {
          select: {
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
      accountId: m.accountId,
      name: m.account.name,
      studentId: m.account.memberships[0]?.studentId ?? null,
    }));
  }

  async listSeatAssignments(examId: string): Promise<SeatAssignment[]> {
    const rows = await this.prisma.db.examParticipant.findMany({
      where: { seating: { paperExamId: examId } },
      select: {
        accountId: true,
        seatingId: true,
        seatIndex: true,
        versionCode: true,
        seating: { select: { roomName: true, layout: true, createdAt: true } },
      },
      orderBy: [{ seating: { createdAt: 'asc' } }, { seatIndex: 'asc' }],
    });
    return rows.map((r) => ({
      accountId: r.accountId,
      seatingId: r.seatingId,
      roomName: r.seating.roomName,
      layout: r.seating.layout,
      seatIndex: r.seatIndex,
      versionCode: r.versionCode,
    }));
  }

  async listSheets(
    filter: PaperSheetListFilter,
  ): Promise<{ items: PaperSheetWithExam[]; total: number }> {
    const where: Prisma.PaperSheetWhereInput = {
      examId: filter.examId,
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.paperSheet.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: sheetInclude,
      }),
      this.prisma.db.paperSheet.count({ where }),
    ]);
    return { items, total };
  }

  listAllSheets(examId: string): Promise<PaperSheetWithExam[]> {
    return this.prisma.db.paperSheet.findMany({
      where: { examId },
      orderBy: { scannedAt: 'asc' },
      include: sheetInclude,
    });
  }

  findSheetById(id: string): Promise<PaperSheetWithExam | null> {
    return this.prisma.db.paperSheet.findUnique({
      where: { id },
      include: sheetInclude,
    });
  }

  findSheetByClientUploadId(
    examId: string,
    clientUploadId: string,
  ): Promise<PaperSheetWithExam | null> {
    return this.prisma.db.paperSheet.findUnique({
      where: { examId_clientUploadId: { examId, clientUploadId } },
      include: sheetInclude,
    });
  }

  findSheetsByStudentId(
    examId: string,
    studentId: string,
  ): Promise<PaperSheet[]> {
    return this.prisma.db.paperSheet.findMany({
      where: { examId, studentId, status: { not: 'REJECTED' } },
    });
  }

  createSheet(data: NewPaperSheet): Promise<PaperSheetWithExam> {
    const { result, ...rest } = data;
    return this.prisma.db.paperSheet.create({
      data: { ...rest, ...(result === null ? {} : { result }) },
      include: sheetInclude,
    });
  }

  updateSheet(id: string, patch: PaperSheetPatch): Promise<PaperSheetWithExam> {
    const { result, ...rest } = patch;
    return this.prisma.db.paperSheet.update({
      where: { id },
      data: {
        ...rest,
        ...(result === undefined
          ? {}
          : { result: result === null ? Prisma.DbNull : result }),
      },
      include: sheetInclude,
    });
  }

  async updateSheetResults(
    updates: { id: string; result: Prisma.InputJsonValue | null }[],
  ): Promise<void> {
    if (updates.length === 0) return;
    await this.prisma.db.$transaction(
      updates.map((u) =>
        this.prisma.db.paperSheet.update({
          where: { id: u.id },
          data: { result: u.result === null ? Prisma.DbNull : u.result },
        }),
      ),
    );
  }

  async regradeExam(
    examId: string,
    questions: Prisma.InputJsonValue,
    grade: (sheet: {
      marks: Prisma.JsonValue;
      version: PaperExamVersion | null;
    }) => Prisma.InputJsonValue | null,
  ): Promise<PaperExamWithVersions> {
    const updated = await this.prisma.db.$transaction(async (tx) => {
      const exam = await tx.paperExam.update({
        where: { id: examId },
        data: { questions },
        include: examInclude,
      });
      const sheets = await tx.paperSheet.findMany({
        where: { examId },
        select: { id: true, marks: true, versionId: true },
      });
      for (const sheet of sheets) {
        const result = grade({
          marks: sheet.marks,
          version: exam.versions.find((v) => v.id === sheet.versionId) ?? null,
        });
        await tx.paperSheet.update({
          where: { id: sheet.id },
          data: { result: result === null ? Prisma.DbNull : result },
        });
      }
      return exam;
    });
    const counts = await this.needsReview([examId]);
    return { ...updated, needsReviewCount: counts.get(examId) ?? 0 };
  }

  async deleteSheet(id: string): Promise<void> {
    await this.prisma.db.paperSheet.delete({ where: { id } });
  }

  // ---------- Xoá ảnh 30 ngày sau khi công bố (RB-53, SCRUM-184) ----------

  async listExamsToPurge(before: Date): Promise<string[]> {
    const rows = await this.prisma.db.paperExam.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { lt: before },
        imagesPurgedAt: null,
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async listSheetImagePaths(examId: string): Promise<string[]> {
    const rows = await this.prisma.db.paperSheet.findMany({
      where: { examId },
      select: { imagePath: true },
    });
    return rows.map((r) => r.imagePath);
  }

  async markImagesPurged(examId: string, at: Date): Promise<void> {
    await this.prisma.db.paperExam.update({
      where: { id: examId },
      data: { imagesPurgedAt: at },
    });
  }
}
