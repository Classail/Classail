import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AuditAction,
  FieldError,
  LtiAdminState,
  LtiConnectionInput,
  LtiPlatformView,
  MyLtiPlatformView,
  MyLtiState,
} from '@classail/contracts';
import { requireRegularAccount } from '../../common/access/org-access';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { assertPlatformAdmin } from '../platform-system/plan-state';
import { PlansService } from '../platform-system/plans.service';
import { LtiToolKeys } from './lti-tool';
import type {
  SaveLtiPlatformDto,
  SaveMyLtiPlatformDto,
  UpdateLtiSettingsDto,
} from './lti.dto';
import {
  LTI_REPOSITORY,
  type LtiPlatformAdminRow,
  type LtiPlatformData,
  type LtiRepository,
} from './lti.repository';
import { LTI_FEATURE_KEY } from './lti.service';

/** Địa chỉ https công khai (isPublicHttpsUrl); test thay bằng hàm giả để không tra DNS. */
export const LTI_URL_CHECK = Symbol('LTI_URL_CHECK');
export type LtiUrlCheckFn = (url: string) => Promise<boolean>;

type Connection = Pick<
  LtiPlatformData,
  'issuer' | 'clientId' | 'deploymentIds' | 'authUrl' | 'tokenUrl' | 'jwksUrl'
>;

/**
 * Khai báo LMS: phần quản trị trong apps/admin (F95, ADR-0013) và LMS của tôi (F96, RB-136, RB-137, ADR-0015).
 *
 * Quy tắc chung:
 * - Công tắc chung lưu ở feature_flags (`lti`); chưa có dòng là tắt. Có hiệu lực ngay ở request LTI kế tiếp.
 * - Một LMS là duy nhất theo (Platform ID, Client ID): trùng thì 409 LTI_PLATFORM_EXISTS. Platform ID lưu không có / cuối.
 * - Deployment ID và tên miền email: bỏ khoảng trắng, bỏ trùng; tên miền viết thường, bỏ @ đầu. Ít nhất một Deployment ID.
 * - Xoá LMS xoá cả ghép người dùng và liên kết hoạt động (không gửi điểm cho hoạt động cũ nữa); muốn tạm ngừng thì tắt.
 * - Phát EVENTS.auditAction lti.settings_update, lti.platform_create, lti.platform_update, lti.platform_verify,
 *   lti.platform_delete (RB-69), cho cả thao tác của người khai báo.
 *
 * Quản trị (chỉ quản trị nền tảng, 403 PLATFORM_ADMIN_ONLY):
 * - LMS đội vận hành khai báo luôn Đã xác minh và cần ít nhất một tên miền email. LMS tự khai báo: gửi status VERIFIED kèm
 *   tên miền để xác minh, SELF_DECLARED để bỏ. Xác minh xoá các ghép người dùng cũ: ghép lúc chưa xác minh do người khai báo
 *   LMS dựng được, giữ lại thì họ vào được tài khoản của người khác khi LMS được tin.
 * - Đổi Platform ID thì xoá ghép người dùng và liên kết hoạt động cũ; chỉ đổi Client ID hay địa chỉ khoá thì xoá ghép người
 *   dùng (staleLinks). Người học được ghép lại ở lần mở kế tiếp.
 * - Tắt LMS tự khai báo là khoá: người khai báo không tự bật, sửa hay xoá được tới khi đội vận hành bật lại.
 *
 * LMS của tôi:
 * - Khai báo và sửa kết nối cần tính năng LMS của gói cá nhân (403 PLAN_FEATURE_REQUIRED), tối đa `maxLms` LMS (422
 *   PLAN_LIMIT_REACHED). Hết gói vẫn xem, đổi tên, bật tắt, xoá được. LMS của người khác coi như không có (404).
 * - Địa chỉ phải https và công khai lúc lưu; lúc gọi kiểm lại (fetchPublicHttps).
 * - Mỗi người khai báo có khoá ký và Public keyset URL riêng (LtiToolKeys.signerFor giải thích vì sao), tạo khi mở LMS của
 *   tôi lần đầu lúc có gói. Gói Miễn phí chưa có LMS thì `tool.jwksUrl` là null.
 * - Sửa kết nối của LMS Đã xác minh thì về Tự khai báo: đội vận hành chỉ xác nhận cấu hình họ đã xem. Đổi Platform ID thì
 *   xoá ghép người dùng và liên kết hoạt động cũ.
 */
