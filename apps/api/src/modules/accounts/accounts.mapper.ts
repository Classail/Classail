import {
  LEGAL_TERMS_VERSION,
  type AccountExport,
  type AvatarImage,
  type AvatarView,
  type InvitationView,
  type MembershipView,
  type MeResponse,
  type MyPlan,
  type Mode,
} from '@classail/contracts';
import type {
  AccountExportRecord,
  AccountProfile,
  InvitationRecord,
  MembershipWithOrg,
} from './accounts.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.

/** Phần tính ở service, không lưu trong bảng accounts. */
export interface MeExtras {
  /** Từ Supabase Auth (email_confirmed_at). */
  emailVerified: boolean;
  /** policy.modes(user), RB-43, RB-46. */
  modes: Mode[];
  /** policy.canTeachClasses(user), RB-46. */
  canTeachClasses: boolean;
  /** plansService.myPlan(user.id); null với tài khoản quản trị tổ chức. */
  plan: MyPlan | null;
  /** Ảnh đang hiện và ảnh nhà cung cấp, đã ký URL (AvatarImageStore, RB-150). */
  avatar: AvatarView | null;
  providerAvatar: AvatarImage | null;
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
    termsAcceptedVersion: profile.termsVersion,
    mustAcceptTerms: profile.termsVersion !== LEGAL_TERMS_VERSION,
    theme: profile.theme,
    locale: profile.locale,
    isPlatformAdmin: profile.isPlatformAdmin,
    plan: extras.plan,
    avatar: extras.avatar,
    avatarChoice: profile.avatarChoice,
    providerAvatar: extras.providerAvatar,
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

/** GET /me/export (RB-66): ngày giờ sang ISO, không thêm trường nào ngoài AccountExport. `images` đọc từ kho ảnh. */
export function toAccountExport(
  record: AccountExportRecord,
  exportedAt: Date,
  images: { image: string | null; providerImage: string | null },
): AccountExport {
  const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);
  const { account } = record;
  return {
    exportedAt: exportedAt.toISOString(),
    termsAcceptedVersion: account.termsVersion,
    termsAcceptedAt: iso(account.termsAcceptedAt),
    profile: {
      id: account.id,
      email: account.email,
      name: account.name,
      createdAt: account.createdAt.toISOString(),
      avatar: {
        choice: account.avatarChoice,
        preset: account.avatarPreset,
        ...images,
      },
    },
    memberships: record.memberships.map((m) => ({
      orgName: m.orgName,
      role: m.role,
      studentId: m.studentId,
      joinedAt: iso(m.respondedAt),
    })),
    classes: record.classes.map((c) => ({
      className: c.className,
      subjectCode: c.subjectCode,
      joinedAt: c.joinedAt.toISOString(),
    })),
    attempts: record.attempts.map((a) => ({
      ...a,
      submittedAt: iso(a.submittedAt),
    })),
    liveParticipations: record.liveParticipations.map((p) => ({
      ...p,
      endedAt: iso(p.endedAt),
    })),
    paperExams: record.paperExams.map((e) => ({
      ...e,
      publishedAt: e.publishedAt.toISOString(),
    })),
    quizzes: record.quizzes.map((q) => ({
      ...q,
      updatedAt: q.updatedAt.toISOString(),
    })),
  };
}
