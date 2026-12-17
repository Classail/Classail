import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireOwner,
  requireTeacherRole,
} from '../../common/access/org-access';
import type { Subject } from '../../generated/prisma/client';

/** Quyền với môn học (RB-46, RB-54). Chỉ Giảng viên trong tổ chức; chỉ chủ môn xem và sửa. */
@Injectable()
export class SubjectsPolicy {
  /** Trang Môn học cần vai trò Giảng viên trong tổ chức `orgId`; thiếu thì ORG_ROLE_REQUIRED. */
  assertTeacherIn(user: AuthUser, orgId: Id): void {
    requireTeacherRole(user, orgId);
  }

  /** Giảng viên khác nhận NOT_OWNER (RB-19). */
  assertOwner(user: AuthUser, subject: Pick<Subject, 'ownerId'>): void {
    requireOwner(user, subject.ownerId);
  }
}
