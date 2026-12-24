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
  _count: { select: { participants: { where: { kickedAt: null } } } },
} as const;

const CLOSED_ATTEMPT_STATUSES: AttemptStatus[] = ['SUBMITTED', 'AUTO_CLOSED'];

const assignmentActivityInclude = {
  classroom: { select: { name: true } },
  _count: {
    select: {
      attempts: { where: { status: { in: CLOSED_ATTEMPT_STATUSES } } },
      recipients: true,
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
    const liveWhere = {
      ownerId: filter.ownerId,
      ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
    };
    const assignmentWhere = {
      ownerId: filter.ownerId,
      ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
    };
    const fetchTake = filter.skip + filter.take;
    const wantLive = !filter.type || filter.type === 'LIVE';
    const wantAssignment = !filter.type || filter.type === 'ASSIGNMENT';

    const [liveSessions, liveTotal, assignments, assignmentTotal] =
      await Promise.all([
        wantLive
          ? this.prisma.db.liveSession.findMany({
              where: liveWhere,
              include: liveActivityInclude,
              orderBy: { createdAt: 'desc' },
              take: fetchTake,
            })
          : Promise.resolve([]),
        wantLive
          ? this.prisma.db.liveSession.count({ where: liveWhere })
          : Promise.resolve(0),
        wantAssignment
          ? this.prisma.db.assignment.findMany({
              where: assignmentWhere,
              include: assignmentActivityInclude,
              orderBy: { openedAt: 'desc' },
              take: fetchTake,
            })
          : Promise.resolve([]),
        wantAssignment
          ? this.prisma.db.assignment.count({ where: assignmentWhere })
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

  findLiveWithResults(
    sessionId: string,
  ): Promise<LiveSessionWithResults | null> {
    return this.prisma.db.liveSession.findUnique({
      where: { id: sessionId },
      include: {
        quiz: { select: { title: true } },
        classroom: { select: { name: true, orgId: true } },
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
        classroom: { select: { name: true, orgId: true } },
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
