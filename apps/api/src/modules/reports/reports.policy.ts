import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  type ClassAccessRef,
  canInClass,
  classRoleOf,
  requireOrgNotSuspended,
  requireViewActivity,
} from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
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
   * Xem báo cáo đầy đủ và xuất CSV: Chủ nhóm và Admin với mọi hoạt động của nhóm; ngoài lớp chỉ người tạo (RB-19,
   * RB-143, BR-TEA-08). Sai thì NOT_OWNER. Hoạt động của lớp đang bị khoá thì ORG_SUSPENDED (RB-116), như bảng điểm của lớp.
   */
  assertCanView(
    user: AuthUser,
    activity: {
      ownerId: string;
      classroom?: (ClassAccessRef & { orgId: string }) | null;
    },
  ): void {
    requireViewActivity(user, activity);
    if (activity.classroom)
      requireOrgNotSuspended(user, activity.classroom.orgId);
  }

  /**
   * Leaderboard và báo cáo live chỉ công bố khi phiên đã ENDED (RB-16, RB-28, BR-TEA-08).
   * WAITING hoặc RUNNING thì LIVE_NOT_ENDED; không lộ điểm hay đúng/sai khi phiên còn chạy (RB-39).
   */
  assertLiveEnded(session: Pick<LiveSession, 'id' | 'status'>): void {
    if (session.status !== 'ENDED') {
      throw new AppError('LIVE_NOT_ENDED', 'Phiên trực tiếp chưa kết thúc.');
    }
  }

  /**
   * Xác định người xem leaderboard (RB-29, AC-14). Thứ tự kiểm tra:
   * - `user` là người mở phiên, Chủ nhóm hoặc Admin của nhóm (RB-143) → HOST, thấy toàn bộ;
   * - `tokenHash` (hashToken của X-Participant-Token) trùng tokenHash của một người tham gia → PARTICIPANT;
   * - không có token nhưng `user` trùng accountId của một người tham gia → PARTICIPANT;
   * - người tìm được đã bị mời ra (kickedAt khác null) → PARTICIPANT_KICKED;
   * - không có `user` lẫn token → UNAUTHENTICATED;
   * - còn lại (token sai, người ngoài phiên) → PARTICIPANT_NOT_FOUND. Không cấp quyền cho người ngoài phiên.
   */
  resolveLeaderboardViewer(
    session: Pick<LiveSession, 'ownerId'> & {
      classroom?: ClassAccessRef | null;
      participants: Pick<
        LiveParticipant,
        'id' | 'accountId' | 'tokenHash' | 'kickedAt'
      >[];
    },
    user: AuthUser | undefined,
    tokenHash: string | undefined,
  ): LeaderboardViewer {
    if (
      user &&
      (user.id === session.ownerId ||
        (session.classroom &&
          canInClass(classRoleOf(user, session.classroom), 'viewResults')))
    ) {
      return { role: 'HOST' };
    }
    let participant: (typeof session.participants)[number] | undefined;
    if (tokenHash) {
      participant = session.participants.find((p) => p.tokenHash === tokenHash);
    } else if (user) {
      participant =
        session.participants.find(
          (p) => p.accountId === user.id && p.kickedAt === null,
        ) ?? session.participants.find((p) => p.accountId === user.id);
    }
    if (participant) {
      if (participant.kickedAt !== null) {
        throw new AppError(
          'PARTICIPANT_KICKED',
          'Người tham gia đã bị mời ra khỏi phòng.',
        );
      }
      return { role: 'PARTICIPANT', participantId: participant.id };
    }
    if (!user && !tokenHash) {
      throw new AppError(
        'UNAUTHENTICATED',
        'Cần đăng nhập hoặc gửi X-Participant-Token.',
      );
    }
    throw new AppError(
      'PARTICIPANT_NOT_FOUND',
      'Không tìm thấy người tham gia trong phiên này.',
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
    if (viewer.role === 'HOST') {
      return { rows: ranked, me: null };
    }
    const rows = ranked.slice(0, LEADERBOARD_TOP_N);
    const me =
      ranked.find((r) => r.participantId === viewer.participantId) ?? null;
    return { rows, me };
  }

  /**
   * Điểm và báo cáo bài giao chỉ công bố sau khi CLOSED (RB-16, BR-TEA-08).
   * Dùng cho báo cáo, CSV và lịch sử; chủ bài theo dõi tiến độ qua endpoint bài giao.
   */
  isAssignmentResultPublished(
    assignment: Pick<Assignment, 'id' | 'status'>,
  ): boolean {
    return assignment.status === 'CLOSED';
  }
}
