import type { Id, OrgRole } from '@classail/contracts';
import type { AccountKind } from '../../generated/prisma/client';

/** Một tổ chức tài khoản đã tham gia (chỉ trạng thái JOINED). */
export interface AuthMembership {
  orgId: Id;
  role: OrgRole;
}

/**
 * Người đang gọi API, do SupabaseJwtGuard gắn vào request sau khi xác thực token.
 * Lấy trong controller bằng `@CurrentUser() user: AuthUser`; truyền xuống service, không đọc `req` ở service.
 */
export interface AuthUser {
  id: Id;
  kind: AccountKind;
  email: string;
  name: string;
  activeOrgId: Id | null;
  memberships: AuthMembership[];
  /** Chưa đồng ý phiên bản điều khoản hiện hành (RB-62). Chỉ guard sử dụng để giới hạn request. */
  mustAcceptTerms?: boolean;
  /** Phiên OAuth còn lời mời INACTIVE chưa hết hạn, guard sẽ gọi OrganizationsService kích hoạt (F65, RB-133). Chỉ guard sử dụng. */
  hasInactiveMemberships?: boolean;
  /** Quản trị nền tảng (RB-98); guard đọc từ accounts.is_platform_admin. Không có nghĩa là false. */
  isPlatformAdmin?: boolean;
  /**
   * Tổ chức đã tham gia (JOINED) nhưng đang bị quản trị nền tảng tạm khoá (RB-116). Guard bỏ các tổ chức này khỏi
   * `memberships` và ghi id vào đây để requireAdminOf, requireTeacherRole, requireLearnerRole ném 403 ORG_SUSPENDED
   * thay vì lỗi thiếu vai trò. Không có nghĩa là không tổ chức nào bị khoá.
   */
  suspendedOrgIds?: Id[];
  /**
   * Vai trò ở các tổ chức trong `suspendedOrgIds` (guard điền cùng lúc). Dùng để giao diện được dùng (modesFor) không
   * đổi khi tổ chức bị khoá, và để require* không chỉ định tổ chức vẫn báo ORG_SUSPENDED đúng chỗ.
   */
  suspendedMemberships?: AuthMembership[];
}
