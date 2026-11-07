// Nhóm tài khoản và thông báo (SCRUM-90). Đăng ký, đăng nhập, xác minh, đặt lại mật khẩu do Supabase Auth xử lý.
import type { Id, IsoDate } from './http.js';
import type { MemberStatus, Mode, OrgRole } from './statuses.js';

export interface MembershipView {
  orgId: Id;
  orgName: string;
  role: OrgRole;
}

/** GET /me */
export interface MeResponse {
  id: Id;
  email: string;
  name: string;
  /** Lấy từ Supabase Auth (email_confirmed_at). */
  emailVerified: boolean;
  activeOrgId: Id | null;
  /** Chỉ các tổ chức đã tham gia (JOINED). */
  memberships: MembershipView[];
  /** Giao diện được dùng, tính theo RB-43, RB-46. */
  modes: Mode[];
  /** Có vai trò Giảng viên ở một tổ chức: mở Lớp và Giao bài (RB-46). */
  canTeachClasses: boolean;
}

/** PATCH /me */
export interface UpdateMeRequest {
  /** 1 đến 40 ký tự (giống C-07). */
  name: string;
}

/** PUT /me/active-organization — null: về tài khoản cá nhân, không làm việc trong tổ chức nào. */
export interface SetActiveOrganizationRequest {
  organizationId: Id | null;
}

/** GET /me/invitations, GET /invitations/{memberId} */
export interface InvitationView {
  memberId: Id;
  orgId: Id;
  orgName: string;
  role: OrgRole;
  status: MemberStatus;
  invitedBy: string;
  invitedAt: IsoDate;
  expiresAt: IsoDate;
  expired: boolean;
}

export type NotificationKind = 'INVITE' | 'SYSTEM';

/** GET /me/notifications */
export interface NotificationView {
  id: Id;
  kind: NotificationKind;
  title: string;
  text: string;
  /** Có ở thông báo lời mời; mở I-01. */
  memberId: Id | null;
  read: boolean;
  createdAt: IsoDate;
}

export interface NotificationQuery {
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

/** PATCH /me/notifications/{id} */
export interface UpdateNotificationRequest {
  read: boolean;
}