@Injectable()
export class LtiAdminService {
  constructor(
    @Inject(LTI_REPOSITORY) private readonly repo: LtiRepository,
    private readonly keys: LtiToolKeys,
    private readonly events: EventEmitter2,
    private readonly plans: PlansService,
    private readonly clock: ClockService,
    @Inject(LTI_URL_CHECK) private readonly isPublicUrl: LtiUrlCheckFn,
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
    if (dto.status === 'SELF_DECLARED') throw needsOwner();
    const data = {
      ...(await this.baseOf(dto, null)),
      emailDomains: domainsOf(dto),
      status: 'VERIFIED' as const,
      verifiedAt: this.clock.now(),
      verifiedById: user.id,
      enabled: dto.enabled ?? true,
      lockedAt: null,
    };
    const created = await this.uniqueGuard(() =>
      this.repo.createPlatform({ ...data, createdById: user.id }),
    );
    this.audit(user, 'lti.platform_create', created.id);
    return toView(created);
  }

  /** PATCH /platform-admin/lti/platforms/{platformId}. */
  async update(
    user: AuthUser,
    platformId: string,
    dto: SaveLtiPlatformDto,
  ): Promise<LtiPlatformView> {
    assertPlatformAdmin(user);
    const current = await this.find(platformId);
    const status = dto.status ?? current.status;
    if (status === 'SELF_DECLARED' && !current.ownerId) throw needsOwner();
    if (status === 'SELF_DECLARED' && dto.emailDomains.length)
      throw invalid([
        {
          field: 'emailDomains',
          message: 'Tên miền email chỉ dùng cho LMS đã xác minh.',
        },
      ]);
    const base = await this.baseOf(dto, platformId);
    if (current.ownerId) await this.assertPublic(base);
    const verifying =
      status === 'VERIFIED' && current.status === 'SELF_DECLARED';
    const data: Partial<LtiPlatformData> = {
      ...base,
      status,
      emailDomains: status === 'VERIFIED' ? domainsOf(dto) : [],
      ...(verifying
        ? { verifiedAt: this.clock.now(), verifiedById: user.id }
        : {}),
      ...(status === 'SELF_DECLARED'
        ? { verifiedAt: null, verifiedById: null }
        : {}),
      ...this.switchOf(current, dto.enabled),
    };
    const updated = await this.uniqueGuard(() =>
      this.repo.updatePlatform(
        platformId,
        data,
        staleLinks(current, base) ?? (verifying ? 'users' : undefined),
      ),
    );
    this.audit(
      user,
      verifying ? 'lti.platform_verify' : 'lti.platform_update',
      platformId,
    );
    return toView(updated);
  }

  /** Đội vận hành bật tắt: với LMS tự khai báo, tắt là khoá và để nguyên công tắc của người khai báo. */
  private switchOf(
    current: LtiPlatformAdminRow,
    enabled: boolean | undefined,
  ): Partial<LtiPlatformData> {
    if (enabled === undefined || enabled === isOn(current)) return {};
    if (enabled) return { enabled: true, lockedAt: null };
    return current.ownerId
      ? { lockedAt: this.clock.now() }
      : { enabled: false };
  }

  /** DELETE /platform-admin/lti/platforms/{platformId}. */
  async remove(user: AuthUser, platformId: string): Promise<void> {
    assertPlatformAdmin(user);
    await this.find(platformId);
    await this.repo.deletePlatform(platformId);
    this.audit(user, 'lti.platform_delete', platformId);
  }

  // ---------- LMS của tôi (RB-136) ----------

  /** GET /lti/platforms. */
  async myState(user: AuthUser): Promise<MyLtiState> {
    requireRegularAccount(user);
    const [flag, plan, platforms] = await Promise.all([
      this.repo.getFlag(LTI_FEATURE_KEY),
      this.plans.myPlan(user.id),
      this.repo.listOwnedPlatforms(user.id),
    ]);
    const maxLms = plan.features.includes('LMS') ? plan.limits.maxLms : 0;
    const key =
      this.keys.config && (maxLms > 0 || platforms.length)
        ? (await this.keys.ownerKey(user.id, this.repo)).row
        : null;
    return {
      enabled: flag?.enabled ?? false,
      tool: this.keys.infoFor(key),
      maxLms,
      platforms: platforms.map(toMyView),
    };
  }

