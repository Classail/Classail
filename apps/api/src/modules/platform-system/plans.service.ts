import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  PLAN_GRACE_DAYS,
  type AuditAction,
  type OrgPlanUsage,
  type OrgSubscriptionView,
  type PlanLimits,
  type PlanView,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import type { Plan } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { assertPlatformAdmin, graceEndsAt, planStateOf } from './plan-state';
import type {
  AssignPlanDto,
  CreatePlanDto,
  UpdatePlanDto,
} from './platform-system.dto';
import {
  PLANS_REPOSITORY,
  type NewPlan,
  type PlanRow,
  type PlansRepository,
  type SubscriptionRow,
} from './plans.repository';

/** Việc cần kiểm hạn mức trước khi làm (RB-117). */
export type PlanQuotaKind = 'member' | 'class' | 'live';

/** Tổ chức chưa gán gói dùng hạn mức của gói mã này (RB-117). */
export const DEFAULT_PLAN_CODE = 'standard';
/** Hạn mức dự phòng khi database chưa có gói "standard" (bằng gói mẫu của migration 20261207160000). */
const FALLBACK_PLAN = {
  name: 'Tiêu chuẩn',
  limits: {
    maxMembers: 200,
    maxClasses: 50,
    maxConcurrentLive: 5,
    aiCallsPerMonth: 2000,
  } satisfies PlanLimits,
};

/** Giờ Việt Nam (UTC+7, không đổi giờ theo mùa). */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** 00:00 ngày 1 tháng hiện tại theo giờ Việt Nam, dạng thời điểm UTC (lượt AI mỗi tháng, RB-117). */
export function vnMonthStart(now: Date): Date {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(
    Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1) - VN_OFFSET_MS,
  );
}

function limitsOf(plan: Plan): PlanLimits {
  return {
    maxMembers: plan.maxMembers,
    maxClasses: plan.maxClasses,
    maxConcurrentLive: plan.maxConcurrentLive,
    aiCallsPerMonth: plan.aiCallsPerMonth,
  };
}

