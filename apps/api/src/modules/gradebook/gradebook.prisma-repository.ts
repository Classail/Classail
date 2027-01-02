import { Injectable } from '@nestjs/common';
import {
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionSnapshot,
  type EssayCriterionScore,
  type PaperScore,
} from '@classail/contracts';
import type { ClassAccessRef } from '../../common/access/org-access';
import type { Classroom } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { avatarSelect } from '../accounts/avatar.image-store';
import type {
  GradebookActivity,
  GradebookRepository,
  GradebookStudent,
} from './gradebook.repository';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Tổng điểm của một bộ điểm tiêu chí (EssayCriterionScore[] lưu dạng JSON); null hay sai cấu trúc thì 0. */
const sumCriterionScores = (json: unknown): number =>
  Array.isArray(json)
    ? (json as EssayCriterionScore[]).reduce(
        (sum, s) => sum + (typeof s?.points === 'number' ? s.points : 0),
        0,
      )
    : 0;

/** Cài đặt Prisma (F16). Đọc từ bảng có sẵn, không có bảng riêng cho bảng điểm. */
@Injectable()
export class GradebookPrismaRepository implements GradebookRepository {
  constructor(private readonly prisma: PrismaService) {}

  findClass(classId: string): Promise<(Classroom & ClassAccessRef) | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id: classId },
      include: {
        members: {
          where: { role: 'ADMIN', removedAt: null },
          select: { accountId: true, role: true, removedAt: true },
        },
      },
    });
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
            ...avatarSelect,
            memberships: {
              where: { orgId: classroom.orgId },
              select: { studentId: true, status: true, removedAt: true },
            },
          },
        },
      },
      orderBy: { accountId: 'asc' },
    });
    return members
      .map(({ accountId, account, removedAt, role }) => {
        // org_members chỉ là danh bạ (MSSV, kích hoạt): người vào lớp bằng mã có thể không có dòng nào (RB-46).
        const entry = account.memberships[0];
        return {
          accountId,
          name: account.name,
          avatar: {
            avatarChoice: account.avatarChoice,
            avatarPreset: account.avatarPreset,
            avatarImagePath: account.avatarImagePath,
            providerAvatarPath: account.providerAvatarPath,
          },
          studentId: entry?.studentId ?? null,
          activated: !entry || !!entry.removedAt || entry.status === 'JOINED',
          // Admin không còn học: chỉ hiện khi có kết quả từ lúc là Thành viên (RB-142).
          left: removedAt !== null || role === 'ADMIN',
        };
      })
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

  listPublishedActivities(classId: string): Promise<GradebookActivity[]> {
    return this.queryPublishedActivities(classId);
  }

  async listMyPublishedActivities(
    accountId: string,
    classIds: readonly string[],
  ): Promise<(GradebookActivity & { classId: string })[]> {
    if (classIds.length === 0) return [];
    return this.queryPublishedActivities({ in: [...classIds] }, accountId);
  }

  /**
   * Hoạt động đã công bố của một hay nhiều lớp. Có accountId thì chỉ tải kết quả của người đó (điểm của tôi), không
   * kéo bài làm, đáp án của cả lớp; hoạt động người đó không tham gia vẫn có, với results rỗng.
   */
  private async queryPublishedActivities(
    classId: string | { in: string[] },
    accountId?: string,
  ): Promise<(GradebookActivity & { classId: string })[]> {
    const [assignments, lives, exams, essays] = await Promise.all([
      this.prisma.db.assignment.findMany({
        where: { classId, status: 'CLOSED' },
        include: {
          attempts: {
            where: {
              status: { in: ['SUBMITTED', 'AUTO_CLOSED'] },
              ...(accountId === undefined ? {} : { accountId }),
            },
            include: { answers: true },
          },
        },
      }),
      this.prisma.db.liveSession.findMany({
        where: { classId, kind: 'CLASS', status: 'ENDED' },
        include: {
          participants: {
            // Người bị mời ra khỏi phòng không có ô trong bảng điểm (RB-41), như báo cáo phiên.
            where: {
              linkedAccountId: accountId ?? { not: null },
              kickedAt: null,
            },
            include: { answers: true },
          },
        },
      }),
      this.prisma.db.paperExam.findMany({
        where: { classId, status: 'PUBLISHED' },
        include: {
          sheets: {
            where: {
              status: 'CONFIRMED',
              accountId: accountId ?? { not: null },
            },
            orderBy: [
              { reviewedAt: 'asc' },
              { scannedAt: 'asc' },
              { id: 'asc' },
            ],
          },
        },
      }),
      this.prisma.db.essayExam.findMany({
        where: { classId, status: 'PUBLISHED' },
        include: {
          _count: { select: { questions: true } },
          scripts: {
            where: {
              status: 'APPROVED',
              accountId: accountId ?? { not: null },
            },
            include: { answers: { select: { finalScores: true } } },
          },
        },
      }),
    ]);
    return [
      ...assignments.map((a) => {
        const questions = a.questions as unknown as AnyQuestionSnapshot[];
        return {
          // Luôn có: truy vấn đã lọc theo classId.
          classId: a.classId ?? '',
          activityId: a.id,
          type: 'ASSIGNMENT' as const,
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
      ...lives.map((s) => {
        const questions = s.questions as unknown as AnyQuestionSnapshot[];
        return {
          classId: s.classId ?? '',
          activityId: s.id,
          type: 'LIVE' as const,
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
      ...exams.map((e) => ({
        classId: e.classId,
        activityId: e.id,
        type: 'PAPER_EXAM' as const,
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
      ...essays.map((e) => ({
        classId: e.classId,
        activityId: e.id,
        type: 'ESSAY_EXAM' as const,
        title: e.title,
        publishedAt: e.publishedAt ?? e.createdAt,
        questionCount: e._count.questions,
        // Bài tự luận chấm theo rubric: points là tổng điểm đã duyệt, grade10 lấy từ bài làm (RB-82).
        results: e.scripts.flatMap((s) =>
          s.accountId === null
            ? []
            : [
                {
                  accountId: s.accountId,
                  correctCount: 0,
                  points: round2(
                    s.answers.reduce(
                      (sum, a) => sum + sumCriterionScores(a.finalScores),
                      0,
                    ),
                  ),
                  grade10: s.grade10 ?? 0,
                },
              ],
        ),
      })),
    ];
  }

  async listMyClasses(
    accountId: string,
  ): Promise<
    { classId: string; className: string; subjectCode: string | null }[]
  > {
    const members = await this.prisma.db.classMember.findMany({
      where: { accountId, removedAt: null, role: 'MEMBER' },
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
