import { Injectable } from '@nestjs/common';
import {
  PLAN_EXPIRING_DAYS,
  PLAN_GRACE_DAYS,
  type PlanState,
} from '@classail/contracts';
import type { OrgRole, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  OrgAdminRepository,
  OrgDetailRow,
  OrgListFilter,
  OrgListRow,
} from './org-admin.repository';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Thao tác của quản trị nền tảng với tổ chức hiện ở chi tiết (F68). */
const ORG_AUDIT_ACTIONS = ['org.suspend', 'org.unsuspend', 'org.plan_assign'];
const AUDIT_LIMIT = 20;

/**
 * Điều kiện ngày tương đương planStateOf (plan-state.ts) để lọc và phân trang ở database:
 * - NONE: chưa gán gói.
 * - ACTIVE: không hết hạn hoặc còn hơn PLAN_EXPIRING_DAYS ngày; EXPIRING: còn từ 0 đến PLAN_EXPIRING_DAYS ngày.
 * - GRACE: quá hạn chưa tới PLAN_GRACE_DAYS ngày; READ_ONLY: quá hạn từ PLAN_GRACE_DAYS ngày trở lên.
 */
export function planStateWhere(
  state: PlanState,
  now: Date,
): Prisma.OrganizationWhereInput {
  const at = (days: number) => new Date(now.getTime() + days * DAY_MS);
  const hasPlan = { planId: { not: null } };
  switch (state) {
    case 'NONE':
      return { planId: null };
    case 'ACTIVE':
      return {
        ...hasPlan,
        OR: [
          { planExpiresAt: null },
          { planExpiresAt: { gt: at(PLAN_EXPIRING_DAYS) } },
        ],
      };
    case 'EXPIRING':
      return {
        ...hasPlan,
        planExpiresAt: { gt: now, lte: at(PLAN_EXPIRING_DAYS) },
      };
    case 'GRACE':
      return {
        ...hasPlan,
        planExpiresAt: { gt: at(-PLAN_GRACE_DAYS), lte: now },
      };
    case 'READ_ONLY':
      return { ...hasPlan, planExpiresAt: { lte: at(-PLAN_GRACE_DAYS) } };
  }
}

/** Thành viên tính hạn mức: JOINED và lời mời (PENDING, INACTIVE) còn hạn, như cách đếm ORG_MEMBER_LIMIT. */
const countedMemberWhere = (now: Date): Prisma.OrgMemberWhereInput => ({
  OR: [
    { status: 'JOINED' },
    { status: { in: ['PENDING', 'INACTIVE'] }, expiresAt: { gt: now } },
  ],
});

const listSelect = (now: Date) =>
  ({
    id: true,
    name: true,
    domain: true,
    planId: true,
    planExpiresAt: true,
    suspendedAt: true,
    suspendReason: true,
    createdAt: true,
    currentPlan: { select: { name: true, maxMembers: true } },
    members: {
      where: { role: 'ADMIN', status: 'JOINED' },
      select: { name: true },
      orderBy: { name: 'asc' },
    },
    _count: { select: { members: { where: countedMemberWhere(now) } } },
  }) satisfies Prisma.OrganizationSelect;

type ListRecord = Prisma.OrganizationGetPayload<{
  select: ReturnType<typeof listSelect>;
}>;

function toListRow(r: ListRecord): OrgListRow {
  return {
    id: r.id,
    name: r.name,
    domain: r.domain,
    planId: r.planId,
    planExpiresAt: r.planExpiresAt,
    suspendedAt: r.suspendedAt,
    suspendReason: r.suspendReason,
    createdAt: r.createdAt,
    plan: r.currentPlan,
    memberCount: r._count.members,
    adminNames: r.members.map((m) => m.name),
  };
}

