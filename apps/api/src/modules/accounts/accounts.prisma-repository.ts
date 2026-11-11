import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AccountProfile,
  AccountsRepository,
  InvitationRecord,
} from './accounts.repository';

@Injectable()
export class AccountsPrismaRepository implements AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findProfile(accountId: string): Promise<AccountProfile | null> {
    return this.prisma.db.account.findUnique({
      where: { id: accountId },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  updateName(accountId: string, name: string): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { name },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  setActiveOrg(
    accountId: string,
    orgId: string | null,
  ): Promise<AccountProfile> {
    return this.prisma.db.account.update({
      where: { id: accountId },
      data: { activeOrgId: orgId },
      include: {
        memberships: {
          where: { status: 'JOINED' },
          include: { org: { select: { name: true } } },
          orderBy: { invitedAt: 'asc' },
        },
      },
    });
  }

  listInvitations(
    accountId: string,
    email: string,
  ): Promise<InvitationRecord[]> {
    return this.prisma.db.orgMember.findMany({
      where: {
        status: { in: ['PENDING', 'INACTIVE'] },
        OR: [{ accountId }, { email: { equals: email, mode: 'insensitive' } }],
      },
      include: {
        org: { select: { name: true } },
        invitedBy: { select: { name: true } },
      },
      orderBy: { invitedAt: 'desc' },
    });
  }
}
