import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  requireClassAccess,
  requireOwner,
  requireRegularAccount,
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
  /**
   * Giao bài, xem bài đã giao: mọi tài khoản thường (RB-46). `orgId` là chỗ chứa của lớp, đang bị khoá thì
   * ORG_SUSPENDED (RB-116); quyền với lớp và bài xét tiếp bằng assertClassOwner, assertOwner.
   */
  assertCanAssign(user: AuthUser, orgId?: Id): void {
    requireClassAccess(user, orgId);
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
