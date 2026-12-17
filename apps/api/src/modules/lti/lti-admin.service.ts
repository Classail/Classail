import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AuditAction,
  LtiAdminState,
  LtiPlatformView,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { assertPlatformAdmin } from '../platform-system/plan-state';
import { LtiToolKeys } from './lti-tool';
import type { SaveLtiPlatformDto, UpdateLtiSettingsDto } from './lti.dto';
import {
  LTI_REPOSITORY,
  type LtiPlatformAdminRow,
  type LtiPlatformData,
  type LtiRepository,
} from './lti.repository';
import { LTI_FEATURE_KEY } from './lti.service';

/**
 * Quản trị tích hợp LMS (F95, ADR-0013) trong apps/admin: công tắc chung và danh sách LMS.
 *
 * Quy tắc:
 * - Mọi thao tác chỉ quản trị nền tảng (403 PLATFORM_ADMIN_ONLY).
 * - Công tắc chung lưu ở feature_flags (`lti`); chưa có dòng là tắt. Có hiệu lực ngay ở request LTI kế tiếp.
 * - Một LMS là duy nhất theo (Platform ID, Client ID): trùng thì 409 LTI_PLATFORM_EXISTS. Platform ID lưu không có / cuối.
 * - Deployment ID và tên miền email: bỏ khoảng trắng, bỏ trùng, ít nhất một; tên miền viết thường, bỏ @ đầu.
 * - orgId (nếu có) phải tồn tại (404 ORGANIZATION_NOT_FOUND).
 * - Xoá LMS xoá cả ghép người dùng và liên kết hoạt động (không gửi điểm cho hoạt động cũ nữa); muốn tạm ngừng thì tắt.
 * - Phát EVENTS.auditAction lti.settings_update, lti.platform_create, lti.platform_update, lti.platform_delete (RB-69).
 */
