import type { Id, OrgRole } from '@aquora/contracts';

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
  email: string;
  name: string;
  activeOrgId: Id | null;
  memberships: AuthMembership[];
  /** Quản trị nền tảng (RB-98); guard đọc từ accounts.is_platform_admin. Không có nghĩa là false. */
  isPlatformAdmin?: boolean;
}
