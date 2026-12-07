import type {
  AntiCheatSettings,
  AnyQuestionSnapshot,
  LiveAdvanceMode,
  TournamentRoundKind,
} from '@aquora/contracts';
import type {
  Assignment,
  LiveSession,
  Question,
  Quiz,
  Tournament,
  TournamentParticipant,
  TournamentRound,
} from '../../generated/prisma/client';

export const TOURNAMENTS_REPOSITORY = Symbol('TOURNAMENTS_REPOSITORY');

/** Một dòng ở danh sách giải của tôi: kèm số người chơi, số vòng. */
export type TournamentListItem = Tournament & {
  _count: { participants: number; rounds: number };
};

/** Vòng kèm tên quiz và trạng thái phiên live hoặc bài giao đã mở (nếu có). */
export type TournamentRoundWithLinks = TournamentRound & {
  quiz: Pick<Quiz, 'title'>;
  liveSession: Pick<LiveSession, 'id' | 'pin' | 'status'> | null;
  assignment: Pick<Assignment, 'id' | 'status'> | null;
};

/** Giải đầy đủ cho GET /tournaments/{id}: vòng theo roundIndex tăng dần. */
export type TournamentWithContent = TournamentListItem & {
  rounds: TournamentRoundWithLinks[];
};

/** Quiz dùng cho một vòng: kiểm tra chủ, trạng thái xuất bản (RB-03, RB-112); câu hỏi theo position để chụp (RB-04). */
export type TournamentQuiz = Pick<
  Quiz,
  'id' | 'ownerId' | 'status' | 'title'
> & {
  questions: Question[];
};

export interface NewTournament {
  ownerId: string;
  name: string;
  description: string | null;
  /** Mã đã sinh bằng newTournamentCode; trùng giải chưa kết thúc thì Prisma báo P2002, service sinh lại. */
  code: string;
}

export interface TournamentPatch {
  name?: string;
  description?: string | null;
}

/**
 * Tuỳ chọn của vòng, chụp lúc thêm vòng và dùng khi mở vòng (RB-112); lưu ở cột `tournament_rounds.settings` (JSONB).
 */
export interface TournamentRoundSettings {
  live?: {
    advanceMode: LiveAdvanceMode;
    questionDuration: number;
    speedScoring: boolean;
  };
  assignment?: {
    timeLimitMinutes: number | null;
    antiCheat: AntiCheatSettings | null;
  };
}

export interface NewTournamentRound {
  tournamentId: string;
  kind: TournamentRoundKind;
  quizId: string;
  settings: TournamentRoundSettings;
}

/** Kết quả repo.join: cả bốn trường hợp được quyết định trong cùng giao dịch có khoá dòng giải. */
export type JoinTournamentOutcome =
  | { outcome: 'JOINED' | 'ALREADY_JOINED'; participantId: string }
  | { outcome: 'CLOSED' | 'FULL' };

/** Dữ liệu mở một vòng (repo.startRound). Đúng một trong `live`, `assignment` theo kind của vòng. */
export interface StartTournamentRoundData {
  tournamentId: string;
  roundId: string;
  ownerId: string;
  /** Có khi đây là vòng đầu: giải REGISTRATION → RUNNING, startedAt = at. */
  startTournament: boolean;
  at: Date;
  /** Tên quiz và câu hỏi chụp lúc mở vòng (RB-04). */
  title: string;
  questions: AnyQuestionSnapshot[];
  live?: {
    advanceMode: LiveAdvanceMode;
    questionDuration: number;
    speedScoring: boolean;
    /** Sinh PIN mới (newPin ở live.service.ts); repo gọi lại khi PIN trùng phiên chưa kết thúc (RB-06). */
    newPin: () => string;
  };
  assignment?: {
    timeLimitMinutes: number | null;
    antiCheat: AntiCheatSettings | null;
    /** Người chơi còn trong giải lúc mở vòng, chụp kèm tên trong giải (RB-112, RB-22). */
    recipients: { accountId: string; name: string }[];
  };
}

/** Kết quả thô một vòng đã kết thúc; service đổi sang điểm vòng bằng roundPoints (RB-112). */
export interface TournamentRoundResult {
  roundIndex: number;
  kind: TournamentRoundKind;
  /**
   * Mỗi tài khoản đã tham gia vòng: LIVE là tổng điểm của người đó trong phiên (có điểm tốc độ nếu bật, như bảng xếp
   * hạng live); ASSIGNMENT là số câu đúng của lượt đã nộp hoặc bị chốt. Người không tham gia không có dòng.
   */
  results: { accountId: string; value: number }[];
}

