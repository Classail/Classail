import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireLearnerRole,
  requireOwner,
  requireTeacherRole,
} from '../../common/access/org-access';
import type { Classroom } from '../../generated/prisma/client';

/**
 * Quyền với lớp. Lớp chỉ có trong tổ chức (RB-46). Service gọi policy trước khi đọc hay ghi;
 * policy ném AppError khi không được phép. Dùng hàm chung ở common/access/org-access.ts.
 */
@Injectable()
export class ClassesPolicy {
  /**
   * Trang lớp của giáo viên (T-11, T-12) cần vai trò Giảng viên trong tổ chức `orgId` (RB-46).
   * Tài khoản ngoài tổ chức và tài khoản quản trị (RB-43) nhận ORG_ROLE_REQUIRED.
   */
  assertTeacherIn(user: AuthUser, orgId: Id): void {
    requireTeacherRole(user, orgId);
  }

  /**
   * Chỉ giáo viên tạo lớp mới xem và quản lý lớp: chi tiết, đổi tên, lưu trữ, đổi mã, danh sách lớp (RB-19, RB-21).
   * Giáo viên khác cùng tổ chức nhận NOT_OWNER (AC-11: người ngoài/giáo viên khác không đọc roster).
   */
  assertOwner(user: AuthUser, classroom: Pick<Classroom, 'ownerId'>): void {
    requireOwner(user, classroom.ownerId);
  }

  /**
   * Vào lớp bằng mã và xem lớp của tôi cần vai trò Người học (RB-46, AC-11). Truyền `orgId` của lớp để buộc
   * đúng tổ chức; bỏ trống thì chỉ cần Người học ở một tổ chức bất kỳ. Thiếu thì ORG_ROLE_REQUIRED.
   */
  assertLearner(user: AuthUser, orgId?: Id): void {
    requireLearnerRole(user, orgId);
  }
}
