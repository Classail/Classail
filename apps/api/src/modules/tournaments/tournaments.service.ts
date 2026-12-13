import { randomInt } from 'node:crypto';
import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  TOURNAMENT_CODE_ALPHABET,
  TOURNAMENT_CODE_LENGTH,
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
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import type { Transitions } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  AddTournamentRoundDto,
  CreateTournamentDto,
  FinishTournamentRoundDto,
  JoinTournamentByIdDto,
  JoinTournamentDto,
  ListTournamentsQueryDto,
  UpdateTournamentDto,
} from './tournaments.dto';
import { TournamentsPolicy } from './tournaments.policy';
import {
  TOURNAMENTS_REPOSITORY,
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

/**
 * Use case của giải đấu nhiều vòng trong một tổ chức hoặc một lớp (BRD v1.0 BR-31, RB-43, RB-111 đến RB-113, DR-32,
 * AC-50, Q18). Làm trên nhánh riêng, không chặn v1.0: tới khi xong mọi endpoint trả 501 NOT_IMPLEMENTED. Endpoint:
 * docs/backend/rest-api.md, mục Tournaments.
 *
 * Vai trò (TournamentsPolicy):
 * - Người tạo (ownerId): quản trị tổ chức với giải scope ORG; giảng viên phụ trách lớp với giải scope CLASS.
 * - Người dẫn (tournament_hosts): giảng viên do quản trị chọn (ORG) hoặc chính người tạo (CLASS); thêm vòng bằng quiz
 *   của mình, mở, chốt vòng và điều khiển phiên live của vòng.
 * - Thành viên của phạm vi: ORG là thành viên JOINED có vai trò Giảng viên hoặc Người học của tổ chức (policy.isOrgPlayer);
 *   CLASS là thành viên lớp chưa bị loại (repo.isClassMember). Thành viên xem giải và vào giải; người tạo, người dẫn không
 *   chơi. Người ngoài phạm vi nhận TOURNAMENT_OUT_OF_SCOPE, kể cả có mã giải.
 * Quyền xem giải (get, standings): người tạo, người dẫn, người chơi (kể cả đã bị loại) và thành viên của phạm vi; còn lại
 * TOURNAMENT_OUT_OF_SCOPE. Hàm protected assertCanView gom kiểm tra này.
 *
 * Chuyển trạng thái đi qua assertTransition (common/state-machine.ts) với hai bảng ở trên; giờ luôn lấy clock.now().
 * Nhật ký ghi orgId của giải (RB-69). Mẫu viết hàm: modules/subjects (findOwned), modules/assignments (create: chụp
 * quiz, danh sách được giao).
 *
 * Phần ngoài mô-đun này cũng làm cùng phần thân: live.service join phiên có tournamentRound chỉ nhận người chơi còn
 * trong giải bằng tài khoản (khách: UNAUTHENTICATED; không phải người chơi: NOT_A_TOURNAMENT_PLAYER; đã bị loại:
 * TOURNAMENT_ELIMINATED); assignments.service startAttempt bài của vòng chỉ nhận người trong danh sách được giao.
 */
@Injectable()
export class TournamentsService {
  // protected (không phải private) chỉ để tsc (noUnusedLocals) không báo lỗi khi mọi thân hàm còn TODO;
  // đổi lại thành private khi đã dùng hết.
  constructor(
    @Inject(TOURNAMENTS_REPOSITORY)
    protected readonly repo: TournamentsRepository,
    protected readonly policy: TournamentsPolicy,
    protected readonly clock: ClockService,
    protected readonly events: EventEmitter2,
  ) {}

  /**
   * POST /tournaments — tạo giải (RB-111).
   * Quy tắc:
   * - scope ORG: policy.assertCanCreateOrgTournament (quản trị của user.activeOrgId; chưa chọn tổ chức hay không phải
   *   quản trị thì ADMIN_ACCOUNT_ONLY, tổ chức bị khoá thì ORG_SUSPENDED). Có classId thì VALIDATION_FAILED.
   *   hostIds (DTO: 1 đến TOURNAMENT_MAX_HOSTS, không trùng) phải đều nằm trong repo.findOrgTeacherIds(orgId, hostIds);
   *   thiếu ai thì VALIDATION_FAILED "Người dẫn giải phải là giảng viên của tổ chức.". orgId là tổ chức đang chọn.
   * - scope CLASS: có hostIds thì VALIDATION_FAILED. Lớp phải có (CLASS_NOT_FOUND);
   *   policy.assertCanCreateClassTournament (tài khoản thường, Giảng viên ở tổ chức của lớp, phụ trách lớp, lớp chưa
   *   lưu trữ). orgId là tổ chức của lớp; hostIds = [user.id].
   * - Tên 1 đến 120 ký tự sau khi trim, mô tả tối đa 500 ký tự (DTO); mô tả rỗng sau khi trim lưu null.
   * - Mã: newTournamentCode(); trùng giải chưa kết thúc (P2002 ở tournaments_active_code_key) thì sinh lại, tối đa 5
   *   lần rồi INTERNAL_ERROR. Giải mới ở REGISTRATION, chưa có người chơi, chưa có vòng.
   * - Ghi nhật ký tournament.create (targetId id giải, orgId của giải). Trả TournamentDetail của người tạo (có mã).
   */
  async create(
    user: AuthUser,
    dto: CreateTournamentDto,
  ): Promise<TournamentDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): tạo giải ${dto.scope} "${dto.name}" cho ${user.id}`,
    );
  }

  /**
   * GET /tournaments?classId= — giải của tổ chức đang chọn mà tôi thấy được, mới tạo trước.
   * Quy tắc:
   * - Chưa chọn tổ chức (user.activeOrgId null) thì trả []. Tổ chức đang chọn bị khoá thì ORG_SUSPENDED.
   * - repo.listVisible({ orgId: activeOrgId, viewerId: user.id, classId }): mọi giải cấp tổ chức; giải cấp lớp của lớp
   *   tôi phụ trách hoặc là thành viên; giải tôi tạo hoặc dẫn. Tài khoản quản trị tổ chức thấy giải cấp tổ chức và giải
   *   mình tạo.
   * - viewer (isCreator, isHost, joined) theo toTournamentSummary. Không phân trang: mỗi tổ chức có ít giải.
   */
  async list(
    user: AuthUser,
    query: ListTournamentsQueryDto,
  ): Promise<TournamentSummary[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): giải của tổ chức ${user.activeOrgId ?? 'chưa chọn'}${query.classId ? `, lớp ${query.classId}` : ''} cho ${user.id}`,
    );
  }

  /**
   * GET /tournaments/{tournamentId} — chi tiết giải.
   * Quy tắc:
   * - Không có giải thì TOURNAMENT_NOT_FOUND; assertCanView (người ngoài phạm vi: TOURNAMENT_OUT_OF_SCOPE).
   * - Người tạo và người dẫn thấy mã giải; người chơi có `me` (tên trong giải, eliminatedAfterRound); thành viên chưa
   *   vào giải không có mã, không có PIN.
   * - PIN của vòng live đang chạy chỉ cho người tạo, người dẫn và người chơi còn trong giải (toTournamentDetail).
   */
  async get(user: AuthUser, tournamentId: string): Promise<TournamentDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): chi tiết giải ${tournamentId} cho ${user.id}`,
    );
  }

  /**
   * PATCH /tournaments/{tournamentId} — đổi tên, mô tả, người dẫn.
   * Quy tắc:
   * - TOURNAMENT_NOT_FOUND; người tạo hoặc người dẫn (policy.assertManager: TOURNAMENT_HOST_ONLY); giải ENDED thì
   *   TOURNAMENT_ENDED (thông tin giải đã chốt, RB-113). `description: null` hoặc chuỗi rỗng xoá mô tả; không đổi mã,
   *   phạm vi.
   * - hostIds: giải scope CLASS thì VALIDATION_FAILED; chỉ người tạo (policy.assertCreator: NOT_OWNER); kiểm tra
   *   repo.findOrgTeacherIds như create. Người dẫn mới không được đang là người chơi của giải (VALIDATION_FAILED).
   *   Người dẫn bị bỏ vẫn giữ các vòng đã thêm; vòng đang chạy vẫn do phiên live, bài giao đã mở quyết định.
   * - Trả TournamentDetail.
   */
  async update(
    user: AuthUser,
    tournamentId: string,
    dto: UpdateTournamentDto,
  ): Promise<TournamentDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): sửa giải ${tournamentId} (${Object.keys(dto).join(', ')}) cho ${user.id}`,
    );
  }

  /**
   * POST /tournaments/join — vào giải bằng mã (RB-111). Giới hạn tần suất joinTournament (chỉ tính lần lỗi 4xx).
   * Quy tắc: mã chuẩn hoá in hoa (DTO); không có giải chưa kết thúc mang mã đó thì TOURNAMENT_CODE_INVALID (404); còn
   * lại như joinById. Có mã không thay được phạm vi: người ngoài phạm vi vẫn nhận TOURNAMENT_OUT_OF_SCOPE.
   */
  async join(
    user: AuthUser,
    dto: JoinTournamentDto,
  ): Promise<JoinTournamentResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} vào giải mã ${dto.code}`,
    );
  }

  /**
   * POST /tournaments/{tournamentId}/join — thành viên bấm Vào giải trong danh sách (RB-111). Giới hạn joinTournament.
   * Quy tắc (enter dùng chung với join):
   * - Chỉ tài khoản đã đăng nhập; tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY (RB-43). TOURNAMENT_NOT_FOUND.
   * - Người tạo hoặc người dẫn: trả tournamentId, không tạo người chơi (không chơi trong giải mình tổ chức).
   * - Phải là thành viên của phạm vi (xem JSDoc lớp), không thì TOURNAMENT_OUT_OF_SCOPE.
   * - Đã là người chơi (kể cả đã bị loại): trả tournamentId, không tạo dòng trùng, không đổi tên (vào lặp).
   * - Giải không còn REGISTRATION thì TOURNAMENT_REGISTRATION_CLOSED; đã đủ TOURNAMENT_MAX_PLAYERS (120) người thì
   *   TOURNAMENT_FULL (RB-100). Hai kiểm tra này và việc tạo người chơi nằm trong repo.join (khoá dòng giải) để vào
   *   đồng thời không vượt 120.
   * - Tên trong giải: dto.name hoặc tên tài khoản, trim, tối đa 16 ký tự (cắt bớt tên tài khoản dài), không chỉ toàn
   *   khoảng trắng; trùng tên người chơi khác thì đánh số bằng uniqueName ở live.service.ts (RB-40).
   */
  async joinById(
    user: AuthUser,
    tournamentId: string,
    dto: JoinTournamentByIdDto,
  ): Promise<JoinTournamentResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} vào giải ${tournamentId}${dto.name ? ` với tên ${dto.name}` : ''}`,
    );
  }

  /**
   * DELETE /tournaments/{tournamentId}/participants/{participantId} — loại người chơi trước khi giải bắt đầu.
   * Quy tắc: TOURNAMENT_NOT_FOUND; người tạo hoặc người dẫn (TOURNAMENT_HOST_ONLY); giải ENDED thì TOURNAMENT_ENDED,
   * RUNNING thì TOURNAMENT_REGISTRATION_CLOSED (RB-111); người chơi không thuộc giải thì PARTICIPANT_NOT_FOUND. Xoá hẳn
   * dòng người chơi (repo.removeParticipant có điều kiện REGISTRATION trong câu lệnh); người đó vào lại được khi giải
   * còn REGISTRATION. Không ghi nhật ký (RB-69 chỉ ghi loại theo top N). Trả 204.
   */
  async removeParticipant(
    user: AuthUser,
    tournamentId: string,
    participantId: string,
  ): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} loại người chơi ${participantId} khỏi giải ${tournamentId}`,
    );
  }

  /**
   * POST /tournaments/{tournamentId}/rounds — thêm vòng kế tiếp (RB-112).
   * Quy tắc:
   * - Tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY. TOURNAMENT_NOT_FOUND; chỉ người dẫn (policy.assertHost:
   *   TOURNAMENT_HOST_ONLY); giải ENDED thì TOURNAMENT_ENDED. Thêm được khi giải REGISTRATION hoặc RUNNING (kể cả khi
   *   đang có vòng chạy).
   * - Quiz phải có (QUIZ_NOT_FOUND), của chính người dẫn đang gọi (NOT_OWNER, RB-19), đã PUBLISHED (QUIZ_NOT_PUBLISHED,
   *   RB-03).
   * - kind LIVE không nhận `assignment`, kind ASSIGNMENT không nhận `live` (VALIDATION_FAILED). Tuỳ chọn thiếu lấy mặc
   *   định như CreateLiveRequest (advanceMode TEACHER, questionDuration 30, speedScoring false) hoặc
   *   CreateAssignmentRequest (timeLimitMinutes null, antiCheat null).
   * - roundIndex = số vòng hiện có + 1, tính trong repo.addRound (khoá dòng giải); vòng mới PENDING.
   * - Ghi nhật ký tournament.round_add. Trả TournamentDetail.
   */
  async addRound(
    user: AuthUser,
    tournamentId: string,
    dto: AddTournamentRoundDto,
  ): Promise<TournamentDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} thêm vòng ${dto.kind} quiz ${dto.quizId} vào giải ${tournamentId}`,
    );
  }

  /**
   * POST /tournaments/{tournamentId}/rounds/{roundIndex}/start — mở vòng cho người chơi còn trong giải (RB-112).
   * Quy tắc:
   * - Tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY. TOURNAMENT_NOT_FOUND; chỉ người dẫn (TOURNAMENT_HOST_ONLY);
   *   giải ENDED thì TOURNAMENT_ENDED; không có vòng roundIndex thì NOT_FOUND.
   * - Có vòng khác RUNNING thì TOURNAMENT_ROUND_RUNNING (kiểm tra lại trong repo.startRound: trả null thì cũng mã này).
   * - Vòng phải PENDING (assertTransition TOURNAMENT_ROUND_TRANSITIONS) và là vòng PENDING có roundIndex nhỏ nhất,
   *   các vòng trước đã ENDED; sai thì VALIDATION_FAILED.
   * - Không còn người chơi nào chưa bị loại thì VALIDATION_FAILED. Quiz phải vẫn PUBLISHED (QUIZ_NOT_PUBLISHED).
   * - Chụp câu hỏi bằng toQuestionSnapshot (RB-04), title là tên quiz lúc mở vòng.
   *   LIVE: tạo phiên WAITING kind OPEN do người dẫn đang gọi làm chủ phiên (hostId), PIN bằng newPin (live.service.ts),
   *   tuỳ chọn đã lưu của vòng; người dẫn bắt đầu, chuyển câu, kết thúc phiên bằng các endpoint /live như phiên thường.
   *   Phiên chỉ nhận người chơi còn trong giải, bằng tài khoản (sửa ở live.service join, xem JSDoc lớp).
   *   ASSIGNMENT: tạo bài giao OPEN bằng link (classId null) do người dẫn giao, danh sách được giao là người chơi còn
   *   trong giải lúc này kèm tên trong giải (RB-22), openedAt = clock.now(), timeLimitMinutes và antiCheat đã lưu của
   *   vòng (RB-107, RB-109).
   * - Vòng → RUNNING, startedAt = clock.now(); vòng đầu thì giải REGISTRATION → RUNNING (assertTransition
   *   TOURNAMENT_TRANSITIONS), startedAt. Tất cả trong repo.startRound (một giao dịch).
   * - Ghi nhật ký tournament.round_start. Trả StartTournamentRoundResponse (round có PIN với vòng live).
   */
  async startRound(
    user: AuthUser,
    tournamentId: string,
    roundIndex: number,
  ): Promise<StartTournamentRoundResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} mở vòng ${roundIndex} của giải ${tournamentId}`,
    );
  }

  /**
   * POST /tournaments/{tournamentId}/rounds/{roundIndex}/finish — chốt điểm vòng, tuỳ chọn giữ top N (RB-113).
   * Quy tắc:
   * - Tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY. TOURNAMENT_NOT_FOUND; chỉ người dẫn (TOURNAMENT_HOST_ONLY);
   *   giải ENDED thì TOURNAMENT_ENDED; không có vòng thì NOT_FOUND.
   * - Vòng phải RUNNING (assertTransition TOURNAMENT_ROUND_TRANSITIONS, vòng PENDING hoặc ENDED: VALIDATION_FAILED).
   *   Phiên live của vòng phải ENDED, bài giao của vòng phải CLOSED; chưa thì TOURNAMENT_ROUND_NOT_ENDED (người dẫn kết
   *   thúc phiên hoặc đóng bài trước, các lượt dở bị chốt theo RB-15).
   * - Điểm vòng theo roundPoints (RB-112); người không tham gia được 0. Xếp hạng người còn trong giải trước vòng này
   *   bằng rankStandings trên tổng các vòng đã kết thúc tính cả vòng này.
   * - keepTopN (1 đến 120): người còn trong giải không thuộc keepTopN(ranked, N) bị loại, eliminatedAfterRound =
   *   roundIndex; người đồng hạng ở vị trí N đều được giữ. N ≥ số người còn lại hoặc bỏ trống thì không ai bị loại.
   *   Người bị loại vẫn thấy bảng điểm nhưng không vào được vòng sau.
   * - Vòng → ENDED, endedAt = clock.now(), lưu keepTopN; tất cả trong repo.finishRound (trả false: vòng vừa được chốt
   *   ở yêu cầu khác, VALIDATION_FAILED).
   * - Có người bị loại thì ghi nhật ký tournament.eliminate (targetId id giải; không ghi tên, điểm). Kết quả giải không
   *   vào bảng điểm lớp (RB-113). Trả TournamentStandings đầy đủ.
   */
  async finishRound(
    user: AuthUser,
    tournamentId: string,
    roundIndex: number,
    dto: FinishTournamentRoundDto,
  ): Promise<TournamentStandings> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} chốt vòng ${roundIndex} của giải ${tournamentId}, giữ top ${dto.keepTopN ?? 'tất cả'}`,
    );
  }

  /**
   * POST /tournaments/{tournamentId}/end — kết thúc giải (RB-113).
   * Quy tắc: TOURNAMENT_NOT_FOUND; người tạo hoặc người dẫn (TOURNAMENT_HOST_ONLY), kể cả tài khoản quản trị tổ chức đã
   * tạo giải (RB-43); giải đã ENDED thì TOURNAMENT_ENDED (assertTransition TOURNAMENT_TRANSITIONS); có vòng RUNNING thì
   * TOURNAMENT_ROUND_RUNNING (kiểm tra lại trong repo.end: trả false thì cũng mã này). Giải → ENDED, endedAt =
   * clock.now(); vòng PENDING giữ nguyên, không tính điểm; bảng điểm chốt theo các vòng đã kết thúc; mã giải được dùng
   * lại cho giải khác. Ghi nhật ký tournament.end. Trả TournamentDetail.
   */
  async end(user: AuthUser, tournamentId: string): Promise<TournamentDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} kết thúc giải ${tournamentId}`,
    );
  }

  /**
   * GET /tournaments/{tournamentId}/standings — bảng điểm giải (RB-113).
   * Quy tắc:
   * - TOURNAMENT_NOT_FOUND; chỉ người tạo, người dẫn và người chơi (kể cả đã bị loại); thành viên chưa vào giải nhận
   *   NOT_A_TOURNAMENT_PLAYER, người ngoài phạm vi TOURNAMENT_OUT_OF_SCOPE.
   * - Chỉ tính các vòng ENDED (repo.listEndedRoundResults): điểm vòng chỉ công bố sau khi vòng kết thúc (RB-16);
   *   roundsCounted là số vòng đó. Mỗi người chơi có rounds[] theo thứ tự vòng (0 khi không tham gia), total, rank
   *   bằng rankStandings (1, 1, 3), eliminatedAfterRound.
   * - Người tạo và người dẫn thấy toàn bộ; người chơi thấy 10 dòng đầu và dòng của mình có isMe (toTournamentStandings,
   *   RB-29). Tên là tên trong giải; không trả email hay accountId.
   */
  async standings(
    user: AuthUser,
    tournamentId: string,
  ): Promise<TournamentStandings> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): bảng điểm giải ${tournamentId} cho ${user.id}`,
    );
  }

  /**
   * Quyền xem giải: người tạo, người dẫn, người chơi (viewerEntry khác null) hoặc thành viên của phạm vi (ORG:
   * policy.isOrgPlayer; CLASS: repo.isClassMember). Còn lại ném policy.outOfScope() (TOURNAMENT_OUT_OF_SCOPE).
   */
  protected async assertCanView(
    user: AuthUser,
    tournament: TournamentWithContent,
  ): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-278): ${user.id} xem giải ${tournament.id} (${tournament.scope})`,
    );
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