@Injectable()
export class LtiAdminService {
  constructor(
    @Inject(LTI_REPOSITORY) private readonly repo: LtiRepository,
    private readonly keys: LtiToolKeys,
    private readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/lti. */
  async state(user: AuthUser): Promise<LtiAdminState> {
    assertPlatformAdmin(user);
    const [flag, platforms] = await Promise.all([
      this.repo.getFlag(LTI_FEATURE_KEY),
      this.repo.listPlatforms(),
    ]);
    return {
      enabled: flag?.enabled ?? false,
      updatedAt: flag?.updatedAt.toISOString() ?? null,
      tool: this.keys.info(),
      platforms: platforms.map(toView),
    };
  }

  /** PATCH /platform-admin/lti. */
  async updateSettings(
    user: AuthUser,
    dto: UpdateLtiSettingsDto,
  ): Promise<LtiAdminState> {
    assertPlatformAdmin(user);
    await this.repo.setFlag(LTI_FEATURE_KEY, dto.enabled, user.id);
    this.audit(user, 'lti.settings_update', null);
    return this.state(user);
  }

  /** POST /platform-admin/lti/platforms. */
  async create(
    user: AuthUser,
    dto: SaveLtiPlatformDto,
  ): Promise<LtiPlatformView> {
    assertPlatformAdmin(user);
    const data = await this.toData(dto, null);
    const created = await this.uniqueGuard(() =>
      this.repo.createPlatform({ ...data, createdById: user.id }),
    );
    this.audit(user, 'lti.platform_create', created);
    return toView(created);
  }

  /** PATCH /platform-admin/lti/platforms/{platformId}. */
  async update(
    user: AuthUser,
    platformId: string,
    dto: SaveLtiPlatformDto,
  ): Promise<LtiPlatformView> {
    assertPlatformAdmin(user);
    await this.find(platformId);
    const data = await this.toData(dto, platformId);
    const updated = await this.uniqueGuard(() =>
      this.repo.updatePlatform(platformId, data),
    );
    this.audit(user, 'lti.platform_update', updated);
    return toView(updated);
  }

  /** DELETE /platform-admin/lti/platforms/{platformId}. */
  async remove(user: AuthUser, platformId: string): Promise<void> {
    assertPlatformAdmin(user);
    const platform = await this.find(platformId);
    await this.repo.deletePlatform(platformId);
    this.audit(user, 'lti.platform_delete', platform);
  }

  private async find(platformId: string): Promise<LtiPlatformAdminRow> {
    const platform = await this.repo.findPlatform(platformId);
    if (!platform)
      throw new AppError('LTI_PLATFORM_NOT_FOUND', 'Không tìm thấy LMS này.');
    return platform;
  }

  private async toData(
    dto: SaveLtiPlatformDto,
    selfId: string | null,
  ): Promise<LtiPlatformData> {
    const issuer = dto.issuer.trim().replace(/\/+$/, '');
    const clientId = dto.clientId.trim();
    const existing = await this.repo.findPlatformByIssuerClient(
      issuer,
      clientId,
    );
    if (existing && existing.id !== selfId) throw duplicate();
    const orgId = dto.orgId ?? null;
    if (orgId && !(await this.repo.orgExists(orgId)))
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    const deploymentIds = unique(dto.deploymentIds.map((d) => d.trim()));
    const emailDomains = unique(
      dto.emailDomains.map((d) => d.trim().toLowerCase().replace(/^@/, '')),
    );
    if (!deploymentIds.length)
      throw new AppError(
        'VALIDATION_FAILED',
        'Nhập ít nhất một Deployment ID.',
        [
          {
            field: 'deploymentIds',
            message: 'Nhập ít nhất một Deployment ID.',
          },
        ],
      );
    if (!emailDomains.length)
      throw new AppError(
        'VALIDATION_FAILED',
        'Nhập ít nhất một tên miền email.',
        [
          {
            field: 'emailDomains',
            message: 'Nhập ít nhất một tên miền email.',
          },
        ],
      );
    return {
      name: dto.name.trim(),
      vendor: dto.vendor,
      issuer,
      clientId,
      deploymentIds,
      authUrl: dto.authUrl.trim(),
      tokenUrl: dto.tokenUrl.trim(),
      jwksUrl: dto.jwksUrl.trim(),
      emailDomains,
      orgId,
      enabled: dto.enabled ?? true,
    };
  }

  /** Hai quản trị lưu cùng lúc: ràng buộc unique của database (P2002) cũng trả 409. */
  private async uniqueGuard<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (e) {
      if ((e as { code?: unknown })?.code === 'P2002') throw duplicate();
      throw e;
    }
  }

  private audit(
    user: AuthUser,
    action: AuditAction,
    platform: Pick<LtiPlatformAdminRow, 'id' | 'orgId'> | null,
  ): void {
    const event: AuditActionEvent = {
      actorId: user.id,
      action,
      targetId: platform?.id ?? null,
      orgId: platform?.orgId ?? null,
    };
    this.events.emit(EVENTS.auditAction, event);
  }
}

const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

const duplicate = () =>
  new AppError(
    'LTI_PLATFORM_EXISTS',
    'Đã có LMS cùng Platform ID và Client ID. Sửa LMS đó thay vì thêm mới.',
  );

function toView(p: LtiPlatformAdminRow): LtiPlatformView {
  return {
    id: p.id,
    name: p.name,
    vendor: p.vendor,
    issuer: p.issuer,
    clientId: p.clientId,
    deploymentIds: p.deploymentIds,
    authUrl: p.authUrl,
    tokenUrl: p.tokenUrl,
    jwksUrl: p.jwksUrl,
    emailDomains: p.emailDomains,
    orgId: p.orgId,
    orgName: p.orgName,
    enabled: p.enabled,
    linkedUsers: p.linkedUsers,
    resourceLinks: p.resourceLinks,
    lastLaunchAt: p.lastLaunchAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}
