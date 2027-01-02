import { Injectable } from '@nestjs/common';
import {
  aggregateViolationCounts,
  type AnswerValue,
  type AnyQuestionSnapshot,
} from '@classail/contracts';
import type { ClassAccessRef } from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AssignmentListFilter,
  AssignmentListItem,
  AssignmentQuestionAnswer,
  AssignmentRecord,
  AssignmentRecipientProgress,
  AssignmentsRepository,
  AssignmentWithProgress,
  AttemptWithAnswers,
  AttemptWithAssignment,
  ClassMembership,
  ClassWithRoster,
  MyAssignmentItem,
  NewAssignment,
  NewAttempt,
  QuizForSnapshot,
  SavedAnswer,
} from './assignments.repository';

// Gợi ý include dùng chung khi viết thân hàm:
//   classroom: CLASSROOM
//   attempts: { include: { _count: { select: { answers: { where: ANSWERED_ANSWER } } } } } (màn theo dõi: chỉ đếm)
//   answers: true (chỉ khi cần chấm hay trả câu trả lời cho người làm)
// Giao dịch: this.prisma.db.$transaction(async (tx) => { … }). Ghi có điều kiện: updateMany(where …) rồi xem count.

/**
 * Dòng câu trả lời còn giá trị: choice khác null hoặc response khác null (bỏ chọn ghi choice null và response
 * NULL). Cùng tiêu chí với toAnswerArray ở mapper; dùng cho _count ở màn theo dõi và thẻ của người học.
 */
const ANSWERED_ANSWER = {
  OR: [{ choice: { not: null } }, { response: { not: Prisma.AnyNull } }],
} satisfies Prisma.AttemptAnswerWhereInput;

const ACTIVE_ADMIN = { role: 'ADMIN', removedAt: null } as const;

/** Chủ nhóm và các Admin: đủ để xét quyền xem và quản lý bài (RB-143). */
const CLASS_ACCESS = {
  ownerId: true,
  members: {
    where: ACTIVE_ADMIN,
    select: { accountId: true, role: true, removedAt: true },
  },
} satisfies Prisma.ClassroomSelect;

const CLASSROOM = {
  select: { name: true, orgId: true, ...CLASS_ACCESS },
} as const;

