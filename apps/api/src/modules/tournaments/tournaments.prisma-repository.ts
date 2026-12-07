import { Injectable, NotImplementedException } from '@nestjs/common';
import type {
  Tournament,
  TournamentParticipant,
  TournamentRound,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  JoinTournamentOutcome,
  NewTournament,
  NewTournamentRound,
  StartTournamentRoundData,
  TournamentListItem,
  TournamentPatch,
  TournamentQuiz,
  TournamentRoundResult,
  TournamentRoundSettings,
  TournamentRoundWithLinks,
  TournamentsRepository,
  TournamentWithContent,
} from './tournaments.repository';

/**
 * Cài đặt Prisma của giải đấu (khung SCRUM-273, làm ở SCRUM-278). Mẫu: SubjectsPrismaRepository (đọc, include đếm),
 * AssignmentsPrismaRepository (giao dịch khoá dòng bằng $queryRaw … FOR UPDATE, tạo bài giao kèm danh sách),
 * LivePrismaRepository (tạo phiên, sinh lại PIN khi trùng).
 */
@Injectable()
export class TournamentsPrismaRepository implements TournamentsRepository {
  // protected (không phải private) chỉ để tsc (noUnusedLocals) không báo lỗi khi mọi thân hàm còn TODO;
  // đổi lại thành private khi đã dùng.
  constructor(protected readonly prisma: PrismaService) {}

  listForAccount(accountId: string): Promise<TournamentListItem[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournament.findMany ownerId = ${accountId} hoặc có participant accountId đó, _count participants và rounds, createdAt desc`,
    );
  }

  findById(id: string): Promise<TournamentWithContent | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournament.findUnique ${id} kèm _count, rounds (roundIndex asc) với quiz.title, liveSession, assignment`,
    );
  }

  findActiveByCode(code: string): Promise<Tournament | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournament.findFirst code = ${code}, status khác ENDED`,
    );
  }

  create(data: NewTournament): Promise<TournamentWithContent> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournament.create mã ${data.code} cho ${data.ownerId}, include như findById`,
    );
  }

  update(id: string, patch: TournamentPatch): Promise<TournamentWithContent> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournament.update ${id} (${Object.keys(patch).join(', ')}), include như findById`,
    );
  }

  findParticipant(
    tournamentId: string,
    accountId: string,
  ): Promise<TournamentParticipant | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournamentParticipant.findUnique (${tournamentId}, ${accountId})`,
    );
  }

  findParticipantById(
    participantId: string,
  ): Promise<TournamentParticipant | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournamentParticipant.findUnique ${participantId}`,
    );
  }

  listParticipants(tournamentId: string): Promise<TournamentParticipant[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournamentParticipant.findMany giải ${tournamentId}, joinedAt asc`,
    );
  }

  join(
    data: Parameters<TournamentsRepository['join']>[0],
  ): Promise<JoinTournamentOutcome> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): $transaction khoá giải ${data.tournamentId} FOR UPDATE, kiểm tra REGISTRATION, ${data.maxPlayers} người, tạo người chơi ${data.accountId}`,
    );
  }

  removeParticipant(
    tournamentId: string,
    participantId: string,
  ): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournamentParticipant.deleteMany ${participantId} của giải ${tournamentId} khi giải còn REGISTRATION`,
    );
  }

  findQuizForRound(quizId: string): Promise<TournamentQuiz | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): quiz.findUnique ${quizId} kèm questions orderBy position`,
    );
  }

  findRoundSettings(roundId: string): Promise<TournamentRoundSettings> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): đọc tuỳ chọn đã lưu của vòng ${roundId} (cột settings, xem TournamentRoundSettings)`,
    );
  }

  addRound(data: NewTournamentRound): Promise<TournamentRound> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): $transaction khoá giải ${data.tournamentId}, tạo vòng ${data.kind} quiz ${data.quizId} với roundIndex = max + 1`,
    );
  }

  startRound(
    data: StartTournamentRoundData,
  ): Promise<TournamentRoundWithLinks | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): $transaction khoá giải ${data.tournamentId}, tạo phiên live hoặc bài giao cho vòng ${data.roundId}, vòng → RUNNING`,
    );
  }

  finishRound(
    data: Parameters<TournamentsRepository['finishRound']>[0],
  ): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): $transaction vòng ${data.roundId} RUNNING → ENDED, loại ${data.eliminatedParticipantIds.length} người sau vòng ${data.roundIndex}`,
    );
  }

  listEndedRoundResults(
    tournamentId: string,
  ): Promise<TournamentRoundResult[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): điểm phiên live và số câu đúng bài giao của các vòng ENDED của giải ${tournamentId}`,
    );
  }

  end(id: string, at: Date): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tournament.updateMany ${id} → ENDED, endedAt ${at.toISOString()}, khi không có vòng RUNNING`,
    );
  }
}
