import { Injectable } from '@nestjs/common';
import {
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionSnapshot,
  type PaperScore,
} from '@aquora/contracts';
import type { Classroom } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  GradebookActivity,
  GradebookRepository,
  GradebookStudent,
} from './gradebook.repository';

/** Cài đặt Prisma (F16). Đọc từ bảng có sẵn, không có bảng riêng cho bảng điểm. */
@Injectable()
export class GradebookPrismaRepository implements GradebookRepository {
  constructor(private readonly prisma: PrismaService) {}

  findClass(classId: string): Promise<Classroom | null> {
    return this.prisma.db.classroom.findUnique({ where: { id: classId } });
  }

  async listStudents(classId: string): Promise<GradebookStudent[]> {
    const classroom = await this.findClass(classId);
    if (!classroom) return [];
    const members = await this.prisma.db.classMember.findMany({
      where: { classId },
      include: {
        account: {
          select: {
            name: true,
            memberships: {
              where: { orgId: classroom.orgId },
              select: { studentId: true, status: true },
            },
          },
        },
      },
      orderBy: { accountId: 'asc' },
    });
    return members
      .map(({ accountId, account, removedAt }) => ({
        accountId,
        name: account.name,
        studentId: account.memberships[0]?.studentId ?? null,
        activated: account.memberships[0]?.status === 'JOINED',
        left: removedAt !== null,
      }))
      .sort((a, b) => {
        if (a.studentId === null && b.studentId !== null) return 1;
        if (a.studentId !== null && b.studentId === null) return -1;
        return (
          (a.studentId ?? '').localeCompare(b.studentId ?? '') ||
          a.name.localeCompare(b.name, 'vi') ||
          a.accountId.localeCompare(b.accountId)
        );
      });
  }

  async listPublishedActivities(classId: string): Promise<GradebookActivity[]> {
    const [assignments, lives, exams] = await Promise.all([
      this.prisma.db.assignment.findMany({
        where: { classId, status: 'CLOSED' },
        include: {
          attempts: {
            where: { status: { in: ['SUBMITTED', 'AUTO_CLOSED'] } },
            include: { answers: true },
          },
        },
      }),
      this.prisma.db.liveSession.findMany({
        where: { classId, kind: 'CLASS', status: 'ENDED' },
        include: {
          participants: {
            where: { linkedAccountId: { not: null } },
            include: { answers: true },
          },
        },
      }),
      this.prisma.db.paperExam.findMany({
        where: { classId, status: 'PUBLISHED' },
        include: {
          sheets: {
            where: { status: 'CONFIRMED', accountId: { not: null } },
            orderBy: [
              { reviewedAt: 'asc' },
              { scannedAt: 'asc' },
              { id: 'asc' },
            ],
          },
        },
      }),
    ]);
    return [
      ...assignments.map((a): GradebookActivity => {
        const questions = a.questions as unknown as AnyQuestionSnapshot[];
        return {
          activityId: a.id,
          type: 'ASSIGNMENT',
          title: a.title,
          publishedAt: a.closedAt ?? a.openedAt,
          questionCount: questions.filter((q) =>
            isGradedType(questionTypeOf(q)),
          ).length,
          results: a.attempts.map((t) => {
            const answers = new Map(
              t.answers.map((v) => [
                v.questionIndex,
                (v.response as AnswerValue | null) ??
                  (v.choice === null ? null : { choice: v.choice }),
              ]),
            );
            return {
              accountId: t.accountId,
              correctCount: questions.filter(
                (q, i) => gradeAnswer(q, answers.get(i)) === 'CORRECT',
              ).length,
            };
          }),
        };
      }),
      ...lives.map((s): GradebookActivity => {
        const questions = s.questions as unknown as AnyQuestionSnapshot[];
        return {
          activityId: s.id,
          type: 'LIVE',
          title: s.title,
          publishedAt: s.endedAt ?? s.createdAt,
          questionCount: questions.filter((q) =>
            isGradedType(questionTypeOf(q)),
          ).length,
          results: s.participants.map((p) => ({
            accountId: p.linkedAccountId!,
            correctCount: p.answers.filter(
              (a) =>
                a.correct === true &&
                questions[a.questionIndex] &&
                isGradedType(questionTypeOf(questions[a.questionIndex])),
            ).length,
          })),
        };
      }),
      ...exams.map((e): GradebookActivity => ({
        activityId: e.id,
        type: 'PAPER_EXAM',
        title: e.title,
        publishedAt: e.publishedAt ?? e.createdAt,
        questionCount: (e.questions as unknown as AnyQuestionSnapshot[]).filter(
          (q) => isGradedType(questionTypeOf(q)),
        ).length,
        // Nếu có nhiều lần quét, bản được xem lại sau cùng có hiệu lực.
        results: [
          ...new Map(
            e.sheets.map((s) => [
              s.accountId!,
              {
                accountId: s.accountId!,
                correctCount:
                  (s.result as unknown as PaperScore | null)?.correctCount ?? 0,
              },
            ]),
          ).values(),
        ],
      })),
    ];
  }

  async listMyClasses(
    accountId: string,
  ): Promise<
    { classId: string; className: string; subjectCode: string | null }[]
  > {
    const members = await this.prisma.db.classMember.findMany({
      where: { accountId, removedAt: null },
      include: {
        classroom: {
          select: { id: true, name: true, subject: { select: { code: true } } },
        },
      },
      orderBy: [{ joinedAt: 'asc' }, { classId: 'asc' }],
    });
    return members.map(({ classroom }) => ({
      classId: classroom.id,
      className: classroom.name,
      subjectCode: classroom.subject?.code ?? null,
    }));
  }
}
