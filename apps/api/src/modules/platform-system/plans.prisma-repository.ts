import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import {
  Prisma,
  type AccountKind,
  type OrganizationKind,
  type OrgSubscription,
  type Plan,
} from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ensurePersonalSpace } from '../classes/classes.prisma-repository';
import type {
  NewPlan,
  OrgUsageCounts,
  PlanRow,
  PlansRepository,
  SubscriptionRow,
} from './plans.repository';

type Tx = Prisma.TransactionClient;

const PLAN_WITH_COUNT = {
  _count: { select: { organizations: true } },
} as const;

function toPlanRow(
  plan: Plan & { _count: { organizations: number } },
): PlanRow {
  const { _count, ...rest } = plan;
  return { ...rest, orgCount: _count.organizations };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/** Cài đặt PlansRepository bằng Prisma (F69). */
@Injectable()
export class PlansPrismaRepository implements PlansRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listPlans(): Promise<PlanRow[]> {
    const plans = await this.prisma.db.plan.findMany({
      include: PLAN_WITH_COUNT,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return plans.map(toPlanRow);
  }

  async findPlan(planId: string): Promise<PlanRow | null> {
    const plan = await this.prisma.db.plan.findUnique({
      where: { id: planId },
      include: PLAN_WITH_COUNT,
    });
    return plan ? toPlanRow(plan) : null;
  }

  findPlanByCode(code: string): Promise<Plan | null> {
    return this.prisma.db.plan.findUnique({ where: { code } });
  }

  async createPlan(data: NewPlan): Promise<PlanRow> {
    try {
      const plan = await this.prisma.db.plan.create({
        data,
        include: PLAN_WITH_COUNT,
      });
      return toPlanRow(plan);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new AppError(
          'PLAN_CODE_EXISTS',
          `Mã gói "${data.code}" đã có. Chọn mã khác.`,
          [{ field: 'code', message: 'Mã gói đã có.' }],
        );
      throw error;
    }
  }

  async updatePlan(
    planId: string,
    data: Partial<Omit<NewPlan, 'code' | 'kind'>> & { active?: boolean },
  ): Promise<PlanRow> {
    const plan = await this.prisma.db.plan.update({
      where: { id: planId },
      data,
      include: PLAN_WITH_COUNT,
    });
    return toPlanRow(plan);
  }

  findAccount(
    accountId: string,
  ): Promise<{ id: string; name: string; kind: AccountKind } | null> {
    return this.prisma.db.account.findFirst({
      where: { id: accountId, deletedAt: null },
      select: { id: true, name: true, kind: true },
    });
  }

  async findPersonalSpace(accountId: string): Promise<string | null> {
    const space = await this.prisma.db.organization.findUnique({
      where: { ownerId: accountId },
      select: { id: true },
    });
    return space?.id ?? null;
  }

  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string> {
    return ensurePersonalSpace(this.prisma.db, owner);
  }

  async listOrgsTaughtBy(accountId: string): Promise<string[]> {
    const mine = { some: { ownerId: accountId, archivedAt: null } };
    const orgs = await this.prisma.db.organization.findMany({
      where: {
        kind: 'ENTERPRISE',
        suspendedAt: null,
        OR: [{ classes: mine }, { subjects: mine }],
      },
      select: { id: true },
    });
    return orgs.map((o) => o.id);
  }

  async findOrg(orgId: string): Promise<{
    id: string;
    kind: OrganizationKind;
    planId: string | null;
    planExpiresAt: Date | null;
    plan: Plan | null;
  } | null> {
    const org = await this.prisma.db.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        kind: true,
        planId: true,
        planExpiresAt: true,
        currentPlan: true,
      },
    });
    if (!org) return null;
    const { currentPlan, ...rest } = org;
    return { ...rest, plan: currentPlan };
  }

  async listSubscriptions(orgId: string): Promise<SubscriptionRow[]> {
    const rows = await this.prisma.db.orgSubscription.findMany({
      where: { orgId },
      include: { plan: { select: { name: true } } },
      orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
    });
    return this.withCreatorNames(this.prisma.db, rows);
  }

  async addSubscription(input: {
    orgId: string;
    planId: string;
    startsAt: Date;
    expiresAt: Date | null;
    note: string | null;
    createdById: string;
    at: Date;
  }): Promise<SubscriptionRow> {
    return this.prisma.db.$transaction(async (tx) => {
      const row = await tx.orgSubscription.create({
        data: {
          orgId: input.orgId,
          planId: input.planId,
          startsAt: input.startsAt,
          expiresAt: input.expiresAt,
          note: input.note,
          createdById: input.createdById,
        },
        include: { plan: { select: { name: true } } },
      });
      if (input.startsAt <= input.at)
        await this.copyDueSubscription(tx, input.orgId, input.at);
      const [named] = await this.withCreatorNames(tx, [row]);
      return named;
    });
  }

  async applyDueSubscription(orgId: string, at: Date): Promise<void> {
    await this.copyDueSubscription(this.prisma.db, orgId, at);
  }

  async usageCounts(
    { id: orgId, kind }: { id: string; kind: OrganizationKind },
    now: Date,
    monthStart: Date,
  ): Promise<OrgUsageCounts> {
    const db = this.prisma.db;
    const [members, classes, concurrentLive, aiCallsThisMonth] =
      await Promise.all([
        kind === 'PERSONAL'
          ? this.countLearners(orgId)
          : db.orgMember.count({
              where: {
                orgId,
                removedAt: null,
                OR: [
                  { status: 'JOINED' },
                  {
                    status: { in: ['PENDING', 'INACTIVE'] },
                    expiresAt: { gt: now },
                  },
                ],
              },
            }),
        db.classroom.count({ where: { orgId, archivedAt: null } }),
        db.liveSession.count({
          where: {
            kind: 'CLASS',
            status: { in: ['WAITING', 'RUNNING'] },
            classroom: { orgId },
          },
        }),
        db.aiCall.count({ where: { orgId, at: { gte: monthStart } } }),
      ]);
    return { members, classes, concurrentLive, aiCallsThisMonth };
  }

  async countNewLearners(orgId: string, accountIds: string[]): Promise<number> {
    const ids = [...new Set(accountIds)];
    if (ids.length === 0) return 0;
    return ids.length - (await this.countLearners(orgId, ids));
  }

  /** Người đang học (chưa bị loại) ở các lớp của không gian, kể cả lớp lưu trữ, mỗi người một lần (RB-125). */
  private async countLearners(orgId: string, ids?: string[]): Promise<number> {
    const people = await this.prisma.db.classMember.groupBy({
      by: ['accountId'],
      where: {
        removedAt: null,
        classroom: { orgId },
        ...(ids ? { accountId: { in: ids } } : {}),
      },
    });
    return people.length;
  }

  /**
   * Gói hiện tại là dòng lịch sử đã bắt đầu (startsAt <= at) có startsAt muộn nhất (cùng startsAt thì dòng ghi sau).
   * Chép sang organizations khi khác với gói đang ghi ở đó.
   */
  private async copyDueSubscription(
    db: Tx,
    orgId: string,
    at: Date,
  ): Promise<void> {
    const [due, org] = await Promise.all([
      db.orgSubscription.findFirst({
        where: { orgId, startsAt: { lte: at } },
        orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
        select: { planId: true, expiresAt: true },
      }),
      db.organization.findUnique({
        where: { id: orgId },
        select: { planId: true, planExpiresAt: true },
      }),
    ]);
    if (!due || !org) return;
    if (
      org.planId === due.planId &&
      (org.planExpiresAt?.getTime() ?? null) ===
        (due.expiresAt?.getTime() ?? null)
    )
      return;
    await db.organization.update({
      where: { id: orgId },
      data: { planId: due.planId, planExpiresAt: due.expiresAt },
    });
  }

  /** Thêm tên người gán (accounts.name theo createdById; bảng lịch sử không có quan hệ tới accounts). */
  private async withCreatorNames(
    db: Tx,
    rows: (OrgSubscription & { plan: Pick<Plan, 'name'> })[],
  ): Promise<SubscriptionRow[]> {
    const ids = [
      ...new Set(
        rows.map((r) => r.createdById).filter((id): id is string => !!id),
      ),
    ];
    const accounts = ids.length
      ? await db.account.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(accounts.map((a) => [a.id, a.name]));
    return rows.map((r) => ({
      ...r,
      createdByName: r.createdById ? (names.get(r.createdById) ?? null) : null,
    }));
  }
}
