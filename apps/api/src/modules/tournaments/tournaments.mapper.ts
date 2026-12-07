import type {
  TournamentDetail,
  TournamentRoundView,
  TournamentStandingRow,
  TournamentStandings,
  TournamentStatus,
  TournamentSummary,
} from '@aquora/contracts';
import type { TournamentParticipant } from '../../generated/prisma/client';
import type {
  TournamentListItem,
  TournamentRoundWithLinks,
  TournamentWithContent,
} from './tournaments.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Làm sẵn vì chỉ chép trường và lọc theo người xem;
// người xem (chủ giải hay người chơi) do service xác định.

/** Số dòng đầu người chơi thấy trên bảng điểm giải, ngoài dòng của mình (RB-29, RB-113). */
export const STANDINGS_PLAYER_VISIBLE_ROWS = 10;

export function toTournamentSummary(
  tournament: TournamentListItem,
  viewerId: string,
): TournamentSummary {
  return {
    id: tournament.id,
    name: tournament.name,
    status: tournament.status,
    owned: tournament.ownerId === viewerId,
    playerCount: tournament._count.participants,
    roundCount: tournament._count.rounds,
    createdAt: tournament.createdAt.toISOString(),
    endedAt: tournament.endedAt?.toISOString() ?? null,
  };
}

/** `showPin`: chủ giải hoặc người chơi còn trong giải; PIN chỉ có khi vòng live đang chạy và phiên chưa kết thúc. */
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
 * Chủ giải thấy mã giải, `me` là null. Người chơi không thấy mã; `me` là tên trong giải và vòng bị loại.
 * `participant` là dòng người chơi của người xem (null với chủ giải).
 */
export function toTournamentDetail(
  tournament: TournamentWithContent,
  viewerId: string,
  participant: Pick<
    TournamentParticipant,
    'name' | 'eliminatedAfterRound'
  > | null,
): TournamentDetail {
  const owned = tournament.ownerId === viewerId;
  const showPin =
    owned ||
    (participant !== null && participant.eliminatedAfterRound === null);
  return {
    ...toTournamentSummary(tournament, viewerId),
    description: tournament.description,
    code: owned ? tournament.code : null,
    rounds: tournament.rounds.map((round) =>
      toTournamentRoundView(round, showPin),
    ),
    me:
      owned || participant === null
        ? null
        : {
            name: participant.name,
            eliminatedAfterRound: participant.eliminatedAfterRound,
          },
  };
}

/** Dòng đã xếp hạng (rankStandings ở tournaments.service.ts) kèm tài khoản để đánh dấu dòng của người xem. */
export type RankedStandingRow = Omit<TournamentStandingRow, 'isMe'> & {
  accountId: string;
};

/**
 * Chủ giải thấy toàn bộ. Người chơi thấy STANDINGS_PLAYER_VISIBLE_ROWS dòng đầu và dòng của mình (thêm ở cuối nếu
 * ngoài top), dòng của mình có isMe (RB-29, RB-113). Không trả accountId.
 */
export function toTournamentStandings(
  tournament: { id: string; status: TournamentStatus },
  ranked: readonly RankedStandingRow[],
  roundsCounted: number,
  viewer: { accountId: string; isOwner: boolean },
): TournamentStandings {
  const strip = ({ accountId, ...row }: RankedStandingRow) =>
    accountId === viewer.accountId && !viewer.isOwner
      ? { ...row, isMe: true }
      : row;
  let rows: TournamentStandingRow[];
  if (viewer.isOwner) {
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
