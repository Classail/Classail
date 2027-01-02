import { Injectable } from '@nestjs/common';
import {
  type AnswerValue,
  type AnyQuestionSnapshot,
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  readAnswerValue,
} from '@classail/contracts';
import type {
  ClassMemberRole,
  Prisma,
  Tournament,
  TournamentParticipant,
  TournamentRound,
} from '../../generated/prisma/client';
import { defaultScorer, type StoredAnswer } from '../../common/scoring';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  JoinTournamentOutcome,
  NewTournament,
  NewTournamentRound,
  StartTournamentRoundData,
  TournamentClass,
  TournamentListItem,
  TournamentPatch,
  TournamentQuiz,
  TournamentRoundResult,
  TournamentRoundSettings,
  TournamentRoundWithLinks,
  TournamentsRepository,
  TournamentWithContent,
} from './tournaments.repository';

const roundInclude = {
  quiz: { select: { title: true } },
  liveSession: { select: { id: true, pin: true, status: true } },
  assignment: { select: { id: true, status: true } },
} as const;

function listInclude(viewerId: string) {
  return {
    _count: { select: { participants: true, rounds: true } },
    classroom: { select: { name: true } },
    hosts: {
      orderBy: { addedAt: 'asc' as const },
      select: { accountId: true, account: { select: { name: true } } },
    },
    participants: {
      where: { accountId: viewerId },
      select: { id: true, name: true, eliminatedAfterRound: true },
      take: 1,
    },
  };
}

function contentInclude(viewerId: string) {
  return {
    ...listInclude(viewerId),
    rounds: {
      orderBy: { roundIndex: 'asc' as const },
      include: roundInclude,
    },
  };
}

function mapListItem<
  T extends {
    participants: {
      id: string;
      name: string;
      eliminatedAfterRound: number | null;
    }[];
  },
>(
  row: T,
): Omit<T, 'participants'> & { viewerEntry: T['participants'][number] | null } {
  const { participants, ...rest } = row;
  return { ...rest, viewerEntry: participants[0] ?? null };
}

function toSnapshots(value: unknown): AnyQuestionSnapshot[] {
  return Array.isArray(value) ? (value as AnyQuestionSnapshot[]) : [];
}

function scoreLiveAnswers(
  questions: readonly AnyQuestionSnapshot[],
  speedScoring: boolean,
  answers: readonly {
    questionIndex: number;
    choice: number | null;
    response?: unknown;
    points: number;
  }[],
): number {
  const choices: StoredAnswer[] = questions.map((_, index) => {
    const row = answers.find((a) => a.questionIndex === index);
    if (!row) return null;
    return readAnswerValue(row.response) ?? row.choice;
  });
  if (!speedScoring) return defaultScorer.score(questions, choices).points;
  let total = 0;
  questions.forEach((question, index) => {
    if (!isGradedType(questionTypeOf(question))) return;
    const stored = choices[index];
    const value: AnswerValue | null | undefined =
      typeof stored === 'number' ? { choice: stored } : stored;
    if (gradeAnswer(question, value) !== 'CORRECT') return;
    const row = answers.find((a) => a.questionIndex === index);
    total += row ? row.points : 100;
  });
  return total;
}

function scoreAssignmentCorrect(
  questions: readonly AnyQuestionSnapshot[],
  answers: readonly {
    questionIndex: number;
    choice: number | null;
    response?: unknown;
  }[],
): number {
  const choices: StoredAnswer[] = questions.map((_, index) => {
    const row = answers.find((a) => a.questionIndex === index);
    if (!row) return null;
    return readAnswerValue(row.response) ?? row.choice;
  });
  return defaultScorer.score(questions, choices).correct;
}

/**
 * Cài đặt Prisma của giải đấu theo phạm vi tổ chức, lớp (BR-31, RB-111 đến RB-113).
 */
