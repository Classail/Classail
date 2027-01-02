import { Injectable } from '@nestjs/common';
import { aggregateViolationCounts } from '@classail/contracts';
import type { AttemptStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  ActivityListFilter,
  ActivityRecord,
  AssignmentWithResults,
  HistoryFilter,
  HistoryRecord,
  LiveSessionWithResults,
  ReportsRepository,
} from './reports.repository';

// Chỉ đọc: không có lệnh create, update, delete trong tệp này. Không select email ở bất kỳ quan hệ nào (RB-29).

const liveActivityInclude = {
  quiz: { select: { title: true } },
  classroom: { select: { name: true } },
  owner: { select: { name: true } },
  _count: { select: { participants: { where: { kickedAt: null } } } },
} as const;

const CLOSED_ATTEMPT_STATUSES: AttemptStatus[] = ['SUBMITTED', 'AUTO_CLOSED'];

const assignmentActivityInclude = {
  classroom: { select: { name: true } },
  owner: { select: { name: true } },
  _count: {
    select: {
      attempts: { where: { status: { in: CLOSED_ATTEMPT_STATUSES } } },
      recipients: true,
    },
  },
} as const;

const ACTIVE_ADMIN = { role: 'ADMIN', removedAt: null } as const;

/** Lớp kèm Chủ nhóm và Admin, đủ để xét quyền xem báo cáo (RB-143). */
const reportClassroom = {
  select: {
    name: true,
    orgId: true,
    ownerId: true,
    members: {
      where: ACTIVE_ADMIN,
      select: { accountId: true, role: true, removedAt: true },
    },
  },
} as const;

/** Mốc thời gian dùng để trộn hai bảng hoạt động, mới nhất trước; trùng mốc thì so id cho ổn định. */
function activityMoment(item: ActivityRecord): {
  at: number;
  id: string;
} {
  return item.type === 'LIVE'
    ? { at: item.live.createdAt.getTime(), id: item.live.id }
    : { at: item.assignment.openedAt.getTime(), id: item.assignment.id };
}

function historyMoment(item: HistoryRecord): { at: number; id: string } {
  return item.type === 'ASSIGNMENT'
    ? { at: item.attempt.startedAt.getTime(), id: item.attempt.id }
    : { at: item.participation.joinedAt.getTime(), id: item.participation.id };
}

function newestFirst(
  a: { at: number; id: string },
  b: { at: number; id: string },
): number {
  return b.at - a.at || a.id.localeCompare(b.id);
}

