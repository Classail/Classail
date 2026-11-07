import { Injectable, NotImplementedException } from '@nestjs/common';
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
    throw new NotImplementedException(
      `TODO(SCRUM-90): account.findUnique where id = ${accountId}, include memberships where status JOINED (include org select name, orderBy invitedAt asc); database ${this.prisma.isConfigured ? 'đã nối' : 'chưa nối'}`,
    );
  }

  updateName(accountId: string, name: string): Promise<AccountProfile> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): account.update where id = ${accountId} data name = "${name}", include memberships JOINED kèm org.name như findProfile`,
    );
  }

  setActiveOrg(accountId: string, orgId: string): Promise<AccountProfile> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): account.update where id = ${accountId} data activeOrgId = ${orgId}, include memberships JOINED kèm org.name như findProfile`,
    );
  }

  listInvitations(
    accountId: string,
    email: string,
  ): Promise<InvitationRecord[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-90): orgMember.findMany where status in [PENDING, INACTIVE] và OR [accountId = ${accountId}, email = "${email.toLowerCase()}" (mode insensitive)], include org select name và invitedBy select name, orderBy invitedAt desc`,
    );
  }
}
