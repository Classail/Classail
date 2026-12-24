import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  AccountAdminRepository,
  AccountDetailRow,
  AccountListFilter,
  AccountListRow,
} from './account-admin.repository';

/** Số thao tác gần nhất hiện ở chi tiết tài khoản. */
const AUDIT_LIMIT = 20;

/** Cột của một dòng tài khoản, kèm tổ chức đã tham gia (JOINED) và tên tổ chức. */
const ACCOUNT_SELECT = {
  id: true,
  email: true,
  name: true,
  isPlatformAdmin: true,
  suspendedAt: true,
  suspendReason: true,
  deletedAt: true,
  createdAt: true,
  memberships: {
    where: {
      status: 'JOINED',
      removedAt: null,
      org: { kind: 'ENTERPRISE' },
    },
    orderBy: { invitedAt: 'asc' },
    select: { orgId: true, role: true, org: { select: { name: true } } },
  },
} as const satisfies Prisma.AccountSelect;

const DETAIL_SELECT = {
  ...ACCOUNT_SELECT,
  kind: true,
  personalSpace: { select: { suspendedAt: true, suspendReason: true } },
} as const satisfies Prisma.AccountSelect;

type AccountRecord = Prisma.AccountGetPayload<{
  select: typeof ACCOUNT_SELECT;
}>;

function toRow(a: AccountRecord): AccountListRow {
  const { memberships, ...rest } = a;
  return {
    ...rest,
    memberships: memberships.map((m) => ({
      orgId: m.orgId,
      orgName: m.org.name,
      role: m.role,
    })),
  };
}

/** Lọc theo trạng thái: đã xoá ưu tiên hơn bị khoá (tài khoản đã xoá không còn khoá hay mở khoá được). */
function statusWhere(
  status: AccountListFilter['status'],
): Prisma.AccountWhereInput {
  switch (status) {
    case 'ACTIVE':
      return { deletedAt: null, suspendedAt: null };
    case 'SUSPENDED':
      return { deletedAt: null, suspendedAt: { not: null } };
    case 'DELETED':
      return { deletedAt: { not: null } };
    default:
      return {};
  }
}

/** Cài đặt AccountAdminRepository bằng Prisma (F70). */
@Injectable()
export class AccountAdminPrismaRepository implements AccountAdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** `q` khớp một phần email hoặc tên, không phân biệt hoa thường; mới tạo trước, rồi theo id để phân trang ổn định. */
  async list(
    filter: AccountListFilter,
  ): Promise<{ items: AccountListRow[]; total: number }> {
    const q = filter.q?.trim();
    const where: Prisma.AccountWhereInput = {
      ...statusWhere(filter.status),
      ...(q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.account.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: filter.skip,
        take: filter.take,
        select: ACCOUNT_SELECT,
      }),
      this.prisma.db.account.count({ where }),
    ]);
    return { items: items.map(toRow), total };
  }

  /**
   * Số quiz công khai đã xuất bản (kể cả đang bị ẩn hay đang khoá chủ quiz), số báo cáo vi phạm mọi trạng thái nhắm
   * vào quiz của tài khoản, 20 dòng audit_logs có targetId = accountId (mới nhất trước).
   */
  async findDetail(accountId: string): Promise<AccountDetailRow | null> {
    const [account, publicQuizCount, reportCount, auditLogs] =
      await Promise.all([
        this.prisma.db.account.findUnique({
          where: { id: accountId },
          select: DETAIL_SELECT,
        }),
        this.prisma.db.quiz.count({
          where: {
            ownerId: accountId,
            status: 'PUBLISHED',
            visibility: 'PUBLIC',
            revisionOfId: null,
          },
        }),
        this.prisma.db.quizReport.count({
          where: { quiz: { ownerId: accountId } },
        }),
        this.prisma.db.auditLog.findMany({
          where: { targetId: accountId },
          orderBy: [{ at: 'desc' }, { id: 'asc' }],
          take: AUDIT_LIMIT,
        }),
      ]);
    if (!account) return null;
    const { personalSpace: space, ...rest } = account;
    return {
      ...toRow(rest),
      kind: account.kind,
      space,
      publicQuizCount,
      reportCount,
      auditLogs,
    };
  }

  /**
   * Một câu UPDATE có điều kiện để hai quản trị bấm cùng lúc chỉ một người đổi được (người kia nhận false):
   * khoá chỉ khi tài khoản chưa xoá, chưa khoá và không phải quản trị nền tảng; mở khoá chỉ khi đang khoá.
   */
  async setSuspended(
    accountId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean> {
    const where: Prisma.AccountWhereInput = at
      ? {
          id: accountId,
          deletedAt: null,
          suspendedAt: null,
          isPlatformAdmin: false,
        }
      : { id: accountId, deletedAt: null, suspendedAt: { not: null } };
    const { count } = await this.prisma.db.account.updateMany({
      where,
      data: { suspendedAt: at, suspendReason: at ? reason : null },
    });
    return count > 0;
  }

  async setSpaceSuspended(
    accountId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean> {
    const { count } = await this.prisma.db.organization.updateMany({
      where: {
        ownerId: accountId,
        kind: 'PERSONAL',
        suspendedAt: at ? null : { not: null },
      },
      data: { suspendedAt: at, suspendReason: at ? reason : null },
    });
    return count > 0;
  }
}