const OWNER_NAME = { select: { name: true } } as const;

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

  /** Lượt làm cho màn theo dõi T-08: chỉ đếm câu đã trả lời, không tải câu trả lời (RB-30). */
  private readonly attemptProgressInclude = {
    _count: { select: { answers: { where: ANSWERED_ANSWER } } },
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
          select: {
            accountId: true,
            role: true,
            removedAt: true,
            account: { select: { name: true } },
          },
        },
      },
    });
  }

  findClassAccess(classId: string): Promise<ClassAccessRef | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: CLASS_ACCESS,
    });
  }

  findMembership(
    classId: string,
    accountId: string,
  ): Promise<ClassMembership | null> {
    return this.prisma.db.classMember.findUnique({
      where: { classId_accountId: { classId, accountId } },
      select: { role: true, roleSetAt: true },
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
        timeLimitMinutes: data.timeLimitMinutes,
        antiCheat:
          data.antiCheat === null
            ? Prisma.DbNull
            : (data.antiCheat as unknown as Prisma.InputJsonValue),
        openedAt: data.openedAt,
        recipients: {
          createMany: { data: data.recipients },
        },
      },
      include: {
        classroom: CLASSROOM,
        recipients: { include: this.recipientInclude },
        attempts: { include: this.attemptProgressInclude },
      },
    });
  }

  async listByOwner(
    filter: AssignmentListFilter,
  ): Promise<{ items: AssignmentListItem[]; total: number }> {
    const accountId = filter.ownerId;
    const where = {
      ...(filter.wholeClass
        ? {}
        : {
            ownerId: accountId,
            OR: [
              { classId: null },
              { classroom: { ownerId: accountId } },
              {
                classroom: {
                  members: { some: { accountId, ...ACTIVE_ADMIN } },
                },
              },
            ],
          }),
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
          classroom: CLASSROOM,
          owner: OWNER_NAME,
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
      include: {
        classroom: CLASSROOM,
        tournamentRound: { select: { tournamentId: true } },
      },
    });
  }

  async findWithProgress(id: string): Promise<AssignmentWithProgress | null> {
    const assignment = await this.prisma.db.assignment.findUnique({
      where: { id },
      include: {
        classroom: CLASSROOM,
        owner: OWNER_NAME,
        recipients: {
          orderBy: { name: 'asc' },
          include: this.recipientInclude,
        },
        attempts: { include: this.attemptProgressInclude },
      },
    });
    return this.attachViolations(this.prisma.db, assignment);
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
      const closed = await tx.assignment.findUnique({
        where: { id: assignmentId },
        include: {
          classroom: CLASSROOM,
          owner: OWNER_NAME,
          recipients: {
            orderBy: { name: 'asc' },
            include: this.recipientInclude,
          },
          attempts: { include: this.attemptProgressInclude },
        },
      });
      return this.attachViolations(tx, closed);
    });
  }

  /**
   * Thẻ S-01 tải nhẹ: không kéo bản chụp câu hỏi (JSON, có thể hàng chục KB mỗi bài) và câu trả lời của mọi bài
   * từng được giao. Ba câu truy vấn nhỏ: danh sách bài kèm lượt của tôi (chỉ đếm câu đã trả lời); số câu đếm
   * bằng jsonb_array_length ngay trong database; bản chụp và câu trả lời chỉ cho bài CLOSED có lượt (để tính
   * correctCount sau công bố, RB-16).
   */
  async listForRecipient(accountId: string): Promise<MyAssignmentItem[]> {
    const items = await this.prisma.db.assignment.findMany({
      where: { recipients: { some: { accountId } } },
      orderBy: { openedAt: 'desc' },
      select: {
        id: true,
        title: true,
        classId: true,
        status: true,
        openedAt: true,
        timeLimitMinutes: true,
        antiCheat: true,
        classroom: {
          select: {
            name: true,
            orgId: true,
            members: {
              where: { accountId },
              select: { role: true, roleSetAt: true },
            },
          },
        },
        attempts: {
          where: { accountId },
          select: {
            id: true,
            status: true,
            _count: { select: { answers: { where: ANSWERED_ANSWER } } },
          },
        },
      },
    });
    if (items.length === 0) return [];

    const ids = items.map((item) => item.id);
    const counts = await this.prisma.db.$queryRaw<
      Array<{ id: string; questionCount: number }>
    >`
      SELECT id, jsonb_array_length(questions)::int AS "questionCount"
      FROM assignments
      WHERE id IN (${Prisma.join(ids)})
    `;
    const questionCountOf = new Map(
      counts.map((row) => [row.id, row.questionCount]),
    );

    const closedIds = items
      .filter((item) => item.status === 'CLOSED' && item.attempts.length > 0)
      .map((item) => item.id);
    const closed = closedIds.length
      ? await this.prisma.db.assignment.findMany({
          where: { id: { in: closedIds } },
          select: {
            id: true,
            questions: true,
            attempts: {
              where: { accountId },
              select: {
                id: true,
                answers: {
                  select: { questionIndex: true, choice: true, response: true },
                },
              },
            },
          },
        })
      : [];
    const closedOf = new Map(closed.map((item) => [item.id, item]));

    return items.map((item) => {
      const graded = closedOf.get(item.id);
      return {
        id: item.id,
        title: item.title,
        classId: item.classId,
        status: item.status,
        openedAt: item.openedAt,
        classroom: item.classroom && {
          name: item.classroom.name,
          orgId: item.classroom.orgId,
        },
        membership: item.classroom?.members[0],
        timeLimitMinutes: item.timeLimitMinutes,
        antiCheat: item.antiCheat,
        questionCount: questionCountOf.get(item.id) ?? 0,
        questions: graded?.questions ?? null,
        attempts: item.attempts.map((attempt) => ({
          id: attempt.id,
          status: attempt.status,
          answeredCount: attempt._count.answers,
          answers:
            graded?.attempts.find((a) => a.id === attempt.id)?.answers ?? null,
        })),
      };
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
        select: { status: true, classId: true, openedAt: true },
      });
      if (!assignment || assignment.status !== 'OPEN') return null;
      if (assignment.classId) {
        // Khoá dòng thành viên để không chen với đặt Admin: bên kia ghi trước thì bị chặn ở đây, ghi sau thì chốt lượt này.
        const [member] = await tx.$queryRaw<
          Array<{ role: string; roleSetAt: Date | null }>
        >`
          SELECT role::text AS role, role_set_at AS "roleSetAt"
          FROM class_members
          WHERE class_id = ${assignment.classId}::uuid AND account_id = ${data.accountId}::uuid
          FOR SHARE
        `;
        if (
          member &&
          (member.role === 'ADMIN' ||
            (member.roleSetAt && assignment.openedAt < member.roleSetAt))
        )
          throw new AppError(
            'NOT_A_RECIPIENT',
            'Vai trò của bạn trong nhóm vừa đổi nên không làm được bài này.',
          );
      }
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
            deadlineAt: data.deadlineAt,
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
          include: { classroom: CLASSROOM },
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
    response?: AnswerValue | null,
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
      // response thiếu (undefined): giữ nguyên cột; null: xoá câu trả lời đã lưu (ghi NULL, không phải JSON null)
      // để toAnswerArray coi là chưa trả lời và chấm BLANK khi đóng bài (RB-13, RB-15).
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
            include: { classroom: CLASSROOM },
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
      const assignment = await tx.assignment.findUnique({
        where: { id: assignmentId },
        include: {
          classroom: CLASSROOM,
          owner: OWNER_NAME,
          recipients: {
            orderBy: { name: 'asc' },
            include: this.recipientInclude,
          },
          attempts: { include: this.attemptProgressInclude },
        },
      });
      return this.attachViolations(tx, assignment);
    });
  }

  updateSnapshot(
    assignmentId: string,
    mutate: (questions: AnyQuestionSnapshot[]) => AnyQuestionSnapshot[],
  ): Promise<AnyQuestionSnapshot[]> {
    return this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ questions: Prisma.JsonValue }>>`
        SELECT questions FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE
      `;
      if (rows.length === 0)
        throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
      const current = rows[0].questions as unknown as AnyQuestionSnapshot[];
      const next = mutate(current);
      await tx.assignment.update({
        where: { id: assignmentId },
        data: { questions: next as unknown as Prisma.InputJsonValue },
      });
      return next;
    });
  }

  async listQuestionAnswers(
    assignmentId: string,
    questionIndex: number,
  ): Promise<AssignmentQuestionAnswer[]> {
    const rows = await this.prisma.db.attemptAnswer.findMany({
      where: { questionIndex, attempt: { assignmentId } },
      select: {
        choice: true,
        response: true,
        attempt: { select: { accountId: true, status: true } },
      },
    });
    return rows.map((row) => ({
      accountId: row.attempt.accountId,
      attemptStatus: row.attempt.status,
      choice: row.choice,
      response: row.response,
    }));
  }

  closeAttemptIfExpired(
    attemptId: string,
    at: Date,
  ): Promise<AttemptWithAssignment | null> {
    return this.prisma.db.$transaction(async (tx) => {
      // Khoá cùng dòng bài giao với save/submit/close để hết hạn không vượt qua một thao tác đồng thời.
      if (!(await this.lockAssignmentForAttempt(tx, attemptId))) return null;
      const attempt = await tx.attempt.findUnique({
        where: { id: attemptId },
        select: {
          status: true,
          deadlineAt: true,
          assignment: { select: { status: true } },
        },
      });
      if (
        !attempt ||
        attempt.status !== 'IN_PROGRESS' ||
        attempt.assignment.status !== 'OPEN' ||
        !attempt.deadlineAt ||
        attempt.deadlineAt > at
      )
        return null;
      const updated = await tx.attempt.updateMany({
        where: {
          id: attemptId,
          status: 'IN_PROGRESS',
          deadlineAt: { lte: at },
          assignment: { status: 'OPEN' },
        },
        data: {
          status: 'AUTO_CLOSED',
          closeReason: 'TIME_UP',
          closedAt: attempt.deadlineAt,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) return null;
      return tx.attempt.findUnique({
        where: { id: attemptId },
        include: {
          answers: true,
          assignment: {
            include: { classroom: CLASSROOM },
          },
        },
      });
    });
  }

  recordViolation(
    data: Parameters<AssignmentsRepository['recordViolation']>[0],
  ): ReturnType<AssignmentsRepository['recordViolation']> {
    return this.prisma.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM attempts WHERE id = ${data.attemptId} FOR UPDATE`;
      const attempt = await tx.attempt.findUnique({
        where: { id: data.attemptId },
        select: {
          id: true,
          status: true,
          closeReason: true,
          violationCount: true,
          assignment: { select: { status: true } },
        },
      });
      if (!attempt)
        return {
          duplicate: false,
          counted: false,
          violationCount: 0,
          status: 'IN_PROGRESS' as const,
          closeReason: null,
        };

      if (
        attempt.status !== 'IN_PROGRESS' ||
        attempt.assignment.status !== 'OPEN'
      )
        return {
          duplicate: false,
          counted: false,
          violationCount: attempt.violationCount,
          status: attempt.status,
          closeReason: attempt.closeReason,
        };

      const duplicate = await tx.attemptViolation.findUnique({
        where: {
          attemptId_eventId: {
            attemptId: data.attemptId,
            eventId: data.eventId,
          },
        },
        select: { counted: true },
      });
      if (duplicate)
        return {
          duplicate: true,
          counted: false,
          violationCount: attempt.violationCount,
          status: attempt.status,
          closeReason: attempt.closeReason,
        };

      const lastCounted = await tx.attemptViolation.findFirst({
        where: {
          attemptId: data.attemptId,
          type: data.type,
          counted: true,
        },
        orderBy: { occurredAt: 'desc' },
        select: { occurredAt: true },
      });
      const counted = data.isCounted(lastCounted?.occurredAt ?? null);
      await tx.attemptViolation.create({
        data: {
          attemptId: data.attemptId,
          type: data.type,
          eventId: data.eventId,
          counted,
          occurredAt: data.occurredAt,
          clientAt: data.clientAt,
        },
      });

      const violationCount = counted
        ? attempt.violationCount + 1
        : attempt.violationCount;
      const shouldClose =
        counted &&
        data.maxViolations !== null &&
        violationCount > data.maxViolations;
      if (counted) {
        await tx.attempt.update({
          where: { id: data.attemptId },
          data: {
            violationCount,
            ...(shouldClose
              ? {
                  status: 'AUTO_CLOSED',
                  closeReason: 'VIOLATIONS',
                  closedAt: data.occurredAt,
                  version: { increment: 1 },
                }
              : {}),
          },
        });
      }
      return {
        duplicate: false,
        counted,
        violationCount,
        status: shouldClose ? ('AUTO_CLOSED' as const) : attempt.status,
        closeReason: shouldClose
          ? ('VIOLATIONS' as const)
          : attempt.closeReason,
      };
    });
  }

  /**
   * Gom số vi phạm theo từng lượt bằng một truy vấn groupBy khi bài bật chống gian lận (RB-108).
   * Bài không bật `antiCheat` hoặc chưa có lượt thì bỏ qua để giữ nhẹ truy vấn.
   */
  private async attachViolations(
    client: Pick<Prisma.TransactionClient, 'attemptViolation'>,
    assignment: AssignmentWithProgress | null,
  ): Promise<AssignmentWithProgress | null> {
    if (!assignment || !assignment.antiCheat || !assignment.attempts?.length) {
      return assignment;
    }
    const grouped = await client.attemptViolation.groupBy({
      by: ['attemptId', 'type', 'counted'],
      where: {
        attemptId: { in: assignment.attempts.map((attempt) => attempt.id) },
      },
      _count: { _all: true },
    });
    const byAttempt = aggregateViolationCounts(
      grouped.map(({ _count, ...row }) => ({ ...row, count: _count._all })),
    );
    return {
      ...assignment,
      attempts: assignment.attempts.map((attempt) => ({
        ...attempt,
        violations: byAttempt.get(attempt.id) ?? {},
      })),
    };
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
