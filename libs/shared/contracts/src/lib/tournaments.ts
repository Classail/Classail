// Giải đấu nhiều vòng trong một tổ chức hoặc một lớp (BRD v1.0 BR-31, RB-43, RB-111 đến RB-113, DR-32, Q18).
// Làm trên nhánh riêng, không chặn v1.0: mọi endpoint trả 501 NOT_IMPLEMENTED cho tới khi phần thân hàm xong.
import type { Id, IsoDate } from './http';
import type { AntiCheatSettings } from './assignments';
import type { LiveAdvanceMode } from './statuses';

export type TournamentStatus = 'REGISTRATION' | 'RUNNING' | 'ENDED';
export type TournamentRoundKind = 'LIVE' | 'ASSIGNMENT';
export type TournamentRoundStatus = 'PENDING' | 'RUNNING' | 'ENDED';
/** ORG: cả tổ chức. CLASS: một lớp đang hoạt động của tổ chức (RB-111). Không có giải công khai. */
export type TournamentScope = 'ORG' | 'CLASS';
export const TOURNAMENT_SCOPES = [
  'ORG',
  'CLASS',
] as const satisfies readonly TournamentScope[];

/** Tên giải 1 đến 120 ký tự sau khi trim; mô tả tối đa 500 ký tự (RB-111). */
export const TOURNAMENT_NAME_MAX_LENGTH = 120;
export const TOURNAMENT_DESCRIPTION_MAX_LENGTH = 500;
/** Tối đa người chơi mỗi giải, bằng giới hạn phòng live (RB-100, RB-111). */
export const TOURNAMENT_MAX_PLAYERS = 120;
/** Mã giải: 6 ký tự chữ in hoa và số, bỏ 0, O, 1, I, L (RB-111). */
export const TOURNAMENT_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const TOURNAMENT_CODE_LENGTH = 6;
/** Số người dẫn tối đa của giải cấp tổ chức (RB-111). */
export const TOURNAMENT_MAX_HOSTS = 5;

/**
 * POST /tournaments (RB-111).
 * - `scope: 'ORG'`: quản trị của tổ chức đang chọn tạo; `hostIds` là 1 đến TOURNAMENT_MAX_HOSTS giảng viên của tổ chức
 *   làm người dẫn giải; không gửi `classId`.
 * - `scope: 'CLASS'`: giảng viên phụ trách lớp tạo và là người dẫn giải; `classId` là lớp đang hoạt động của mình;
 *   không gửi `hostIds`.
 */
export interface CreateTournamentRequest {
  name: string;
  description?: string | null;
  scope: TournamentScope;
  classId?: Id | null;
  hostIds?: Id[];
}

/**
 * PATCH /tournaments/{tournamentId}: chỉ khi giải chưa kết thúc. Người tạo hoặc người dẫn đổi tên, mô tả; `hostIds`
 * chỉ cho giải cấp tổ chức và chỉ người tạo đổi (thay cả danh sách).
 */
export interface UpdateTournamentRequest {
  name?: string;
  description?: string | null;
  hostIds?: Id[];
}

/** GET /tournaments?classId=: giải của tổ chức đang chọn mà tôi thấy được; `classId` chỉ lấy giải của một lớp. */
export interface ListTournamentsQuery {
  classId?: Id;
}

/** Người dẫn giải: giảng viên thêm vòng bằng quiz của mình, mở và chốt vòng (RB-112). */
export interface TournamentHost {
  accountId: Id;
  name: string;
}

/** Vai trò của người đang xem với giải. Người tạo giải cấp lớp cũng là người dẫn. */
export interface TournamentViewer {
  isCreator: boolean;
  isHost: boolean;
  /** Đã vào giải (kể cả đã bị loại). */
  joined: boolean;
}

export interface TournamentSummary {
  id: Id;
  name: string;
  status: TournamentStatus;
  scope: TournamentScope;
  orgId: Id;
  /** Có khi scope CLASS. */
  classId: Id | null;
  /** Tên lớp khi scope CLASS. */
  className: string | null;
  hosts: TournamentHost[];
  viewer: TournamentViewer;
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

/** GET /tournaments/{tournamentId}: người tạo, người dẫn và thành viên của phạm vi (RB-111). */
export interface TournamentDetail extends TournamentSummary {
  description: string | null;
  /** Chỉ người tạo và người dẫn thấy mã để báo cho thành viên. */
  code: string | null;
  rounds: TournamentRoundView[];
  /** Người chơi đang xem; null với người chưa vào giải, người tạo và người dẫn. */
  me: { name: string; eliminatedAfterRound: number | null } | null;
}

/** POST /tournaments/join: thành viên của phạm vi vào bằng mã. */
export interface JoinTournamentRequest {
  code: string;
  /** Tên hiển thị trong giải, 1 đến 16 ký tự (RB-40); bỏ trống thì lấy tên tài khoản. */
  name?: string;
}

/** POST /tournaments/{tournamentId}/join: thành viên của phạm vi bấm Vào giải trong danh sách, không cần mã. */
export interface JoinTournamentByIdRequest {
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
  /** Người chơi thấy tối đa 10 dòng đầu và dòng của mình; người tạo và người dẫn thấy toàn bộ (RB-29, RB-113). */
  rows: TournamentStandingRow[];
}
