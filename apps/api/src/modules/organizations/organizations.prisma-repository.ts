import { Injectable, NotImplementedException } from '@nestjs/common';
import type { OrgMember, OrgRole } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AccountWithUsage,
  CreateOrganizationData,
  InvitationData,
  MemberListFilter,
  MemberRecord,
  OrganizationWithCount,
  OrganizationsRepository,
  RenewInvitationData,
  UpdateOrganizationData,
} from './organizations.repository';

// Include dùng chung khi viết thân hàm (xem mẫu withQuestions ở quizzes.prisma-repository.ts):
// - OrganizationWithCount: { _count: { select: { members: { where: { status: 'JOINED' } } } } }
// - MemberRecord: { org: { select: { id: true, name: true } }, invitedBy: { select: { name: true } } }
// - AccountWithUsage: { memberships: { select: { orgId, role, status } }, _count: { select: { quizzes, classesOwned,
//   classMemberships, assignmentsOwned, assignmentsGiven, attempts, liveSessions } } }

@Injectable()
export class OrganizationsPrismaRepository implements OrganizationsRepository {
  // protected (không phải private) chỉ vì mọi thân hàm còn TODO: noUnusedLocals báo lỗi thuộc tính private chưa đọc.
  constructor(protected readonly prisma: PrismaService) {}

  createWithAdmin(
    data: CreateOrganizationData,
  ): Promise<OrganizationWithCount> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): trong một giao dịch, tạo organization "${data.name}" (domain ${data.domain ?? 'null'}) include _count JOINED, ` +
        `tạo orgMember ADMIN JOINED cho ${data.admin.id} (${data.admin.email}, ${data.admin.name}; invitedById null; ` +
        `invitedAt = expiresAt = respondedAt = ${data.at.toISOString()}), cập nhật accounts.activeOrgId của ${data.admin.id}`,
    );
  }

  findById(orgId: string): Promise<OrganizationWithCount | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): organization.findUnique where id = ${orgId}, include _count members where status JOINED`,
    );
  }

  update(
    orgId: string,
    data: UpdateOrganizationData,
  ): Promise<OrganizationWithCount> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): organization.update where id = ${orgId} chỉ các trường có trong data (${Object.keys(data).join(', ') || 'không có'}), include _count JOINED`,
    );
  }

  listMembers(
    filter: MemberListFilter,
  ): Promise<{ items: MemberRecord[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): trong một $transaction, orgMember.findMany và count where orgId = ${filter.orgId}` +
        ` (role ${filter.role ?? 'mọi'}, status ${filter.status ?? 'mọi'}, q "${filter.q ?? ''}" khớp name hoặc email mode insensitive),` +
        ` skip ${filter.skip}, take ${filter.take}, orderBy ${JSON.stringify(filter.orderBy)}, include org và invitedBy`,
    );
  }

  findMember(memberId: string): Promise<MemberRecord | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.findUnique where id = ${memberId}, include org { id, name } và invitedBy { name }`,
    );
  }

  findMemberByActivationTokenHash(
    tokenHash: string,
  ): Promise<MemberRecord | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.findUnique where activationTokenHash = ${tokenHash.slice(0, 8)}…, include org và invitedBy`,
    );
  }

  findMembersByEmails(orgId: string, emails: string[]): Promise<OrgMember[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.findMany where orgId = ${orgId} và email in (${emails.length} email)`,
    );
  }

  countJoinedAdmins(orgId: string): Promise<number> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.count where orgId = ${orgId}, role ADMIN, status JOINED`,
    );
  }

  findAccountsByEmails(emails: string[]): Promise<AccountWithUsage[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): account.findMany where email in (${emails.length} email), include memberships { orgId, role, status } và _count hoạt động`,
    );
  }

  findAccountWithUsage(accountId: string): Promise<AccountWithUsage | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): account.findUnique where id = ${accountId}, include memberships { orgId, role, status } và _count hoạt động`,
    );
  }

  upsertInvitation(data: InvitationData): Promise<MemberRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.upsert where orgId_email = (${data.orgId}, ${data.email}); create và update cùng ` +
        `name ${data.name}, role ${data.role}, status ${data.status}, accountId ${data.accountId}, invitedById ${data.invitedById}, ` +
        `invitedAt ${data.invitedAt.toISOString()}, expiresAt ${data.expiresAt.toISOString()}, respondedAt null, ` +
        `activationTokenHash ${data.activationTokenHash ? 'có' : 'null'}; include org và invitedBy`,
    );
  }

  renewInvitation(
    memberId: string,
    data: RenewInvitationData,
  ): Promise<MemberRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.update where id = ${memberId}: status ${data.status}, invitedById ${data.invitedById}, ` +
        `invitedAt ${data.invitedAt.toISOString()}, expiresAt ${data.expiresAt.toISOString()}, respondedAt null, ` +
        `activationTokenHash ${data.activationTokenHash ? 'mới' : 'null'}; include org và invitedBy`,
    );
  }

  updateRole(memberId: string, role: OrgRole): Promise<MemberRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): orgMember.update where id = ${memberId} đặt role = ${role}, include org và invitedBy`,
    );
  }

  removeMember(
    member: Pick<OrgMember, 'id' | 'orgId' | 'accountId'>,
  ): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): trong một giao dịch, xoá orgMember ${member.id}; nếu accountId ${member.accountId ?? 'null'} có ` +
        `activeOrgId = ${member.orgId} thì đặt null. Không đụng quiz, lớp, bài giao, kết quả (RB-34)`,
    );
  }

  accept(
    member: Pick<OrgMember, 'id' | 'orgId'>,
    accountId: string,
    at: Date,
  ): Promise<MemberRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): trong một giao dịch, orgMember ${member.id} status JOINED, respondedAt ${at.toISOString()}; ` +
        `accounts ${accountId} activeOrgId = ${member.orgId} nếu đang null (updateMany where activeOrgId null); ` +
        `notification.updateMany where memberId = ${member.id} và readAt null đặt readAt; include org và invitedBy`,
    );
  }

  decline(memberId: string, at: Date): Promise<MemberRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): trong một giao dịch, orgMember ${memberId} status DECLINED, respondedAt ${at.toISOString()}; ` +
        `notification.updateMany where memberId = ${memberId} và readAt null đặt readAt; include org và invitedBy`,
    );
  }

  activate(
    memberId: string,
    accountId: string,
    name: string,
  ): Promise<MemberRecord> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): trong một giao dịch, orgMember ${memberId} status PENDING, name "${name}", activationTokenHash null; ` +
        `account ${accountId} name "${name}"; include org và invitedBy`,
    );
  }
}
