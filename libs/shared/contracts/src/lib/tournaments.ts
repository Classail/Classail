// Giải đấu nhiều vòng (BRD v1.0 BR-31, RB-111 đến RB-113, DR-32; khung SCRUM-273, làm ở SCRUM-278).
// Làm trên nhánh riêng, không chặn v1.0: mọi endpoint trả 501 NOT_IMPLEMENTED cho tới khi SCRUM-278 merge.
import type { Id, IsoDate } from './http';
import type { AntiCheatSettings } from './assignments';
import type { LiveAdvanceMode } from './statuses';

export type TournamentStatus = 'REGISTRATION' | 'RUNNING' | 'ENDED';
export type TournamentRoundKind = 'LIVE' | 'ASSIGNMENT';
export type TournamentRoundStatus = 'PENDING' | 'RUNNING' | 'ENDED';

/** Tên giải 1 đến 120 ký tự sau khi trim; mô tả tối đa 500 ký tự (RB-111). */
export const TOURNAMENT_NAME_MAX_LENGTH = 120;
export const TOURNAMENT_DESCRIPTION_MAX_LENGTH = 500;
/** Tối đa người chơi mỗi giải, bằng giới hạn phòng live (RB-100, RB-111). */
export const TOURNAMENT_MAX_PLAYERS = 120;
/** Mã giải: 6 ký tự chữ in hoa và số, bỏ 0, O, 1, I, L (RB-111). */
export const TOURNAMENT_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const TOURNAMENT_CODE_LENGTH = 6;

/** POST /tournaments */
export interface CreateTournamentRequest {
  name: string;
  description?: string | null;
}

/** PATCH /tournaments/{tournamentId}: chỉ khi giải chưa kết thúc. */
export interface UpdateTournamentRequest {
  name?: string;
  description?: string | null;
}

/** GET /tournaments: giải tôi tạo và giải tôi tham gia, mới nhất trước. */
export interface TournamentSummary {
  id: Id;
  name: string;
  status: TournamentStatus;
  /** true: tôi là chủ giải. */
  owned: boolean;
  playerCount: number;
  roundCount: number;
  createdAt: IsoDate;
  endedAt: IsoDate | null;
}

export interface TournamentRoundView {
  roundIndex: number;
  kind: TournamentRoundKind;
  status: TournamentRoundStatus;
  quizTitle: string;
  /** Có khi vòng đã mở. */
  liveSessionId: Id | null;
  /** PIN của phiên live khi vòng đang chạy, cho người chơi còn trong giải. */
  pin: string | null;
  assignmentId: Id | null;
  keepTopN: number | null;
  startedAt: IsoDate | null;
  endedAt: IsoDate | null;
}

/** GET /tournaments/{tournamentId}: chủ giải và người chơi. */
export interface TournamentDetail extends TournamentSummary {
  description: string | null;
  /** Chỉ chủ giải thấy mã; người chơi đã vào không cần. */
  code: string | null;
  rounds: TournamentRoundView[];
  /** Người chơi đang xem: null với chủ giải. */
  me: { name: string; eliminatedAfterRound: number | null } | null;
}

/** POST /tournaments/join */
export interface JoinTournamentRequest {
  code: string;
  /** Tên hiển thị trong giải, 1 đến 16 ký tự (RB-40); bỏ trống thì lấy tên tài khoản. */
  name?: string;
}

export interface JoinTournamentResponse {
  tournamentId: Id;
}

/** POST /tournaments/{tournamentId}/rounds: thêm vòng kế tiếp (RB-112). */
export interface AddTournamentRoundRequest {
  quizId: Id;
  kind: TournamentRoundKind;
  /** Vòng live: như CreateLiveRequest. */
  live?: {
    advanceMode?: LiveAdvanceMode;
    questionDuration?: number;
    speedScoring?: boolean;
  };
  /** Vòng bài tự làm: như CreateAssignmentRequest. */
  assignment?: {
    timeLimitMinutes?: number | null;
    antiCheat?: AntiCheatSettings | null;
  };
}

/**
 * POST /tournaments/{tournamentId}/rounds/{roundIndex}/start: mở phiên live hoặc bài giao của vòng cho người chơi còn
 * trong giải. Không có vòng khác đang chạy (TOURNAMENT_ROUND_RUNNING). Vòng đầu chuyển giải sang RUNNING.
 */
export interface StartTournamentRoundResponse {
  round: TournamentRoundView;
}

/**
 * POST /tournaments/{tournamentId}/rounds/{roundIndex}/finish: chốt điểm vòng sau khi phiên live kết thúc hoặc bài
 * giao đóng (TOURNAMENT_ROUND_NOT_ENDED nếu chưa), tuỳ chọn giữ top N (RB-113).
 */
export interface FinishTournamentRoundRequest {
  /** ≥ 1; người đồng hạng ở vị trí N đều được giữ. Bỏ trống: không loại. */
  keepTopN?: number | null;
}

/** GET /tournaments/{tournamentId}/standings: sau mỗi vòng kết thúc (RB-113). */
export interface TournamentStandingRow {
  rank: number;
  name: string;
  total: number;
  /** Điểm từng vòng đã kết thúc, theo thứ tự vòng; 0 khi không tham gia. */
  rounds: number[];
  eliminatedAfterRound: number | null;
  /** true: dòng của người đang xem. */
  isMe?: boolean;
}

export interface TournamentStandings {
  tournamentId: Id;
  status: TournamentStatus;
  /** Số vòng đã kết thúc được tính. */
  roundsCounted: number;
  /** Người chơi thấy tối đa 10 dòng đầu và dòng của mình; chủ giải thấy toàn bộ (RB-29, RB-113). */
  rows: TournamentStandingRow[];
}