/** Cài đặt OrgAdminRepository bằng Prisma (F68). */
@Injectable()
export class OrgAdminPrismaRepository implements OrgAdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Tìm q theo tên hoặc tên miền (không phân biệt hoa thường); lọc gói, trạng thái khoá, trạng thái gói. */
  async list(
    filter: OrgListFilter,
  ): Promise<{ items: OrgListRow[]; total: number }> {
    // Không gian cá nhân không phải tổ chức để quản trị ở đây (RB-122).
    const and: Prisma.OrganizationWhereInput[] = [{ kind: 'ENTERPRISE' }];
    if (filter.q)
      and.push({
        OR: [
          { name: { contains: filter.q, mode: 'insensitive' } },
          { domain: { contains: filter.q, mode: 'insensitive' } },
        ],
      });
    if (filter.planId) and.push({ planId: filter.planId });
    if (filter.suspended !== undefined)
      and.push({ suspendedAt: filter.suspended ? { not: null } : null });
    if (filter.planState)
      and.push(planStateWhere(filter.planState, filter.now));
    const where: Prisma.OrganizationWhereInput = { AND: and };

    const [records, total] = await Promise.all([
      this.prisma.db.organization.findMany({
        where,
        select: listSelect(filter.now),
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: filter.skip,
        take: filter.take,
      }),
      this.prisma.db.organization.count({ where }),
    ]);
    return { items: records.map(toListRow), total };
  }

  async standardMaxMembers(): Promise<number | null> {
    const plan = await this.prisma.db.plan.findUnique({
      where: { code: 'standard' },
      select: { maxMembers: true },
    });
    return plan?.maxMembers ?? null;
  }

  /** Số đếm theo vai trò, lớp, môn chưa lưu trữ, hoạt động 30 ngày của lớp thuộc tổ chức; 20 thao tác gần nhất. */
  async findDetail(
    orgId: string,
    now: Date,
    since30d: Date,
  ): Promise<OrgDetailRow | null> {
    const db = this.prisma.db;
    const record = await db.organization.findUnique({
      where: { id: orgId, kind: 'ENTERPRISE' },
      select: listSelect(now),
    });
    if (!record) return null;

    const inOrgClass = { classroom: { is: { orgId } } };
    const [
      roles,
      classCount,
      subjectCount,
      liveSessions,
      assignments,
      attempts,
      auditLogs,
    ] = await Promise.all([
      db.orgMember.groupBy({
        by: ['role'],
        where: { orgId, status: 'JOINED' },
        _count: { _all: true },
      }),
      db.classroom.count({ where: { orgId, archivedAt: null } }),
      db.subject.count({ where: { orgId, archivedAt: null } }),
      db.liveSession.count({
        where: { ...inOrgClass, createdAt: { gte: since30d } },
      }),
      db.assignment.count({
        where: { ...inOrgClass, openedAt: { gte: since30d } },
      }),
      db.attempt.count({
        where: {
          assignment: { is: inOrgClass },
          startedAt: { gte: since30d },
        },
      }),
      db.auditLog.findMany({
        where: { targetId: orgId, action: { in: ORG_AUDIT_ACTIONS } },
        orderBy: [{ at: 'desc' }, { id: 'asc' }],
        take: AUDIT_LIMIT,
      }),
    ]);

    const membersByRole: Partial<Record<OrgRole, number>> = {};
    for (const r of roles) membersByRole[r.role] = r._count._all;

    return {
      ...toListRow(record),
      membersByRole,
      classCount,
      subjectCount,
      activity30d: { liveSessions, assignments, attempts },
      auditLogs,
    };
  }

  /** Ghi có điều kiện theo trạng thái hiện tại; count 0 (đã khoá, đã mở, hay không có) thì false. */
  async setSuspended(
    orgId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean> {
    const { count } = await this.prisma.db.organization.updateMany({
      where: {
        id: orgId,
        kind: 'ENTERPRISE',
        suspendedAt: at ? null : { not: null },
      },
      data: { suspendedAt: at, suspendReason: reason },
    });
    return count > 0;
  }
}
