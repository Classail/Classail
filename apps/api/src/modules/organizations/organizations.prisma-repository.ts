import { Injectable } from '@nestjs/common';
import type {
  MemberStatus,
  OrgMember,
  OrgRole,
} from '../../generated/prisma/client';
import {
  emailIs,
  PrismaService,
} from '../../infrastructure/prisma/prisma.service';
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

/** Quản trị viên còn hiệu lực: ADMIN, JOINED, tài khoản chưa xoá (RB-44, RB-65). */
const joinedAdminWhere = (orgId: string) => ({
  orgId,
  role: 'ADMIN' as const,
  status: 'JOINED' as const,
  removedAt: null,
  account: { is: { deletedAt: null } },
});

// Include dùng chung:
const withCount = {
  _count: {
    select: {
      members: { where: { status: 'JOINED' as const, removedAt: null } },
    },
  },
} as const;

const withOrgAndInviter = {
  org: { select: { id: true, name: true, kind: true } },
  invitedBy: { select: { name: true } },
} as const;

const accountUsageInclude = {
  memberships: {
    where: { removedAt: null },
    select: { orgId: true, role: true, status: true },
  },
  _count: {
    select: {
      quizzes: true,
      classesOwned: true,
      classMemberships: true,
      assignmentsOwned: true,
      assignmentsGiven: true,
      attempts: true,
      liveSessions: true,
    },
  },
} as const;

