import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  PLAN_FEATURES,
  PLAN_GRACE_DAYS,
  type AuditAction,
  type MyPlan,
  type OrgPlanUsage,
  type OrgSubscriptionView,
  type PlanFeature,
  type PlanLimits,
  type PlanState,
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
/** Tài khoản chưa gán gói, hoặc gói đã hết ân hạn, dùng gói mã này (RB-125, RB-126). */
export const FREE_PLAN_CODE = 'personal-free';

/** Phần của gói dùng để kiểm tính năng và hạn mức. */
interface EffectivePlan {
  code: string;
  name: string;
  features: PlanFeature[];
  limits: Required<PlanLimits>;
}

/** Dự phòng khi database chưa có gói "standard" (bằng gói mẫu của migration 20261207160000). */
const FALLBACK_ORG_PLAN: EffectivePlan = {
  code: DEFAULT_PLAN_CODE,
  name: 'Tiêu chuẩn',
  features: [...PLAN_FEATURES],
  limits: {
    maxMembers: 200,
    maxClasses: 50,
    maxConcurrentLive: 5,
    aiCallsPerMonth: 2000,
    maxLms: 0,
    maxAdmins: 1,
  },
};
/** Dự phòng khi database chưa có gói "personal-free" (bằng gói của migration 20261223200000). */
const FALLBACK_FREE_PLAN: EffectivePlan = {
  code: FREE_PLAN_CODE,
  name: 'Miễn phí',
  features: [],
  limits: {
    maxMembers: 50,
    maxClasses: 3,
    maxConcurrentLive: 0,
    aiCallsPerMonth: 0,
    maxLms: 0,
    maxAdmins: 1,
  },
};

/** Tính năng vẫn xem được sau khi gói cá nhân hết ân hạn (RB-126): bảng điểm đã có, chỉ xem và xuất. */
const READ_ONLY_FEATURES: readonly PlanFeature[] = ['GRADEBOOK'];

/** Tên tính năng trong câu báo cần nâng gói. */
const FEATURE_NAMES: Record<PlanFeature, string> = {
  SUBJECTS: 'Môn học và học kỳ',
  ROSTER_IMPORT: 'Nhập danh sách và thêm sinh viên theo MSSV',
  CLASS_LIVE: 'Live lớp ghép kết quả theo MSSV',
  GRADEBOOK: 'Bảng điểm lớp',
  ANTI_CHEAT: 'Chống gian lận',
  LMS: 'Tích hợp LMS',
  PAPER_EXAMS: 'Kiểm tra giấy',
  AI_GRADING: 'AI gợi ý điểm',
  GAMES: 'Trò chơi lớp học',
  EXAM_ROOMS: 'Phòng thi',
};

function featuresOf(plan: Pick<Plan, 'features'>): PlanFeature[] {
  return PLAN_FEATURES.filter((f) => plan.features.includes(f));
}

function toEffective(plan: Plan): EffectivePlan {
  return {
    code: plan.code,
    name: plan.name,
    features: featuresOf(plan),
    limits: limitsOf(plan),
  };
}

/** Giờ Việt Nam (UTC+7, không đổi giờ theo mùa). */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** 00:00 ngày 1 tháng hiện tại theo giờ Việt Nam, dạng thời điểm UTC (lượt AI mỗi tháng, RB-117). */
export function vnMonthStart(now: Date): Date {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(
    Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1) - VN_OFFSET_MS,
  );
}

function limitsOf(plan: Plan): Required<PlanLimits> {
  return {
    maxMembers: plan.maxMembers,
    maxClasses: plan.maxClasses,
    maxConcurrentLive: plan.maxConcurrentLive,
    aiCallsPerMonth: plan.aiCallsPerMonth,
    maxLms: plan.maxLms,
    maxAdmins: plan.maxAdmins,
  };
}

