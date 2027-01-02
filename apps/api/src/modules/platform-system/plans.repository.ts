import type {
  AccountKind,
  OrganizationKind,
  OrgSubscription,
  Plan,
  PlanKind,
} from '../../generated/prisma/client';

export type PlanRow = Plan & { orgCount: number };

export type SubscriptionRow = OrgSubscription & {
  plan: Pick<Plan, 'name'>;
  createdByName: string | null;
};

/** Số đã dùng của tổ chức hay không gian cá nhân để so với hạn mức gói (RB-117, RB-125). */
export interface OrgUsageCounts {
  /** Tổ chức: thành viên. Không gian cá nhân: người học đang ở các lớp, mỗi người một lần. */
  members: number;
  classes: number;
  concurrentLive: number;
  aiCallsThisMonth: number;
}

export interface NewPlan {
  code: string;
  name: string;
  description: string | null;
  kind: PlanKind;
  features: string[];
  maxMembers: number;
  maxClasses: number;
  maxConcurrentLive: number;
  aiCallsPerMonth: number;
  maxLms: number;
  maxAdmins: number;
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
    data: Partial<Omit<NewPlan, 'code' | 'kind'>> & { active?: boolean },
  ): Promise<PlanRow>;

  /** Tài khoản chưa xoá; null khi không có. */
  findAccount(
    accountId: string,
  ): Promise<{ id: string; name: string; kind: AccountKind } | null>;
  /** Id không gian cá nhân của tài khoản (RB-122); null khi chưa tạo lớp hay môn nào. */
  findPersonalSpace(accountId: string): Promise<string | null>;
  /** Như findPersonalSpace nhưng tạo khi chưa có: gán gói cho tài khoản chưa có lớp. */
  ensurePersonalSpace(owner: { id: string; name: string }): Promise<string>;
  /** Tổ chức cũ, không bị khoá, có lớp hay môn chưa lưu trữ của tài khoản (RB-135). */
  listOrgsTaughtBy(accountId: string): Promise<string[]>;

  findOrg(orgId: string): Promise<{
    id: string;
    kind: OrganizationKind;
    planId: string | null;
    planExpiresAt: Date | null;
    plan: Plan | null;
  } | null>;
  /** Lịch sử gói, mới nhất trước. */
  listSubscriptions(orgId: string): Promise<SubscriptionRow[]>;
  /**
   * Thêm một dòng lịch sử. Dòng mới đã bắt đầu (startsAt <= at) thì trong cùng giao dịch chép gói hiện tại sang
   * organizations (planId, planExpiresAt). Gói hiện tại là dòng đã bắt đầu có startsAt muộn nhất; dòng bắt đầu trong
   * tương lai chỉ ghi lịch sử, tới ngày thì applyDueSubscription chuyển gói.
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
  /**
   * Chuyển gói khi dòng lịch sử đặt trước đã tới ngày bắt đầu: chép dòng đã bắt đầu có startsAt muộn nhất sang
   * organizations nếu khác gói đang ghi. Không có dòng nào đã bắt đầu thì giữ nguyên.
   */
  applyDueSubscription(orgId: string, at: Date): Promise<void>;
  /** `monthStart`: 00:00 ngày 1 tháng này giờ Việt Nam. */
  usageCounts(
    org: { id: string; kind: OrganizationKind },
    now: Date,
    monthStart: Date,
  ): Promise<OrgUsageCounts>;
  /** Trong `accountIds`, bao nhiêu người chưa học lớp nào của không gian này. */
  countNewLearners(orgId: string, accountIds: string[]): Promise<number>;
}
