import { Injectable } from '@nestjs/common';
import type {
  MemberStatus,
  OrgMember,
  OrgRole,
} from '../../generated/prisma/client';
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

// Include dùng chung:
const withCount = {
  _count: { select: { members: { where: { status: 'JOINED' as const } } } },
} as const;

const withOrgAndInviter = {
  org: { select: { id: true, name: true } },
  invitedBy: { select: { name: true } },
} as const;

const accountUsageInclude = {
  memberships: {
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
          email: data.admin.email,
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
        data: { activeOrgId: org.id },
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
    return this.prisma.db.orgMember.findUnique({
      where: { id: memberId },
      include: withOrgAndInviter,
    });
  }

  findMemberByActivationTokenHash(
    tokenHash: string,
  ): Promise<MemberRecord | null> {
    return this.prisma.db.orgMember.findUnique({
      where: { activationTokenHash: tokenHash },
      include: withOrgAndInviter,
    });
  }

  findMembersByEmails(orgId: string, emails: string[]): Promise<OrgMember[]> {
    return this.prisma.db.orgMember.findMany({
      where: {
        orgId,
        email: { in: emails },
      },
    });
  }

  countJoinedAdmins(orgId: string): Promise<number> {
    return this.prisma.db.orgMember.count({
      where: {
        orgId,
        role: 'ADMIN',
        status: 'JOINED',
      },
    });
  }

  findAccountsByEmails(emails: string[]): Promise<AccountWithUsage[]> {
    return this.prisma.db.account.findMany({
      where: { email: { in: emails } },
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
    return this.prisma.db.orgMember.upsert({
      where: {
        orgId_email: {
          orgId: data.orgId,
          email: data.email,
        },
      },
      create: {
        orgId: data.orgId,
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
      },
      update: {
        name: data.name,
        role: data.role,
        status: data.status,
        accountId: data.accountId,
        invitedById: data.invitedById,
        invitedAt: data.invitedAt,
        expiresAt: data.expiresAt,
        respondedAt: null,
        activationTokenHash: data.activationTokenHash,
      },
      include: withOrgAndInviter,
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
  ): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      await tx.orgMember.delete({
        where: { id: member.id },
      });
      if (member.accountId) {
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
    targetStatus: MemberStatus = 'PENDING',
  ): Promise<MemberRecord> {
    return this.prisma.db.$transaction(async (tx) => {
      const now = new Date();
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
      await tx.account.update({
        where: { id: accountId },
        data: {
          name,
          ...(targetStatus === 'JOINED' ? { activeOrgId: updated.orgId } : {}),
        },
      });
      if (targetStatus === 'JOINED') {
        await tx.orgMember.updateMany({
          where: {
            accountId,
            role: 'LEARNER',
            status: 'INACTIVE',
          },
          data: {
            status: 'JOINED',
            activationTokenHash: null,
            respondedAt: now,
          },
        });
      }
      return updated;
    });
  }

  findMembersByEmailAcrossOrgs(email: string): Promise<MemberRecord[]> {
    return this.prisma.db.orgMember.findMany({
      where: { email },
      include: withOrgAndInviter,
      orderBy: { invitedAt: 'desc' },
    });
  }

  updateActivationToken(
    memberId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<MemberRecord> {
    return this.prisma.db.orgMember.update({
      where: { id: memberId },
      data: {
        activationTokenHash: tokenHash,
        expiresAt,
        status: 'INACTIVE',
      },
      include: withOrgAndInviter,
    });
  }
}
