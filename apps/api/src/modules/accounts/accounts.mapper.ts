import type {
  InvitationView,
  MembershipView,
  MeResponse,
  Mode,
} from '@aquora/contracts';
import type {
  AccountProfile,
  InvitationRecord,
  MembershipWithOrg,
} from './accounts.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.

/** Phần tính ở service, không lưu trong bảng accounts. */
export interface MeExtras {
  /** Từ Supabase Auth (email_confirmed_at). */
  emailVerified: boolean;
  /** policy.modes(user), RB-43, RB-46. */
  modes: Mode[];
  /** policy.canTeachClasses(user), RB-46. */
  canTeachClasses: boolean;
}

export function toMembershipView(m: MembershipWithOrg): MembershipView {
  return { orgId: m.orgId, orgName: m.org.name, role: m.role };
}

export function toMeResponse(
  profile: AccountProfile,
  extras: MeExtras,
): MeResponse {
  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    emailVerified: extras.emailVerified,
    activeOrgId: profile.activeOrgId,
    memberships: profile.memberships.map(toMembershipView),
    modes: extras.modes,
    canTeachClasses: extras.canTeachClasses,
  };
}

/** `now` lấy từ ClockService; quá expiresAt (7 ngày, RB-32) thì expired. */
export function toInvitationView(
  record: InvitationRecord,
  now: Date,
): InvitationView {
  return {
    memberId: record.id,
    orgId: record.orgId,
    orgName: record.org.name,
    role: record.role,
    status: record.status,
    invitedBy: record.invitedBy?.name ?? '',
    invitedAt: record.invitedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    expired: record.expiresAt.getTime() < now.getTime(),
  };
}
