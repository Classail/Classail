import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AnyQuestionSnapshot } from '@aquora/contracts';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AssignmentListFilter,
  AssignmentListItem,
  AssignmentRecord,
  AssignmentRecipientProgress,
  AssignmentsRepository,
  AssignmentWithProgress,
  AttemptWithAnswers,
  AttemptWithAssignment,
  ClassWithRoster,
  MyAssignmentItem,
  NewAssignment,
  NewAttempt,
  QuizForSnapshot,
  SavedAnswer,
} from './assignments.repository';

// Gợi ý include dùng chung khi viết thân hàm:
//   classroom: { select: { name: true, orgId: true } }
//   attempts: { include: { answers: true } }
// Giao dịch: this.prisma.db.$transaction(async (tx) => { … }). Ghi có điều kiện: updateMany(where …) rồi xem count.

@Injectable()
export class AssignmentsPrismaRepository implements AssignmentsRepository {
  // protected (không phải private) chỉ để tsc (noUnusedLocals) không báo lỗi khi mọi thân hàm còn TODO.
  constructor(protected readonly prisma: PrismaService) {}

  private readonly recipientInclude = {
    account: {
      select: {
        memberships: {
          where: { removedAt: null },
          select: { orgId: true, status: true },
        },
      },
    },
  } as const;

  /**
   * Quiz và câu hỏi phải lấy trong một câu SQL (join) để cùng một snapshot: tách hai câu SELECT thì bản sửa
   * xuất bản giữa hai câu cho tên cũ đi cùng câu hỏi mới (RB-04, SCRUM-104). Đừng đổi sang 'query'.
   */
  findQuizForSnapshot(quizId: string): Promise<QuizForSnapshot | null> {
    return this.prisma.db.quiz.findUnique({
      relationLoadStrategy: 'join',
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

  findClassWithRoster(classId: string): Promise<ClassWithRoster | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: {
        id: true,
        orgId: true,
        ownerId: true,
        name: true,
        archivedAt: true,
        members: {
          where: { removedAt: null },
          select: { accountId: true, account: { select: { name: true } } },
        },
      },
    });
  }

  create(data: NewAssignment): Promise<AssignmentWithProgress> {
    return this.prisma.db.assignment.create({
      data: {
        ownerId: data.ownerId,
        quizId: data.quizId,
        classId: data.classId,
        title: data.title,
        questions: data.questions as unknown as Prisma.InputJsonValue,
        openedAt: data.openedAt,
        recipients: {
          createMany: { data: data.recipients },
        },
      },
      include: {
        classroom: { select: { name: true, orgId: true } },
        recipients: { include: this.recipientInclude },
        attempts: { include: { answers: true } },
      },
    });
  }

