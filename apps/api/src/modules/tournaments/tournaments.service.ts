import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  TOURNAMENT_CODE_ALPHABET,
  TOURNAMENT_CODE_LENGTH,
  TOURNAMENT_MAX_PLAYERS,
  type AuditAction,
  type Id,
  type JoinTournamentResponse,
  type StartTournamentRoundResponse,
  type TournamentDetail,
  type TournamentRoundKind,
  type TournamentRoundStatus,
  type TournamentStandings,
  type TournamentStatus,
  type TournamentSummary,
} from '@classail/contracts';
import { requireOrgNotSuspended } from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { toQuestionSnapshot } from '../../common/questions';
import type { Transitions } from '../../common/state-machine';
import { assertTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { newPin, uniqueName } from '../live/live.service';
import type {
  AddTournamentRoundDto,
  CreateTournamentDto,
  FinishTournamentRoundDto,
  JoinTournamentByIdDto,
  JoinTournamentDto,
  ListTournamentsQueryDto,
  UpdateTournamentDto,
} from './tournaments.dto';
import {
  toTournamentDetail,
  toTournamentRoundView,
  toTournamentStandings,
  toTournamentSummary,
  type RankedStandingRow,
} from './tournaments.mapper';
import { TournamentsPolicy } from './tournaments.policy';
import {
  TOURNAMENTS_REPOSITORY,
  type TournamentRoundResult,
  type TournamentRoundSettings,
  type TournamentsRepository,
  type TournamentWithContent,
} from './tournaments.repository';

/**
 * Giải: ĐĂNG KÝ → ĐANG DIỄN RA → KẾT THÚC (RB-111). Mở vòng đầu chuyển REGISTRATION → RUNNING (RB-112); người tạo hoặc
 * người dẫn kết thúc giải bất cứ lúc nào không có vòng đang chạy, kể cả khi chưa mở vòng nào (RB-113). Chuyển sai: TOURNAMENT_ENDED.
 */
export const TOURNAMENT_TRANSITIONS: Transitions<TournamentStatus> = {
  REGISTRATION: ['RUNNING', 'ENDED'],
  RUNNING: ['ENDED'],
  ENDED: [],
};

/** Vòng: CHỜ → ĐANG CHẠY (mở vòng) → ĐÃ KẾT THÚC (chốt vòng). Mỗi lúc chỉ một vòng RUNNING trong giải (RB-112). */
export const TOURNAMENT_ROUND_TRANSITIONS: Transitions<TournamentRoundStatus> =
  {
    PENDING: ['RUNNING'],
    RUNNING: ['ENDED'],
    ENDED: [],
  };

/**
 * Sinh mã giải TOURNAMENT_CODE_LENGTH ký tự từ TOURNAMENT_CODE_ALPHABET (RB-111), dùng randomInt của node:crypto như
 * newClassCode. Hàm không kiểm tra trùng: repo.create báo P2002 khi trùng giải chưa kết thúc, service sinh lại.
 */
export function newTournamentCode(random = randomInt): string {
  let code = '';
  for (let index = 0; index < TOURNAMENT_CODE_LENGTH; index += 1)
    code += TOURNAMENT_CODE_ALPHABET[random(TOURNAMENT_CODE_ALPHABET.length)];
  return code;
}

/** Điểm vòng (RB-112): live là điểm của phiên (đã gồm điểm tốc độ nếu bật); bài tự làm là số câu đúng × 100. */
export function roundPoints(kind: TournamentRoundKind, value: number): number {
  return kind === 'LIVE' ? value : value * 100;
}

/**
 * Xếp hạng giải (RB-113): total = tổng điểm các vòng đã kết thúc; sắp total giảm dần; đồng điểm cùng hạng kiểu 1, 1, 3
 * (hạng = 1 + số người có total lớn hơn); không phá hoà bằng thời gian. Trong cùng hạng sắp theo tên (tiếng Việt) chỉ để
 * thứ tự hiển thị ổn định.
 */
export function rankStandings<T extends { name: string; rounds: number[] }>(
  rows: readonly T[],
): (T & { total: number; rank: number })[] {
  const withTotal = rows.map((row) => ({
    ...row,
    total: row.rounds.reduce((sum, points) => sum + points, 0),
  }));
  withTotal.sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'),
  );
  let rank = 0;
  return withTotal.map((row, index) => {
    if (index === 0 || row.total !== withTotal[index - 1].total)
      rank = index + 1;
    return { ...row, rank };
  });
}

