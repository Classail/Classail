import { Injectable, Optional } from '@nestjs/common';
import {
  LIVE_LIMITS,
  type AnyQuestionSnapshot,
  type AvatarInput,
} from '@classail/contracts';
import { Prisma } from '../../generated/prisma/client';
import type {
  LiveAdvanceMode,
  LiveAnswer,
  LiveParticipant,
  LiveSession,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AppError } from '../../common/errors/app-error';
import type {
  ClassForLive,
  CreateLiveData,
  LiveAnswerData,
  LiveRepository,
  LiveSessionWithQuiz,
  LobbySettingsData,
  NewParticipantData,
  ParticipantProgress,
  ParticipantProgressRow,
  ParticipantWithAnswers,
  QuizForSnapshot,
} from './live.repository';

/**
 * Lỗi vi phạm unique của Prisma (P2002) kèm chuỗi mô tả ràng buộc (meta.target là mảng cột hoặc tên index tuỳ
 * loại index), để repository dịch sang Error có message cố định cho service.
 */
function uniqueViolation(error: unknown): string | null {
  return error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
    ? JSON.stringify(error.meta ?? {})
    : null;
}

const withQuizTitle = {
  quiz: { select: { title: true } },
  classroom: { select: { orgId: true } },
  tournamentRound: { select: { tournamentId: true } },
} as const;

/**
 * Khoá cache dòng phiên (kèm bản chụp quiz) ở Redis (F56, ADR-0008). Mọi máy trong phòng gọi lại REST sau mỗi tín
 * hiệu và đều đọc dòng này, nên cache theo phiên; mọi hàm ghi live_sessions gọi bumpSession.
 */
const SESSION_CACHE = 'live:session';
const SESSION_CACHE_TTL_SECONDS = 30;

/**
 * Người chưa bị loại, chưa ghi xong nhưng đã hết giờ mọi câu còn lại (chế độ tự động). Mỗi câu một điều kiện
 * currentIndex = i và questionStartedAt <= startedBefore[i]; số điều kiện theo số câu, không theo số người.
 */
function timedOutWhere(
  sessionId: string,
  startedBefore: readonly Date[],
): Prisma.LiveParticipantWhereInput {
  return {
    sessionId,
    kickedAt: null,
    finishedAt: null,
    questionStartedAt: { not: null },
    OR: [
      { currentIndex: { gte: startedBefore.length } },
      ...startedBefore.map((cutoff, index) => ({
        currentIndex: index,
        questionStartedAt: { lte: cutoff },
      })),
    ],
  };
}