  /** POST /lti/platforms. */
  async createMine(
    user: AuthUser,
    dto: SaveMyLtiPlatformDto,
  ): Promise<MyLtiPlatformView> {
    requireRegularAccount(user);
    await this.plans.requireAccountFeature(user.id, 'LMS', true);
    const max = (await this.plans.myPlan(user.id)).limits.maxLms;
    const base = await this.ownedBaseOf(dto, null);
    const created = await this.uniqueGuard(() =>
      this.repo.createOwnedPlatform(
        {
          ...base,
          emailDomains: [],
          status: 'SELF_DECLARED',
          verifiedAt: null,
          verifiedById: null,
          enabled: dto.enabled ?? true,
          lockedAt: null,
          ownerId: user.id,
          createdById: user.id,
        },
        max,
      ),
    );
    if (!created)
      throw new AppError(
        'PLAN_LIMIT_REACHED',
        `Gói của bạn cho nối tối đa ${max} LMS. Xoá LMS không dùng rồi thêm lại.`,
      );
    this.audit(user, 'lti.platform_create', created.id);
    return toMyView(created);
  }

  /** PATCH /lti/platforms/{platformId}. */
  async updateMine(
    user: AuthUser,
    platformId: string,
    dto: SaveMyLtiPlatformDto,
  ): Promise<MyLtiPlatformView> {
    const current = await this.findMine(user, platformId);
    const next = connectionOf(dto);
    const changed = CONNECTION_FIELDS.some(
      (k) => String(next[k]) !== String(current[k]),
    );
    let data: Partial<LtiPlatformData> = {
      name: dto.name.trim(),
      vendor: dto.vendor,
      ...(dto.enabled === undefined ? {} : { enabled: dto.enabled }),
    };
    if (changed) {
      await this.plans.requireAccountFeature(user.id, 'LMS', true);
      data = {
        ...data,
        ...(await this.ownedBaseOf(dto, platformId)),
        status: 'SELF_DECLARED',
        emailDomains: [],
        verifiedAt: null,
        verifiedById: null,
      };
    }
    const updated = await this.uniqueGuard(() =>
      this.repo.updatePlatform(
        platformId,
        data,
        next.issuer === current.issuer ? undefined : 'all',
      ),
    );
    this.audit(user, 'lti.platform_update', platformId);
    return toMyView(updated);
  }

  /** DELETE /lti/platforms/{platformId}. */
  async removeMine(user: AuthUser, platformId: string): Promise<void> {
    await this.findMine(user, platformId);
    await this.repo.deletePlatform(platformId);
    this.audit(user, 'lti.platform_delete', platformId);
  }

  /** LMS của chính người gọi và chưa bị đội vận hành tắt. */
  private async findMine(
    user: AuthUser,
    platformId: string,
  ): Promise<LtiPlatformAdminRow> {
    requireRegularAccount(user);
    const platform = await this.find(platformId);
    if (platform.ownerId !== user.id) throw notFound();
    if (platform.lockedAt)
      throw new AppError(
        'LTI_PLATFORM_LOCKED',
        `Đội vận hành Classail đã tắt ${platform.name}. Liên hệ Classail để được bật lại.`,
      );
    return platform;
  }

  /** baseOf cho LMS tự khai báo: thêm kiểm các địa chỉ công khai. */
  private async ownedBaseOf(dto: SaveMyLtiPlatformDto, selfId: string | null) {
    const base = await this.baseOf(dto, selfId);
    await this.assertPublic(base);
    return base;
  }

  private async assertPublic(c: Connection): Promise<void> {
    const fields = ['issuer', 'authUrl', 'tokenUrl', 'jwksUrl'] as const;
    const ok = await Promise.all(fields.map((k) => this.isPublicUrl(c[k])));
    const bad = fields.filter((_, i) => !ok[i]);
    if (bad.length)
      throw invalid(
        bad.map((field) => ({
          field,
          message:
            'Địa chỉ phải là https và mở được từ Internet, không phải máy trong mạng nội bộ.',
        })),
      );
  }

  private async find(platformId: string): Promise<LtiPlatformAdminRow> {
    const platform = await this.repo.findPlatform(platformId);
    if (!platform) throw notFound();
    return platform;
  }

