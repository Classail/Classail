import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import { requireOwner } from '../../common/access/org-access';
import type {
  Assignment,
  LiveParticipant,
  LiveSession,
} from '../../generated/prisma/client';

/** Người chơi chỉ thấy chừng này dòng đầu bảng xếp hạng, cộng dòng của mình (RB-29). */
export const LEADERBOARD_TOP_N = 10;

/** Ai đang xem leaderboard: chủ phiên, hay một người tham gia (id của dòng live_participants). */
export type LeaderboardViewer =
  { role: 'HOST' } | { role: 'PARTICIPANT'; participantId: string };

/**
 * Quyền xem báo cáo. Service gọi policy trước khi tính hay trả dữ liệu; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 */
@Injectable()
export class ReportsPolicy {
  /**
   * Một dòng (đã làm): chỉ chủ phiên live hoặc chủ bài giao xem báo cáo đầy đủ và xuất CSV (RB-19, BR-TEA-08).
   * Sai thì NOT_OWNER.
   */
  assertOwner(user: AuthUser, activity: { ownerId: string }): void {
    requireOwner(user, activity.ownerId);
  }

  /**
   * Leaderboard và báo cáo live chỉ công bố khi phiên đã ENDED (RB-16, RB-28, BR-TEA-08).
   * WAITING hoặc RUNNING thì LIVE_NOT_ENDED; không lộ điểm hay đúng/sai khi phiên còn chạy (RB-39).
   */
  assertLiveEnded(session: Pick<LiveSession, 'id' | 'status'>): void {
    throw new NotImplementedException(
      `TODO(SCRUM-95): chặn xem kết quả phiên ${session.id} khi status ${session.status} khác ENDED`,
    );
  }

  /**
   * Xác định người xem leaderboard (RB-29, AC-14). Thứ tự kiểm tra:
   * - `user` là chủ phiên (user.id = ownerId) → HOST, thấy toàn bộ;
   * - `tokenHash` (hashToken của X-Participant-Token) trùng tokenHash của một người tham gia → PARTICIPANT;
   * - không có token nhưng `user` trùng accountId của một người tham gia → PARTICIPANT;
   * - người tìm được đã bị mời ra (kickedAt khác null) → PARTICIPANT_KICKED;
   * - không có `user` lẫn token → UNAUTHENTICATED;
   * - còn lại (token sai, người ngoài phiên) → PARTICIPANT_NOT_FOUND. Không cấp quyền cho người ngoài phiên.
   */
  resolveLeaderboardViewer(
    session: Pick<LiveSession, 'ownerId'> & {
      participants: Pick<
        LiveParticipant,
        'id' | 'accountId' | 'tokenHash' | 'kickedAt'
      >[];
    },
    user: AuthUser | undefined,
    tokenHash: string | undefined,
  ): LeaderboardViewer {
    throw new NotImplementedException(
      `TODO(SCRUM-95): xác định người xem bảng xếp hạng phiên của ${session.ownerId} (${session.participants.length} người tham gia) cho ${user?.id ?? 'khách'}, ${tokenHash ? 'có' : 'không có'} token`,
    );
  }

  /**
   * Phần bảng người xem được thấy (RB-29). `ranked` đã sắp theo hạng.
   * - HOST: mọi dòng, `me` null.
   * - PARTICIPANT: LEADERBOARD_TOP_N dòng đầu; `me` là dòng của chính họ, kể cả khi họ ở ngoài top 10.
   */
  visibleLeaderboard<T extends { participantId: string }>(
    viewer: LeaderboardViewer,
    ranked: T[],
  ): { rows: T[]; me: T | null } {
    throw new NotImplementedException(
      `TODO(SCRUM-95): cắt bảng ${ranked.length} dòng cho người xem ${viewer.role} (top ${LEADERBOARD_TOP_N} và hạng mình)`,
    );
  }

  /**
   * Người học chỉ thấy điểm bài giao sau khi bài CLOSED (RB-16). Dùng cho lịch sử S-09.
   * Giáo viên (chủ bài) xem báo cáo bất cứ lúc nào, không qua hàm này.
   */
  isAssignmentResultPublished(
    assignment: Pick<Assignment, 'id' | 'status'>,
  ): boolean {
    throw new NotImplementedException(
      `TODO(SCRUM-95): kết quả bài giao ${assignment.id} chỉ công bố khi status ${assignment.status} là CLOSED`,
    );
  }
}