@Injectable()
export class ReportsPrismaRepository implements ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listActivitiesByOwner(
    filter: ActivityListFilter,
  ): Promise<{ items: ActivityRecord[]; total: number }> {
    const q = filter.q?.trim();
    const managedClass = {
      OR: [
        { ownerId: filter.ownerId },
        { members: { some: { accountId: filter.ownerId, ...ACTIVE_ADMIN } } },
      ],
    };
    // Dùng chung cho hai bảng: live_sessions và assignments cùng có ownerId, classId, title.
    const where = {
      ...(filter.classId
        ? { classId: filter.classId, classroom: managedClass }
        : {
            ownerId: filter.ownerId,
            OR: [{ classId: null }, { classroom: managedClass }],
          }),
      ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
    };
    const fetchTake = filter.skip + filter.take;
    const wantLive = !filter.type || filter.type === 'LIVE';
    const wantAssignment = !filter.type || filter.type === 'ASSIGNMENT';

    const [liveSessions, liveTotal, assignments, assignmentTotal] =
      await Promise.all([
        wantLive
          ? this.prisma.db.liveSession.findMany({
              where,
              include: liveActivityInclude,
              orderBy: { createdAt: 'desc' },
              take: fetchTake,
            })
          : Promise.resolve([]),
        wantLive
          ? this.prisma.db.liveSession.count({ where })
          : Promise.resolve(0),
        wantAssignment
          ? this.prisma.db.assignment.findMany({
              where,
              include: assignmentActivityInclude,
              orderBy: { openedAt: 'desc' },
              take: fetchTake,
            })
          : Promise.resolve([]),
        wantAssignment
          ? this.prisma.db.assignment.count({ where })
          : Promise.resolve(0),
      ]);

    const items: ActivityRecord[] = [
      ...liveSessions.map((live): ActivityRecord => ({ type: 'LIVE', live })),
      ...assignments.map((assignment): ActivityRecord => ({
        type: 'ASSIGNMENT',
        assignment,
      })),
    ];
    items.sort((a, b) => newestFirst(activityMoment(a), activityMoment(b)));

    return {
      items: items.slice(filter.skip, filter.skip + filter.take),
      total: liveTotal + assignmentTotal,
    };
  }

  /**
   * Lượt đọc phiên kèm kết quả đang chạy và lượt đang xếp hàng, theo phiên. Lúc phiên kết thúc cả phòng (tới 120 máy
   * và màn chiếu) gọi bảng xếp hạng gần như cùng lúc, mỗi lượt là một truy vấn kéo mọi người tham gia và mọi đáp án.
   * Request tới khi đang có lượt đọc thì không dùng kết quả của lượt đó (nó bắt đầu trước khi request tới, có thể
   * trước một lần chấm lại hay trước lúc phiên kết thúc) mà chờ nó xong rồi dùng chung MỘT lượt đọc kế tiếp. Cả đợt
   * còn tối đa hai truy vấn, và mọi nơi gọi đều nhận dữ liệu đọc sau lúc mình gọi (RB-104, RB-28).
   */
  private readonly liveResultsLoading = new Map<
    string,
    {
      running: Promise<LiveSessionWithResults | null>;
      queued: Promise<LiveSessionWithResults | null> | null;
    }
  >();

  findLiveWithResults(
    sessionId: string,
  ): Promise<LiveSessionWithResults | null> {
    const slot = this.liveResultsLoading.get(sessionId);
    if (!slot) return this.runLiveResults(sessionId);
    slot.queued ??= slot.running
      .then(
        () => undefined,
        () => undefined,
      )
      .then(() => this.runLiveResults(sessionId));
    return slot.queued;
  }

  /** Chạy một lượt đọc và ghi nhận là lượt đang chạy của phiên cho tới khi xong. */
  private runLiveResults(
    sessionId: string,
  ): Promise<LiveSessionWithResults | null> {
    const running = this.loadLiveWithResults(sessionId);
    const slot = { running, queued: null };
    this.liveResultsLoading.set(sessionId, slot);
    const clear = () => {
      if (this.liveResultsLoading.get(sessionId) === slot)
        this.liveResultsLoading.delete(sessionId);
    };
    running.then(clear, clear);
    return running;
  }

  // async: bọc PrismaPromise (chỉ chạy truy vấn khi có nơi chờ) thành Promise thường, chạy đúng một lần.
  private async loadLiveWithResults(
    sessionId: string,
  ): Promise<LiveSessionWithResults | null> {
    return this.prisma.db.liveSession.findUnique({
      where: { id: sessionId },
      include: {
        quiz: { select: { title: true } },
        classroom: reportClassroom,
        participants: {
          orderBy: { joinedAt: 'asc' },
          include: { answers: { orderBy: { questionIndex: 'asc' } } },
        },
      },
    });
  }

  async findAssignmentWithResults(
    assignmentId: string,
  ): Promise<AssignmentWithResults | null> {
    const assignment = await this.prisma.db.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        classroom: reportClassroom,
        recipients: true,
        attempts: {
          include: {
            answers: { orderBy: { questionIndex: 'asc' } },
            account: { select: { name: true } },
          },
        },
      },
    });
    if (!assignment || !assignment.antiCheat || !assignment.attempts.length) {
      return assignment;
    }
    const grouped = await this.prisma.db.attemptViolation.groupBy({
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

  async listHistoryByAccount(
    filter: HistoryFilter,
  ): Promise<{ items: HistoryRecord[]; total: number }> {
    const fetchTake = filter.skip + filter.take;
    const liveWhere = {
      OR: [
        {
          session: { kind: 'CLASS' as const },
          linkedAccountId: filter.accountId,
        },
        { session: { kind: 'OPEN' as const }, accountId: filter.accountId },
      ],
      session: { status: 'ENDED' as const },
    };

    const [attempts, attemptTotal, participations, participationTotal] =
      await Promise.all([
        this.prisma.db.attempt.findMany({
          where: { accountId: filter.accountId },
          include: {
            answers: { orderBy: { questionIndex: 'asc' } },
            assignment: {
              select: {
                id: true,
                title: true,
                questions: true,
                status: true,
                closedAt: true,
                classroom: { select: { name: true } },
              },
            },
          },
          orderBy: { startedAt: 'desc' },
          take: fetchTake,
        }),
        this.prisma.db.attempt.count({
          where: { accountId: filter.accountId },
        }),
        this.prisma.db.liveParticipant.findMany({
          where: liveWhere,
          include: {
            answers: { orderBy: { questionIndex: 'asc' } },
            session: {
              select: {
                id: true,
                title: true,
                questions: true,
                status: true,
                endedAt: true,
                speedScoring: true,
                quiz: { select: { title: true } },
                classroom: { select: { name: true } },
              },
            },
          },
          orderBy: { joinedAt: 'desc' },
          take: fetchTake,
        }),
        this.prisma.db.liveParticipant.count({ where: liveWhere }),
      ]);

    const items: HistoryRecord[] = [
      ...attempts.map((attempt): HistoryRecord => ({
        type: 'ASSIGNMENT',
        attempt,
      })),
      ...participations.map((participation): HistoryRecord => ({
        type: 'LIVE',
        participation,
      })),
    ];
    items.sort((a, b) => newestFirst(historyMoment(a), historyMoment(b)));

    return {
      items: items.slice(filter.skip, filter.skip + filter.take),
      total: attemptTotal + participationTotal,
    };
  }
}
