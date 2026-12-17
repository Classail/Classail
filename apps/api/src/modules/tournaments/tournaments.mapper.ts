import type {
  TournamentDetail,
  TournamentRoundView,
  TournamentStandingRow,
  TournamentStandings,
  TournamentStatus,
  TournamentSummary,
  TournamentViewer,
} from '@classail/contracts';
import type {
  TournamentListItem,
  TournamentRoundWithLinks,
  TournamentWithContent,
} from './tournaments.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Làm sẵn vì chỉ chép trường và lọc theo người xem.
// Người xem lấy từ ownerId, hosts và viewerEntry (repo lọc theo id người xem); quyền xem giải do service kiểm tra trước.

/** Số dòng đầu người chơi thấy trên bảng điểm giải, ngoài dòng của mình (RB-29, RB-113). */
export const STANDINGS_PLAYER_VISIBLE_ROWS = 10;

/** Người tạo giải cấp lớp cũng là người dẫn (có dòng tournament_hosts). */
export function toTournamentViewer(
  tournament: TournamentListItem,
  viewerId: string,
): TournamentViewer {
  return {
    isCreator: tournament.ownerId === viewerId,
    isHost: tournament.hosts.some((host) => host.accountId === viewerId),
    joined: tournament.viewerEntry !== null,
  };
}

export function toTournamentSummary(
  tournament: TournamentListItem,
  viewerId: string,
): TournamentSummary {
  return {
    id: tournament.id,
    name: tournament.name,
    status: tournament.status,
    scope: tournament.scope,
    orgId: tournament.orgId,
    classId: tournament.classId,
    className: tournament.classroom?.name ?? null,
    hosts: tournament.hosts.map((host) => ({
      accountId: host.accountId,
      name: host.account.name,
    })),
    viewer: toTournamentViewer(tournament, viewerId),
    playerCount: tournament._count.participants,
    roundCount: tournament._count.rounds,
    createdAt: tournament.createdAt.toISOString(),
    endedAt: tournament.endedAt?.toISOString() ?? null,
  };
}

/** `showPin`: người tạo, người dẫn hoặc người chơi còn trong giải; PIN chỉ có khi vòng live đang chạy và phiên chưa kết thúc. */
export function toTournamentRoundView(
  round: TournamentRoundWithLinks,
  showPin: boolean,
): TournamentRoundView {
  const pinOpen =
    showPin &&
    round.status === 'RUNNING' &&
    round.liveSession !== null &&
    round.liveSession.status !== 'ENDED';
  return {
    roundIndex: round.roundIndex,
    kind: round.kind,
    status: round.status,
    quizTitle: round.quiz.title,
    liveSessionId: round.liveSessionId,
    pin: pinOpen ? (round.liveSession?.pin ?? null) : null,
    assignmentId: round.assignmentId,
    keepTopN: round.keepTopN,
    startedAt: round.startedAt?.toISOString() ?? null,
    endedAt: round.endedAt?.toISOString() ?? null,
  };
}

/**
 * Người tạo và người dẫn thấy mã giải, `me` là null. Người chơi không thấy mã; `me` là tên trong giải và vòng bị loại.
 * Thành viên của phạm vi chưa vào giải: không mã, không PIN, `me` null.
 */
export function toTournamentDetail(
  tournament: TournamentWithContent,
  viewerId: string,
): TournamentDetail {
  const summary = toTournamentSummary(tournament, viewerId);
  const manager = summary.viewer.isCreator || summary.viewer.isHost;
  const entry = tournament.viewerEntry;
  const showPin =
    manager || (entry !== null && entry.eliminatedAfterRound === null);
  return {
    ...summary,
    description: tournament.description,
    code: manager ? tournament.code : null,
    rounds: tournament.rounds.map((round) =>
      toTournamentRoundView(round, showPin),
    ),
    me:
      manager || entry === null
        ? null
        : {
            name: entry.name,
            eliminatedAfterRound: entry.eliminatedAfterRound,
          },
  };
}

/** Dòng đã xếp hạng (rankStandings ở tournaments.service.ts) kèm tài khoản để đánh dấu dòng của người xem. */
export type RankedStandingRow = Omit<TournamentStandingRow, 'isMe'> & {
  accountId: string;
};

/**
 * Người tạo và người dẫn (`isManager`) thấy toàn bộ. Người chơi thấy STANDINGS_PLAYER_VISIBLE_ROWS dòng đầu và dòng của mình (thêm ở cuối nếu
 * ngoài top), dòng của mình có isMe (RB-29, RB-113). Không trả accountId.
 */
export function toTournamentStandings(
  tournament: { id: string; status: TournamentStatus },
  ranked: readonly RankedStandingRow[],
  roundsCounted: number,
  viewer: { accountId: string; isManager: boolean },
): TournamentStandings {
  const strip = ({ accountId, ...row }: RankedStandingRow) =>
    accountId === viewer.accountId && !viewer.isManager
      ? { ...row, isMe: true }
      : row;
  let rows: TournamentStandingRow[];
  if (viewer.isManager) {
    rows = ranked.map(strip);
  } else {
    const top = ranked.slice(0, STANDINGS_PLAYER_VISIBLE_ROWS);
    const mine = ranked.find((row) => row.accountId === viewer.accountId);
    rows = (mine && !top.includes(mine) ? [...top, mine] : top).map(strip);
  }
  return {
    tournamentId: tournament.id,
    status: tournament.status,
    roundsCounted,
    rows,
  };
}
