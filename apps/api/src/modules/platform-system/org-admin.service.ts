import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  OrgPlanUsage,
  OrgSubscriptionView,
  Paginated,
  PlatformOrgDetail,
  PlatformOrgListItem,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { paginate, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { toAuditLogEntry } from '../platform-admin/platform-admin.mapper';
import type { PlatformOrgQueryDto, SuspendDto } from './platform-system.dto';
import {
  ORG_ADMIN_REPOSITORY,
  type OrgAdminRepository,
  type OrgDetailRow,
  type OrgListRow,
} from './org-admin.repository';
import { assertPlatformAdmin, planStateOf } from './plan-state';
import { PlansService } from './plans.service';

const DAY_MS = 24 * 60 * 60 * 1000;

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
    @Inject(ORG_ADMIN_REPOSITORY) private readonly repo: OrgAdminRepository,
    private readonly plans: PlansService,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/organizations. */
  async list(
    user: AuthUser,
    query: PlatformOrgQueryDto,
  ): Promise<Paginated<PlatformOrgListItem>> {
    assertPlatformAdmin(user);
    const now = this.clock.now();
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.list({
      q: query.q || undefined,
      planId: query.planId,
      suspended:
        query.status === undefined ? undefined : query.status === 'SUSPENDED',
      planState: query.planState,
      now,
      skip,
      take,
    });
    // Chỉ hỏi hạn mức gói Tiêu chuẩn khi có tổ chức chưa gán gói.
    const fallback = items.some((r) => !r.plan)
      ? ((await this.repo.standardMaxMembers()) ?? 0)
      : 0;
    return paginate(
      items.map((r) => toListItem(r, r.plan?.maxMembers ?? fallback, now)),
      total,
      query,
    );
  }

  /** GET /platform-admin/organizations/{orgId}. */
  async get(user: AuthUser, orgId: string): Promise<PlatformOrgDetail> {
    assertPlatformAdmin(user);
    return this.detail(orgId);
  }

  /** POST /platform-admin/organizations/{orgId}/suspend. */
  async suspend(
    user: AuthUser,
    orgId: string,
    dto: SuspendDto,
  ): Promise<PlatformOrgDetail> {
    assertPlatformAdmin(user);
    const row = await this.findRow(orgId);
    if (!row.suspendedAt) {
      const changed = await this.repo.setSuspended(
        orgId,
        this.clock.now(),
        dto.reason,
      );
      if (changed) this.audit(user.id, 'org.suspend', orgId);
    }
    return this.detail(orgId);
  }

  /** POST /platform-admin/organizations/{orgId}/unsuspend. */
  async unsuspend(user: AuthUser, orgId: string): Promise<PlatformOrgDetail> {
    assertPlatformAdmin(user);
    const row = await this.findRow(orgId);
    if (row.suspendedAt) {
      const changed = await this.repo.setSuspended(orgId, null, null);
      if (changed) this.audit(user.id, 'org.unsuspend', orgId);
    }
    return this.detail(orgId);
  }

  private async findRow(orgId: string): Promise<OrgDetailRow> {
    const now = this.clock.now();
    const row = await this.repo.findDetail(
      orgId,
      now,
      new Date(now.getTime() - 30 * DAY_MS),
    );
    if (!row)
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    return row;
  }

  private async detail(orgId: string): Promise<PlatformOrgDetail> {
    const row = await this.findRow(orgId);
    const [usage, subscriptions] = await Promise.all([
      this.plans.usageOf(orgId),
      this.plans.subscriptionsOf(orgId),
    ]);
    return toDetail(row, usage, subscriptions, this.clock.now());
  }

  private audit(
    actorId: string,
    action: AuditActionEvent['action'],
    orgId: string,
  ): void {
    const event: AuditActionEvent = {
      actorId,
      action,
      targetId: orgId,
      orgId,
    };
    this.events.emit(EVENTS.auditAction, event);
  }
}

function toListItem(
  r: OrgListRow,
  maxMembers: number,
  now: Date,
): PlatformOrgListItem {
  return {
    id: r.id,
    name: r.name,
    domain: r.domain,
    planName: r.plan?.name ?? null,
    planState: planStateOf(r, now),
    planExpiresAt: r.planExpiresAt?.toISOString() ?? null,
    memberCount: r.memberCount,
    maxMembers,
    adminNames: r.adminNames,
    status: r.suspendedAt ? 'SUSPENDED' : 'ACTIVE',
    createdAt: r.createdAt.toISOString(),
  };
}

/** Chỉ số đếm, gói, lịch sử gói và nhật ký; không có danh sách thành viên, lớp hay điểm (RB-115). */
function toDetail(
  r: OrgDetailRow,
  usage: OrgPlanUsage,
  subscriptions: OrgSubscriptionView[],
  now: Date,
): PlatformOrgDetail {
  return {
    ...toListItem(r, usage.limits.maxMembers, now),
    suspendedAt: r.suspendedAt?.toISOString() ?? null,
    suspendReason: r.suspendReason,
    membersByRole: r.membersByRole,
    classCount: r.classCount,
    subjectCount: r.subjectCount,
    activity30d: r.activity30d,
    usage,
    subscriptions,
    auditLogs: r.auditLogs.map(toAuditLogEntry),
  };
}