function toPlanView(row: PlanRow): PlanView {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    kind: row.kind,
    features: featuresOf(row),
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
 * Gói dịch vụ, tính năng và hạn mức (F69, F75, BR-35, BR-40, RB-117, RB-125, RB-126, RB-134). Đây là chỗ duy nhất
 * quyết định một chỗ chứa có tính năng nào và còn tạo thêm được không: mô-đun khác gọi requireFeature,
 * requireAccountFeature, assertCanCreate, assertCanAddLearners; PlatformSystemModule export service này.
 *
 * Danh mục và gán gói:
 * - Danh mục gói, tạo, sửa gói, gán gói: chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Mã gói duy nhất (409 PLAN_CODE_EXISTS), mã và loại không đổi sau khi tạo. Hạ hạn mức không xoá dữ liệu đã có; chỉ
 *   chặn tạo thêm khi đã vượt.
 * - Gói tổ chức chỉ gán cho tổ chức, gói cá nhân chỉ gán cho tài khoản thường (400 VALIDATION_FAILED, DR-36). Gán cho
 *   tài khoản chưa có lớp thì tạo luôn không gian cá nhân để giữ gói.
 * - Gói ngừng bán (active false) không gán được (422 PLAN_INACTIVE); nơi đang dùng giữ nguyên.
 * - Gán, gia hạn, đổi gói: expiresAt null hoặc sau startsAt (400 VALIDATION_FAILED); ghi một dòng lịch sử kèm ghi chú
 *   (thanh toán ghi tay, chưa thu tiền qua hệ thống). Gói hiện tại là dòng đã bắt đầu (startsAt <= hiện tại) có
 *   startsAt muộn nhất: dòng bắt đầu ngay thì thành gói hiện tại trong cùng giao dịch; dòng đặt trước (gia hạn sớm)
 *   chuyển thành gói hiện tại ở lần kiểm gói đầu tiên từ ngày bắt đầu (applyDueSubscription).
 * - Phát EVENTS.auditAction plan.create, plan.update { targetId: planId, orgId: null }, org.plan_assign
 *   { targetId: orgId, orgId } và account.plan_assign { targetId: accountId, orgId: null } sau khi ghi (RB-69).
 *
 * Tổ chức (RB-117, lớp cũ RB-135):
 * - Chưa gán gói (NONE) dùng gói mã "standard". EXPIRING và GRACE vẫn dùng bình thường (web cảnh báo); READ_ONLY (hết 7
 *   ngày ân hạn) chặn tạo lớp, giao bài, mở live lớp, mời thành viên với 403 PLAN_READ_ONLY; xem dữ liệu vẫn được.
 * - Vượt hạn mức: thành viên 422 ORG_MEMBER_LIMIT, lớp và live đồng thời 422 PLAN_LIMIT_REACHED.
 *
 * Tài khoản cá nhân (RB-125, RB-126):
 * - Gói gắn với không gian cá nhân; chưa gán gói, chưa có không gian, hoặc gói đã hết ân hạn thì dùng gói mã
 *   "personal-free", không bao giờ PLAN_READ_ONLY. Sau ân hạn bảng điểm vẫn đọc được (READ_ONLY_FEATURES).
 * - Vượt hạn mức lớp, người học, live: 422 PLAN_LIMIT_REACHED nêu hạn mức; người học tự vào bằng mã khi lớp hết chỗ:
 *   422 CLASS_FULL kèm câu báo cho chủ lớp. Người học đếm mỗi người một lần trên mọi lớp của chủ.
 * - Thiếu tính năng: 403 PLAN_FEATURE_REQUIRED.
 *
 * Lượt AI mỗi tháng (cả hai loại): hết lượt hay gói không có AI thì câu chuyển chấm tay, không chặn người dùng
 * (aiGradingAccess, RB-81, RB-117).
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
    const kind = dto.kind ?? 'ORGANIZATION';
    const row = await this.repo.createPlan({
      code: dto.code,
      name: dto.name,
      description: dto.description ?? null,
      kind,
      features:
        dto.features ?? (kind === 'ORGANIZATION' ? [...PLAN_FEATURES] : []),
      maxMembers: dto.limits.maxMembers,
      maxClasses: dto.limits.maxClasses,
      maxConcurrentLive: dto.limits.maxConcurrentLive,
      aiCallsPerMonth: dto.limits.aiCallsPerMonth,
      maxLms: dto.limits.maxLms ?? 0,
      maxAdmins: dto.limits.maxAdmins ?? 1,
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
    const data: Partial<Omit<NewPlan, 'code' | 'kind'>> & {
      active?: boolean;
    } = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.priceNote !== undefined) data.priceNote = dto.priceNote;
    if (dto.features !== undefined) data.features = dto.features;
    if (dto.active !== undefined) data.active = dto.active;
    for (const key of [
      'maxMembers',
      'maxClasses',
      'maxConcurrentLive',
      'aiCallsPerMonth',
      'maxLms',
      'maxAdmins',
    ] as const) {
      const value = dto.limits?.[key];
      if (value !== undefined) data[key] = value;
    }
    if (Object.keys(data).length === 0) return toPlanView(current);
    const row = await this.repo.updatePlan(planId, data);
    this.audit(user.id, 'plan.update', row.id, null);
    return toPlanView(row);
  }

  /** POST /platform-admin/organizations/{orgId}/subscriptions. Không gian cá nhân không gán ở đây (ORGANIZATION_NOT_FOUND). */
  async assignPlan(
    user: AuthUser,
    orgId: string,
    dto: AssignPlanDto,
  ): Promise<OrgSubscriptionView> {
    assertPlatformAdmin(user);
    const period = this.periodOf(dto);
    const org = await this.repo.findOrg(orgId);
    if (!org || org.kind !== 'ENTERPRISE')
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    const plan = await this.assignablePlan(dto.planId, 'ORGANIZATION');
    const row = await this.repo.addSubscription({
      orgId,
      planId: plan.id,
      ...period,
      note: dto.note ?? null,
      createdById: user.id,
      at: this.clock.now(),
    });
    this.audit(user.id, 'org.plan_assign', orgId, orgId);
    return toSubscriptionView(row);
  }

  /** POST /platform-admin/accounts/{accountId}/subscriptions (RB-125). */
  async assignPersonalPlan(
    user: AuthUser,
    accountId: string,
    dto: AssignPlanDto,
  ): Promise<OrgSubscriptionView> {
    assertPlatformAdmin(user);
    const period = this.periodOf(dto);
    const account = await this.repo.findAccount(accountId);
    if (!account)
      throw new AppError('ACCOUNT_NOT_FOUND', 'Không tìm thấy tài khoản.');
    if (account.kind !== 'REGULAR')
      throw new AppError(
        'VALIDATION_FAILED',
        'Tài khoản quản trị tổ chức không dùng gói cá nhân.',
      );
    const plan = await this.assignablePlan(dto.planId, 'PERSONAL');
    const row = await this.repo.addSubscription({
      orgId: await this.repo.ensurePersonalSpace(account),
      planId: plan.id,
      ...period,
      note: dto.note ?? null,
      createdById: user.id,
      at: this.clock.now(),
    });
    this.audit(user.id, 'account.plan_assign', accountId, null);
    return toSubscriptionView(row);
  }

  /** Lịch sử gói của tổ chức (chi tiết tổ chức F68). Không kiểm quyền: nơi gọi đã kiểm. */
  async subscriptionsOf(orgId: string): Promise<OrgSubscriptionView[]> {
    const rows = await this.repo.listSubscriptions(orgId);
    return rows.map(toSubscriptionView);
  }

  /** Lịch sử gói cá nhân (chi tiết tài khoản F70); rỗng khi chưa có không gian cá nhân. Không kiểm quyền. */
  async accountSubscriptions(
    accountId: string,
  ): Promise<OrgSubscriptionView[]> {
    const spaceId = await this.repo.findPersonalSpace(accountId);
    return spaceId ? this.subscriptionsOf(spaceId) : [];
  }

  /**
   * Gói và mức đã dùng (chi tiết tổ chức F68; GET /organizations/{orgId}/plan cho quản trị tổ chức). Không kiểm quyền:
   * nơi gọi đã kiểm. Tổ chức không tồn tại: 404 ORGANIZATION_NOT_FOUND.
   */
  async usageOf(orgId: string): Promise<OrgPlanUsage> {
    const now = this.clock.now();
    const { org, state, plan } = await this.resolve(orgId, now);
    const used = await this.repo.usageCounts(org, now, vnMonthStart(now));
    return {
      planId: org.plan?.id ?? null,
      planName: org.plan?.name ?? null,
      state,
      expiresAt: org.planExpiresAt?.toISOString() ?? null,
      graceEndsAt: graceEndsAt(org.planExpiresAt)?.toISOString() ?? null,
      limits: plan.limits,
      used,
    };
  }

  /** Gói cá nhân cho GET /me (RB-125, RB-126). Tài khoản chưa có không gian cá nhân: Miễn phí, chưa dùng gì. */
  async myPlan(accountId: string): Promise<MyPlan> {
    const now = this.clock.now();
    const spaceId = await this.repo.findPersonalSpace(accountId);
    const current = spaceId ? await this.resolve(spaceId, now) : null;
    const plan = current?.plan ?? (await this.freePlan());
    const used = current
      ? await this.repo.usageCounts(current.org, now, vnMonthStart(now))
      : { members: 0, classes: 0, concurrentLive: 0, aiCallsThisMonth: 0 };
    const expiresAt = current?.org.planExpiresAt ?? null;
    return {
      code: plan.code,
      name: plan.name,
      state: current?.state ?? 'NONE',
      assignedPlanName: current?.org.plan?.name ?? null,
      expiresAt: expiresAt?.toISOString() ?? null,
      graceEndsAt: graceEndsAt(expiresAt)?.toISOString() ?? null,
      features: plan.features,
      readOnlyFeatures: current?.readOnlyFeatures ?? [],
      limits: {
        maxClasses: plan.limits.maxClasses,
        maxLearners: plan.limits.maxMembers,
        maxConcurrentLive: plan.limits.maxConcurrentLive,
        aiCallsPerMonth: plan.limits.aiCallsPerMonth,
        maxLms: plan.limits.maxLms,
      },
      used: {
        classes: used.classes,
        learners: used.members,
        concurrentLive: used.concurrentLive,
        aiCallsThisMonth: used.aiCallsThisMonth,
      },
    };
  }

  /**
   * Chỗ chứa `orgId` (của lớp, môn) phải có tính năng `feature` (RB-134), không thì 403 PLAN_FEATURE_REQUIRED.
   * `access` 'read': gói cá nhân hết ân hạn vẫn cho xem tính năng trong READ_ONLY_FEATURES (RB-126).
   */
  async requireFeature(
    orgId: string,
    feature: PlanFeature,
    access: 'read' | 'write' = 'write',
  ): Promise<void> {
    const { org, plan, readOnlyFeatures } = await this.resolve(
      orgId,
      this.clock.now(),
    );
    if (plan.features.includes(feature)) return;
    if (access === 'read' && readOnlyFeatures.includes(feature)) return;
    throw this.featureRequired(feature, org.kind === 'PERSONAL');
  }

  /**
   * Gói đang có hiệu lực của chỗ chứa nhóm: tính năng để web hiện đúng cho cả Admin, và hạn mức Admin mỗi nhóm
   * (RB-142). Luôn là gói của Chủ nhóm, không phải của người gọi. Không kiểm quyền: nơi gọi đã kiểm.
   */
  async classPlanOf(orgId: string): Promise<{
    name: string;
    features: PlanFeature[];
    readOnlyFeatures: PlanFeature[];
    adminLimit: number;
  }> {
    const { plan, readOnlyFeatures } = await this.resolve(
      orgId,
      this.clock.now(),
    );
    return {
      name: plan.name,
      features: plan.features,
      readOnlyFeatures,
      adminLimit: plan.limits.maxAdmins,
    };
  }

  /**
   * Như requireFeature cho việc gắn với tài khoản chứ không với lớp nào (trò chơi, sơ đồ phòng, môn mới, bài giao bằng
   * link). `personalOnly`: chỉ xét gói cá nhân; mặc định người còn lớp hay môn trong một tổ chức có tính năng đó cũng
   * dùng được, để giảng viên cũ dùng tiếp như trước (RB-135).
   */
  async requireAccountFeature(
    accountId: string,
    feature: PlanFeature,
    personalOnly = false,
  ): Promise<void> {
    const now = this.clock.now();
    const spaceId = await this.repo.findPersonalSpace(accountId);
    const personal = spaceId
      ? (await this.resolve(spaceId, now)).plan
      : await this.freePlan();
    if (personal.features.includes(feature)) return;
    if (!personalOnly)
      for (const orgId of await this.repo.listOrgsTaughtBy(accountId)) {
        const { plan, state } = await this.resolve(orgId, now);
        if (state !== 'READ_ONLY' && plan.features.includes(feature)) return;
      }
    throw this.featureRequired(feature, true);
  }

  /** AI gợi ý điểm cho lớp trong chỗ chứa này: NO_FEATURE khi gói không có, NO_QUOTA khi hết lượt của tháng. */
  async aiGradingAccess(
    orgId: string,
  ): Promise<'OK' | 'NO_FEATURE' | 'NO_QUOTA'> {
    const now = this.clock.now();
    const { org, plan } = await this.resolve(orgId, now);
    if (!plan.features.includes('AI_GRADING')) return 'NO_FEATURE';
    const used = await this.repo.usageCounts(org, now, vnMonthStart(now));
    return used.aiCallsThisMonth >= plan.limits.aiCallsPerMonth
      ? 'NO_QUOTA'
      : 'OK';
  }

  /**
   * Chặn tạo thêm khi gói tổ chức READ_ONLY (PLAN_READ_ONLY) hoặc đã chạm hạn mức (ORG_MEMBER_LIMIT, PLAN_LIMIT_REACHED).
   * `adding`: số sắp thêm (nhập danh sách lớp thêm nhiều thành viên một lần); 0 chỉ kiểm READ_ONLY (giao bài).
   * 'member' là thành viên tổ chức; không gian cá nhân đếm người học bằng assertCanAddLearners.
   */
  async assertCanCreate(
    orgId: string,
    kind: PlanQuotaKind,
    adding = 1,
  ): Promise<void> {
    const now = this.clock.now();
    const { org, state, plan } = await this.resolve(orgId, now);
    const personal = org.kind === 'PERSONAL';
    if (!personal && state === 'READ_ONLY')
      throw new AppError(
        'PLAN_READ_ONLY',
        `Gói dịch vụ đã hết hạn quá ${PLAN_GRACE_DAYS} ngày nên chỉ xem được dữ liệu. Liên hệ Classail để gia hạn.`,
      );
    if (adding <= 0 || (personal && kind === 'member')) return;
    const used = await this.repo.usageCounts(org, now, vnMonthStart(now));
    if (kind === 'member') {
      const limit = plan.limits.maxMembers;
      if (used.members + adding > limit)
        throw new AppError(
          'ORG_MEMBER_LIMIT',
          `Gói ${plan.name} cho tối đa ${limit} thành viên, tính cả lời mời còn hạn; hiện có ${used.members}, không thêm được ${adding} người nữa.`,
        );
    } else if (kind === 'class') {
      const limit = plan.limits.maxClasses;
      if (used.classes + adding > limit)
        throw new AppError(
          'PLAN_LIMIT_REACHED',
          `Gói ${plan.name} cho tối đa ${limit} lớp chưa lưu trữ. Lưu trữ lớp cũ hoặc ${personal ? 'nâng gói' : 'liên hệ quản trị viên để nâng gói'}.`,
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

  /**
   * Chặn thêm người học vào lớp trong không gian cá nhân khi vượt hạn mức của chủ (RB-125); lớp của tổ chức không tính ở
   * đây. Người đang học lớp khác của cùng chủ không tính thêm. `newPeople`: người chưa có tài khoản. `by` 'learner':
   * người học tự vào bằng mã, nhận CLASS_FULL.
   */
  async assertCanAddLearners(
    orgId: string,
    adding: { accountIds: string[]; newPeople?: number },
    by: 'owner' | 'learner' = 'owner',
  ): Promise<void> {
    const now = this.clock.now();
    const { org, plan } = await this.resolve(orgId, now);
    if (org.kind !== 'PERSONAL') return;
    const count =
      (await this.repo.countNewLearners(orgId, adding.accountIds)) +
      (adding.newPeople ?? 0);
    if (count === 0) return;
    const used = await this.repo.usageCounts(org, now, vnMonthStart(now));
    const limit = plan.limits.maxMembers;
    if (used.members + count <= limit) return;
    if (by === 'learner')
      throw new AppError(
        'CLASS_FULL',
        'Lớp đã đủ người học theo gói của chủ lớp nên chưa vào được. Báo cho chủ lớp.',
      );
    throw new AppError(
      'PLAN_LIMIT_REACHED',
      `Gói ${plan.name} cho tối đa ${limit} người học trên mọi lớp của bạn; đang có ${used.members}, không thêm được ${count} người nữa.`,
    );
  }

  /** Chuyển gói đặt trước đã tới ngày rồi đọc gói đang có hiệu lực của chỗ chứa (404 khi không có). */
  private async resolve(
    orgId: string,
    now: Date,
  ): Promise<{
    org: NonNullable<Awaited<ReturnType<PlansRepository['findOrg']>>>;
    state: PlanState;
    plan: EffectivePlan;
    readOnlyFeatures: PlanFeature[];
  }> {
    await this.repo.applyDueSubscription(orgId, now);
    const org = await this.repo.findOrg(orgId);
    if (!org)
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    const state = planStateOf(org, now);
    if (org.kind === 'PERSONAL' && org.plan && state === 'READ_ONLY') {
      const had = featuresOf(org.plan);
      return {
        org,
        state,
        plan: await this.freePlan(),
        readOnlyFeatures: READ_ONLY_FEATURES.filter((f) => had.includes(f)),
      };
    }
    const plan = org.plan
      ? toEffective(org.plan)
      : org.kind === 'PERSONAL'
        ? await this.freePlan()
        : await this.planByCode(DEFAULT_PLAN_CODE, FALLBACK_ORG_PLAN);
    return { org, state, plan, readOnlyFeatures: [] };
  }

  private freePlan(): Promise<EffectivePlan> {
    return this.planByCode(FREE_PLAN_CODE, FALLBACK_FREE_PLAN);
  }

  private async planByCode(
    code: string,
    fallback: EffectivePlan,
  ): Promise<EffectivePlan> {
    const plan = await this.repo.findPlanByCode(code);
    return plan ? toEffective(plan) : fallback;
  }

  private featureRequired(feature: PlanFeature, personal: boolean): AppError {
    return new AppError(
      'PLAN_FEATURE_REQUIRED',
      personal
        ? `${FEATURE_NAMES[feature]} thuộc gói Cá nhân Pro. Nâng gói để dùng.`
        : `${FEATURE_NAMES[feature]} không có trong gói của tổ chức chứa lớp này.`,
    );
  }

  private periodOf(dto: AssignPlanDto): {
    startsAt: Date;
    expiresAt: Date | null;
  } {
    const startsAt = new Date(dto.startsAt);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    const message = 'Ngày hết hạn phải sau ngày bắt đầu.';
    if (expiresAt && expiresAt.getTime() <= startsAt.getTime())
      throw new AppError('VALIDATION_FAILED', message, [
        { field: 'expiresAt', message },
      ]);
    return { startsAt, expiresAt };
  }

  /** Gói còn bán và đúng loại để gán. */
  private async assignablePlan(
    planId: string,
    kind: Plan['kind'],
  ): Promise<PlanRow> {
    const plan = await this.findPlan(planId);
    if (plan.kind !== kind) {
      const message =
        kind === 'PERSONAL'
          ? `Gói ${plan.name} dành cho tổ chức, không gán cho tài khoản được.`
          : `Gói ${plan.name} dành cho tài khoản cá nhân, không gán cho tổ chức được.`;
      throw new AppError('VALIDATION_FAILED', message, [
        { field: 'planId', message },
      ]);
    }
    if (!plan.active)
      throw new AppError(
        'PLAN_INACTIVE',
        `Gói ${plan.name} đã ngừng bán, không gán được.`,
      );
    return plan;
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