/**
 * Giữ top N sau một vòng (RB-113): `ranked` đã qua rankStandings, chỉ gồm người còn trong giải. Với hạng kiểu 1, 1, 3,
 * giữ mọi dòng có rank ≤ n nghĩa là người đồng hạng ở vị trí N đều được giữ. n phải là số nguyên ≥ 1.
 */
export function keepTopN<T extends { rank: number }>(
  ranked: readonly T[],
  n: number,
): T[] {
  if (!Number.isInteger(n) || n < 1)
    throw new AppError('VALIDATION_FAILED', 'Số người giữ lại phải từ 1.');
  return ranked.filter((row) => row.rank <= n);
}

function isUniqueError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

function buildRankedRows(
  participants: readonly {
    id: string;
    accountId: string;
    name: string;
    eliminatedAfterRound: number | null;
  }[],
  roundResults: readonly TournamentRoundResult[],
): (RankedStandingRow & { participantId: string })[] {
  const perRound = roundResults.map((r) => {
    const map = new Map<string, number>();
    for (const item of r.results) {
      map.set(item.accountId, roundPoints(r.kind, item.value));
    }
    return map;
  });
  const base = participants.map((p) => ({
    participantId: p.id,
    accountId: p.accountId,
    name: p.name,
    eliminatedAfterRound: p.eliminatedAfterRound,
    rounds: perRound.map((m) => m.get(p.accountId) ?? 0),
  }));
  return rankStandings(base);
}

/**
 * Use case của giải đấu nhiều vòng trong một tổ chức hoặc một lớp (BRD v1.0 BR-31, RB-43, RB-111 đến RB-113, DR-32,
 * AC-50, Q18).
 */
@Injectable()
export class TournamentsService {
  constructor(
    @Inject(TOURNAMENTS_REPOSITORY)
    private readonly repo: TournamentsRepository,
    private readonly policy: TournamentsPolicy,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
  ) {}