/** Truy cập dữ liệu giải đấu. Service chỉ biết interface này (ADR-0002 mục 4). */
export interface TournamentsRepository {
  /** Giải accountId là chủ hoặc là người chơi (kể cả đã bị loại), createdAt giảm dần. */
  listForAccount(accountId: string): Promise<TournamentListItem[]>;
  findById(id: string): Promise<TournamentWithContent | null>;
  /** Giải chưa kết thúc có mã `code` (mã chỉ duy nhất giữa các giải chưa ENDED, RB-111). */
  findActiveByCode(code: string): Promise<Tournament | null>;
  create(data: NewTournament): Promise<TournamentWithContent>;
  update(id: string, patch: TournamentPatch): Promise<TournamentWithContent>;

  findParticipant(
    tournamentId: string,
    accountId: string,
  ): Promise<TournamentParticipant | null>;
  findParticipantById(
    participantId: string,
  ): Promise<TournamentParticipant | null>;
  /** Mọi người chơi của giải (kể cả đã bị loại), joinedAt tăng dần. */
  listParticipants(tournamentId: string): Promise<TournamentParticipant[]>;
  /**
   * Vào giải trong một giao dịch khoá dòng giải (SELECT … FOR UPDATE): đã là người chơi thì ALREADY_JOINED, không đổi
   * tên; giải không còn REGISTRATION thì CLOSED; đã đủ `maxPlayers` người thì FULL; còn lại tạo người chơi với tên
   * `nameFor(tên đang có trong giải)` (đánh số tên trùng, RB-40) và trả JOINED.
   */
  join(data: {
    tournamentId: string;
    accountId: string;
    maxPlayers: number;
    nameFor: (existingNames: readonly string[]) => string;
  }): Promise<JoinTournamentOutcome>;
  /** Xoá người chơi khi giải còn REGISTRATION (điều kiện trong câu lệnh); trả false nếu không xoá được. */
  removeParticipant(
    tournamentId: string,
    participantId: string,
  ): Promise<boolean>;

  /** Quiz kèm câu hỏi theo position; service chụp bằng toQuestionSnapshot khi mở vòng (RB-04). */
  findQuizForRound(quizId: string): Promise<TournamentQuiz | null>;
  /** Tuỳ chọn đã lưu của vòng (xem TournamentRoundSettings). */
  findRoundSettings(roundId: string): Promise<TournamentRoundSettings>;
  /** Thêm vòng PENDING với roundIndex = max + 1 trong giao dịch khoá dòng giải (thêm đồng thời không trùng thứ tự). */
  addRound(data: NewTournamentRound): Promise<TournamentRound>;
  /**
   * Mở vòng trong một giao dịch khoá dòng giải: kiểm tra lại không có vòng RUNNING; tạo phiên live WAITING (kind OPEN,
   * gắn liveSessionId) hoặc bài giao OPEN bằng link kèm danh sách được giao (gắn assignmentId); vòng PENDING → RUNNING,
   * startedAt; vòng đầu thì giải → RUNNING. Có vòng khác đang chạy thì trả null, không ghi gì.
   */
  startRound(
    data: StartTournamentRoundData,
  ): Promise<TournamentRoundWithLinks | null>;
  /**
   * Chốt vòng trong một giao dịch: vòng RUNNING → ENDED, endedAt, keepTopN; đặt eliminatedAfterRound = roundIndex cho
   * `eliminatedParticipantIds` (chỉ người còn trong giải). Vòng không còn RUNNING thì trả false, không ghi gì.
   */
  finishRound(data: {
    roundId: string;
    roundIndex: number;
    at: Date;
    keepTopN: number | null;
    eliminatedParticipantIds: string[];
  }): Promise<boolean>;
  /** Kết quả thô của các vòng ENDED, theo roundIndex tăng dần. */
  listEndedRoundResults(tournamentId: string): Promise<TournamentRoundResult[]>;
  /** Giải → ENDED, endedAt = at, khi không có vòng RUNNING (điều kiện trong câu lệnh); trả false nếu không đổi được. */
  end(id: string, at: Date): Promise<boolean>;
}
