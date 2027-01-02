import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  requireClassAccess,
  requireClassAction,
  requireManageActivity,
  requireOwner,
  requireRegularAccount,
  requireViewActivity,
  type ClassAccessRef,
  type ClassActivityRef,
} from '../../common/access/org-access';
import type { Assignment, Attempt, Quiz } from '../../generated/prisma/client';
import type {
  AssignmentRecipientProgress,
  AssignmentRecord,
  ClassMembership,
} from './assignments.repository';

/**
 * Quyền với bài giao và lượt làm. Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 */
@Injectable()
export class AssignmentsPolicy {
  /**
   * Giao bài, xem bài đã giao: mọi tài khoản thường (RB-46). `orgId` là chỗ chứa của lớp, đang bị khoá thì
   * ORG_SUSPENDED (RB-116); quyền với lớp và bài xét tiếp bằng assertCanAssignTo, assertCanView, assertCanManage.
   */
  assertCanAssign(user: AuthUser, orgId?: Id): void {
    requireClassAccess(user, orgId);
  }

  /** Mẫu đã làm: chỉ giao quiz của mình (RB-19); quiz công khai của người khác thì nhân bản trước (RB-45). */
  assertQuizOwner(user: AuthUser, quiz: Pick<Quiz, 'ownerId'>): void {
    requireOwner(user, quiz.ownerId);
  }

  /** Giao bài cho nhóm: Chủ nhóm và Admin (RB-21, RB-142). */
  assertCanAssignTo(user: AuthUser, classroom: ClassAccessRef): void {
    requireClassAction(user, classroom, 'assign');
  }

  /** Theo dõi bài: Chủ nhóm và Admin với mọi bài của nhóm; bài giao bằng link chỉ người giao (RB-19, RB-143). */
  assertCanView(user: AuthUser, assignment: ClassActivityRef): void {
    requireViewActivity(user, assignment);
  }

  /** Sửa, đóng, mở lại, chấm lại: Chủ nhóm với mọi bài, Admin với bài mình giao (RB-143). */
  assertCanManage(user: AuthUser, assignment: ClassActivityRef): void {
    requireManageActivity(user, assignment);
  }

  /**
   * Còn được làm bài của nhóm không (RB-142): Admin không làm bài nào; người từng là Admin chỉ làm bài giao từ lần đổi
   * vai trò gần nhất. Chỉ xét khi chưa có lượt: lượt cũ và kết quả vẫn xem được.
   */
  canLearn(
    assignment: Pick<Assignment, 'openedAt'>,
    membership: ClassMembership | null | undefined,
  ): boolean {
    if (!membership) return true;
    if (membership.role === 'ADMIN') return false;
    return !membership.roleSetAt || assignment.openedAt >= membership.roleSetAt;
  }

  assertCanLearn(
    assignment: Pick<Assignment, 'openedAt'>,
    membership: ClassMembership | null,
  ): void {
    if (!this.canLearn(assignment, membership))
      throw new AppError(
        'NOT_A_RECIPIENT',
        'Admin của nhóm không làm bài của nhóm. Sau khi thôi Admin, bạn chỉ làm được bài giao từ lúc đó.',
      );
  }

  /** Danh sách bài được giao cho tôi (S-01): mọi tài khoản thường (RB-46). */
  assertLearner(user: AuthUser): void {
    requireRegularAccount(user);
  }

  /**
   * Bắt đầu làm bài (S-03): tài khoản thường (RB-43, RB-46).
   * - Bài theo lớp (classId khác null): chỗ chứa của lớp không bị khoá (ORG_SUSPENDED, RB-116) và có trong danh sách
   *   chốt lúc giao (`recipient` khác null), không thì NOT_A_RECIPIENT (RB-22, RB-23): vào lớp sau khi giao không làm
   *   được bài cũ.
   * - Bài giao bằng link (classId null): ai có link cũng làm được.
   */
  assertCanStart(
    user: AuthUser,
    assignment: AssignmentRecord,
    recipient: AssignmentRecipientProgress | null,
  ): void {
    requireClassAccess(user, assignment.classroom?.orgId);
    if (assignment.classId && !recipient)
      throw new AppError(
        'NOT_A_RECIPIENT',
        'Bạn không có trong danh sách được giao bài này.',
      );
  }

  /** Mẫu đã làm: xem, lưu, nộp, xem kết quả lượt làm chỉ dành cho người làm (RB-19, AC-08). */
  assertAttemptOwner(
    user: AuthUser,
    attempt: Pick<Attempt, 'accountId'>,
  ): void {
    requireOwner(user, attempt.accountId);
  }
}
