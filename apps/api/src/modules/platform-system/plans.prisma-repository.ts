import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Plan } from '../../generated/prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  NewPlan,
  OrgUsageCounts,
  PlanRow,
  PlansRepository,
  SubscriptionRow,
} from './plans.repository';

/** Cài đặt PlansRepository bằng Prisma (F69). */
@Injectable()
export class PlansPrismaRepository implements PlansRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /** TODO(SCRUM-316): include _count organizations; orderBy active desc, name asc. */
  listPlans(): Promise<PlanRow[]> {
    throw new NotImplementedException('TODO(SCRUM-316): danh mục gói');
  }

  findPlan(planId: string): Promise<PlanRow | null> {
    throw new NotImplementedException(`TODO(SCRUM-316): gói ${planId}`);
  }

  findPlanByCode(code: string): Promise<Plan | null> {
    throw new NotImplementedException(`TODO(SCRUM-316): gói mã ${code}`);
  }

  /** TODO(SCRUM-316): bắt P2002 trên code thành AppError PLAN_CODE_EXISTS. */
  createPlan(data: NewPlan): Promise<PlanRow> {
    throw new NotImplementedException(`TODO(SCRUM-316): tạo gói ${data.code}`);
  }

  updatePlan(
    planId: string,
    data: Partial<NewPlan> & { active?: boolean },
  ): Promise<PlanRow> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): sửa gói ${planId} ${JSON.stringify(data)}`,
    );
  }

  findOrg(orgId: string): Promise<{
    id: string;
    planId: string | null;
    planExpiresAt: Date | null;
    plan: Plan | null;
  } | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): gói của tổ chức ${orgId}`,
    );
  }

  /** TODO(SCRUM-316): kèm tên gói và tên người gán (accounts.name theo createdById). */
  listSubscriptions(orgId: string): Promise<SubscriptionRow[]> {
    throw new NotImplementedException(`TODO(SCRUM-316): lịch sử gói ${orgId}`);
  }

  addSubscription(input: {
    orgId: string;
    planId: string;
    startsAt: Date;
    expiresAt: Date | null;
    note: string | null;
    createdById: string;
    at: Date;
  }): Promise<SubscriptionRow> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): gán gói ${input.planId} cho ${input.orgId}`,
    );
  }

  /**
   * TODO(SCRUM-316): thành viên đếm như hạn mức hiện có (JOINED và INVITED còn hạn); lớp chưa lưu trữ; live lớp
   * (kind CLASS) đang LOBBY hoặc RUNNING; ai_calls có orgId từ monthStart.
   */
  usageCounts(
    orgId: string,
    now: Date,
    monthStart: Date,
  ): Promise<OrgUsageCounts> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): mức đã dùng của ${orgId} lúc ${now.toISOString()} từ ${monthStart.toISOString()}`,
    );
  }
}
