import type { OrgSubscription, Plan } from '../../generated/prisma/client';

export type PlanRow = Plan & { orgCount: number };

export type SubscriptionRow = OrgSubscription & {
  plan: Pick<Plan, 'name'>;
  createdByName: string | null;
};

/** Số đã dùng của tổ chức để so với hạn mức gói (RB-117). */
export interface OrgUsageCounts {
  members: number;
  classes: number;
  concurrentLive: number;
  aiCallsThisMonth: number;
}

export interface NewPlan {
  code: string;
  name: string;
  description: string | null;
  maxMembers: number;
  maxClasses: number;
  maxConcurrentLive: number;
  aiCallsPerMonth: number;
  priceNote: string | null;
}

export const PLANS_REPOSITORY = Symbol('PLANS_REPOSITORY');

export interface PlansRepository {
  /** Đang bán trước rồi theo tên; kèm số tổ chức đang dùng. */
  listPlans(): Promise<PlanRow[]>;
  findPlan(planId: string): Promise<PlanRow | null>;
  findPlanByCode(code: string): Promise<Plan | null>;
  /** Mã trùng (unique) thì ném PLAN_CODE_EXISTS. */
  createPlan(data: NewPlan): Promise<PlanRow>;
  updatePlan(
    planId: string,
    data: Partial<NewPlan> & { active?: boolean },
  ): Promise<PlanRow>;

  findOrg(orgId: string): Promise<{
    id: string;
    planId: string | null;
    planExpiresAt: Date | null;
    plan: Plan | null;
  } | null>;
  /** Lịch sử gói, mới nhất trước. */
  listSubscriptions(orgId: string): Promise<SubscriptionRow[]>;
  /**
   * Thêm một dòng lịch sử và chép planId, planExpiresAt sang organizations trong cùng giao dịch khi dòng mới đang
   * hiệu lực (startsAt <= at); dòng bắt đầu trong tương lai chỉ ghi lịch sử, việc chuyển gói khi tới ngày do F69 quyết.
   */
  addSubscription(input: {
    orgId: string;
    planId: string;
    startsAt: Date;
    expiresAt: Date | null;
    note: string | null;
    createdById: string;
    at: Date;
  }): Promise<SubscriptionRow>;
  /** `monthStart`: 00:00 ngày 1 tháng này giờ Việt Nam. */
  usageCounts(
    orgId: string,
    now: Date,
    monthStart: Date,
  ): Promise<OrgUsageCounts>;
}
