import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import { requireRegularAccount } from '../../common/access/org-access';
import type { Quiz } from '../../generated/prisma/client';

/**
 * Quyền với quiz công khai. Route đều mở (@Public), nên người gọi có thể là khách (user undefined).
 * Service gọi policy trước khi đọc hay ghi; policy ném AppError khi không được phép.
 */
@Injectable()
export class PublicQuizzesPolicy {
  /**
   * Quiz chơi được khi đã xuất bản (PUBLISHED) và đang công khai (PUBLIC) (RB-45). Nháp, bản sửa
   * (luôn là nháp) và quiz riêng tư đều không. Sai thì QUIZ_NOT_PUBLIC (404, cùng mã với quiz không tồn tại
   * để không lộ quiz riêng tư có hay không; P-02 hiện "Quiz không còn công khai").
   */
  assertPlayable(quiz: Pick<Quiz, 'status' | 'visibility'>): void {
    throw new NotImplementedException(
      `TODO(SCRUM-91): quiz ${quiz.status}/${quiz.visibility} chỉ chơi được khi PUBLISHED và PUBLIC, sai thì AppError QUIZ_NOT_PUBLIC`,
    );
  }

  /** Khách và tài khoản thường tự chơi được; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (RB-43). */
  assertCanPractice(user: AuthUser | undefined): void {
    if (user) requireRegularAccount(user);
  }
}
