import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireClassAccess,
  requireOwner,
} from '../../common/access/org-access';
import type { Classroom } from '../../generated/prisma/client';

/**
 * Quyền với lớp: chủ lớp quản lý, thành viên lớp học; không xét vai trò trong tổ chức (RB-46, RB-123). Service gọi policy trước khi đọc hay ghi;
 * policy ném AppError khi không được phép. Dùng hàm chung ở common/access/org-access.ts.
 */
@Injectable()
export class ClassesPolicy {
  /**
   * Tạo lớp, dùng lớp, vào lớp bằng mã, lớp của tôi: mọi tài khoản thường (REGULAR_ACCOUNT_ONLY với tài khoản quản trị
   * tổ chức, RB-43). `orgId` là chỗ chứa của lớp: đang bị khoá thì ORG_SUSPENDED (RB-116).
   */
  assertRegular(user: AuthUser, orgId?: Id): void {
    requireClassAccess(user, orgId);
  }

  /**
   * Chỉ giáo viên tạo lớp mới xem và quản lý lớp: chi tiết, đổi tên, lưu trữ, đổi mã, danh sách lớp (RB-19, RB-21).
   * Người khác, kể cả thành viên lớp, nhận NOT_OWNER (AC-11: người ngoài lớp và chủ lớp khác không đọc roster).
   */
  assertOwner(user: AuthUser, classroom: Pick<Classroom, 'ownerId'>): void {
    requireOwner(user, classroom.ownerId);
  }
}
