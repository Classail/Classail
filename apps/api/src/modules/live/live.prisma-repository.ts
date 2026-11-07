import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AvatarInput } from '@aquora/contracts';
import type {
  LiveAdvanceMode,
  LiveAnswer,
  LiveParticipant,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  ClassForLive,
  CreateLiveData,
  LiveAnswerData,
  LiveRepository,
  LiveSessionWithQuiz,
  NewParticipantData,
  ParticipantProgress,
  ParticipantWithAnswers,
  QuizForSnapshot,
} from './live.repository';

const withQuizTitle = { quiz: { select: { title: true } } } as const;

@Injectable()
export class LivePrismaRepository implements LiveRepository {
  constructor(private readonly prisma: PrismaService) {}

  findQuizForSnapshot(quizId: string): Promise<QuizForSnapshot | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findUnique quiz ${quizId} kèm questions orderBy position asc`,
    );
  }

  findClass(classId: string): Promise<ClassForLive | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findUnique classroom ${classId}, select id, orgId, ownerId, archivedAt`,
    );
  }

  isInClassRoster(classId: string, accountId: string): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): count classMember where classId ${classId}, accountId ${accountId}, removedAt null; > 0 thì true`,
    );
  }

  isPinInUse(pin: string): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): count liveSession where pin ${pin} và status khác ENDED (dùng index pin, status); > 0 thì true`,
    );
  }

  createSession(data: CreateLiveData): Promise<LiveSessionWithQuiz> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): create liveSession của ${data.ownerId} từ quiz ${data.quizId} (${data.kind}, lớp ${data.classId ?? 'không'}, ${data.advanceMode}, ${data.questionDuration} giây, PIN ${data.pin}, ${data.questions.length} câu chụp vào cột questions, tên "${data.title}" vào cột title)`,
    );
  }

  // Mẫu đã làm: một truy vấn, kèm tên quiz.
  findSessionById(id: string): Promise<LiveSessionWithQuiz | null> {
    return this.prisma.db.liveSession.findUnique({
      where: { id },
      include: withQuizTitle,
    });
  }

  findSessionByPin(pin: string): Promise<LiveSessionWithQuiz | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findFirst liveSession where pin ${pin} và status khác ENDED; không có thì findFirst pin ${pin} orderBy createdAt desc; include quiz.title`,
    );
  }

  setHideAvatars(id: string, hideAvatars: boolean): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): update liveSession ${id} set hideAvatars = ${hideAvatars}`,
    );
  }

  startSession(id: string, mode: LiveAdvanceMode, at: Date): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): trong một giao dịch, updateMany liveSession ${id} where status WAITING set RUNNING, startedAt ${at.toISOString()} (count 0 thì trả false); ${mode} = TEACHER: currentIndex 0, questionStartedAt ${at.toISOString()}; AUTO: updateMany liveParticipant chưa bị loại set currentIndex 0, questionStartedAt ${at.toISOString()}`,
    );
  }

  openNextQuestion(id: string, fromIndex: number, at: Date): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): updateMany liveSession ${id} where status RUNNING, currentIndex ${fromIndex} set currentIndex ${fromIndex + 1}, questionStartedAt ${at.toISOString()}; trả count === 1`,
    );
  }

  endSession(id: string, endedEarly: boolean, at: Date): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): updateMany liveSession ${id} where status in (WAITING, RUNNING) set ENDED, endedAt ${at.toISOString()}, endedEarly ${endedEarly}; trả count === 1`,
    );
  }

  listActiveParticipants(sessionId: string): Promise<ParticipantWithAnswers[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findMany liveParticipant where sessionId ${sessionId}, kickedAt null, orderBy joinedAt asc, include answers`,
    );
  }

  countActiveParticipants(sessionId: string): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): count liveParticipant where sessionId ${sessionId}, kickedAt null`,
    );
  }

  listNames(sessionId: string): Promise<string[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findMany liveParticipant where sessionId ${sessionId} (kể cả đã bị loại), select name, trả mảng tên`,
    );
  }

  findParticipant(
    sessionId: string,
    participantId: string,
  ): Promise<LiveParticipant | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findFirst liveParticipant where id ${participantId}, sessionId ${sessionId}`,
    );
  }

  findParticipantByTokenHash(
    tokenHash: string,
  ): Promise<ParticipantWithAnswers | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findUnique liveParticipant where tokenHash (${tokenHash.length} ký tự hex), include answers`,
    );
  }

  findParticipantByAccount(
    sessionId: string,
    accountId: string,
  ): Promise<ParticipantWithAnswers | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): findFirst liveParticipant where sessionId ${sessionId}, accountId ${accountId}, kickedAt null, include answers`,
    );
  }

  addParticipant(data: NewParticipantData): Promise<ParticipantWithAnswers> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): create liveParticipant "${data.name}" vào phiên ${data.sessionId} (tài khoản ${data.accountId ?? 'khách'}, nhân vật ${data.avatar.skin}, tokenHash), include answers; để lỗi P2002 (trùng tên) nổi lên cho service`,
    );
  }

  replaceToken(participantId: string, tokenHash: string): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): update liveParticipant ${participantId} set tokenHash mới (${tokenHash.length} ký tự hex)`,
    );
  }

  updateAvatar(
    participantId: string,
    avatar: AvatarInput,
  ): Promise<ParticipantWithAnswers> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): update liveParticipant ${participantId} set avatar ${avatar.skin}/${avatar.color}/${avatar.accessory}, include answers`,
    );
  }

  kickParticipant(participantId: string, at: Date): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): updateMany liveParticipant ${participantId} where kickedAt null set kickedAt ${at.toISOString()}`,
    );
  }

  moveParticipant(
    participantId: string,
    fromIndex: number,
    next: ParticipantProgress,
  ): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): updateMany liveParticipant ${participantId} where currentIndex ${fromIndex} set currentIndex ${next.currentIndex}, questionStartedAt ${next.questionStartedAt?.toISOString() ?? 'null'}, finishedAt ${next.finishedAt?.toISOString() ?? 'null'}; trả count === 1`,
    );
  }

  countUnfinished(sessionId: string): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): count liveParticipant where sessionId ${sessionId}, kickedAt null, finishedAt null`,
    );
  }

  countAnswers(sessionId: string, questionIndex: number): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): count liveAnswer where questionIndex ${questionIndex}, participant { sessionId ${sessionId}, kickedAt null }`,
    );
  }

  insertAnswerIfAbsent(
    data: LiveAnswerData,
  ): Promise<{ answer: LiveAnswer; created: boolean }> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): create liveAnswer (${data.participantId}, câu ${data.questionIndex}, chọn ${data.choice}, đúng ${data.correct}, ${data.points} điểm, lúc ${data.answeredAt.toISOString()}) → created true; bắt lỗi P2002 trên khoá chính thì findUnique bản cũ → created false`,
    );
  }
}
