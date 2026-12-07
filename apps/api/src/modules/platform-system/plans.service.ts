import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  OrgPlanUsage,
  OrgSubscriptionView,
  PlanView,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  AssignPlanDto,
  CreatePlanDto,
  UpdatePlanDto,
} from './platform-system.dto';
import { PLANS_REPOSITORY, type PlansRepository } from './plans.repository';

/** Việc cần kiểm hạn mức trước khi làm (RB-117). */
export type PlanQuotaKind = 'member' | 'class' | 'live';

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
 *   (thanh toán ghi tay, chưa thu tiền qua hệ thống). Dòng có startsAt <= hiện tại thì thành gói hiện tại.
 * - Tổ chức chưa gán gói (NONE) dùng hạn mức của gói mã "standard".
 * - Trạng thái gói theo planStateOf: EXPIRING và GRACE vẫn dùng bình thường (web cảnh báo quản trị tổ chức); READ_ONLY
 *   (hết 7 ngày ân hạn) chặn tạo lớp, giao bài, mở live lớp, mời thành viên với 403 PLAN_READ_ONLY; xem dữ liệu vẫn được.
 * - Vượt hạn mức: thành viên 422 ORG_MEMBER_LIMIT (mã sẵn có), lớp và live đồng thời 422 PLAN_LIMIT_REACHED; thông báo
 *   tiếng Việt nêu hạn mức, ví dụ "Gói Tiêu chuẩn cho tối đa 50 lớp.".
 * - Lượt AI mỗi tháng của tổ chức: vượt thì tính năng AI của tổ chức chuyển chấm tay như khi chạm ngân sách
 *   (EssayAiBudgetReachedEvent), không chặn người dùng.
 * - Phát EVENTS.auditAction plan.create, plan.update { targetId: planId, orgId: null } và org.plan_assign
 *   { targetId: orgId, orgId } sau khi ghi (RB-69).
 */
@Injectable()
export class PlansService {
  constructor(
    @Inject(PLANS_REPOSITORY) protected readonly repo: PlansRepository,
    protected readonly clock: ClockService,
    protected readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/plans. */
  async listPlans(user: AuthUser): Promise<PlanView[]> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): danh mục gói cho ${user.id}`,
    );
  }

  /** POST /platform-admin/plans. */
  async createPlan(user: AuthUser, dto: CreatePlanDto): Promise<PlanView> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): ${user.id} tạo gói ${dto.code}`,
    );
  }

  /** PATCH /platform-admin/plans/{planId}. */
  async updatePlan(
    user: AuthUser,
    planId: string,
    dto: UpdatePlanDto,
  ): Promise<PlanView> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): ${user.id} sửa gói ${planId} ${JSON.stringify(dto)}`,
    );
  }

  /** POST /platform-admin/organizations/{orgId}/subscriptions. */
  async assignPlan(
    user: AuthUser,
    orgId: string,
    dto: AssignPlanDto,
  ): Promise<OrgSubscriptionView> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): ${user.id} gán gói ${dto.planId} cho ${orgId}`,
    );
  }

  /** Lịch sử gói của tổ chức (chi tiết tổ chức F68). Không kiểm quyền: nơi gọi đã kiểm. */
  async subscriptionsOf(orgId: string): Promise<OrgSubscriptionView[]> {
    throw new NotImplementedException(`TODO(SCRUM-316): lịch sử gói ${orgId}`);
  }

  /**
   * Gói và mức đã dùng (chi tiết tổ chức F68; GET /organizations/{orgId}/plan cho quản trị tổ chức). Không kiểm quyền:
   * nơi gọi đã kiểm. Tổ chức không tồn tại: 404 ORGANIZATION_NOT_FOUND.
   */
  async usageOf(orgId: string): Promise<OrgPlanUsage> {
    throw new NotImplementedException(`TODO(SCRUM-316): mức đã dùng ${orgId}`);
  }

  /**
   * Chặn tạo thêm khi gói READ_ONLY (PLAN_READ_ONLY) hoặc đã chạm hạn mức (ORG_MEMBER_LIMIT, PLAN_LIMIT_REACHED).
   * `adding`: số sắp thêm (nhập danh sách lớp thêm nhiều thành viên một lần).
   */
  async assertCanCreate(
    orgId: string,
    kind: PlanQuotaKind,
    adding = 1,
  ): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-316): kiểm hạn mức ${kind} (+${adding}) của ${orgId}`,
    );
  }
}