@Injectable()
export class TournamentsPrismaRepository implements TournamentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listVisible(query: {
    orgId: string | null;
    viewerId: string;
    classId?: string;
  }): Promise<TournamentListItem[]> {
    const rows = await this.prisma.db.tournament.findMany({
      where: {
        ...(query.classId ? { scope: 'CLASS', classId: query.classId } : {}),
        OR: [
          ...(query.orgId
            ? [{ scope: 'ORG' as const, orgId: query.orgId }]
            : []),
          { scope: 'CLASS', ownerId: query.viewerId },
          { scope: 'CLASS', hosts: { some: { accountId: query.viewerId } } },
          { scope: 'CLASS', classroom: { ownerId: query.viewerId } },
          {
            scope: 'CLASS',
            classroom: {
              members: { some: { accountId: query.viewerId, removedAt: null } },
            },
          },
        ],
      },
      include: listInclude(query.viewerId),
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapListItem);
  }

  async findById(
    id: string,
    viewerId: string,
  ): Promise<TournamentWithContent | null> {
    const row = await this.prisma.db.tournament.findUnique({
      where: { id },
      include: contentInclude(viewerId),
    });
    return row ? mapListItem(row) : null;
  }

  findActiveByCode(code: string): Promise<Tournament | null> {
    return this.prisma.db.tournament.findFirst({
      where: { code, status: { not: 'ENDED' } },
    });
  }

  async create(data: NewTournament): Promise<TournamentWithContent> {
    const row = await this.prisma.db.tournament.create({
      data: {
        ownerId: data.ownerId,
        scope: data.scope,
        orgId: data.orgId,
        classId: data.classId,
        name: data.name,
        description: data.description,
        code: data.code,
        hosts: {
          create: data.hostIds.map((accountId) => ({ accountId })),
        },
      },
      include: contentInclude(data.ownerId),
    });
    return mapListItem(row);
  }

  update(
    id: string,
    patch: TournamentPatch,
    viewerId: string,
  ): Promise<TournamentWithContent> {
    return this.prisma.db.$transaction(async (tx) => {
      if (patch.hostIds !== undefined) {
        await tx.tournamentHost.deleteMany({ where: { tournamentId: id } });
        if (patch.hostIds.length > 0) {
          await tx.tournamentHost.createMany({
            data: patch.hostIds.map((accountId) => ({
              tournamentId: id,
              accountId,
            })),
          });
        }
      }
      const row = await tx.tournament.update({
        where: { id },
        data: {
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
        },
        include: contentInclude(viewerId),
      });
      return mapListItem(row);
    });
  }

  findClass(classId: string): Promise<TournamentClass | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: {
        id: true,
        orgId: true,
        ownerId: true,
        name: true,
        archivedAt: true,
      },
    });
  }

  async isClassMember(
    classId: string,
    accountId: string,
    role?: ClassMemberRole,
  ): Promise<boolean> {
    const found = await this.prisma.db.classMember.findFirst({
      where: { classId, accountId, removedAt: null, ...(role && { role }) },
      select: { accountId: true },
    });
    return found !== null;
  }

  async findOrgTeacherIds(
    orgId: string,
    accountIds: string[],
  ): Promise<string[]> {
    if (accountIds.length === 0) return [];
    const rows = await this.prisma.db.orgMember.findMany({
      where: {
        orgId,
        accountId: { in: accountIds },
        role: 'TEACHER',
        status: 'JOINED',
        removedAt: null,
        account: { kind: 'REGULAR' },
      },
      select: { accountId: true },
    });
    return [
      ...new Set(
        rows
          .map((r) => r.accountId)
          .filter((id): id is string => typeof id === 'string'),
      ),
    ];
  }

  findParticipant(
    tournamentId: string,
    accountId: string,
  ): Promise<TournamentParticipant | null> {
    return this.prisma.db.tournamentParticipant.findUnique({
      where: { tournamentId_accountId: { tournamentId, accountId } },
    });
  }

  findParticipantById(
    participantId: string,
  ): Promise<TournamentParticipant | null> {
    return this.prisma.db.tournamentParticipant.findUnique({
      where: { id: participantId },
    });
  }

  listParticipants(tournamentId: string): Promise<TournamentParticipant[]> {
    return this.prisma.db.tournamentParticipant.findMany({
      where: { tournamentId },
      orderBy: { joinedAt: 'asc' },
    });
  }

  join(
    data: Parameters<TournamentsRepository['join']>[0],
  ): Promise<JoinTournamentOutcome> {
    return this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM tournaments WHERE id = ${data.tournamentId}::uuid FOR UPDATE
      `;
      const existing = await tx.tournamentParticipant.findUnique({
        where: {
          tournamentId_accountId: {
            tournamentId: data.tournamentId,
            accountId: data.accountId,
          },
        },
      });
      if (existing) {
        return { outcome: 'ALREADY_JOINED', participantId: existing.id };
      }
      if (rows[0]?.status !== 'REGISTRATION') {
        return { outcome: 'CLOSED' };
      }
      const current = await tx.tournamentParticipant.findMany({
        where: { tournamentId: data.tournamentId },
        select: { name: true },
      });
      if (current.length >= data.maxPlayers) {
        return { outcome: 'FULL' };
      }
      const name = data.nameFor(current.map((p) => p.name));
      const created = await tx.tournamentParticipant.create({
        data: {
          tournamentId: data.tournamentId,
          accountId: data.accountId,
          name,
        },
      });
      return { outcome: 'JOINED', participantId: created.id };
    });
  }

  async removeParticipant(
    tournamentId: string,
    participantId: string,
  ): Promise<boolean> {
    const result = await this.prisma.db.tournamentParticipant.deleteMany({
      where: {
        id: participantId,
        tournamentId,
        tournament: { status: 'REGISTRATION' },
      },
    });
    return result.count > 0;
  }

  findQuizForRound(quizId: string): Promise<TournamentQuiz | null> {
    return this.prisma.db.quiz.findUnique({
      where: { id: quizId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        title: true,
        questions: { orderBy: { position: 'asc' } },
      },
    });
  }

  async findRoundSettings(roundId: string): Promise<TournamentRoundSettings> {
    const round = await this.prisma.db.tournamentRound.findUnique({
      where: { id: roundId },
      select: { settings: true },
    });
    return (round?.settings as TournamentRoundSettings | null) ?? {};
  }

  addRound(data: NewTournamentRound): Promise<TournamentRound> {
    return this.prisma.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM tournaments WHERE id = ${data.tournamentId}::uuid FOR UPDATE
      `;
      const last = await tx.tournamentRound.findFirst({
        where: { tournamentId: data.tournamentId },
        orderBy: { roundIndex: 'desc' },
        select: { roundIndex: true },
      });
      return tx.tournamentRound.create({
        data: {
          tournamentId: data.tournamentId,
          roundIndex: (last?.roundIndex ?? 0) + 1,
          kind: data.kind,
          quizId: data.quizId,
          settings: data.settings as unknown as Prisma.InputJsonValue,
        },
      });
    });
  }

  startRound(
    data: StartTournamentRoundData,
  ): Promise<TournamentRoundWithLinks | null> {
    return this.prisma.db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM tournaments WHERE id = ${data.tournamentId}::uuid FOR UPDATE
      `;
      const runningCount = await tx.tournamentRound.count({
        where: { tournamentId: data.tournamentId, status: 'RUNNING' },
      });
      if (runningCount > 0) return null;

      const round = await tx.tournamentRound.findUnique({
        where: { id: data.roundId },
      });
      if (!round || round.status !== 'PENDING') return null;

      let liveSessionId: string | null = null;
      let assignmentId: string | null = null;

      if (data.live) {
        // PIN: kiểm tra rảnh trước khi tạo như LiveService.create (repo.isPinInUse, RB-06). Không bắt P2002 ở đây:
        // một câu lệnh lỗi trong giao dịch Postgres huỷ cả giao dịch, lần thử sau sẽ không chạy được nữa.
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const pin = data.live.newPin();
          const inUse = await tx.liveSession.findFirst({
            where: { pin, status: { not: 'ENDED' } },
            select: { id: true },
          });
          if (inUse) continue;
          const session = await tx.liveSession.create({
            data: {
              title: data.title,
              ownerId: data.hostId,
              quizId: round.quizId,
              classId: null,
              kind: 'OPEN',
              advanceMode: data.live.advanceMode,
              questionDuration: data.live.questionDuration,
              speedScoring: data.live.speedScoring,
              pin,
              questions: data.questions as unknown as Prisma.InputJsonValue,
            },
          });
          liveSessionId = session.id;
          break;
        }
        if (!liveSessionId) return null;
      } else if (data.assignment) {
        const assignment = await tx.assignment.create({
          data: {
            ownerId: data.hostId,
            quizId: round.quizId,
            classId: null,
            title: data.title,
            questions: data.questions as unknown as Prisma.InputJsonValue,
            status: 'OPEN',
            openedAt: data.at,
            timeLimitMinutes: data.assignment.timeLimitMinutes,
            antiCheat: data.assignment.antiCheat
              ? (data.assignment.antiCheat as unknown as Prisma.InputJsonValue)
              : undefined,
            recipients: {
              create: data.assignment.recipients.map((r) => ({
                accountId: r.accountId,
                name: r.name,
              })),
            },
          },
        });
        assignmentId = assignment.id;
      }

      if (data.startTournament) {
        await tx.tournament.update({
          where: { id: data.tournamentId },
          data: { status: 'RUNNING', startedAt: data.at },
        });
      }

      return tx.tournamentRound.update({
        where: { id: data.roundId },
        data: {
          status: 'RUNNING',
          startedAt: data.at,
          ...(liveSessionId ? { liveSessionId } : {}),
          ...(assignmentId ? { assignmentId } : {}),
        },
        include: roundInclude,
      });
    });
  }

  finishRound(
    data: Parameters<TournamentsRepository['finishRound']>[0],
  ): Promise<boolean> {
    return this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.tournamentRound.updateMany({
        where: { id: data.roundId, status: 'RUNNING' },
        data: {
          status: 'ENDED',
          endedAt: data.at,
          keepTopN: data.keepTopN,
        },
      });
      if (updated.count === 0) return false;
      if (data.eliminatedParticipantIds.length > 0) {
        await tx.tournamentParticipant.updateMany({
          where: {
            id: { in: data.eliminatedParticipantIds },
            eliminatedAfterRound: null,
          },
          data: { eliminatedAfterRound: data.roundIndex },
        });
      }
      return true;
    });
  }

  async listEndedRoundResults(
    tournamentId: string,
  ): Promise<TournamentRoundResult[]> {
    const rounds = await this.prisma.db.tournamentRound.findMany({
      where: { tournamentId, status: 'ENDED' },
      orderBy: { roundIndex: 'asc' },
      include: {
        liveSession: {
          include: {
            participants: {
              where: { kickedAt: null, accountId: { not: null } },
              include: { answers: true },
            },
          },
        },
        assignment: {
          include: {
            attempts: {
              where: { status: { in: ['SUBMITTED', 'AUTO_CLOSED'] } },
              include: { answers: true },
            },
          },
        },
      },
    });
    return rounds.map((round) => this.toRoundResult(round));
  }

  async findRoundResult(
    roundId: string,
  ): Promise<TournamentRoundResult | null> {
    const round = await this.prisma.db.tournamentRound.findUnique({
      where: { id: roundId },
      include: {
        liveSession: {
          include: {
            participants: {
              where: { kickedAt: null, accountId: { not: null } },
              include: { answers: true },
            },
          },
        },
        assignment: {
          include: {
            attempts: {
              where: { status: { in: ['SUBMITTED', 'AUTO_CLOSED'] } },
              include: { answers: true },
            },
          },
        },
      },
    });
    return round ? this.toRoundResult(round) : null;
  }

  async end(id: string, at: Date): Promise<boolean> {
    const result = await this.prisma.db.tournament.updateMany({
      where: {
        id,
        status: { not: 'ENDED' },
        rounds: { none: { status: 'RUNNING' } },
      },
      data: { status: 'ENDED', endedAt: at },
    });
    return result.count > 0;
  }

  private toRoundResult(round: {
    roundIndex: number;
    kind: TournamentRound['kind'];
    liveSession: {
      questions: Prisma.JsonValue;
      speedScoring: boolean;
      participants: {
        accountId: string | null;
        answers: {
          questionIndex: number;
          choice: number | null;
          response: Prisma.JsonValue;
          points: number;
        }[];
      }[];
    } | null;
    assignment: {
      questions: Prisma.JsonValue;
      attempts: {
        accountId: string;
        answers: {
          questionIndex: number;
          choice: number | null;
          response: Prisma.JsonValue;
        }[];
      }[];
    } | null;
  }): TournamentRoundResult {
    if (round.kind === 'LIVE' && round.liveSession) {
      const questions = toSnapshots(round.liveSession.questions);
      const byAccount = new Map<string, number>();
      for (const participant of round.liveSession.participants) {
        if (!participant.accountId) continue;
        const points = scoreLiveAnswers(
          questions,
          round.liveSession.speedScoring,
          participant.answers,
        );
        const prev = byAccount.get(participant.accountId) ?? 0;
        if (points >= prev) byAccount.set(participant.accountId, points);
      }
      return {
        roundIndex: round.roundIndex,
        kind: round.kind,
        results: [...byAccount.entries()].map(([accountId, value]) => ({
          accountId,
          value,
        })),
      };
    }
    if (round.kind === 'ASSIGNMENT' && round.assignment) {
      const questions = toSnapshots(round.assignment.questions);
      return {
        roundIndex: round.roundIndex,
        kind: round.kind,
        results: round.assignment.attempts.map((attempt) => ({
          accountId: attempt.accountId,
          value: scoreAssignmentCorrect(questions, attempt.answers),
        })),
      };
    }
    return { roundIndex: round.roundIndex, kind: round.kind, results: [] };
  }
}
