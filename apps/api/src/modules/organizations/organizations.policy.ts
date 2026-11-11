import { Injectable } from '@nestjs/common';
import type { InviteOutcome, OrgRole } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { requireAdminOf } from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import type { OrgMember } from '../../generated/prisma/client';
import type { AccountWithUsage } from './organizations.repository';

/** Kết quả xung đột vai trò khi mời hoặc chấp nhận (RB-44). */
export type InviteConflict = Extract<InviteOutcome, 'BUSY' | 'ADMIN'>;

/**
 * Quyền và quy tắc vai trò của mô-đun tổ chức. Service gọi policy trước khi đọc hay ghi; hàm assert… ném AppError
 * khi không được phép. Dùng hàm chung ở common/access/org-access.ts, không tự viết lại quy tắc vai trò.
 *
 * AuthUser.memberships chỉ có dòng JOINED của người đang gọi. Khi xét tài khoản khác (người được mời) hoặc cần số
 * hoạt động (RB-44), dùng AccountWithUsage do repository trả.
 */
@Injectable()
export class OrganizationsPolicy {
  /** Mẫu đã làm: cổng quản trị của tổ chức `orgId` chỉ cho quản trị viên đã tham gia tổ chức đó (RB-43). Sai thì ADMIN_ACCOUNT_ONLY. */
  assertAdminOf(user: AuthUser, orgId: string): void {
    requireAdminOf(user, orgId);
  }

  /**
   * Tài khoản quản trị tổ chức (RB-43): có ít nhất một dòng JOINED và mọi dòng JOINED đều là ADMIN.
   * Giống isAdminAccount ở common/access/org-access.ts nhưng xét trên bản ghi database (bỏ qua dòng PENDING,
   * INACTIVE, DECLINED).
   */
  isAdminAccount(account: AccountWithUsage): boolean {
    const joined = account.memberships.filter((m) => m.status === 'JOINED');
    return joined.length > 0 && joined.every((m) => m.role === 'ADMIN');
  }

  /**
   * Tài khoản đã dùng như tài khoản thường (RB-44, usedAsRegular ở apps/web/src/mock/store.ts): có vai trò TEACHER hoặc
   * LEARNER (JOINED) ở bất kỳ tổ chức nào, hoặc _count có quiz, lớp sở hữu, lớp tham gia, bài đã giao, bài được giao,
   * lượt làm, phiên live lớn hơn 0.
   */
  usedAsRegular(account: AccountWithUsage): boolean {
    const hasRegularRole = account.memberships.some(
      (m) =>
        m.status === 'JOINED' && (m.role === 'TEACHER' || m.role === 'LEARNER'),
    );
    if (hasRegularRole) return true;
    const c = account._count;
    return (
      c.quizzes > 0 ||
      c.classesOwned > 0 ||
      c.classMemberships > 0 ||
      c.assignmentsOwned > 0 ||
      c.assignmentsGiven > 0 ||
      c.attempts > 0 ||
      c.liveSessions > 0
    );
  }

  /**
   * Lời mời vai trò `role` có hợp với tài khoản đã có không (RB-44, inviteConflict ở mock):
   * - role ADMIN mà usedAsRegular(account) thì 'BUSY' (tài khoản đang dạy, học hoặc soạn quiz; dùng email khác).
   * - role TEACHER hoặc LEARNER mà isAdminAccount(account) thì 'ADMIN' (tài khoản quản trị không dạy, không học).
   * - Còn lại null. Tài khoản quản trị nhận thêm vai trò Quản trị ở tổ chức khác được.
   */
  inviteConflict(
    account: AccountWithUsage,
    role: OrgRole,
  ): InviteConflict | null {
    if (role === 'ADMIN' && this.usedAsRegular(account)) {
      return 'BUSY';
    }
    if (
      (role === 'TEACHER' || role === 'LEARNER') &&
      this.isAdminAccount(account)
    ) {
      return 'ADMIN';
    }
    return null;
  }

  /**
   * Đăng ký tổ chức (BR-ORG-01, RB-44): tài khoản usedAsRegular thì ACCOUNT_IN_USE ("Tài khoản này đã dùng để soạn quiz,
   * dạy hoặc học. Hãy đăng ký tổ chức bằng email khác."). Tài khoản quản trị của tổ chức khác thì được.
   */
  assertCanCreateOrganization(account: AccountWithUsage): void {
    if (this.usedAsRegular(account)) {
      throw new AppError(
        'ACCOUNT_IN_USE',
        'Tài khoản này đã dùng để soạn quiz, dạy hoặc học. Hãy đăng ký tổ chức bằng email khác.',
      );
    }
  }

  /**
   * Chỉ người nhận xem, chấp nhận, từ chối lời mời: member.accountId phải bằng user.id. Sai thì NOT_OWNER
   * ("Lời mời này gửi tới tài khoản khác.").
   */
  assertRecipient(user: AuthUser, member: Pick<OrgMember, 'accountId'>): void {
    if (member.accountId !== user.id) {
      throw new AppError('NOT_OWNER', 'Lời mời này gửi tới tài khoản khác.');
    }
  }

  /**
   * Đổi vai trò (RB-44): chỉ giữa TEACHER và LEARNER. Dòng đang ADMIN hoặc vai trò mới là ADMIN thì
   * ROLE_CHANGE_NOT_ALLOWED ("Không đổi vai trò giữa Quản trị và Giảng viên/Người học. Hãy loại khỏi tổ chức rồi mời
   * tài khoản phù hợp.").
   */
  assertCanChangeRole(member: Pick<OrgMember, 'role'>, role: OrgRole): void {
    if (member.role === 'ADMIN' || role === 'ADMIN') {
      throw new AppError(
        'ROLE_CHANGE_NOT_ALLOWED',
        'Không đổi vai trò giữa Quản trị và Giảng viên/Người học. Hãy loại khỏi tổ chức rồi mời tài khoản phù hợp.',
      );
    }
  }

  /**
   * Loại thành viên (RB-44): tổ chức luôn còn ít nhất một quản trị viên đã tham gia. Dòng ADMIN JOINED mà
   * `joinedAdminCount` <= 1 thì LAST_ADMIN. Lời mời ADMIN chưa trả lời (PENDING, INACTIVE, DECLINED) luôn loại được.
   */
  assertCanRemove(
    member: Pick<OrgMember, 'role' | 'status'>,
    joinedAdminCount: number,
  ): void {
    if (
      member.role === 'ADMIN' &&
      member.status === 'JOINED' &&
      joinedAdminCount <= 1
    ) {
      throw new AppError(
        'LAST_ADMIN',
        'Không thể loại quản trị viên cuối cùng của tổ chức.',
      );
    }
  }
}
