import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireOwner,
  requireRegularAccount,
} from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import type { Quiz } from '../../generated/prisma/client';

/**
 * Quyền với quiz. Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 */
@Injectable()
export class QuizzesPolicy {
  /** Mẫu đã làm: chỉ chủ sở hữu xem, sửa, xuất bản, tổ chức (RB-19). */
  assertOwner(user: AuthUser, quiz: Pick<Quiz, 'ownerId'>): void {
    requireOwner(user, quiz.ownerId);
  }

  /** Mẫu đã làm: tài khoản quản trị tổ chức không soạn quiz (RB-43). */
  assertCanAuthor(user: AuthUser): void {
    requireRegularAccount(user);
  }

  /**
   * Nhân bản: quiz của mình, hoặc quiz công khai đã xuất bản của người khác (RB-45).
   * Tài khoản quản trị không nhân bản được (RB-43). Sai thì NOT_OWNER hoặc QUIZ_NOT_PUBLIC.
   */
  assertCanDuplicate(
    user: AuthUser,
    quiz: Pick<Quiz, 'ownerId' | 'visibility' | 'status'>,
  ): void {
    requireRegularAccount(user);
    if (quiz.ownerId === user.id) return;
    if (quiz.status !== 'PUBLISHED' || quiz.visibility !== 'PUBLIC')
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
  }
}
