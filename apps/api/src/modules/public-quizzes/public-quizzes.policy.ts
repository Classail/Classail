import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import { requireRegularAccount } from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import type { Account, Quiz } from '../../generated/prisma/client';

/**
 * Quyền với quiz công khai. Route đọc/chơi mở (@Public); báo cáo cần đăng nhập.
 * Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 */
@Injectable()
export class PublicQuizzesPolicy {
  /**
   * Quiz chơi được khi đã xuất bản (PUBLISHED) và đang công khai (PUBLIC) (RB-45). Nháp, bản sửa
   * (luôn là nháp) và quiz riêng tư đều không. Sai thì QUIZ_NOT_PUBLIC (404, cùng mã với quiz không tồn tại
   * để không lộ quiz riêng tư có hay không; P-02 hiện "Quiz không còn công khai"). Quiz bị đội vận hành ẩn (RB-68)
   * hay tác giả bị quản trị nền tảng khoá (RB-118, tới khi mở khoá) cũng vậy.
   */
  assertPlayable(
    quiz: Pick<Quiz, 'status' | 'visibility'> &
      Partial<Pick<Quiz, 'publicHiddenAt'>> & {
        owner?: Partial<Pick<Account, 'suspendedAt'>>;
      },
  ): void {
    if (
      quiz.status !== 'PUBLISHED' ||
      quiz.visibility !== 'PUBLIC' ||
      quiz.publicHiddenAt != null ||
      quiz.owner?.suspendedAt != null
    )
      throw new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.');
  }

  /** Khách và tài khoản thường tự chơi được; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (RB-43). */
  assertCanPractice(user: AuthUser | undefined): void {
    if (user) requireRegularAccount(user);
  }
}
