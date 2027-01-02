import { Injectable } from '@nestjs/common';
import type { Id } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireClassAccess,
  requireClassAction,
  type ClassAccessRef,
  type ClassAccessRole,
  type ClassAction,
} from '../../common/access/org-access';

/**
 * Quyền với lớp theo vai trò trong nhóm (RB-142); không xét vai trò trong tổ chức (RB-46, RB-123). Service gọi policy
 * trước khi đọc hay ghi; policy ném AppError khi không được phép. Dùng hàm chung ở common/access/org-access.ts.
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
   * Việc `action` trong bảng CLASS_ACTIONS (BRD 7.12). Người ngoài, Thành viên, và Admin với việc chỉ của Chủ nhóm nhận
   * NOT_OWNER (RB-19, AC-11, AC-77). Trả vai trò của người gọi.
   */
  assertCan(
    user: AuthUser,
    classroom: ClassAccessRef,
    action: ClassAction,
  ): ClassAccessRole {
    return requireClassAction(user, classroom, action);
  }
}