@Injectable()
export class OrganizationsPrismaRepository implements OrganizationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  createWithAdmin(
    data: CreateOrganizationData,
  ): Promise<OrganizationWithCount> {
    return this.prisma.db.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: data.name,
          domain: data.domain,
        },
        include: withCount,
      });
      await tx.orgMember.create({
        data: {
          orgId: org.id,
          accountId: data.admin.id,
          email: data.admin.email.toLowerCase(),
          name: data.admin.name,
          role: 'ADMIN',
          status: 'JOINED',
          invitedById: null,
          invitedAt: data.at,
          expiresAt: data.at,
          respondedAt: data.at,
        },
      });
      await tx.account.update({
        where: { id: data.admin.id },
        data: { kind: 'ORG_ADMIN', activeOrgId: org.id },
      });
      return {
        ...org,
        _count: { members: 1 },
      };
    });
  }

  findById(orgId: string): Promise<OrganizationWithCount | null> {
    return this.prisma.db.organization.findUnique({
      where: { id: orgId },
      include: withCount,
    });
  }

  listOrganizationNames(): Promise<Array<{ id: string; name: string }>> {
    return this.prisma.db.organization.findMany({
      // Tên không gian cá nhân là tên chủ lớp, không chiếm tên tổ chức (RB-122).
      where: { kind: 'ENTERPRISE' },
      select: { id: true, name: true },
    });
  }

  update(
    orgId: string,
    data: UpdateOrganizationData,
  ): Promise<OrganizationWithCount> {
    return this.prisma.db.organization.update({
      where: { id: orgId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.domain !== undefined ? { domain: data.domain } : {}),
      },
      include: withCount,
    });
  }

  async listMembers(
    filter: MemberListFilter,
  ): Promise<{ items: MemberRecord[]; total: number }> {
    const where = {
      orgId: filter.orgId,
      ...(filter.role ? { role: filter.role } : {}),
      removedAt: null,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? {
            OR: [
              { name: { contains: filter.q, mode: 'insensitive' as const } },
              { email: { contains: filter.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    // Chạy song song, không bọc giao dịch: BEGIN và COMMIT tốn thêm hai lượt đi về database.
    const [items, total] = await Promise.all([
      this.prisma.db.orgMember.findMany({
        where,
        skip: filter.skip,
        take: filter.take,
        orderBy: filter.orderBy,
        include: withOrgAndInviter,
      }),
      this.prisma.db.orgMember.count({ where }),
    ]);
    return { items, total };
  }

  findMember(memberId: string): Promise<MemberRecord | null> {
    return this.prisma.db.orgMember.findFirst({
      where: { id: memberId, removedAt: null },
      include: withOrgAndInviter,
    });
  }

  findMemberByActivationTokenHash(
    tokenHash: string,
  ): Promise<MemberRecord | null> {
    return this.prisma.db.orgMember.findFirst({
      where: { activationTokenHash: tokenHash, removedAt: null },
      include: withOrgAndInviter,
    });
  }

  findMembersByEmails(orgId: string, emails: string[]): Promise<OrgMember[]> {
    if (emails.length === 0) return Promise.resolve([]);
    return this.prisma.db.orgMember.findMany({
      where: {
        orgId,
        removedAt: null,
        // Dòng cũ có thể lưu email có chữ hoa: so không phân biệt hoa thường.
        email: { in: emails, mode: 'insensitive' },
      },
    });
  }

  countJoinedAdmins(orgId: string): Promise<number> {
    return this.prisma.db.orgMember.count({ where: joinedAdminWhere(orgId) });
  }

  findAccountsByEmails(emails: string[]): Promise<AccountWithUsage[]> {
    if (emails.length === 0) return Promise.resolve([]);
    return this.prisma.db.account.findMany({
      where: { email: { in: emails, mode: 'insensitive' } },
      include: accountUsageInclude,
    });
  }

  findAccountWithUsage(accountId: string): Promise<AccountWithUsage | null> {
    return this.prisma.db.account.findUnique({
      where: { id: accountId },
      include: accountUsageInclude,
    });
  }

  upsertInvitation(data: InvitationData): Promise<MemberRecord> {
    const fields = {
      email: data.email,
      name: data.name,
      role: data.role,
      status: data.status,
      accountId: data.accountId,
      invitedById: data.invitedById,
      invitedAt: data.invitedAt,
      expiresAt: data.expiresAt,
      respondedAt: null,
      activationTokenHash: data.activationTokenHash,
      removedAt: null,
    };
    // Unique (org_id, email) phân biệt hoa thường: tìm dòng cũ không phân biệt hoa thường rồi ghi đè (và chuẩn hoá
    // email của nó) thay vì upsert theo khoá, để dòng cũ lưu chữ hoa không sinh dòng trùng.
    return this.prisma.db.$transaction(async (tx) => {
      const existing = await tx.orgMember.findFirst({
        where: {
          orgId: data.orgId,
          email: emailIs(data.email),
        },
        select: { id: true },
      });
      if (existing) {
        return tx.orgMember.update({
          where: { id: existing.id },
          data: fields,
          include: withOrgAndInviter,
        });
      }
      return tx.orgMember.create({
        data: { orgId: data.orgId, ...fields },
        include: withOrgAndInviter,
      });
    });
  }

  renewInvitation(
    memberId: string,
    data: RenewInvitationData,
  ): Promise<MemberRecord> {
    return this.prisma.db.orgMember.update({
      where: { id: memberId },
      data: {
        status: data.status,
        invitedById: data.invitedById,
        invitedAt: data.invitedAt,
        expiresAt: data.expiresAt,
        respondedAt: null,
        activationTokenHash: data.activationTokenHash,
        ...(data.sent
          ? {
              activationSentAt: data.sent.at,
              activationSendCount: data.sent.count,
            }
          : {}),
      },
      include: withOrgAndInviter,
    });
  }

  updateRole(memberId: string, role: OrgRole): Promise<MemberRecord> {
    return this.prisma.db.orgMember.update({
      where: { id: memberId },
      data: { role },
      include: withOrgAndInviter,
    });
  }

  async removeMember(
    member: Pick<OrgMember, 'id' | 'orgId' | 'accountId'>,
    at: Date,
    assertCanRemove?: (
      current: Pick<OrgMember, 'role' | 'status'>,
      joinedAdminCount: number,
    ) => void,
  ): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      if (assertCanRemove) {
        // Khoá dòng tổ chức để hai lần loại quản trị viên đồng thời chạy lần lượt: lần sau đếm thấy số đã giảm.
        await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${member.orgId} FOR UPDATE`;
        const current = await tx.orgMember.findUnique({
          where: { id: member.id },
          select: { role: true, status: true, removedAt: true },
        });
        if (!current || current.removedAt) return;
        const joinedAdminCount = await tx.orgMember.count({
          where: joinedAdminWhere(member.orgId),
        });
        assertCanRemove(
          { role: current.role, status: current.status },
          joinedAdminCount,
        );
      }
      await tx.orgMember.update({
        where: { id: member.id },
        data: { removedAt: at },
      });
      if (member.accountId) {
        const inOrgClasses = {
          accountId: member.accountId,
          removedAt: null,
          classroom: { is: { orgId: member.orgId } },
        };
        // Admin bị loại thì mất vai trò; roleSetAt giữ mốc để vào lại không làm được bài giao từ trước (RB-142).
        await tx.classMember.updateMany({
          where: { ...inOrgClasses, role: 'ADMIN' },
          data: { role: 'MEMBER', roleSetAt: at },
        });
        await tx.classMember.updateMany({
          where: inOrgClasses,
          data: { removedAt: at, removal: 'REMOVED' },
        });
        await tx.account.updateMany({
          where: {
            id: member.accountId,
            activeOrgId: member.orgId,
          },
          data: { activeOrgId: null },
        });
      }
    });
  }

  accept(
    member: Pick<OrgMember, 'id' | 'orgId'>,
    accountId: string,
    at: Date,
  ): Promise<MemberRecord> {
    return this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.orgMember.update({
        where: { id: member.id },
        data: {
          status: 'JOINED',
          respondedAt: at,
        },
        include: withOrgAndInviter,
      });
      if (updated.role === 'ADMIN') {
        await tx.account.update({
          where: { id: accountId },
          data: { kind: 'ORG_ADMIN' },
        });
      }
      await tx.account.updateMany({
        where: {
          id: accountId,
          activeOrgId: null,
        },
        data: { activeOrgId: member.orgId },
      });
      await tx.notification.updateMany({
        where: {
          memberId: member.id,
          readAt: null,
        },
        data: { readAt: at },
      });
      return updated;
    });
  }

  decline(memberId: string, at: Date): Promise<MemberRecord> {
    return this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.orgMember.update({
        where: { id: memberId },
        data: {
          status: 'DECLINED',
          respondedAt: at,
        },
        include: withOrgAndInviter,
      });
      await tx.notification.updateMany({
        where: {
          memberId,
          readAt: null,
        },
        data: { readAt: at },
      });
      return updated;
    });
  }

  activate(
    memberId: string,
    accountId: string,
    name: string,
    targetStatus: MemberStatus,
    at: Date,
  ): Promise<MemberRecord> {
    return this.prisma.db.$transaction(async (tx) => {
      const now = at;
      const updated = await tx.orgMember.update({
        where: { id: memberId },
        data: {
          status: targetStatus,
          name,
          activationTokenHash: null,
          ...(targetStatus === 'JOINED' ? { respondedAt: now } : {}),
        },
        include: withOrgAndInviter,
      });
      // Sinh viên được nhiều giảng viên nhập có một dòng chờ kích hoạt ở mỗi không gian cá nhân: đặt mật khẩu một lần là
      // kích hoạt cả tài khoản nên các dòng đó thành JOINED cùng lúc (RB-56, RB-122). Lời mời tổ chức giữ nguyên.
      await tx.orgMember.updateMany({
        where: {
          accountId,
          id: { not: memberId },
          status: 'INACTIVE',
          removedAt: null,
          studentId: { not: null },
          org: { kind: 'PERSONAL' },
        },
        data: { status: 'JOINED', respondedAt: now, activationTokenHash: null },
      });
      await tx.account.update({
        where: { id: accountId },
        data: {
          name,
          // Không gian cá nhân không làm tổ chức đang chọn (RB-122).
          ...(targetStatus === 'JOINED' && updated.org.kind === 'ENTERPRISE'
            ? { activeOrgId: updated.orgId }
            : {}),
        },
      });
      return updated;
    });
  }

  activateByVerifiedSession(
    accountId: string,
    at: Date,
  ): Promise<Array<Pick<OrgMember, 'id' | 'orgId' | 'status'>>> {
    return this.prisma.db.$transaction(async (tx) => {
      const pending = await tx.orgMember.findMany({
        where: {
          accountId,
          status: 'INACTIVE',
          removedAt: null,
          expiresAt: { gt: at },
          role: { in: ['TEACHER', 'LEARNER'] },
        },
        select: {
          id: true,
          orgId: true,
          studentId: true,
          org: { select: { kind: true } },
        },
      });
      const changed: Array<Pick<OrgMember, 'id' | 'orgId' | 'status'>> = [];
      for (const member of pending) {
        const status: MemberStatus =
          member.studentId !== null ? 'JOINED' : 'PENDING';
        // updateMany có điều kiện status để request song song của cùng phiên chỉ kích hoạt một lần.
        const result = await tx.orgMember.updateMany({
          where: { id: member.id, status: 'INACTIVE' },
          data: {
            status,
            activationTokenHash: null,
            ...(status === 'JOINED' ? { respondedAt: at } : {}),
          },
        });
        if (result.count > 0)
          changed.push({ id: member.id, orgId: member.orgId, status });
      }
      // Không gian cá nhân không làm tổ chức đang chọn (RB-122).
      const enterprise = new Set(
        pending.filter((m) => m.org.kind === 'ENTERPRISE').map((m) => m.orgId),
      );
      const joined = changed.find(
        (member) => member.status === 'JOINED' && enterprise.has(member.orgId),
      );
      if (joined)
        await tx.account.updateMany({
          where: { id: accountId, activeOrgId: null },
          data: { activeOrgId: joined.orgId },
        });
      return changed;
    });
  }

  findMembersByEmailAcrossOrgs(email: string): Promise<MemberRecord[]> {
    return this.prisma.db.orgMember.findMany({
      where: { email: emailIs(email), removedAt: null },
      include: withOrgAndInviter,
      orderBy: { invitedAt: 'desc' },
    });
  }

  updateActivationToken(
    memberId: string,
    tokenHash: string,
    expiresAt: Date,
    sent?: { at: Date; count: number },
  ): Promise<MemberRecord> {
    return this.prisma.db.orgMember.update({
      where: { id: memberId },
      data: {
        activationTokenHash: tokenHash,
        expiresAt,
        status: 'INACTIVE',
        ...(sent
          ? { activationSentAt: sent.at, activationSendCount: sent.count }
          : {}),
      },
      include: withOrgAndInviter,
    });
  }
}