  async listByOwner(
    filter: AssignmentListFilter,
  ): Promise<{ items: AssignmentListItem[]; total: number }> {
    const where = {
      ownerId: filter.ownerId,
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? { title: { contains: filter.q, mode: 'insensitive' as const } }
        : {}),
    };
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
      this.prisma.db.assignment.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        include: {
          classroom: { select: { name: true, orgId: true } },
          _count: {
            select: {
              recipients: true,
              attempts: {
                where: { status: { in: ['SUBMITTED', 'AUTO_CLOSED'] } },
              },
            },
          },
        },
      }),
      this.prisma.db.assignment.count({ where }),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<AssignmentRecord | null> {
    return this.prisma.db.assignment.findUnique({
      where: { id },
      include: { classroom: { select: { name: true, orgId: true } } },
    });
  }

  findWithProgress(id: string): Promise<AssignmentWithProgress | null> {
    return this.prisma.db.assignment.findUnique({
      where: { id },
      include: {
        classroom: { select: { name: true, orgId: true } },
        recipients: {
          orderBy: { name: 'asc' },
          include: this.recipientInclude,
        },
        attempts: { include: { answers: true } },
      },
    });
  }

  closeWithAttempts(
    assignmentId: string,
    at: Date,
  ): Promise<AssignmentWithProgress | null> {
    return this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.assignment.updateMany({
        where: { id: assignmentId, status: 'OPEN' },
        data: { status: 'CLOSED', closedAt: at },
      });
      if (updated.count === 0) return null;
      await tx.attempt.updateMany({
        where: { assignmentId, status: 'IN_PROGRESS' },
        data: {
          status: 'AUTO_CLOSED',
          closeReason: 'ASSIGNMENT_CLOSED',
          closedAt: at,
          version: { increment: 1 },
        },
      });
      return tx.assignment.findUnique({
        where: { id: assignmentId },
        include: {
          classroom: { select: { name: true, orgId: true } },
          recipients: {
            orderBy: { name: 'asc' },
            include: this.recipientInclude,
          },
          attempts: { include: { answers: true } },
        },
      });
    });
  }

  listForRecipient(accountId: string): Promise<MyAssignmentItem[]> {
    return this.prisma.db.assignment.findMany({
      where: {
        OR: [
          { classId: null, recipients: { some: { accountId } } },
          {
            classId: { not: null },
            classroom: {
              org: {
                members: {
                  some: {
                    accountId,
                    status: { in: ['PENDING', 'JOINED'] },
                  },
                },
              },
            },
            recipients: {
              some: { accountId },
            },
          },
        ],
      },
      orderBy: { openedAt: 'desc' },
      include: {
        classroom: { select: { name: true, orgId: true } },
        attempts: {
          where: { accountId },
          include: { answers: true },
        },
      },
    });
  }

  findRecipient(
    assignmentId: string,
    accountId: string,
  ): Promise<AssignmentRecipientProgress | null> {
    return this.prisma.db.assignmentRecipient.findUnique({
      where: { assignmentId_accountId: { assignmentId, accountId } },
      include: this.recipientInclude,
    });
  }

  findAttemptOf(
    assignmentId: string,
    accountId: string,
  ): Promise<AttemptWithAnswers | null> {
    return this.prisma.db.attempt.findUnique({
      where: { assignmentId_accountId: { assignmentId, accountId } },
      include: { answers: true },
    });
  }

  startAttempt(data: NewAttempt): Promise<AttemptWithAnswers | null> {
    return this.prisma.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM assignments WHERE id = ${data.assignmentId} FOR UPDATE`;
      const assignment = await tx.assignment.findUnique({
        where: { id: data.assignmentId },
        select: { status: true },
      });
      if (!assignment || assignment.status !== 'OPEN') return null;
      if (data.addRecipient)
        await tx.assignmentRecipient.upsert({
          where: {
            assignmentId_accountId: {
              assignmentId: data.assignmentId,
              accountId: data.accountId,
            },
          },
          update: { name: data.name },
          create: {
            assignmentId: data.assignmentId,
            accountId: data.accountId,
            name: data.name,
          },
        });
      try {
        return await tx.attempt.create({
          data: {
            assignmentId: data.assignmentId,
            accountId: data.accountId,
            startedAt: data.startedAt,
          },
          include: { answers: true },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          const existing = await tx.attempt.findUnique({
            where: {
              assignmentId_accountId: {
                assignmentId: data.assignmentId,
                accountId: data.accountId,
              },
            },
            include: { answers: true },
          });
          if (existing) return existing;
        }
        throw error;
      }
    });
  }

  findAttemptById(attemptId: string): Promise<AttemptWithAssignment | null> {
    return this.prisma.db.attempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: true,
        assignment: {
          include: { classroom: { select: { name: true, orgId: true } } },
        },
      },
    });
  }

  saveAnswerIfVersion(
    attemptId: string,
    questionIndex: number,
    choice: number | null,
    expectedVersion: number,
    at: Date,
    response?: import('@aquora/contracts').AnswerValue | null,
  ): Promise<SavedAnswer | null> {
    return this.prisma.db.$transaction(async (tx) => {
      // Cùng khóa dòng bài giao với closeWithAttempts để save có thứ tự hiệu lực rõ ràng.
      const assignment = await this.lockAssignmentForAttempt(tx, attemptId);
      if (!assignment) return null;

      const updated = await tx.attempt.updateMany({
        where: {
          id: attemptId,
          version: expectedVersion,
          status: 'IN_PROGRESS',
          assignment: { status: 'OPEN' },
        },
        data: { version: { increment: 1 } },
      });
      if (updated.count === 0) return null;
      // undefined: giữ nguyên cột response; null: ghi SQL NULL (Prisma.DbNull) để xoá câu trả lời cũ.
      const answerData = {
        choice,
        updatedAt: at,
        ...(response === undefined
          ? {}
          : {
              response:
                response === null
                  ? Prisma.DbNull
                  : (response as unknown as Prisma.InputJsonValue),
            }),
      };
      await tx.attemptAnswer.upsert({
        where: {
          attemptId_questionIndex: { attemptId, questionIndex },
        },
        update: answerData,
        create: { attemptId, questionIndex, ...answerData },
      });
      return { version: expectedVersion + 1, savedAt: at };
    });
  }

  setCurrentIndex(attemptId: string, currentIndex: number): Promise<void> {
    return this.prisma.db.attempt
      .updateMany({
        where: {
          id: attemptId,
          status: 'IN_PROGRESS',
          assignment: { status: 'OPEN' },
        },
        data: { currentIndex },
      })
      .then(() => undefined);
  }

  submitIfInProgress(
    attemptId: string,
    at: Date,
  ): Promise<AttemptWithAssignment | null> {
    return this.prisma.db.$transaction(async (tx) => {
      // Cùng khóa dòng bài giao với closeWithAttempts để submit không vượt qua mốc đóng.
      const assignment = await this.lockAssignmentForAttempt(tx, attemptId);
      if (!assignment) return null;

      const updated = await tx.attempt.updateMany({
        where: {
          id: attemptId,
          status: 'IN_PROGRESS',
          assignment: { status: 'OPEN' },
        },
        data: {
          status: 'SUBMITTED',
          submittedAt: at,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) return null;
      return tx.attempt.findUnique({
        where: { id: attemptId },
        include: {
          answers: true,
          assignment: {
            include: { classroom: { select: { name: true, orgId: true } } },
          },
        },
      });
    });
  }

  /**
   * Ghi có điều kiện bằng updateMany: mở lại chỉ khớp bài còn CLOSED (khoá dòng như closeWithAttempts, startAttempt nên
   * không chen giữa đóng và bắt đầu lượt, RB-20). Không đụng lượt làm: lượt đã chốt giữ nguyên (RB-105).
   */
  updateSettings(
    assignmentId: string,
    data: { title?: string; reopen: boolean },
  ): Promise<AssignmentWithProgress | null> {
    return this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.assignment.updateMany({
        where: {
          id: assignmentId,
          ...(data.reopen ? { status: 'CLOSED' as const } : {}),
        },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.reopen ? { status: 'OPEN' as const, closedAt: null } : {}),
        },
      });
      if (updated.count === 0) return null;
      return tx.assignment.findUnique({
        where: { id: assignmentId },
        include: {
          classroom: { select: { name: true, orgId: true } },
          recipients: {
            orderBy: { name: 'asc' },
            include: this.recipientInclude,
          },
          attempts: { include: { answers: true } },
        },
      });
    });
  }

  updateSnapshot(
    assignmentId: string,
    mutate: (questions: AnyQuestionSnapshot[]) => AnyQuestionSnapshot[],
  ): Promise<AnyQuestionSnapshot[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-249): $transaction: SELECT … FOR UPDATE bài ${assignmentId}, ${mutate.name || 'mutate'}(questions), assignment.update questions`,
    );
  }

  closeAttemptIfExpired(
    attemptId: string,
    at: Date,
  ): Promise<AttemptWithAssignment | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-280): attempt.updateMany lượt ${attemptId} IN_PROGRESS, deadlineAt ≤ ${at.toISOString()} → AUTO_CLOSED, TIME_UP, rồi đọc lại`,
    );
  }

  recordViolation(
    data: Parameters<AssignmentsRepository['recordViolation']>[0],
  ): ReturnType<AssignmentsRepository['recordViolation']> {
    throw new NotImplementedException(
      `TODO(SCRUM-275): $transaction khoá lượt ${data.attemptId}, ghi attempt_violations ${data.type}, tăng violation_count, chốt VIOLATIONS khi vượt`,
    );
  }

  private async lockAssignmentForAttempt(
    tx: Prisma.TransactionClient,
    attemptId: string,
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT a.id
      FROM assignments AS a
      INNER JOIN attempts AS t ON t.assignment_id = a.id
      WHERE t.id = ${attemptId}
      FOR UPDATE OF a
    `;
    return rows.length > 0;
  }
}
