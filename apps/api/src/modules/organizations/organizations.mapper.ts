import type {
  ActivationView,
  InvitationView,
  InviteResponse,
  InviteResultItem,
  MemberView,
  OrganizationView,
} from '@aquora/contracts';
import type { InvitationCreatedEvent } from '../../common/events';
import type { OrgMember } from '../../generated/prisma/client';
import type { MailMessage } from '../../infrastructure/mail/mail.service';
import type {
  MemberRecord,
  OrganizationWithCount,
} from './organizations.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài,
// không bao giờ trả activationTokenHash. `now` luôn là clock.now() của máy chủ (NFR-09).

/** Lời mời quá hạn chưa trả lời (RB-32): PENDING hoặc INACTIVE và expiresAt đã qua. */
export function isInvitationExpired(
  member: Pick<OrgMember, 'status' | 'expiresAt'>,
  now: Date,
): boolean {
  return (
    (member.status === 'PENDING' || member.status === 'INACTIVE') &&
    member.expiresAt.getTime() <= now.getTime()
  );
}

export function toOrganizationView(
  org: OrganizationWithCount,
): OrganizationView {
  return {
    id: org.id,
    name: org.name,
    domain: org.domain,
    plan: org.plan,
    maxMembers: org.maxMembers,
    memberCount: org._count.members,
    createdAt: org.createdAt.toISOString(),
  };
}

export function toMemberView(member: MemberRecord, now: Date): MemberView {
  return {
    id: member.id,
    accountId: member.accountId,
    name: member.name,
    email: member.email,
    role: member.role,
    status: member.status,
    invitedBy: member.invitedBy?.name ?? null,
    invitedAt: member.invitedAt.toISOString(),
    expiresAt: member.expiresAt.toISOString(),
    expired: isInvitationExpired(member, now),
  };
}

/** Dòng của người đăng ký tổ chức không có người mời: hiện "Hệ thống" như mock. */
export function toInvitationView(
  member: MemberRecord,
  now: Date,
): InvitationView {
  return {
    memberId: member.id,
    orgId: member.orgId,
    orgName: member.org.name,
    role: member.role,
    status: member.status,
    invitedBy: member.invitedBy?.name ?? 'Hệ thống',
    invitedAt: member.invitedAt.toISOString(),
    expiresAt: member.expiresAt.toISOString(),
    expired: isInvitationExpired(member, now),
  };
}

export function toActivationView(
  member: MemberRecord,
  now: Date,
): ActivationView {
  return {
    email: member.email,
    orgName: member.org.name,
    role: member.role,
    expiresAt: member.expiresAt.toISOString(),
    expired: isInvitationExpired(member, now),
  };
}

/** Kết quả mời hoặc xem trước: sent là số email TH1, TH2; skipped là phần còn lại. */
export function toInviteResponse(items: InviteResultItem[]): InviteResponse {
  const sent = items.filter(
    (i) => i.outcome === 'TH1' || i.outcome === 'TH2',
  ).length;
  return { items, sent, skipped: items.length - sent };
}

/**
 * Sự kiện sau khi ghi lời mời (invite, resendInvitation). TH2 truyền token gốc và accountId null để notifications
 * không tạo thông báo cho tài khoản chưa kích hoạt (người nhận chưa đăng nhập được).
 */
export function toInvitationCreatedEvent(
  member: MemberRecord,
  invitedByName: string,
  activationToken: string | null,
): InvitationCreatedEvent {
  return {
    memberId: member.id,
    orgId: member.orgId,
    orgName: member.org.name,
    email: member.email,
    role: member.role,
    accountId: activationToken ? null : member.accountId,
    invitedByName,
    activationToken,
  };
}

/**
 * Email mời (TH1) hoặc kích hoạt (TH2), nội dung theo apps/web/src/screens/common/EmailPreview.tsx:
 * - TH1 (activationToken null): tiêu đề "<orgName> mời bạn vào Aquora"; "<invitedByName> đã mời bạn tham gia tổ chức
 *   với vai trò <vai trò>."; "Chấp nhận hoặc từ chối trong Aquora. Lời mời hết hạn sau 7 ngày."; liên kết
 *   `${webOrigin}/invitations/${memberId}` (I-01).
 * - TH2: tiêu đề "Kích hoạt tài khoản Aquora của bạn"; "<orgName> đã tạo tài khoản cho bạn. Kích hoạt để đặt tên hiển
 *   thị và mật khẩu, rồi chấp nhận hoặc từ chối lời mời."; "Liên kết kích hoạt có hiệu lực 7 ngày."; liên kết
 *   `${webOrigin}/activate/${activationToken}` (I-02).
 * Tên vai trò: ADMIN Quản trị, TEACHER Giảng viên, LEARNER Người học.
 */
export function toInvitationMail(
  event: InvitationCreatedEvent,
  webOrigin: string,
): MailMessage {
  const origin = webOrigin.replace(/\/$/, '');
  const roleLabel =
    event.role === 'ADMIN'
      ? 'Quản trị'
      : event.role === 'TEACHER'
        ? 'Giảng viên'
        : 'Người học';

  if (!event.activationToken) {
    return {
      to: event.email,
      subject: `${event.orgName} mời bạn vào Aquora`,
      text: `${event.invitedByName} đã mời bạn tham gia tổ chức với vai trò ${roleLabel}.\nChấp nhận hoặc từ chối trong Aquora. Lời mời hết hạn sau 7 ngày.\n${origin}/invitations/${event.memberId}`,
    };
  }

  return {
    to: event.email,
    subject: 'Kích hoạt tài khoản Aquora của bạn',
    text: `${event.orgName} đã tạo tài khoản cho bạn. Kích hoạt để đặt tên hiển thị và mật khẩu, rồi chấp nhận hoặc từ chối lời mời.\nLiên kết kích hoạt có hiệu lực 7 ngày.\n${origin}/activate/${event.activationToken}`,
  };
}
