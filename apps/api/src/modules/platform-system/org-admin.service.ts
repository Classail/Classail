import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  Paginated,
  PlatformOrgDetail,
  PlatformOrgListItem,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { PlatformOrgQueryDto, SuspendDto } from './platform-system.dto';
import {
  ORG_ADMIN_REPOSITORY,
  type OrgAdminRepository,
} from './org-admin.repository';
import { PlansService } from './plans.service';

/**
 * Quản lý tổ chức ở mức hệ thống (F68, BR-34, RB-116).
 *
 * Quy tắc:
 * - Chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Danh sách: tìm theo tên, tên miền; lọc gói, trạng thái khoá, trạng thái gói (planStateOf); mới tạo trước.
 *   maxMembers lấy từ gói hiện tại (gói null: hạn mức của gói Tiêu chuẩn, xem PlansService.usageOf).
 * - Chi tiết: chỉ số đếm (RB-115), usage và lịch sử gói từ PlansService.usageOf, PlansService.subscriptionsOf,
 *   20 thao tác gần nhất của quản trị nền tảng với tổ chức. Không có danh sách thành viên, lớp, điểm.
 * - Tạm khoá kèm lý do (1–500 ký tự): suspendedAt = giờ hiện tại. Khi khoá, thành viên không dùng được tính năng của
 *   tổ chức (lớp, môn, bài giao, live lớp, quản trị tổ chức) và nhận 403 ORG_SUSPENDED; tài khoản cá nhân, quiz riêng,
 *   live PIN tự do vẫn dùng. Khoá tổ chức đang khoá thì trả chi tiết hiện tại, không ghi nhật ký.
 * - Mở khoá: suspendedAt, suspendReason null. Mở tổ chức không khoá thì trả chi tiết hiện tại, không ghi nhật ký.
 * - Không tìm thấy: 404 ORGANIZATION_NOT_FOUND.
 * - Phát EVENTS.auditAction org.suspend, org.unsuspend { actorId, targetId: orgId, orgId } sau khi ghi (RB-69).
 */
@Injectable()
export class OrgAdminService {
  constructor(
    @Inject(ORG_ADMIN_REPOSITORY) protected readonly repo: OrgAdminRepository,
    protected readonly plans: PlansService,
    protected readonly clock: ClockService,
    protected readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/organizations. */
  async list(
    user: AuthUser,
    query: PlatformOrgQueryDto,
  ): Promise<Paginated<PlatformOrgListItem>> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): danh sách tổ chức cho ${user.id} (${query.q ?? ''})`,
    );
  }

  /** GET /platform-admin/organizations/{orgId}. */
  async get(user: AuthUser, orgId: string): Promise<PlatformOrgDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): chi tiết tổ chức ${orgId} cho ${user.id}`,
    );
  }

  /** POST /platform-admin/organizations/{orgId}/suspend. */
  async suspend(
    user: AuthUser,
    orgId: string,
    dto: SuspendDto,
  ): Promise<PlatformOrgDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): ${user.id} khoá tổ chức ${orgId}: ${dto.reason}`,
    );
  }

  /** POST /platform-admin/organizations/{orgId}/unsuspend. */
  async unsuspend(user: AuthUser, orgId: string): Promise<PlatformOrgDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): ${user.id} mở khoá tổ chức ${orgId}`,
    );
  }
}
