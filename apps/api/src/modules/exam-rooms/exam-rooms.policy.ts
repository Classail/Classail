import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import {
  requireOwner,
  requireTeacherRole,
} from '../../common/access/org-access';

/** Quyền với sơ đồ phòng và buổi thi (BRD v1.0 RB-87, RB-88): Giảng viên trong tổ chức; chỉ chủ. */
@Injectable()
export class ExamRoomsPolicy {
  assertTeacher(user: AuthUser, orgId?: string): void {
    requireTeacherRole(user, orgId);
  }

  assertOwner(user: AuthUser, row: { ownerId: string }): void {
    requireOwner(user, row.ownerId);
  }

  /** Buổi thi đã kết thúc không xếp, đổi chỗ, điểm danh hay ghi vi phạm được nữa (RB-89, RB-91). */
  assertOpen(seating: { status: string }): void {
    if (seating.status !== 'OPEN')
      throw new AppError(
        'SEATING_FINISHED',
        'Buổi thi đã kết thúc. Mở lại buổi thi để sửa.',
      );
  }
}