function toPlanView(row: PlanRow): PlanView {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    limits: limitsOf(row),
    priceNote: row.priceNote,
    active: row.active,
    orgCount: row.orgCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toSubscriptionView(row: SubscriptionRow): OrgSubscriptionView {
  return {
    id: row.id,
    planId: row.planId,
    planName: row.plan.name,
    startsAt: row.startsAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    note: row.note,
    createdByName: row.createdByName,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Gói dịch vụ và hạn mức (F69, BR-35, RB-117). Mô-đun khác (organizations, classes, live, assignments) gọi
 * assertCanCreate để áp hạn mức; PlatformSystemModule export service này.
 *
 * Quy tắc:
 * - Danh mục gói, tạo, sửa gói, gán gói: chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Mã gói duy nhất (409 PLAN_CODE_EXISTS), không đổi sau khi tạo. Hạ hạn mức không xoá dữ liệu đã có; chỉ chặn tạo
 *   thêm khi đã vượt.
 * - Gói ngừng bán (active false) không gán được cho tổ chức (422 PLAN_INACTIVE); tổ chức đang dùng giữ nguyên.
 * - Gán, gia hạn, đổi gói: expiresAt null hoặc sau startsAt (400 VALIDATION_FAILED); ghi một dòng lịch sử kèm ghi chú
 *   (thanh toán ghi tay, chưa thu tiền qua hệ thống). Gói hiện tại là dòng đã bắt đầu (startsAt <= hiện tại) có
 *   startsAt muộn nhất: dòng bắt đầu ngay thì thành gói hiện tại trong cùng giao dịch; dòng đặt trước (gia hạn sớm)
 *   chuyển thành gói hiện tại ở lần kiểm hạn mức hay xem mức đã dùng đầu tiên từ ngày bắt đầu (applyDueSubscription).
 * - Tổ chức chưa gán gói (NONE) dùng hạn mức của gói mã "standard".
 * - Trạng thái gói theo planStateOf: EXPIRING và GRACE vẫn dùng bình thường (web cảnh báo quản trị tổ chức); READ_ONLY
 *   (hết 7 ngày ân hạn) chặn tạo lớp, giao bài, mở live lớp, mời thành viên với 403 PLAN_READ_ONLY; xem dữ liệu vẫn được.
 * - Vượt hạn mức: thành viên 422 ORG_MEMBER_LIMIT (mã sẵn có), lớp và live đồng thời 422 PLAN_LIMIT_REACHED; thông báo
 *   tiếng Việt nêu hạn mức, ví dụ "Gói Tiêu chuẩn cho tối đa 50 lớp.".
 * - Lượt AI mỗi tháng của tổ chức: vượt thì tính năng AI của tổ chức chuyển chấm tay như khi chạm ngân sách
 *   (EssayAiBudgetReachedEvent), không chặn người dùng. Chưa áp: chờ F71 ghi orgId vào ai_calls (xem PR F69).
 * - Phát EVENTS.auditAction plan.create, plan.update { targetId: planId, orgId: null } và org.plan_assign
 *   { targetId: orgId, orgId } sau khi ghi (RB-69).
 */
@Injectable()
export class PlansService {
  constructor(
    @Inject(PLANS_REPOSITORY) private readonly repo: PlansRepository,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/plans. */
  async listPlans(user: AuthUser): Promise<PlanView[]> {
    assertPlatformAdmin(user);
    const rows = await this.repo.listPlans();
    return rows.map(toPlanView);
  }

  /** POST /platform-admin/plans. */
  async createPlan(user: AuthUser, dto: CreatePlanDto): Promise<PlanView> {
    assertPlatformAdmin(user);
    const row = await this.repo.createPlan({
      code: dto.code,
      name: dto.name,
      description: dto.description ?? null,
      maxMembers: dto.limits.maxMembers,
      maxClasses: dto.limits.maxClasses,
      maxConcurrentLive: dto.limits.maxConcurrentLive,
      aiCallsPerMonth: dto.limits.aiCallsPerMonth,
      priceNote: dto.priceNote ?? null,
    });
    this.audit(user.id, 'plan.create', row.id, null);
    return toPlanView(row);
  }

  /** PATCH /platform-admin/plans/{planId}. */
  async updatePlan(
    user: AuthUser,
    planId: string,
    dto: UpdatePlanDto,
  ): Promise<PlanView> {
    assertPlatformAdmin(user);
    const current = await this.findPlan(planId);
    const data: Partial<NewPlan> & { active?: boolean } = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.priceNote !== undefined) data.priceNote = dto.priceNote;
    if (dto.active !== undefined) data.active = dto.active;
    for (const key of [
      'maxMembers',
      'maxClasses',
      'maxConcurrentLive',
      'aiCallsPerMonth',
    ] as const) {
      const value = dto.limits?.[key];
      if (value !== undefined) data[key] = value;
    }
    if (Object.keys(data).length === 0) return toPlanView(current);
    const row = await this.repo.updatePlan(planId, data);
    this.audit(user.id, 'plan.update', row.id, null);
    return toPlanView(row);
  }

  /** POST /platform-admin/organizations/{orgId}/subscriptions. */
  async assignPlan(
    user: AuthUser,
    orgId: string,
    dto: AssignPlanDto,
  ): Promise<OrgSubscriptionView> {
    assertPlatformAdmin(user);
    const startsAt = new Date(dto.startsAt);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt.getTime() <= startsAt.getTime())
      throw new AppError(
        'VALIDATION_FAILED',
        'Ngày hết hạn phải sau ngày bắt đầu.',
        [
          {
            field: 'expiresAt',
            message: 'Ngày hết hạn phải sau ngày bắt đầu.',
          },
        ],
      );
    const org = await this.repo.findOrg(orgId);
    if (!org)
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    const plan = await this.findPlan(dto.planId);
    if (!plan.active)
      throw new AppError(
        'PLAN_INACTIVE',
        `Gói ${plan.name} đã ngừng bán, không gán cho tổ chức được.`,
      );
    const row = await this.repo.addSubscription({
      orgId,
      planId: plan.id,
      startsAt,
      expiresAt,
      note: dto.note ?? null,
      createdById: user.id,
      at: this.clock.now(),
    });
    this.audit(user.id, 'org.plan_assign', orgId, orgId);
    return toSubscriptionView(row);
  }

  /** Lịch sử gói của tổ chức (chi tiết tổ chức F68). Không kiểm quyền: nơi gọi đã kiểm. */
  async subscriptionsOf(orgId: string): Promise<OrgSubscriptionView[]> {
    const rows = await this.repo.listSubscriptions(orgId);
    return rows.map(toSubscriptionView);
  }

  /**
   * Gói và mức đã dùng (chi tiết tổ chức F68; GET /organizations/{orgId}/plan cho quản trị tổ chức). Không kiểm quyền:
   * nơi gọi đã kiểm. Tổ chức không tồn tại: 404 ORGANIZATION_NOT_FOUND.
   */
  async usageOf(orgId: string): Promise<OrgPlanUsage> {
    const now = this.clock.now();
    const org = await this.currentOrg(orgId, now);
    const plan = await this.effectivePlan(org.plan);
    const used = await this.repo.usageCounts(orgId, now, vnMonthStart(now));
    return {
      planId: org.plan?.id ?? null,
      planName: org.plan?.name ?? null,
      state: planStateOf(org, now),
      expiresAt: org.planExpiresAt?.toISOString() ?? null,
      graceEndsAt: graceEndsAt(org.planExpiresAt)?.toISOString() ?? null,
      limits: plan.limits,
      used,
    };
  }

  /**
   * Chặn tạo thêm khi gói READ_ONLY (PLAN_READ_ONLY) hoặc đã chạm hạn mức (ORG_MEMBER_LIMIT, PLAN_LIMIT_REACHED).
   * `adding`: số sắp thêm (nhập danh sách lớp thêm nhiều thành viên một lần); 0 chỉ kiểm READ_ONLY (giao bài).
   */
  async assertCanCreate(
    orgId: string,
    kind: PlanQuotaKind,
    adding = 1,
  ): Promise<void> {
    const now = this.clock.now();
    const org = await this.currentOrg(orgId, now);
    if (planStateOf(org, now) === 'READ_ONLY')
      throw new AppError(
        'PLAN_READ_ONLY',
        `Gói dịch vụ của tổ chức đã hết hạn quá ${PLAN_GRACE_DAYS} ngày nên chỉ xem được dữ liệu. Liên hệ Classail để gia hạn.`,
      );
    if (adding <= 0) return;
    const plan = await this.effectivePlan(org.plan);
    const used = await this.repo.usageCounts(orgId, now, vnMonthStart(now));
    if (kind === 'member') {
      const limit = plan.limits.maxMembers;
      if (used.members + adding > limit)
        throw new AppError(
          'ORG_MEMBER_LIMIT',
          `Gói ${plan.name} cho tối đa ${limit} thành viên, tính cả lời mời còn hạn; tổ chức đang có ${used.members}, không thêm được ${adding} người nữa.`,
        );
    } else if (kind === 'class') {
      const limit = plan.limits.maxClasses;
      if (used.classes + adding > limit)
        throw new AppError(
          'PLAN_LIMIT_REACHED',
          `Gói ${plan.name} cho tối đa ${limit} lớp chưa lưu trữ. Lưu trữ lớp cũ hoặc liên hệ quản trị tổ chức để nâng gói.`,
        );
    } else {
      const limit = plan.limits.maxConcurrentLive;
      if (used.concurrentLive + adding > limit)
        throw new AppError(
          'PLAN_LIMIT_REACHED',
          `Gói ${plan.name} cho tối đa ${limit} phiên live lớp chạy cùng lúc. Kết thúc một phiên đang mở rồi thử lại.`,
        );
    }
  }

  /** Chuyển gói đặt trước đã tới ngày rồi đọc gói hiện tại của tổ chức (404 khi không có). */
  private async currentOrg(orgId: string, now: Date) {
    await this.repo.applyDueSubscription(orgId, now);
    const org = await this.repo.findOrg(orgId);
    if (!org)
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    return org;
  }

  /** Gói dùng để tính hạn mức: gói hiện tại, chưa gán thì gói "standard". */
  private async effectivePlan(
    plan: Plan | null,
  ): Promise<{ name: string; limits: PlanLimits }> {
    const p = plan ?? (await this.repo.findPlanByCode(DEFAULT_PLAN_CODE));
    return p ? { name: p.name, limits: limitsOf(p) } : FALLBACK_PLAN;
  }

  private async findPlan(planId: string): Promise<PlanRow> {
    const plan = await this.repo.findPlan(planId);
    if (!plan) throw new AppError('PLAN_NOT_FOUND', 'Không tìm thấy gói.');
    return plan;
  }

  private audit(
    actorId: string,
    action: AuditAction,
    targetId: string,
    orgId: string | null,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events.emit(EVENTS.auditAction, event);
  }
}
