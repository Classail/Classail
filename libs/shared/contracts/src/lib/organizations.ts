// Nhóm tổ chức, thành viên, lời mời, kích hoạt (SCRUM-96).
import type { Id, IsoDate } from './http';
import type { MemberStatus, OrgRole } from './statuses';

/** POST /organizations */
export interface CreateOrganizationRequest {
  name: string;
  /** Tên miền email, ví dụ hcmus.edu.vn; không bắt buộc. */
  domain?: string;
}

/** PATCH /organizations/{orgId} */
export interface UpdateOrganizationRequest {
  name?: string;
  domain?: string | null;
}

export interface OrganizationView {
  id: Id;
  name: string;
  domain: string | null;
  plan: string;
  maxMembers: number;
  memberCount: number;
  createdAt: IsoDate;
}

export interface MemberQuery {
  role?: OrgRole;
  status?: MemberStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}

/** GET /organizations/{orgId}/members */
export interface MemberView {
  id: Id;
  accountId: Id | null;
  name: string;
  email: string;
  role: OrgRole;
  status: MemberStatus;
  invitedBy: string | null;
  invitedAt: IsoDate;
  expiresAt: IsoDate;
  /** Lời mời quá hạn chưa trả lời (RB-32). */
  expired: boolean;
}

/** PATCH /organizations/{orgId}/members/{memberId} — chỉ giữa Giảng viên và Người học (RB-44). */
export interface UpdateMemberRequest {
  role: Exclude<OrgRole, 'ADMIN'>;
}

/** POST /organizations/{orgId}/invitations/preview và /invitations */
export interface InviteRequest {
  emails: string[];
  role: OrgRole;
}

/**
 * TH1: đã có tài khoản, gửi lời mời. TH2: chưa có tài khoản, tạo tài khoản chờ kích hoạt.
 * SKIP: đã là thành viên hoặc đang có lời mời. BUSY: tài khoản đang dạy hoặc học, không mời làm Quản trị.
 * ADMIN: tài khoản quản trị, không mời làm Giảng viên hay Người học (RB-44). INVALID: sai định dạng email.
 * FAILED: chỉ ở POST /invitations, lỗi khi tạo tài khoản hay ghi lời mời của email này (chưa gửi, gửi lại được);
 * các email khác vẫn gửi bình thường.
 */
export type InviteOutcome =
  'TH1' | 'TH2' | 'SKIP' | 'BUSY' | 'ADMIN' | 'INVALID' | 'FAILED';

export interface InviteResultItem {
  email: string;
  outcome: InviteOutcome;
  /** Chỉ có khi outcome là FAILED: lý do bằng tiếng Việt. */
  message?: string;
}

export interface InviteResponse {
  items: InviteResultItem[];
  sent: number;
  skipped: number;
}

/** GET /activations/{token} */
export interface ActivationView {
  email: string;
  orgName: string;
  role: OrgRole;
  expiresAt: IsoDate;
  expired: boolean;
}

/** POST /activations/{token} */
export interface ActivateRequest {
  name: string;
  /** Tối thiểu 8 ký tự. */
  password: string;
}

/** POST /activations/resend và /activations/{token}/resend (F12) */
export interface ResendActivationRequest {
  email: string;
}

/**
 * Luôn `{ resent: true }`, kể cả khi email không có, đã kích hoạt hay đã gửi đủ 5 lần trong giờ (RB-57): không cho
 * biết email nào có trong hệ thống.
 */
export interface ResendActivationResponse {
  resent: true;
}
