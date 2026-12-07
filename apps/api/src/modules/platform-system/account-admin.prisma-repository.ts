import { Injectable, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AccountAdminRepository,
  AccountDetailRow,
  AccountListFilter,
  AccountListRow,
} from './account-admin.repository';

/** Cài đặt AccountAdminRepository bằng Prisma (F70). */
@Injectable()
export class AccountAdminPrismaRepository implements AccountAdminRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /** TODO(SCRUM-317): q theo email hoặc name (contains, insensitive); memberships JOINED kèm tên tổ chức. */
  list(
    filter: AccountListFilter,
  ): Promise<{ items: AccountListRow[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): danh sách tài khoản ${JSON.stringify(filter)}`,
    );
  }

  /** TODO(SCRUM-317): số quiz công khai, số báo cáo nhắm vào quiz của tài khoản, 20 audit_logs có targetId = accountId. */
  findDetail(accountId: string): Promise<AccountDetailRow | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): chi tiết tài khoản ${accountId}`,
    );
  }

  setSuspended(
    accountId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): đặt khoá tài khoản ${accountId} = ${at?.toISOString() ?? 'null'} (${reason ?? ''})`,
    );
  }
}
