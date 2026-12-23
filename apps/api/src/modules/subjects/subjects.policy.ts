import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireClassAccess,
  requireOwner,
} from '../../common/access/org-access';
import type { Subject } from '../../generated/prisma/client';

/** Quyền với môn học (RB-46, RB-54): tài khoản thường; chỉ chủ môn xem và sửa. */
@Injectable()
export class SubjectsPolicy {
  /** Mọi tài khoản thường (RB-43, RB-46); `orgId` là chỗ chứa của môn, đang bị khoá thì ORG_SUSPENDED (RB-116). */
  assertRegular(user: AuthUser, orgId?: Id): void {
    requireClassAccess(user, orgId);
  }

  /** Người khác nhận NOT_OWNER (RB-19). */
  assertOwner(user: AuthUser, subject: Pick<Subject, 'ownerId'>): void {
    requireOwner(user, subject.ownerId);
  }
}
