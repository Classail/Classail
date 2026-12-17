import { Injectable } from '@nestjs/common';
import type { Id, Mode } from '@classail/contracts';
import {
  canTeachClasses,
  modesFor,
  requireOrgNotSuspended,
} from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';

/**
 * Quyền và giao diện của tài khoản đang đăng nhập. Service gọi policy; policy ném AppError khi không được phép.
 * Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 */
@Injectable()
export class AccountsPolicy {
  /** Giao diện được dùng: tài khoản quản trị chỉ có 'admin' (RB-43); Người học trong tổ chức thêm 'learner' (RB-46). */
  modes(user: AuthUser): Mode[] {
    return modesFor(user);
  }

  /** Có vai trò Giảng viên ở một tổ chức thì mở Lớp và Giao bài (RB-46). */
  canTeachClasses(user: AuthUser): boolean {
    return canTeachClasses(user);
  }

  /**
   * Chỉ chọn làm tổ chức đang làm việc một tổ chức mình đã tham gia (RB-31).
   * user.memberships do guard nạp, đã lọc trạng thái JOINED; lời mời PENDING, INACTIVE, DECLINED không tính.
   * Sai thì ORGANIZATION_NOT_FOUND (404, không lộ tổ chức mình không thuộc về). Tổ chức mình đã tham gia nhưng đang
   * bị quản trị nền tảng tạm khoá thì 403 ORG_SUSPENDED (RB-116).
   */
  assertJoined(user: AuthUser, orgId: Id): void {
    requireOrgNotSuspended(user, orgId);
    const joined = user.memberships.some((m) => m.orgId === orgId);
    if (!joined) {
      throw new AppError(
        'ORGANIZATION_NOT_FOUND',
        'Không tìm thấy tổ chức hoặc bạn chưa tham gia tổ chức này.',
      );
    }
  }
}