@Injectable()
export class LivePrismaRepository implements LiveRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  /** Báo cache phiên đã cũ sau khi ghi live_sessions (gọi sau khi giao dịch commit). */
  private async bumpSession(id: string): Promise<void> {
    await this.redis?.bump(SESSION_CACHE, id);
  }

  async hideAnswer(
    sessionId: string,
    participantId: string,
    questionIndex: number,
    hiddenAt: Date | null,
  ) {
    const result = await this.prisma.db.liveAnswer.updateMany({
      where: { participantId, questionIndex, participant: { sessionId } },
      data: { hiddenAt },
    });
    return result.count === 1;
  }

  async listStudents(classId: string) {
    const rows = await this.prisma.db.classMember.findMany({
      where: { classId, removedAt: null, role: 'MEMBER' },
      include: {
        classroom: { select: { orgId: true } },
        account: {
          select: {
            id: true,
            name: true,
            memberships: {
              where: { removedAt: null },
              select: { orgId: true, studentId: true },
            },
          },
        },
      },
      orderBy: { account: { name: 'asc' } },
    });
    return rows.map((row) => ({
      accountId: row.accountId,
      name: row.account.name,
      studentId:
        row.account.memberships.find(
          (member) => member.orgId === row.classroom.orgId,
        )?.studentId ?? null,
    }));
  }

  async findStudent(
    classId: string,
    filter: { studentId: string } | { accountId: string },
  ) {
    const classroom = await this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: { orgId: true },
    });
    if (!classroom) return null;
    const entry = { orgId: classroom.orgId, removedAt: null };
    const member = await this.prisma.db.classMember.findFirst({
      where: {
        classId,
        removedAt: null,
        role: 'MEMBER',
        ...('accountId' in filter
          ? { accountId: filter.accountId }
          : {
              account: {
                memberships: {
                  some: { ...entry, studentId: filter.studentId },
                },
              },
            }),
      },
      select: {
        accountId: true,
        account: {
          select: {
            memberships: { where: entry, select: { studentId: true } },
          },
        },
      },
    });
    return member
      ? {
          accountId: member.accountId,
          studentId: member.account.memberships[0]?.studentId ?? null,
        }
      : null;
  }

  findParticipantByIdentifier(sessionId: string, identifierValue: string) {
    return this.prisma.db.liveParticipant.findFirst({
      where: { sessionId, identifierValue, kickedAt: null },
      include: { answers: true },
    });
  }

  consumeRejoin(
    participantId: string,
    tokenHash: string,
  ): Promise<ParticipantWithAnswers | null> {
    return this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM live_sessions WHERE id = (SELECT session_id FROM live_participants WHERE id = ${participantId}::uuid) FOR UPDATE
      `;
      if (!rows.length || rows[0].status === 'ENDED')
        throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
      const changed = await tx.liveParticipant.updateMany({
        where: {
          id: participantId,
          rejoinAllowedAt: { not: null },
          kickedAt: null,
        },
        data: { rejoinAllowedAt: null, tokenHash },
      });
      return changed.count
        ? tx.liveParticipant.findUnique({
            where: { id: participantId },
            include: { answers: true },
          })
        : null;
    });
  }

  async allowRejoin(
    sessionId: string,
    participantId: string,
    at: Date,
  ): Promise<boolean> {
    const result = await this.prisma.db.liveParticipant.updateMany({
      where: {
        id: participantId,
        sessionId,
        kickedAt: null,
        session: { kind: 'CLASS', status: { not: 'ENDED' } },
      },
      data: { rejoinAllowedAt: at },
    });
    return result.count === 1;
  }

  async matchParticipant(
    sessionId: string,
    participantId: string,
    linkedAccountId: string | null,
    linkedStudentId: string | null,
    at: Date,
  ): Promise<void> {
    let result: { count: number };
    try {
      result = await this.prisma.db.liveParticipant.updateMany({
        where: {
          id: participantId,
          sessionId,
          kickedAt: null,
          session: { kind: 'CLASS', status: 'ENDED' },
        },
        data: {
          linkedAccountId,
          linkedStudentId,
          matchIgnored: !linkedAccountId,
          linkedAt: linkedAccountId ? at : null,
          linkedManually: true,
        },
      });
    } catch (error) {
      // Unique sessionId + linkedAccountId: sinh viên đã gắn với người khác trong phiên.
      if (uniqueViolation(error) !== null) throw new Error('STUDENT_LINKED');
      throw error;
    }
    if (!result.count)
      throw new AppError(
        'LIVE_NOT_ENDED',
        'Chỉ ghép kết quả sau khi phiên kết thúc.',
      );
  }

  /** Một câu SQL (join) cho quiz và câu hỏi để không trộn hai phiên bản (RB-04, SCRUM-104). Đừng đổi sang 'query'. */
  findQuizForSnapshot(quizId: string): Promise<QuizForSnapshot | null> {
    return this.prisma.db.quiz.findUnique({
      relationLoadStrategy: 'join',
      where: { id: quizId },
      include: {
        questions: { orderBy: { position: 'asc' } },
        owner: { select: { suspendedAt: true } },
      },
    });
  }

  findClass(classId: string): Promise<ClassForLive | null> {
    return this.prisma.db.classroom.findUnique({
      where: { id: classId },
      select: {
        id: true,
        orgId: true,
        ownerId: true,
        archivedAt: true,
        liveForm: true,
        members: {
          where: { role: 'ADMIN', removedAt: null },
          select: { accountId: true, role: true, removedAt: true },
        },
      },
    });
  }

  isInClassRoster(classId: string, accountId: string): Promise<boolean> {
    return this.prisma.db.classMember
      .count({
        where: { classId, accountId, removedAt: null, role: 'MEMBER' },
      })
      .then((count) => count > 0);
  }

  isPinInUse(pin: string): Promise<boolean> {
    return this.prisma.db.liveSession
      .count({ where: { pin, status: { not: 'ENDED' } } })
      .then((count) => count > 0);
  }

  createSession(data: CreateLiveData): Promise<LiveSessionWithQuiz> {
    return this.prisma.db.$transaction(async (tx) => {
      // Khoá theo PIN để hai yêu cầu tạo phòng đồng thời không dùng chung một PIN.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${data.pin})) IS NULL AS locked`;
      const inUse = await tx.liveSession.count({
        where: { pin: data.pin, status: { not: 'ENDED' } },
      });
      if (inUse) throw new Error('PIN_IN_USE');
      return tx.liveSession.create({
        data: {
          ownerId: data.ownerId,
          quizId: data.quizId,
          classId: data.classId,
          joinForm: data.joinForm
            ? (data.joinForm as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          title: data.title,
          kind: data.kind,
          advanceMode: data.advanceMode,
          questionDuration: data.questionDuration,
          speedScoring: data.speedScoring ?? false,
          pin: data.pin,
          questions: data.questions as unknown as Prisma.InputJsonValue,
        },
        include: withQuizTitle,
      });
    });
  }

  findTournamentParticipant(
    tournamentId: string,
    accountId: string,
  ): Promise<{ name: string; eliminatedAfterRound: number | null } | null> {
    return this.prisma.db.tournamentParticipant.findUnique({
      where: { tournamentId_accountId: { tournamentId, accountId } },
      select: { name: true, eliminatedAfterRound: true },
    });
  }

  // Mẫu đã làm: một truy vấn, kèm tên quiz. Có Redis thì đọc qua cache theo phiên bản (F56).
  findSessionById(id: string): Promise<LiveSessionWithQuiz | null> {
    const load = () =>
      this.prisma.db.liveSession.findUnique({
        where: { id },
        include: withQuizTitle,
      });
    return this.redis
      ? this.redis.getVersioned(
          SESSION_CACHE,
          id,
          SESSION_CACHE_TTL_SECONDS,
          load,
        )
      : load();
  }

  findSessionByPin(pin: string): Promise<LiveSessionWithQuiz | null> {
    return this.prisma.db.liveSession
      .findFirst({
        where: { pin, status: { not: 'ENDED' } },
        orderBy: { createdAt: 'desc' },
        include: withQuizTitle,
      })
      .then(
        (session) =>
          session ??
          this.prisma.db.liveSession.findFirst({
            where: { pin },
            orderBy: { createdAt: 'desc' },
            include: withQuizTitle,
          }),
      );
  }

  async setHideAvatars(id: string, hideAvatars: boolean): Promise<void> {
    await this.prisma.db.liveSession.update({
      where: { id },
      data: { hideAvatars },
    });
    await this.bumpSession(id);
  }

  findWaitingOpenSession(
    ownerId: string,
    quizId: string,
  ): Promise<Pick<LiveSession, 'id' | 'pin'> | null> {
    return this.prisma.db.liveSession.findFirst({
      where: { ownerId, quizId, kind: 'OPEN', status: 'WAITING' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, pin: true },
    });
  }

  async updateLobbySettings(
    id: string,
    data: LobbySettingsData,
  ): Promise<boolean> {
    const { count } = await this.prisma.db.liveSession.updateMany({
      where: { id, status: 'WAITING' },
      data,
    });
    if (count > 0) await this.bumpSession(id);
    return count > 0;
  }

  async startSession(
    id: string,
    mode: LiveAdvanceMode,
    at: Date,
  ): Promise<boolean> {
    const started = await this.prisma.db.$transaction(async (tx) => {
      // Dùng cùng khoá với vào/loại người để số người không đổi giữa kiểm tra và bắt đầu (RB-08).
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM live_sessions WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (rows[0]?.status !== 'WAITING') return false;
      if (
        (await tx.liveParticipant.count({
          where: { sessionId: id, kickedAt: null },
        })) === 0
      )
        throw new AppError(
          'LIVE_NO_PARTICIPANTS',
          'Cần ít nhất một người tham gia.',
        );
      const result = await tx.liveSession.updateMany({
        where: { id, status: 'WAITING' },
        data: {
          status: 'RUNNING',
          startedAt: at,
          ...(mode === 'TEACHER'
            ? { currentIndex: 0, questionStartedAt: at }
            : {}),
        },
      });
      if (result.count !== 1) return false;
      if (mode === 'AUTO')
        await tx.liveParticipant.updateMany({
          where: { sessionId: id, kickedAt: null },
          data: { currentIndex: 0, questionStartedAt: at },
        });
      return true;
    });
    if (started) await this.bumpSession(id);
    return started;
  }

  async openNextQuestion(
    id: string,
    fromIndex: number,
    at: Date,
  ): Promise<boolean> {
    const result = await this.prisma.db.liveSession.updateMany({
      where: { id, status: 'RUNNING', currentIndex: fromIndex },
      data: { currentIndex: fromIndex + 1, questionStartedAt: at },
    });
    if (result.count === 1) await this.bumpSession(id);
    return result.count === 1;
  }

  async endSession(
    id: string,
    endedEarly: boolean,
    at: Date,
  ): Promise<boolean> {
    const result = await this.prisma.db.liveSession.updateMany({
      where: { id, status: { in: ['WAITING', 'RUNNING'] } },
      data: { status: 'ENDED', endedAt: at, endedEarly },
    });
    if (result.count === 1) await this.bumpSession(id);
    return result.count === 1;
  }

  listActiveParticipants(sessionId: string): Promise<ParticipantWithAnswers[]> {
    return this.prisma.db.liveParticipant.findMany({
      where: { sessionId, kickedAt: null },
      orderBy: { joinedAt: 'asc' },
      include: { answers: true },
    });
  }

  listActiveProgress(sessionId: string): Promise<ParticipantProgressRow[]> {
    return this.prisma.db.liveParticipant.findMany({
      where: { sessionId, kickedAt: null },
      orderBy: { joinedAt: 'asc' },
      select: {
        id: true,
        currentIndex: true,
        questionStartedAt: true,
        finishedAt: true,
        kickedAt: true,
      },
    });
  }

  countActiveParticipants(sessionId: string): Promise<number> {
    return this.prisma.db.liveParticipant.count({
      where: { sessionId, kickedAt: null },
    });
  }

  listNames(sessionId: string): Promise<string[]> {
    return this.prisma.db.liveParticipant
      .findMany({
        where: { sessionId, kickedAt: null },
        select: { name: true },
      })
      .then((rows) => rows.map((row) => row.name));
  }

  findParticipant(
    sessionId: string,
    participantId: string,
  ): Promise<LiveParticipant | null> {
    return this.prisma.db.liveParticipant.findFirst({
      where: { id: participantId, sessionId },
    });
  }

  findParticipantByTokenHash(
    tokenHash: string,
  ): Promise<ParticipantWithAnswers | null> {
    return this.prisma.db.liveParticipant.findUnique({
      where: { tokenHash },
      include: { answers: true },
    });
  }

  findParticipantByAccount(
    sessionId: string,
    accountId: string,
  ): Promise<ParticipantWithAnswers | null> {
    return this.prisma.db.liveParticipant.findFirst({
      where: { sessionId, accountId, kickedAt: null },
      include: { answers: true },
    });
  }

  async addParticipant(
    data: NewParticipantData,
  ): Promise<ParticipantWithAnswers> {
    try {
      return await this.insertParticipant(data);
    } catch (error) {
      const violated = uniqueViolation(error);
      if (violated === null) throw error;
      if (violated.includes('linked_account'))
        throw new Error('STUDENT_LINKED');
      if (violated.includes('identifier')) throw new Error('IDENTIFIER_IN_USE');
      // Còn lại là live_participants_active_name_key (sessionId + name của người chưa bị loại).
      throw new Error('NAME_IN_USE');
    }
  }

  private insertParticipant(
    data: NewParticipantData,
  ): Promise<ParticipantWithAnswers> {
    return this.prisma.db.$transaction(async (tx) => {
      // Khoá phiên để thao tác vào phòng và bắt đầu không vượt qua nhau.
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM live_sessions WHERE id = ${data.sessionId}::uuid FOR UPDATE
      `;
      if (rows[0]?.status !== 'WAITING') throw new Error('LIVE_JOIN_CLOSED');
      if (data.accountId && !data.identifierValue) {
        const existing = await tx.liveParticipant.findFirst({
          where: {
            sessionId: data.sessionId,
            accountId: data.accountId,
            kickedAt: null,
          },
        });
        if (existing) {
          return tx.liveParticipant.update({
            where: { id: existing.id },
            data: { tokenHash: data.tokenHash },
            include: { answers: true },
          });
        }
      }
      // Tối đa 120 người chưa bị loại mỗi phòng (RB-100). Dòng phiên đang bị khoá nên đếm và thêm không bị
      // vượt qua nhau khi nhiều người vào cùng lúc.
      const joined = await tx.liveParticipant.count({
        where: { sessionId: data.sessionId, kickedAt: null },
      });
      if (joined >= LIVE_LIMITS.maxParticipants)
        throw new AppError(
          'LIVE_ROOM_FULL',
          `Phòng đã đủ ${LIVE_LIMITS.maxParticipants} người, không vào thêm được.`,
        );
      return tx.liveParticipant.create({
        data: {
          sessionId: data.sessionId,
          accountId: data.accountId,
          name: data.name,
          avatar: data.avatar as unknown as Prisma.InputJsonValue,
          tokenHash: data.tokenHash,
          formAnswers: data.formAnswers
            ? (data.formAnswers as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          identifierValue: data.identifierValue,
          linkedAccountId: data.linkedAccountId,
          linkedStudentId: data.linkedStudentId,
          linkedAt: data.linkedAt,
        },
        include: { answers: true },
      });
    });
  }

  replaceToken(participantId: string, tokenHash: string): Promise<void> {
    return this.prisma.db.liveParticipant
      .update({ where: { id: participantId }, data: { tokenHash } })
      .then(() => undefined);
  }

  updateAvatar(
    participantId: string,
    avatar: AvatarInput,
  ): Promise<ParticipantWithAnswers> {
    return this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM live_sessions
        WHERE id = (SELECT session_id FROM live_participants WHERE id = ${participantId}::uuid)
        FOR UPDATE
      `;
      if (rows[0]?.status !== 'WAITING') throw new Error('LIVE_AVATAR_CLOSED');
      const participant = await tx.liveParticipant.findUnique({
        where: { id: participantId },
      });
      if (!participant || participant.kickedAt)
        throw new AppError('PARTICIPANT_KICKED', 'Bạn đã bị loại khỏi phòng.');
      return tx.liveParticipant.update({
        where: { id: participantId },
        data: { avatar: avatar as unknown as Prisma.InputJsonValue },
        include: { answers: true },
      });
    });
  }

  kickParticipant(participantId: string, at: Date): Promise<void> {
    return this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM live_sessions
        WHERE id = (SELECT session_id FROM live_participants WHERE id = ${participantId}::uuid)
        FOR UPDATE
      `;
      if (rows[0]?.status !== 'WAITING') throw new Error('LIVE_KICK_CLOSED');
      await tx.liveParticipant.updateMany({
        where: { id: participantId, kickedAt: null },
        data: { kickedAt: at },
      });
    });
  }

  removeParticipant(participantId: string): Promise<void> {
    return this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status FROM live_sessions
        WHERE id = (SELECT session_id FROM live_participants WHERE id = ${participantId}::uuid)
        FOR UPDATE
      `;
      if (rows[0]?.status !== 'WAITING') throw new Error('LIVE_LEAVE_CLOSED');
      await tx.liveParticipant.deleteMany({
        where: { id: participantId, kickedAt: null },
      });
    });
  }

  moveParticipant(
    participantId: string,
    fromIndex: number,
    next: ParticipantProgress,
  ): Promise<boolean> {
    return this.prisma.db.liveParticipant
      .updateMany({
        where: { id: participantId, currentIndex: fromIndex },
        data: {
          currentIndex: next.currentIndex,
          questionStartedAt: next.questionStartedAt,
          finishedAt: next.finishedAt,
        },
      })
      .then((r) => r.count === 1);
  }

  countUnfinished(sessionId: string): Promise<number> {
    return this.prisma.db.liveParticipant.count({
      where: { sessionId, kickedAt: null, finishedAt: null },
    });
  }

  countTimedOut(
    sessionId: string,
    startedBefore: readonly Date[],
  ): Promise<number> {
    return this.prisma.db.liveParticipant.count({
      where: timedOutWhere(sessionId, startedBefore),
    });
  }

  finishTimedOut(
    sessionId: string,
    startedBefore: readonly Date[],
    at: Date,
  ): Promise<number> {
    return this.prisma.db.liveParticipant
      .updateMany({
        where: timedOutWhere(sessionId, startedBefore),
        data: {
          currentIndex: startedBefore.length,
          questionStartedAt: null,
          finishedAt: at,
        },
      })
      .then((r) => r.count);
  }

  countAnswers(sessionId: string, questionIndex: number): Promise<number> {
    return this.prisma.db.liveAnswer.count({
      where: { questionIndex, participant: { sessionId, kickedAt: null } },
    });
  }

  listAnswers(sessionId: string, questionIndex: number): Promise<LiveAnswer[]> {
    return this.prisma.db.liveAnswer.findMany({
      where: { questionIndex, participant: { sessionId, kickedAt: null } },
      orderBy: { answeredAt: 'asc' },
    });
  }

  insertAnswerIfAbsent(
    data: LiveAnswerData,
  ): Promise<{ answer: LiveAnswer; created: boolean }> {
    return this.prisma.db.$transaction(async (tx) => {
      // Khoá phiên trước khi kiểm hạn để chuyển câu/kết thúc không xen vào giữa kiểm và ghi.
      const sessions = await tx.$queryRaw<
        Array<{
          status: string;
          advance_mode: string;
          current_index: number | null;
          question_started_at: Date | null;
          question_duration: number;
        }>
      >`
        SELECT status, advance_mode, current_index, question_started_at, question_duration
        FROM live_sessions
        WHERE id = (SELECT session_id FROM live_participants WHERE id = ${data.participantId}::uuid)
        FOR UPDATE
      `;
      const key = {
        participantId_questionIndex: {
          participantId: data.participantId,
          questionIndex: data.questionIndex,
        },
      };
      const previous = await tx.liveAnswer.findUnique({ where: key });
      if (previous) return { answer: previous, created: false };
      const session = sessions[0];
      if (!session || session.status !== 'RUNNING')
        throw new AppError('ANSWER_LOCKED', 'Phiên không còn nhận đáp án.');
      const participants = await tx.$queryRaw<
        Array<{
          current_index: number;
          question_started_at: Date | null;
          kicked_at: Date | null;
        }>
      >`
        SELECT current_index, question_started_at, kicked_at
        FROM live_participants WHERE id = ${data.participantId}::uuid FOR UPDATE
      `;
      const participant = participants[0];
      const index =
        session.advance_mode === 'AUTO'
          ? participant?.current_index
          : session.current_index;
      const startedAt =
        session.advance_mode === 'AUTO'
          ? participant?.question_started_at
          : session.question_started_at;
      if (
        !participant ||
        participant.kicked_at ||
        index !== data.questionIndex ||
        !startedAt ||
        data.answeredAt.getTime() >=
          startedAt.getTime() + session.question_duration * 1000
      )
        throw new AppError(
          'ANSWER_LOCKED',
          'Câu hỏi đã khoá hoặc chưa được mở.',
        );
      const answer = await tx.liveAnswer.create({
        data: {
          ...data,
          ...(data.response !== null && data.response !== undefined
            ? { response: data.response as unknown as Prisma.InputJsonValue }
            : {}),
        } as Prisma.LiveAnswerUncheckedCreateInput,
      });
      return { answer, created: true };
    });
  }

  async applyAcceptedAnswer(
    sessionId: string,
    questionIndex: number,
    mutate: (questions: AnyQuestionSnapshot[]) => AnyQuestionSnapshot[],
    regrade: (
      question: AnyQuestionSnapshot,
      answer: LiveAnswer,
    ) => { correct: boolean | null; points: number },
  ): Promise<{
    questions: AnyQuestionSnapshot[];
    improved: { participantId: string; accountId: string | null }[];
  }> {
    const result = await this.prisma.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ status: string; questions: Prisma.JsonValue }>
      >`
        SELECT status, questions FROM live_sessions WHERE id = ${sessionId}::uuid FOR UPDATE
      `;
      if (rows.length === 0)
        throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
      if (rows[0].status !== 'ENDED')
        throw new AppError(
          'LIVE_NOT_ENDED',
          'Chỉ chấm lại được sau khi phiên kết thúc.',
        );
      const current = rows[0].questions as unknown as AnyQuestionSnapshot[];
      const next = mutate(current);
      await tx.liveSession.update({
        where: { id: sessionId },
        data: { questions: next as unknown as Prisma.InputJsonValue },
      });
      const updatedQuestion = next[questionIndex];
      const answers = await tx.liveAnswer.findMany({
        where: {
          questionIndex,
          participant: { sessionId, kickedAt: null },
        },
        include: {
          participant: {
            select: { id: true, accountId: true, linkedAccountId: true },
          },
        },
      });
      const improved: { participantId: string; accountId: string | null }[] =
        [];
      for (const row of answers) {
        const graded = regrade(updatedQuestion, row);
        if (graded.correct !== row.correct || graded.points !== row.points) {
          await tx.liveAnswer.update({
            where: {
              participantId_questionIndex: {
                participantId: row.participantId,
                questionIndex: row.questionIndex,
              },
            },
            data: { correct: graded.correct, points: graded.points },
          });
        }
        if (row.correct !== true && graded.correct === true) {
          improved.push({
            participantId: row.participantId,
            accountId:
              row.participant.linkedAccountId ??
              row.participant.accountId ??
              null,
          });
        }
      }
      return { questions: next, improved };
    });
    await this.bumpSession(sessionId);
    return result;
  }
}
