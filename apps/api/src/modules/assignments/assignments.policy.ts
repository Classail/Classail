import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  requireRegularAccount,
  requireLearnerRole,
  requireOwner,
  requireTeacherRole,
} from '../../common/access/org-access';
import type {
  Assignment,
  Attempt,
  Classroom,
  Quiz,
} from '../../generated/prisma/client';
import type {
  AssignmentRecipientProgress,
  AssignmentRecord,
} from './assignments.repository';

/**
 * Quyền với bài giao và lượt làm. Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 */
@Injectable()
export class AssignmentsPolicy {
  /** Mẫu đã làm: giao bài, xem bài đã giao cần vai trò Giảng viên; giao lớp thì ở tổ chức của lớp (RB-46). */
  assertCanAssign(user: AuthUser, orgId?: Id): void {
    requireTeacherRole(user, orgId);
  }

  /** Mẫu đã làm: chỉ giao quiz của mình (RB-19); quiz công khai của người khác thì nhân bản trước (RB-45). */
  assertQuizOwner(user: AuthUser, quiz: Pick<Quiz, 'ownerId'>): void {
    requireOwner(user, quiz.ownerId);
  }

  /** Mẫu đã làm: chỉ giao cho lớp mình sở hữu (RB-21). */
  assertClassOwner(
    user: AuthUser,
    classroom: Pick<Classroom, 'ownerId'>,
  ): void {
    requireOwner(user, classroom.ownerId);
  }

  /** Mẫu đã làm: theo dõi, đóng bài chỉ dành cho người giao (RB-19). */
  assertOwner(user: AuthUser, assignment: Pick<Assignment, 'ownerId'>): void {
    requireOwner(user, assignment.ownerId);
  }

  /** Mẫu đã làm: danh sách bài được giao cho tôi (S-01) cần vai trò Người học (RB-46). */
  assertLearner(user: AuthUser): void {
    requireLearnerRole(user);
  }

  /**
   * Bắt đầu làm bài (S-03).
   * - Bài theo lớp (classId khác null): cần vai trò Người học ở tổ chức của lớp (requireLearnerRole với
   *   assignment.classroom.orgId, ORG_ROLE_REQUIRED, RB-46) và có trong danh sách chốt lúc giao (`recipient` khác null),
   *   không thì NOT_A_RECIPIENT (RB-22, RB-23). Tài khoản vừa kích hoạt còn PENDING được đi tiếp để làm bài;
   *   vào lớp sau khi giao không làm được bài cũ.
   * - Bài giao bằng link (classId null): cần vai trò Người học ở một tổ chức (requireLearnerRole, ORG_ROLE_REQUIRED,
   *   RB-46: làm bài được giao cần vai trò Người học); tài khoản quản trị tổ chức vì vậy cũng bị chặn (RB-43).
   */
  assertCanStart(
    user: AuthUser,
    assignment: AssignmentRecord,
    recipient: AssignmentRecipientProgress | null,
  ): void {
    if (assignment.classId) {
      const orgId = assignment.classroom?.orgId;
      const isActivatedPending =
        !!orgId &&
        !!recipient?.account?.memberships.some(
          (membership) =>
            membership.orgId === orgId && membership.status === 'PENDING',
        );
      // Vai trò trước, danh sách sau: người không có vai trò Người học nhận ORG_ROLE_REQUIRED (RB-46).
      if (!isActivatedPending) requireLearnerRole(user, orgId);
      if (!recipient)
        throw new AppError(
          'NOT_A_RECIPIENT',
          'Bạn không có trong danh sách được giao bài này.',
        );
      return;
    }

    requireRegularAccount(user);
    requireLearnerRole(user);
  }

  /** Mẫu đã làm: xem, lưu, nộp, xem kết quả lượt làm chỉ dành cho người làm (RB-19, AC-08). */
  assertAttemptOwner(
    user: AuthUser,
    attempt: Pick<Attempt, 'accountId'>,
  ): void {
    requireOwner(user, attempt.accountId);
  }
}