  async create(
    user: AuthUser,
    dto: CreateTournamentDto,
  ): Promise<TournamentDetail> {
    let orgId: string;
    let classId: string | null = null;
    let hostIds: string[];

    if (dto.scope === 'ORG') {
      orgId = this.policy.assertCanCreateOrgTournament(user);
      if (dto.classId !== undefined && dto.classId !== null) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Giải cấp tổ chức không nhận classId.',
        );
      }
      const requestedHosts = dto.hostIds ?? [];
      if (requestedHosts.length === 0) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Giải cấp tổ chức phải chọn ít nhất một người dẫn giải.',
        );
      }
      const validHosts = await this.repo.findOrgTeacherIds(
        orgId,
        requestedHosts,
      );
      if (validHosts.length !== new Set(requestedHosts).size) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Người dẫn giải phải là giảng viên của tổ chức.',
        );
      }
      hostIds = requestedHosts;
    } else {
      if (dto.hostIds !== undefined) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Giải cấp lớp không nhận danh sách người dẫn giải.',
        );
      }
      if (!dto.classId) {
        throw new AppError('VALIDATION_FAILED', 'Thiếu lớp cho giải cấp lớp.');
      }
      const cls = await this.repo.findClass(dto.classId);
      if (!cls) {
        throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp học.');
      }
      this.policy.assertCanCreateClassTournament(user, cls);
      orgId = cls.orgId;
      classId = cls.id;
      hostIds = [user.id];
    }

    const name = dto.name.trim();
    const rawDesc = dto.description?.trim() ?? '';
    const description = rawDesc.length > 0 ? rawDesc : null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newTournamentCode();
      try {
        const created = await this.repo.create({
          ownerId: user.id,
          scope: dto.scope,
          orgId,
          classId,
          hostIds,
          name,
          description,
          code,
        });
        this.audit(user.id, 'tournament.create', created.id, created.orgId);
        return toTournamentDetail(created, user.id);
      } catch (error) {
        if (!isUniqueError(error)) throw error;
      }
    }
    throw new AppError(
      'INTERNAL_ERROR',
      'Không sinh được mã giải duy nhất. Hãy thử lại.',
    );
  }

  async list(
    user: AuthUser,
    query: ListTournamentsQueryDto,
  ): Promise<TournamentSummary[]> {
    // Giải cấp lớp theo chủ lớp và thành viên lớp nên không cần chọn tổ chức (RB-46).
    if (user.activeOrgId !== null)
      requireOrgNotSuspended(user, user.activeOrgId);
    const items = await this.repo.listVisible({
      orgId: user.activeOrgId,
      viewerId: user.id,
      classId: query.classId,
    });
    return items.map((item) => toTournamentSummary(item, user.id));
  }

  async get(user: AuthUser, tournamentId: string): Promise<TournamentDetail> {
    const found = await this.findOrThrow(tournamentId, user);
    await this.assertCanView(user, found);
    return toTournamentDetail(found, user.id);
  }

  async update(
    user: AuthUser,
    tournamentId: string,
    dto: UpdateTournamentDto,
  ): Promise<TournamentDetail> {
    const found = await this.findOrThrow(tournamentId, user);
    this.policy.assertManager(user, found);
    if (found.status === 'ENDED') {
      throw new AppError('TOURNAMENT_ENDED', 'Giải đấu đã kết thúc.');
    }

    const patch: {
      name?: string;
      description?: string | null;
      hostIds?: string[];
    } = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.description !== undefined) {
      const trimmed = dto.description?.trim() ?? '';
      patch.description = trimmed.length > 0 ? trimmed : null;
    }
    if (dto.hostIds !== undefined) {
      if (found.scope === 'CLASS') {
        throw new AppError(
          'VALIDATION_FAILED',
          'Không đổi được người dẫn của giải cấp lớp.',
        );
      }
      this.policy.assertCreator(user, found);
      const validHosts = await this.repo.findOrgTeacherIds(
        found.orgId,
        dto.hostIds,
      );
      if (validHosts.length !== new Set(dto.hostIds).size) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Người dẫn giải phải là giảng viên của tổ chức.',
        );
      }
      const players = await this.repo.listParticipants(tournamentId);
      const playerIds = new Set(players.map((p) => p.accountId));
      if (dto.hostIds.some((id) => playerIds.has(id))) {
        throw new AppError(
          'VALIDATION_FAILED',
          'Người dẫn giải không thể đang là người chơi của giải.',
        );
      }
      patch.hostIds = dto.hostIds;
    }

    const updated = await this.repo.update(tournamentId, patch, user.id);
    return toTournamentDetail(updated, user.id);
  }

  async join(
    user: AuthUser,
    dto: JoinTournamentDto,
  ): Promise<JoinTournamentResponse> {
    this.policy.assertRegularAccount(user);
    const code = dto.code.trim().toUpperCase();
    const active = await this.repo.findActiveByCode(code);
    if (!active) {
      throw new AppError(
        'TOURNAMENT_CODE_INVALID',
        'Mã giải không đúng hoặc giải đã kết thúc.',
      );
    }
    return this.enter(user, active.id, dto.name);
  }

  async joinById(
    user: AuthUser,
    tournamentId: string,
    dto: JoinTournamentByIdDto,
  ): Promise<JoinTournamentResponse> {
    this.policy.assertRegularAccount(user);
    return this.enter(user, tournamentId, dto.name);
  }

  async removeParticipant(
    user: AuthUser,
    tournamentId: string,
    participantId: string,
  ): Promise<void> {
    const found = await this.findOrThrow(tournamentId, user);
    this.policy.assertManager(user, found);
    if (found.status === 'ENDED') {
      throw new AppError('TOURNAMENT_ENDED', 'Giải đấu đã kết thúc.');
    }
    if (found.status === 'RUNNING') {
      throw new AppError(
        'TOURNAMENT_REGISTRATION_CLOSED',
        'Không thể loại người chơi khi giải đã bắt đầu.',
      );
    }
    const participant = await this.repo.findParticipantById(participantId);
    if (!participant || participant.tournamentId !== tournamentId) {
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Không tìm thấy người chơi trong giải đấu.',
      );
    }
    const removed = await this.repo.removeParticipant(
      tournamentId,
      participantId,
    );
    if (!removed) {
      throw new AppError(
        'TOURNAMENT_REGISTRATION_CLOSED',
        'Không thể loại người chơi khi giải đã bắt đầu.',
      );
    }
  }

  async addRound(
    user: AuthUser,
    tournamentId: string,
    dto: AddTournamentRoundDto,
  ): Promise<TournamentDetail> {
    this.policy.assertRegularAccount(user);
    const found = await this.findOrThrow(tournamentId, user);
    this.policy.assertHost(user, found);
    if (found.status === 'ENDED') {
      throw new AppError('TOURNAMENT_ENDED', 'Giải đấu đã kết thúc.');
    }
    if (
      (dto.kind === 'LIVE' && dto.assignment !== undefined) ||
      (dto.kind === 'ASSIGNMENT' && dto.live !== undefined)
    ) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Tuỳ chọn không khớp với loại vòng.',
      );
    }
    const quiz = await this.repo.findQuizForRound(dto.quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    if (quiz.ownerId !== user.id) {
      throw new AppError('NOT_OWNER', 'Bạn không phải chủ sở hữu quiz này.');
    }
    if (quiz.status !== 'PUBLISHED') {
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Chỉ thêm được quiz đã xuất bản vào vòng giải đấu.',
      );
    }
    const settings: TournamentRoundSettings =
      dto.kind === 'LIVE'
        ? {
            live: {
              advanceMode: dto.live?.advanceMode ?? 'TEACHER',
              questionDuration: dto.live?.questionDuration ?? 30,
              speedScoring: dto.live?.speedScoring ?? false,
            },
          }
        : {
            assignment: {
              timeLimitMinutes: dto.assignment?.timeLimitMinutes ?? null,
              antiCheat: dto.assignment?.antiCheat ?? null,
            },
          };
    await this.repo.addRound({
      tournamentId,
      kind: dto.kind,
      quizId: quiz.id,
      settings,
    });
    this.audit(user.id, 'tournament.round_add', tournamentId, found.orgId);
    const updated = await this.findOrThrow(tournamentId, user);
    return toTournamentDetail(updated, user.id);
  }

  async startRound(
    user: AuthUser,
    tournamentId: string,
    roundIndex: number,
  ): Promise<StartTournamentRoundResponse> {
    this.policy.assertRegularAccount(user);
    const found = await this.findOrThrow(tournamentId, user);
    this.policy.assertHost(user, found);
    if (found.status === 'ENDED') {
      throw new AppError('TOURNAMENT_ENDED', 'Giải đấu đã kết thúc.');
    }
    const round = found.rounds.find((r) => r.roundIndex === roundIndex);
    if (!round) {
      throw new AppError('NOT_FOUND', 'Không tìm thấy vòng này trong giải.');
    }
    if (found.rounds.some((r) => r.status === 'RUNNING')) {
      throw new AppError(
        'TOURNAMENT_ROUND_RUNNING',
        'Đang có một vòng khác đang chạy.',
      );
    }
    assertTransition(
      TOURNAMENT_ROUND_TRANSITIONS,
      round.status,
      'RUNNING',
      'VALIDATION_FAILED',
    );
    const firstPending = found.rounds.find((r) => r.status === 'PENDING');
    if (
      !firstPending ||
      firstPending.roundIndex !== roundIndex ||
      found.rounds.some(
        (r) => r.roundIndex < roundIndex && r.status !== 'ENDED',
      )
    ) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Phải mở vòng chờ có thứ tự nhỏ nhất sau khi các vòng trước đã kết thúc.',
      );
    }
    const participants = await this.repo.listParticipants(tournamentId);
    const activePlayers = participants.filter(
      (p) => p.eliminatedAfterRound === null,
    );
    if (activePlayers.length === 0) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Không còn người chơi nào trong giải để mở vòng.',
      );
    }
    const quiz = await this.repo.findQuizForRound(round.quizId);
    if (!quiz || quiz.status !== 'PUBLISHED') {
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Quiz của vòng không còn ở trạng thái đã xuất bản.',
      );
    }
    const questions = quiz.questions.map((q) => toQuestionSnapshot(q));
    const settings = await this.repo.findRoundSettings(round.id);
    const startTournament = found.status === 'REGISTRATION';
    if (startTournament) {
      assertTransition(
        TOURNAMENT_TRANSITIONS,
        found.status,
        'RUNNING',
        'TOURNAMENT_ENDED',
      );
    }
    const started = await this.repo.startRound({
      tournamentId,
      roundId: round.id,
      hostId: user.id,
      startTournament,
      at: this.clock.now(),
      title: quiz.title,
      questions,
      ...(round.kind === 'LIVE'
        ? {
            live: {
              advanceMode: settings.live?.advanceMode ?? 'TEACHER',
              questionDuration: settings.live?.questionDuration ?? 30,
              speedScoring: settings.live?.speedScoring ?? false,
              newPin,
            },
          }
        : {
            assignment: {
              timeLimitMinutes: settings.assignment?.timeLimitMinutes ?? null,
              antiCheat: settings.assignment?.antiCheat ?? null,
              recipients: activePlayers.map((p) => ({
                accountId: p.accountId,
                name: p.name,
              })),
            },
          }),
    });
    if (!started) {
      throw new AppError(
        'TOURNAMENT_ROUND_RUNNING',
        'Đang có một vòng khác đang chạy.',
      );
    }
    this.audit(user.id, 'tournament.round_start', tournamentId, found.orgId);
    return { round: toTournamentRoundView(started, true) };
  }

  async finishRound(
    user: AuthUser,
    tournamentId: string,
    roundIndex: number,
    dto: FinishTournamentRoundDto,
  ): Promise<TournamentStandings> {
    this.policy.assertRegularAccount(user);
    const found = await this.findOrThrow(tournamentId, user);
    this.policy.assertHost(user, found);
    if (found.status === 'ENDED') {
      throw new AppError('TOURNAMENT_ENDED', 'Giải đấu đã kết thúc.');
    }
    const round = found.rounds.find((r) => r.roundIndex === roundIndex);
    if (!round) {
      throw new AppError('NOT_FOUND', 'Không tìm thấy vòng này trong giải.');
    }
    assertTransition(
      TOURNAMENT_ROUND_TRANSITIONS,
      round.status,
      'ENDED',
      'VALIDATION_FAILED',
    );
    if (
      (round.kind === 'LIVE' && round.liveSession?.status !== 'ENDED') ||
      (round.kind === 'ASSIGNMENT' && round.assignment?.status !== 'CLOSED')
    ) {
      throw new AppError(
        'TOURNAMENT_ROUND_NOT_ENDED',
        'Phải kết thúc phiên live hoặc đóng bài giao trước khi chốt vòng.',
      );
    }

    const participants = await this.repo.listParticipants(tournamentId);
    const priorResults = await this.repo.listEndedRoundResults(tournamentId);
    const currentResult = (await this.repo.findRoundResult(round.id)) ?? {
      roundIndex: round.roundIndex,
      kind: round.kind,
      results: [],
    };
    const allResults = [...priorResults, currentResult];

    let eliminatedIds: string[] = [];
    const keepN = dto.keepTopN ?? null;
    if (keepN !== null) {
      const activeBefore = participants.filter(
        (p) => p.eliminatedAfterRound === null,
      );
      const rankedActive = buildRankedRows(activeBefore, allResults);
      const kept = new Set(
        keepTopN(rankedActive, keepN).map((r) => r.participantId),
      );
      eliminatedIds = activeBefore
        .filter((p) => !kept.has(p.id))
        .map((p) => p.id);
    }

    const finished = await this.repo.finishRound({
      roundId: round.id,
      roundIndex: round.roundIndex,
      at: this.clock.now(),
      keepTopN: keepN,
      eliminatedParticipantIds: eliminatedIds,
    });
    if (!finished) {
      throw new AppError('VALIDATION_FAILED', 'Vòng này đã được chốt.');
    }
    if (eliminatedIds.length > 0) {
      this.audit(user.id, 'tournament.eliminate', tournamentId, found.orgId);
    }

    const eliminatedSet = new Set(eliminatedIds);
    const updatedParticipants = participants.map((p) =>
      eliminatedSet.has(p.id) ? { ...p, eliminatedAfterRound: roundIndex } : p,
    );
    const rankedAll = buildRankedRows(updatedParticipants, allResults);
    return toTournamentStandings(found, rankedAll, allResults.length, {
      accountId: user.id,
      isManager: true,
    });
  }

  async end(user: AuthUser, tournamentId: string): Promise<TournamentDetail> {
    const found = await this.findOrThrow(tournamentId, user);
    this.policy.assertManager(user, found);
    assertTransition(
      TOURNAMENT_TRANSITIONS,
      found.status,
      'ENDED',
      'TOURNAMENT_ENDED',
    );
    if (found.rounds.some((r) => r.status === 'RUNNING')) {
      throw new AppError(
        'TOURNAMENT_ROUND_RUNNING',
        'Phải chốt vòng đang chạy trước khi kết thúc giải.',
      );
    }
    const ended = await this.repo.end(tournamentId, this.clock.now());
    if (!ended) {
      throw new AppError(
        'TOURNAMENT_ROUND_RUNNING',
        'Phải chốt vòng đang chạy trước khi kết thúc giải.',
      );
    }
    this.audit(user.id, 'tournament.end', tournamentId, found.orgId);
    const updated = await this.findOrThrow(tournamentId, user);
    return toTournamentDetail(updated, user.id);
  }

  async standings(
    user: AuthUser,
    tournamentId: string,
  ): Promise<TournamentStandings> {
    const found = await this.findOrThrow(tournamentId, user);
    const isManager = this.policy.isManager(user, found);
    if (!isManager && found.viewerEntry === null) {
      await this.assertCanView(user, found);
      throw new AppError(
        'NOT_A_TOURNAMENT_PLAYER',
        'Bạn chưa tham gia giải đấu này.',
      );
    }
    const [participants, endedResults] = await Promise.all([
      this.repo.listParticipants(tournamentId),
      this.repo.listEndedRoundResults(tournamentId),
    ]);
    const ranked = buildRankedRows(participants, endedResults);
    return toTournamentStandings(found, ranked, endedResults.length, {
      accountId: user.id,
      isManager,
    });
  }

  /**
   * Quyền xem giải: người tạo, người dẫn, người chơi (viewerEntry khác null) hoặc thành viên của phạm vi (ORG:
   * policy.isOrgPlayer; CLASS: repo.isClassMember). Còn lại ném policy.outOfScope() (TOURNAMENT_OUT_OF_SCOPE).
   */
  protected async assertCanView(
    user: AuthUser,
    tournament: TournamentWithContent,
  ): Promise<void> {
    if (
      this.policy.isManager(user, tournament) ||
      tournament.viewerEntry !== null
    ) {
      return;
    }
    if (tournament.scope === 'ORG') {
      if (this.policy.isOrgPlayer(user, tournament.orgId)) return;
      throw this.policy.outOfScope();
    }
    if (
      tournament.classId &&
      (await this.repo.isClassMember(tournament.classId, user.id))
    ) {
      return;
    }
    throw this.policy.outOfScope();
  }

  private async enter(
    user: AuthUser,
    tournamentId: string,
    rawNameInput?: string,
  ): Promise<JoinTournamentResponse> {
    const found = await this.findOrThrow(tournamentId, user);
    if (this.policy.isManager(user, found)) {
      return { tournamentId: found.id };
    }
    if (found.scope === 'ORG') {
      if (!this.policy.isOrgPlayer(user, found.orgId)) {
        throw this.policy.outOfScope();
      }
    } else if (
      !found.classId ||
      // Admin xem được giải của nhóm nhưng không chơi (RB-142).
      !(await this.repo.isClassMember(found.classId, user.id, 'MEMBER'))
    ) {
      throw this.policy.outOfScope();
    }
    if (found.viewerEntry !== null) {
      return { tournamentId: found.id };
    }
    const rawName = (rawNameInput ?? user.name).trim().slice(0, 16).trim();
    if (!rawName) {
      throw new AppError('VALIDATION_FAILED', 'Tên hiển thị không được trống.');
    }
    const outcome = await this.repo.join({
      tournamentId: found.id,
      accountId: user.id,
      maxPlayers: TOURNAMENT_MAX_PLAYERS,
      nameFor: (existingNames) => uniqueName(existingNames, rawName),
    });
    if (outcome.outcome === 'CLOSED') {
      throw new AppError(
        'TOURNAMENT_REGISTRATION_CLOSED',
        'Giải đấu đã đóng đăng ký.',
      );
    }
    if (outcome.outcome === 'FULL') {
      throw new AppError(
        'TOURNAMENT_FULL',
        'Giải đấu đã đủ số người chơi tối đa.',
      );
    }
    return { tournamentId: found.id };
  }

  /** Không có thì TOURNAMENT_NOT_FOUND; tổ chức hay lớp của giải đang bị khoá thì ORG_SUSPENDED (RB-116). */
  private async findOrThrow(
    tournamentId: string,
    user: AuthUser,
  ): Promise<TournamentWithContent> {
    const found = await this.repo.findById(tournamentId, user.id);
    if (!found) {
      throw new AppError('TOURNAMENT_NOT_FOUND', 'Không tìm thấy giải đấu.');
    }
    this.policy.assertNotSuspended(user, found);
    return found;
  }

  /** Phát sau khi ghi thành công; không đưa tên, điểm hay mã giải vào audit (RB-69). */
  protected audit(
    actorId: string,
    action: AuditAction,
    targetId: string,
    orgId: Id,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events.emit(EVENTS.auditAction, event);
  }
}