  /** Tên, loại và kết nối đã chuẩn hoá; (Platform ID, Client ID) chưa thuộc LMS khác, có ít nhất một Deployment ID. */
  private async baseOf(
    dto: LtiConnectionInput,
    selfId: string | null,
  ): Promise<Connection & Pick<LtiPlatformData, 'name' | 'vendor'>> {
    const connection = connectionOf(dto);
    if (!connection.deploymentIds.length)
      throw invalid([
        { field: 'deploymentIds', message: 'Nhập ít nhất một Deployment ID.' },
      ]);
    const existing = await this.repo.findPlatformByIssuerClient(
      connection.issuer,
      connection.clientId,
    );
    if (existing && existing.id !== selfId) throw duplicate();
    return { name: dto.name.trim(), vendor: dto.vendor, ...connection };
  }

  /** Hai người lưu cùng lúc: ràng buộc unique của database (P2002) cũng trả 409. */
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
    platformId: string | null,
  ): void {
    const event: AuditActionEvent = {
      actorId: user.id,
      action,
      targetId: platformId,
      orgId: null,
    };
    this.events.emit(EVENTS.auditAction, event);
  }
}

const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

const isOn = (p: LtiPlatformAdminRow) => p.enabled && !p.lockedAt;

const CONNECTION_FIELDS = [
  'issuer',
  'clientId',
  'deploymentIds',
  'authUrl',
  'tokenUrl',
  'jwksUrl',
] as const;

function connectionOf(dto: LtiConnectionInput): Connection {
  return {
    issuer: dto.issuer.trim().replace(/\/+$/, ''),
    clientId: dto.clientId.trim(),
    deploymentIds: unique(dto.deploymentIds.map((d) => d.trim())),
    authUrl: dto.authUrl.trim(),
    tokenUrl: dto.tokenUrl.trim(),
    jwksUrl: dto.jwksUrl.trim(),
  };
}

/**
 * Liên kết không còn tin được sau khi đội vận hành sửa kết nối. `sub` và `resource_link.id` chỉ có nghĩa trong một LMS
 * nên đổi Platform ID là bỏ hết. Client ID và địa chỉ khoá quyết định ai ký được `sub`, mà nhiều trường có thể chung một
 * Platform ID (Canvas Cloud), nên đổi một trong hai cũng bỏ ghép người dùng; hoạt động vẫn trỏ đúng bài nên giữ.
 */
function staleLinks(
  current: Connection,
  next: Connection,
): 'users' | 'all' | undefined {
  if (next.issuer !== current.issuer) return 'all';
  return next.clientId !== current.clientId || next.jwksUrl !== current.jwksUrl
    ? 'users'
    : undefined;
}

/** Tên miền email của LMS Đã xác minh: chuẩn hoá, ít nhất một. */
function domainsOf(dto: SaveLtiPlatformDto): string[] {
  const domains = unique(
    dto.emailDomains.map((d) => d.trim().toLowerCase().replace(/^@/, '')),
  );
  if (!domains.length)
    throw invalid([
      { field: 'emailDomains', message: 'Nhập ít nhất một tên miền email.' },
    ]);
  return domains;
}

const invalid = (errors: FieldError[]) =>
  new AppError('VALIDATION_FAILED', errors[0].message, errors);

const notFound = () =>
  new AppError('LTI_PLATFORM_NOT_FOUND', 'Không tìm thấy LMS này.');

const needsOwner = () =>
  invalid([
    {
      field: 'status',
      message: 'LMS do đội vận hành khai báo luôn ở mức Đã xác minh.',
    },
  ]);

const duplicate = () =>
  new AppError(
    'LTI_PLATFORM_EXISTS',
    'Đã có LMS cùng Platform ID và Client ID. Kiểm tra lại Client ID, hoặc sửa LMS đã có.',
  );

function sharedView(p: LtiPlatformAdminRow) {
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
    status: p.status,
    verifiedAt: p.verifiedAt?.toISOString() ?? null,
    linkedUsers: p.linkedUsers,
    resourceLinks: p.resourceLinks,
    lastLaunchAt: p.lastLaunchAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function toView(p: LtiPlatformAdminRow): LtiPlatformView {
  return {
    ...sharedView(p),
    emailDomains: p.emailDomains,
    ownerId: p.ownerId,
    ownerName: p.ownerName,
    enabled: isOn(p),
  };
}

function toMyView(p: LtiPlatformAdminRow): MyLtiPlatformView {
  return {
    ...sharedView(p),
    enabled: p.enabled,
    locked: p.lockedAt !== null,
  };
}
