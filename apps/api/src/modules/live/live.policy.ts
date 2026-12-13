import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireOwner,
  requireRegularAccount,
  requireTeacherRole,
} from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import type {
  Account,
  LiveKind,
  LiveParticipant,
  LiveSession,
  Quiz,
} from '../../generated/prisma/client';
import type { ClassForLive } from './live.repository';

/**
 * Quyền với phiên live. Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 * Khách live không có AuthUser: quyền của khách dựa trên participantToken (X-Participant-Token).
 */
@Injectable()
export class LivePolicy {
  /** Mẫu đã làm: chỉ chủ phiên xem và điều khiển phiên, sảnh, người tham gia (RB-19). Sai thì NOT_OWNER. */
  assertHost(user: AuthUser, session: Pick<LiveSession, 'ownerId'>): void {
    requireOwner(user, session.ownerId);
  }

  /** Mẫu đã làm: live mở dành cho mọi tài khoản thường; tài khoản quản trị tổ chức không mở live (RB-43). */
  assertCanCreateOpen(user: AuthUser): void {
    requireRegularAccount(user);
  }

  /** Mẫu đã làm: chỉ mở live từ quiz của mình (RB-19). Sai thì NOT_OWNER. */
  assertQuizOwner(user: AuthUser, quiz: Pick<Quiz, 'ownerId'>): void {
    requireOwner(user, quiz.ownerId);
  }

  /**
   * Mở live từ quiz của người khác (RB-128): chỉ live mở (CLASS thì NOT_OWNER như assertQuizOwner) và quiz phải
   * đang công khai: đã xuất bản, PUBLIC (không PRIVATE, không chờ duyệt), chưa bị đội vận hành ẩn (RB-68), tác giả
   * không bị khoá (RB-118). Cùng điều kiện với PublicQuizzesPolicy.assertPlayable; sai thì QUIZ_NOT_PUBLIC (404,
   * không lộ quiz riêng tư có hay không).
   */
  assertCanHostPublicQuiz(
    user: AuthUser,
    quiz: Pick<Quiz, 'ownerId' | 'status' | 'visibility' | 'publicHiddenAt'> & {
      owner: Pick<Account, 'suspendedAt'>;
    },
    kind: LiveKind,
  ): void {
    if (kind !== 'OPEN') {
      requireOwner(user, quiz.ownerId);
      return;
    }
    if (
      quiz.status !== 'PUBLISHED' ||
      quiz.visibility !== 'PUBLIC' ||
      quiz.publicHiddenAt != null ||
      quiz.owner.suspendedAt != null
    )
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
  }

  /**
   * Live lớp: tài khoản thường (RB-43), có vai trò Giảng viên ở tổ chức của lớp (requireTeacherRole với
   * classroom.orgId, RB-46) và là chủ lớp (requireOwner với classroom.ownerId, RB-21).
   * Sai thì REGULAR_ACCOUNT_ONLY, ORG_ROLE_REQUIRED hoặc NOT_OWNER.
   */
  assertCanCreateForClass(user: AuthUser, classroom: ClassForLive): void {
    requireRegularAccount(user);
    requireTeacherRole(user, classroom.orgId);
    requireOwner(user, classroom.ownerId);
  }

  /**
   * Live lớp cho phép khách có PIN vào bằng biểu mẫu (RB-22, RB-46, RB-58).
   * Đăng nhập và tư cách thành viên chỉ phục vụ ghép kết quả, không phải điều kiện vào phòng.
   * Giữ tham số tương thích; service kiểm tra biểu mẫu, trạng thái phiên và quyền vào lại.
   */
  assertCanJoinClassLive(
    _user: AuthUser | undefined,
    _inRoster: boolean,
  ): void {
    // Không chặn khách hoặc người ngoài danh sách lớp.
  }

  /**
   * Token phải thuộc đúng phiên trên URL. Không tìm thấy token hoặc token của phiên khác đều trả
   * PARTICIPANT_NOT_FOUND (không tiết lộ phiên khác, AC-08).
   */
  assertParticipantOf<P extends Pick<LiveParticipant, 'sessionId'>>(
    participant: P | null,
    sessionId: string,
  ): asserts participant is P {
    if (!participant || participant.sessionId !== sessionId)
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Không tìm thấy người tham gia trong phiên này.',
      );
  }

  /** Người đã bị loại không đổi nhân vật, không trả lời được (PARTICIPANT_KICKED, RB-41). */
  assertNotKicked(participant: Pick<LiveParticipant, 'id' | 'kickedAt'>): void {
    if (participant.kickedAt)
      throw new AppError('PARTICIPANT_KICKED', 'Bạn đã bị loại khỏi phòng.');
  }
}
