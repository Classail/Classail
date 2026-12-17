import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import {
  RATE_LIMITS,
  type AuditAction,
  type ActivationView,
  type OrgPlanUsage,
  type InvitationView,
  type InviteOutcome,
  type InviteResponse,
  type InviteResultItem,
  type MemberStatus,
  type MemberView,
  type OrganizationView,
  type OrgRole,
  type Paginated,
  type ResendActivationResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import type { VerifiedSessionActivation } from '../../common/auth/supabase-jwt.guard';
import {
  hashToken,
  newToken,
} from '../../common/auth/participant-token.decorator';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type AuditActionEvent,
  type InvitationCreatedEvent,
} from '../../common/events';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { assertTransition, type Transitions } from '../../common/state-machine';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { PlansService } from '../platform-system/plans.service';
import type {
  ActivateDto,
  CreateOrganizationDto,
  InviteDto,
  MemberQueryDto,
  UpdateMemberDto,
  UpdateOrganizationDto,
} from './organizations.dto';
import {
  isInvitationExpired,
  normalizeOrgName,
  toActivationView,
  toInvitationCreatedEvent,
  toInvitationView,
  toInviteResponse,
  toMemberView,
  toOrganizationView,
} from './organizations.mapper';
import { OrganizationsPolicy } from './organizations.policy';
import {
  ORGANIZATIONS_REPOSITORY,
  type AccountWithUsage,
  type OrganizationsRepository,
} from './organizations.repository';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Hạn lời mời và liên kết kích hoạt: 7 ngày tính từ invitedAt (RB-32, chủ dự án chốt 04/11/2026). */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Gửi lại email kích hoạt tối đa 5 lần mỗi giờ cho một người (RB-57). */
export const ACTIVATION_RESEND_LIMIT = RATE_LIMITS.resendEmail.limit;
const ACTIVATION_RESEND_WINDOW_MS =
  RATE_LIMITS.resendEmail.windowSeconds * 1000;

/**
 * Số lần đã gửi lại email kích hoạt cho một người trong cửa sổ RB-57 hiện tại, đọc từ activation_sent_at và
 * activation_send_count của dòng org_members; lần gửi gần nhất quá một giờ thì đếm lại từ 0. Dùng chung cho
 * route công khai, mời lại của tổ chức và gửi lại của lớp (ClassesService).
 */
export function activationResendsInWindow(
  member: { activationSentAt: Date | null; activationSendCount: number },
  now: Date,
): number {
  if (!member.activationSentAt) return 0;
  return now.getTime() - member.activationSentAt.getTime() <
    ACTIVATION_RESEND_WINDOW_MS
    ? member.activationSendCount
    : 0;
}

/** Một email sau khi phân loại; `item` là dòng trả về, invite() đổi outcome thành FAILED khi ghi lỗi. */
interface ClassifiedInvitation {
  item: InviteResultItem;
  normalizedEmail: string;
  outcome: InviteOutcome;
  account?: AccountWithUsage;
}

/**
 * Chuyển trạng thái của một dòng org_members (DR-12). Kiểm tra bằng
 * assertTransition(MEMBER_TRANSITIONS, from, to, code) ở common/state-machine.ts.
 * - INACTIVE → PENDING: kích hoạt lời mời TH2 (POST /activations/{token}). LEARNER có studentId do giảng viên nhập qua lớp mới được chuyển thẳng JOINED. INACTIVE → INACTIVE: gửi lại liên kết kích hoạt.
 * - PENDING → JOINED | DECLINED: người nhận chấp nhận hoặc từ chối (RB-33). PENDING → PENDING: gửi lại, gia hạn.
 * - DECLINED → PENDING: mời lại (RB-32). Tài khoản đã từ chối thì đã kích hoạt, nên không quay về INACTIVE.
 * - JOINED: không chuyển tiếp; khi rời tổ chức giữ dòng và ghi removedAt (removeMember, RB-34, DR-11).
 * "Hết hạn" không phải trạng thái: lời mời PENDING/INACTIVE có expiresAt đã qua (isInvitationExpired ở mapper).
 */
export const MEMBER_TRANSITIONS: Transitions<MemberStatus> = {
  INACTIVE: ['PENDING', 'INACTIVE', 'JOINED'],
  PENDING: ['JOINED', 'DECLINED', 'PENDING'],
  DECLINED: ['PENDING'],
  JOINED: [],
};

@Injectable()
export class OrganizationsService implements VerifiedSessionActivation {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    @Inject(ORGANIZATIONS_REPOSITORY)
    protected readonly repo: OrganizationsRepository,
    protected readonly policy: OrganizationsPolicy,
    private readonly clock: ClockService,
    private readonly config: ConfigService<Env, true>,
    protected readonly events: EventEmitter2,
    protected readonly supabase: SupabaseAdminService,
    private readonly plans: PlansService,
  ) {}

  /**
   * POST /organizations — đăng ký tổ chức (A-01).
   * Quy tắc: tên tổ chức không trùng tên đã có sau khi chuẩn hoá (normalizeOrgName, BR-ORG-01) → ORG_NAME_EXISTS 409.
   */
  async create(
    user: AuthUser,
    dto: CreateOrganizationDto,
  ): Promise<OrganizationView> {
    const account = await this.repo.findAccountWithUsage(user.id);
    if (!account) {
      throw new AppError('ACCOUNT_NOT_FOUND', 'Không tìm thấy tài khoản.');
    }
    this.policy.assertCanCreateOrganization(account);

    const name = dto.name.trim();
    await this.assertNameAvailable(name);
    const domain = dto.domain?.trim().toLowerCase() || null;
    const org = await this.repo.createWithAdmin({
      name,
      domain,
      admin: { id: user.id, email: user.email, name: user.name },
      at: this.clock.now(),
    });
    return toOrganizationView(org);
  }

  /**
   * GET /organizations/{orgId} — thông tin tổ chức (A-02).
   */
  async get(user: AuthUser, orgId: string): Promise<OrganizationView> {
    this.policy.assertAdminOf(user, orgId);
    const org = await this.repo.findById(orgId);
    if (!org) {
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    }
    return toOrganizationView(org);
  }

  /**
   * GET /organizations/{orgId}/plan — gói và mức đã dùng của tổ chức cho quản trị tổ chức (RB-117): web cảnh báo khi
   * gói sắp hết hạn, đang ân hạn hay chỉ đọc. Chỉ quản trị tổ chức (assertAdminOf); tổ chức không có thì
   * ORGANIZATION_NOT_FOUND.
   */
  async plan(user: AuthUser, orgId: string): Promise<OrgPlanUsage> {
    this.policy.assertAdminOf(user, orgId);
    return this.plans.usageOf(orgId);
  }

  /**
   * PATCH /organizations/{orgId} — sửa tên, tên miền (A-02).
   * Quy tắc: tên mới không trùng tên tổ chức khác (BR-ORG-01) → ORG_NAME_EXISTS 409; giữ tên của chính mình
   * (kể cả chỉ đổi hoa thường, khoảng trắng) thì được.
   */
  async update(
    user: AuthUser,
    orgId: string,
    dto: UpdateOrganizationDto,
  ): Promise<OrganizationView> {
    this.policy.assertAdminOf(user, orgId);
    const existing = await this.repo.findById(orgId);
    if (!existing) {
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    }

    const domain =
      dto.domain !== undefined
        ? dto.domain?.trim().toLowerCase() || null
        : undefined;
    const name = dto.name !== undefined ? dto.name.trim() : undefined;
    if (name !== undefined) await this.assertNameAvailable(name, orgId);

    const org = await this.repo.update(orgId, { name, domain });
    return toOrganizationView(org);
  }

  /**
   * Chặn tên trùng tổ chức đã có (BR-ORG-01). Không có ràng buộc unique ở database vì dữ liệu cũ đã có bản trùng,
   * nên hai yêu cầu đồng thời cùng tên vẫn có thể lọt; chấp nhận được với tần suất tạo tổ chức rất thấp.
   */
  private async assertNameAvailable(
    name: string,
    exceptOrgId?: string,
  ): Promise<void> {
    const key = normalizeOrgName(name);
    const orgs = await this.repo.listOrganizationNames();
    const taken = orgs.some(
      (o) => o.id !== exceptOrgId && normalizeOrgName(o.name) === key,
    );
    if (taken) {
      const detail = 'Tên tổ chức đã được dùng. Hãy chọn tên khác.';
      throw new AppError('ORG_NAME_EXISTS', detail, [
        { field: 'name', message: detail },
      ]);
    }
  }

  /**
   * GET /organizations/{orgId}/members — thành viên và lời mời (A-02, BR-ORG-03).
   */
  async listMembers(
    user: AuthUser,
    orgId: string,
    query: MemberQueryDto,
  ): Promise<Paginated<MemberView>> {
    this.policy.assertAdminOf(user, orgId);
    const org = await this.repo.findById(orgId);
    if (!org) {
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    }

    const filter = {
      orgId,
      role: query.role,
      status: query.status,
      q: query.q?.trim(),
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['invitedAt', 'name', 'email'], {
        invitedAt: 'desc',
      }),
    };
    const { items, total } = await this.repo.listMembers(filter);
    const now = this.clock.now();
    return paginate(
      items.map((m) => toMemberView(m, now)),
      total,
      query,
    );
  }

  /**
   * PATCH /organizations/{orgId}/members/{memberId} — đổi vai trò (A-02, RB-44).
   */
  async changeMemberRole(
    user: AuthUser,
    orgId: string,
    memberId: string,
    dto: UpdateMemberDto,
  ): Promise<MemberView> {
    this.policy.assertAdminOf(user, orgId);
    const member = await this.repo.findMember(memberId);
    if (!member || member.orgId !== orgId) {
      throw new AppError(
        'MEMBER_NOT_FOUND',
        'Không tìm thấy thành viên trong tổ chức này.',
      );
    }
    this.policy.assertCanChangeRole(member, dto.role);
    if (member.role === dto.role) {
      return toMemberView(member, this.clock.now());
    }
    const updated = await this.repo.updateRole(memberId, dto.role);
    this.audit(user.id, 'org.member_role_change', memberId, orgId);
    return toMemberView(updated, this.clock.now());
  }

  /**
   * DELETE /organizations/{orgId}/members/{memberId} — loại khỏi tổ chức (A-02, RB-34, RB-44).
   * Quy tắc: không loại quản trị viên JOINED cuối cùng (LAST_ADMIN). Đếm quản trị viên và xoá nằm trong cùng một giao
   * dịch có khoá ở repository (repo.removeMember nhận policy.assertCanRemove), để hai quản trị viên loại nhau cùng lúc
   * không làm tổ chức mất quản trị viên.
   */
  async removeMember(
    user: AuthUser,
    orgId: string,
    memberId: string,
  ): Promise<void> {
    this.policy.assertAdminOf(user, orgId);
    const member = await this.repo.findMember(memberId);
    if (!member || member.orgId !== orgId) {
      throw new AppError(
        'MEMBER_NOT_FOUND',
        'Không tìm thấy thành viên trong tổ chức này.',
      );
    }
    await this.repo.removeMember(
      member,
      this.clock.now(),
      (current, joinedAdminCount) =>
        this.policy.assertCanRemove(current, joinedAdminCount),
    );
    this.audit(user.id, 'org.member_remove', member.id, orgId);
  }

  /**
   * POST /organizations/{orgId}/invitations/preview — xem trước từng email (A-03, BR-ORG-02).
   */
  async previewInvitations(
    user: AuthUser,
    orgId: string,
    dto: InviteDto,
  ): Promise<InviteResponse> {
    this.policy.assertAdminOf(user, orgId);
    const org = await this.repo.findById(orgId);
    if (!org) {
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    }
    const { items } = await this.classifyInvitations(
      orgId,
      dto.emails,
      dto.role,
    );
    return toInviteResponse(items);
  }

  /**
   * POST /organizations/{orgId}/invitations — gửi lời mời (A-03, RB-32, RB-44).
   * Quy tắc:
   * - Email được trim, chữ thường trước khi so và ghi; dòng, tài khoản sẵn có so không phân biệt hoa thường.
   * - Mỗi email xử lý riêng: tạo tài khoản Supabase hay ghi lời mời của một email lỗi thì email đó trả outcome FAILED
   *   (không ghi, không phát sự kiện), các email khác vẫn gửi; không trả 500 cho cả yêu cầu.
   * - Gói của tổ chức (RB-117): READ_ONLY thì PLAN_READ_ONLY; số lời mời sẽ gửi (TH1, TH2) cộng thành viên và lời mời
   *   còn hạn vượt hạn mức của gói thì ORG_MEMBER_LIMIT, không gửi email nào.
   */
  async invite(
    user: AuthUser,
    orgId: string,
    dto: InviteDto,
  ): Promise<InviteResponse> {
    this.policy.assertAdminOf(user, orgId);
    const org = await this.repo.findById(orgId);
    if (!org) {
      throw new AppError('ORGANIZATION_NOT_FOUND', 'Không tìm thấy tổ chức.');
    }

    const { items, classified } = await this.classifyInvitations(
      orgId,
      dto.emails,
      dto.role,
    );
    await this.plans.assertCanCreate(orgId, 'member', classified.length);
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    for (const item of classified) {
      try {
        await this.sendInvitation(user, orgId, dto.role, item, now, expiresAt);
      } catch (e) {
        // Không ghi email vào log (RB-69); lời mời của email này chưa được ghi, quản trị viên gửi lại được.
        this.logger.error(
          `Không gửi được một lời mời của tổ chức ${orgId}: ${(e as Error).message}`,
        );
        item.item.outcome = 'FAILED';
      }
    }

    return toInviteResponse(items);
  }

  /** Ghi lời mời của một email đã phân loại (TH1 hoặc TH2) rồi phát nhật ký và sự kiện. */
  private async sendInvitation(
    user: AuthUser,
    orgId: string,
    role: OrgRole,
    item: ClassifiedInvitation,
    now: Date,
    expiresAt: Date,
  ): Promise<void> {
    if (item.outcome === 'TH1') {
      const account = item.account!;
      const member = await this.repo.upsertInvitation({
        orgId,
        email: item.normalizedEmail,
        name: account.name,
        role,
        status: 'PENDING',
        accountId: account.id,
        invitedById: user.id,
        invitedAt: now,
        expiresAt,
        activationTokenHash: null,
      });
      this.audit(user.id, 'org.invite', member.id, orgId);
      this.events.emit(
        EVENTS.invitationCreated,
        toInvitationCreatedEvent(member, user.name, null),
      );
    } else if (item.outcome === 'TH2') {
      let accountId: string | undefined = item.account?.id;
      const name = item.normalizedEmail.split('@')[0];
      if (!accountId) {
        // Chưa xác minh: Supabase chỉ mời (gửi email kích hoạt) được tài khoản chưa xác minh (RB-95).
        const res = (await this.supabase.createUser({
          email: item.normalizedEmail,
          name,
          emailConfirmed: false,
        })) as unknown;
        accountId =
          typeof res === 'string' ? res : (res as { id?: string })?.id;
      }
      if (!accountId) {
        throw new AppError('INTERNAL_ERROR', 'Không thể tạo tài khoản.');
      }
      const token = newToken();
      const tokenHash = hashToken(token);
      const member = await this.repo.upsertInvitation({
        orgId,
        email: item.normalizedEmail,
        name,
        role,
        status: 'INACTIVE',
        accountId,
        invitedById: user.id,
        invitedAt: now,
        expiresAt,
        activationTokenHash: tokenHash,
      });
      this.audit(user.id, 'org.invite', member.id, orgId);
      this.events.emit(
        EVENTS.invitationCreated,
        toInvitationCreatedEvent(member, user.name, token),
      );
    }
  }

  /**
   * POST /organizations/{orgId}/members/{memberId}/resend-invitation — gửi lại hoặc mời lại (A-02, RB-32).
   * Mời lại người đã từ chối hay lời mời đã hết hạn là thêm một chỗ: kiểm gói như mời mới (PLAN_READ_ONLY,
   * ORG_MEMBER_LIMIT, RB-117).
   * Với dòng INACTIVE, mỗi người nhận tối đa 5 lần gửi lại trong một giờ (RB-57), đếm bằng
   * activationSentAt và activationSendCount đã lưu trong org_members. Vượt giới hạn trả 429
   * ACTIVATION_RESEND_LIMIT và không tạo token hay phát sự kiện mới. Dòng PENDING/DECLINED
   * không dùng bộ đếm kích hoạt.
   */
  async resendInvitation(
    user: AuthUser,
    orgId: string,
    memberId: string,
  ): Promise<MemberView> {
    this.policy.assertAdminOf(user, orgId);
    const member = await this.repo.findMember(memberId);
    if (!member || member.orgId !== orgId) {
      throw new AppError(
        'MEMBER_NOT_FOUND',
        'Không tìm thấy lời mời trong tổ chức này.',
      );
    }

    let nextStatus: Extract<MemberStatus, 'PENDING' | 'INACTIVE'>;
    if (member.status === 'PENDING') {
      nextStatus = 'PENDING';
    } else if (member.status === 'INACTIVE') {
      nextStatus = 'INACTIVE';
    } else if (member.status === 'DECLINED') {
      nextStatus = 'PENDING';
    } else {
      assertTransition(
        MEMBER_TRANSITIONS,
        member.status,
        'PENDING',
        'INVITATION_ALREADY_ANSWERED',
      );
      nextStatus = 'PENDING';
    }

    assertTransition(
      MEMBER_TRANSITIONS,
      member.status,
      nextStatus,
      'INVITATION_ALREADY_ANSWERED',
    );

    if (member.status !== 'INACTIVE' && member.accountId) {
      const account = await this.repo.findAccountWithUsage(member.accountId);
      if (account) {
        const conflict = this.policy.inviteConflict(account, member.role);
        if (conflict) {
          throw new AppError(
            'ACCOUNT_IN_USE',
            'Tài khoản này có vai trò xung đột với tổ chức.',
          );
        }
      }
    }

    if (
      member.status === 'DECLINED' ||
      isInvitationExpired(member, this.clock.now())
    )
      await this.plans.assertCanCreate(orgId, 'member', 1);

    const now = this.clock.now();
    let activationSent: { at: Date; count: number } | undefined;
    let token: string | null = null;
    let activationTokenHash: string | null = null;
    if (nextStatus === 'INACTIVE') {
      const sentInWindow = activationResendsInWindow(member, now);
      if (sentInWindow >= ACTIVATION_RESEND_LIMIT) {
        throw new AppError(
          'ACTIVATION_RESEND_LIMIT',
          'Sinh viên này đã nhận đủ 5 email kích hoạt trong một giờ.',
        );
      }
      activationSent = { at: now, count: sentInWindow + 1 };
      token = newToken();
      activationTokenHash = hashToken(token);
    }

    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    const renewed = await this.repo.renewInvitation(memberId, {
      status: nextStatus,
      invitedById: user.id,
      invitedAt: now,
      expiresAt,
      activationTokenHash,
      ...(activationSent ? { sent: activationSent } : {}),
    });

    this.audit(user.id, 'org.invite_resend', memberId, orgId);
    this.events.emit(
      EVENTS.invitationCreated,
      toInvitationCreatedEvent(renewed, user.name, token),
    );
    return toMemberView(renewed, now);
  }

  /**
   * GET /invitations/{memberId} — chi tiết lời mời cho người nhận (I-01).
   */
  async getInvitation(
    user: AuthUser,
    memberId: string,
  ): Promise<InvitationView> {
    const member = await this.repo.findMember(memberId);
    if (!member) {
      throw new AppError('INVITATION_NOT_FOUND', 'Không tìm thấy lời mời.');
    }
    this.policy.assertRecipient(user, member);
    return toInvitationView(member, this.clock.now());
  }

  /**
   * POST /invitations/{memberId}/accept — chấp nhận (I-01, RB-33, RB-44).
   */
  async acceptInvitation(
    user: AuthUser,
    memberId: string,
  ): Promise<InvitationView> {
    const member = await this.repo.findMember(memberId);
    if (!member) {
      throw new AppError('INVITATION_NOT_FOUND', 'Không tìm thấy lời mời.');
    }
    this.policy.assertRecipient(user, member);
    if (member.status === 'JOINED') {
      return toInvitationView(member, this.clock.now());
    }
    assertTransition(
      MEMBER_TRANSITIONS,
      member.status,
      'JOINED',
      'INVITATION_ALREADY_ANSWERED',
    );
    const now = this.clock.now();
    if (isInvitationExpired(member, now)) {
      throw new AppError('INVITATION_EXPIRED', 'Lời mời đã hết hạn.');
    }

    const account = await this.repo.findAccountWithUsage(user.id);
    if (account) {
      const conflict = this.policy.inviteConflict(account, member.role);
      if (conflict) {
        throw new AppError(
          'ACCOUNT_IN_USE',
          'Tài khoản của bạn xung đột vai trò với lời mời này.',
        );
      }
    }

    const accepted = await this.repo.accept(member, user.id, now);
    this.audit(user.id, 'org.invite_accept', member.id, member.orgId);
    return toInvitationView(accepted, now);
  }

  /**
   * POST /invitations/{memberId}/decline — từ chối (I-01, RB-33).
   */
  async declineInvitation(
    user: AuthUser,
    memberId: string,
  ): Promise<InvitationView> {
    const member = await this.repo.findMember(memberId);
    if (!member) {
      throw new AppError('INVITATION_NOT_FOUND', 'Không tìm thấy lời mời.');
    }
    this.policy.assertRecipient(user, member);
    if (member.status === 'DECLINED') {
      return toInvitationView(member, this.clock.now());
    }
    assertTransition(
      MEMBER_TRANSITIONS,
      member.status,
      'DECLINED',
      'INVITATION_ALREADY_ANSWERED',
    );
    const now = this.clock.now();
    if (isInvitationExpired(member, now)) {
      throw new AppError('INVITATION_EXPIRED', 'Lời mời đã hết hạn.');
    }

    const declined = await this.repo.decline(memberId, now);
    this.audit(user.id, 'org.invite_decline', memberId, member.orgId);
    return toInvitationView(declined, now);
  }

  /**
   * GET /activations/{token} — kiểm tra liên kết kích hoạt (I-02, RB-32). Route mở, không cần đăng nhập.
   */
  async getActivation(token: string): Promise<ActivationView> {
    const member = await this.repo.findMemberByActivationTokenHash(
      hashToken(token),
    );
    if (!member) {
      throw new AppError(
        'INVITATION_NOT_FOUND',
        'Liên kết kích hoạt không hợp lệ hoặc đã được sử dụng.',
      );
    }
    return toActivationView(member, this.clock.now());
  }

  /**
   * POST /activations/{token} — đặt tên, mật khẩu, kích hoạt tài khoản TH2 (I-02, BR-ORG-04). Route mở.
   */
  async activate(token: string, dto: ActivateDto): Promise<InvitationView> {
    const tokenHash = hashToken(token);
    const member = await this.repo.findMemberByActivationTokenHash(tokenHash);
    if (!member) {
      throw new AppError(
        'INVITATION_NOT_FOUND',
        'Liên kết kích hoạt không hợp lệ hoặc đã được sử dụng.',
      );
    }
    const now = this.clock.now();
    if (isInvitationExpired(member, now)) {
      throw new AppError(
        'ACTIVATION_EXPIRED',
        'Liên kết kích hoạt đã hết hạn.',
      );
    }
    const targetStatus: MemberStatus =
      member.role === 'LEARNER' && member.studentId ? 'JOINED' : 'PENDING';
    assertTransition(
      MEMBER_TRANSITIONS,
      member.status,
      targetStatus,
      'INVITATION_ALREADY_ANSWERED',
    );

    await this.supabase.setPassword(member.accountId!, dto.password);
    const activated = await this.repo.activate(
      member.id,
      member.accountId!,
      dto.name,
      targetStatus,
      now,
    );
    this.audit(
      member.accountId!,
      'account.activate',
      member.accountId!,
      member.orgId,
    );
    return toInvitationView(activated, now);
  }

  /**
   * Kích hoạt bằng phiên đăng nhập Google/Microsoft có email đã xác minh (F65, BR-TEA-24, RB-57, RB-133). Không có
   * endpoint riêng: SupabaseJwtGuard gọi qua token VERIFIED_SESSION_ACTIVATION ở request đầu tiên của phiên OAuth khi
   * tài khoản còn lời mời INACTIVE chưa hết hạn.
   * Quy tắc:
   * - Chỉ dòng INACTIVE còn hạn (RB-32), chưa gỡ, vai trò Giảng viên/Người học; lời mời hết hạn giữ nguyên để gửi lại.
   * - Dòng có MSSV (giảng viên nhập vào lớp, RB-56) → JOINED và activeOrgId nếu còn trống; lời mời tổ chức → PENDING
   *   để người nhận tự chấp nhận hoặc từ chối (BR-ORG-04), cùng cách với activate() qua liên kết.
   * - Không gọi Supabase (không đặt mật khẩu), không đổi tên. Mỗi dòng đổi ghi nhật ký account.activate với actor là
   *   chính tài khoản. Trả số dòng đã đổi; 0 khi không có gì để kích hoạt.
   */
  async activateByVerifiedSession(accountId: string): Promise<number> {
    const changed = await this.repo.activateByVerifiedSession(
      accountId,
      this.clock.now(),
    );
    for (const member of changed)
      this.audit(accountId, 'account.activate', accountId, member.orgId);
    return changed.length;
  }

  /**
   * POST /activations/resend — gửi lại email kích hoạt cho tài khoản TH2 (I-02, F12, RB-57). Route mở.
   * Quy tắc:
   * - Luôn trả { resent: true } dù email không có, đã kích hoạt (có dòng JOINED), không có lời mời INACTIVE hay đã
   *   gửi đủ lượt: không cho người ngoài dò email nào có trong hệ thống.
   * - Gửi tối đa 5 lần mỗi giờ cho một người (RB-57): đếm bằng activation_sent_at, activation_send_count của dòng
   *   org_members (dùng chung giữa các instance, không mất khi khởi động lại); lần gửi gần nhất quá 1 giờ thì đếm lại.
   *   Quá lượt thì không gửi, vẫn trả như trên. Controller còn giới hạn theo IP (@RateLimit('resendEmail'), 429).
   */
  async resendActivationByEmail(
    email: string,
  ): Promise<ResendActivationResponse> {
    const normalizedEmail = email.toLowerCase().trim();
    const accepted: ResendActivationResponse = { resent: true };

    const members =
      await this.repo.findMembersByEmailAcrossOrgs(normalizedEmail);
    // Đã kích hoạt (có dòng JOINED) thì đăng nhập, không gửi liên kết đặt mật khẩu nữa.
    if (members.some((m) => m.status === 'JOINED')) return accepted;
    const target = members.find((m) => m.status === 'INACTIVE');
    if (!target) return accepted;

    const now = this.clock.now();
    const sentInWindow = activationResendsInWindow(target, now);
    if (sentInWindow >= ACTIVATION_RESEND_LIMIT) return accepted;

    const token = newToken();
    const tokenHash = hashToken(token);
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    const renewed = await this.repo.updateActivationToken(
      target.id,
      tokenHash,
      expiresAt,
      { at: now, count: sentInWindow + 1 },
    );

    this.audit(null, 'org.invite_resend', target.id, target.orgId);
    this.events.emit(
      EVENTS.invitationCreated,
      toInvitationCreatedEvent(
        renewed,
        renewed.invitedBy?.name ?? renewed.org.name,
        token,
      ),
    );

    return accepted;
  }

  /**
   * POST /activations/:token/resend — gửi lại email kích hoạt khi link đã hết hạn (I-02, F12).
   */
  async resendActivationByToken(
    token: string,
  ): Promise<ResendActivationResponse> {
    const tokenHash = hashToken(token);
    const member = await this.repo.findMemberByActivationTokenHash(tokenHash);
    if (!member) {
      throw new AppError(
        'INVITATION_NOT_FOUND',
        'Liên kết kích hoạt không hợp lệ hoặc đã được sử dụng.',
      );
    }
    return this.resendActivationByEmail(member.email);
  }

  private async classifyInvitations(
    orgId: string,
    rawEmails: string[],
    role: OrgRole,
  ): Promise<{
    items: InviteResultItem[];
    classified: ClassifiedInvitation[];
  }> {
    const seen = new Set<string>();
    const validEmails: string[] = [];

    for (const email of rawEmails) {
      const norm = email.trim().toLowerCase();
      if (norm && EMAIL_RE.test(norm) && !seen.has(norm)) {
        seen.add(norm);
        validEmails.push(norm);
      }
    }

    const [existingMembers, existingAccounts] = await Promise.all([
      validEmails.length > 0
        ? this.repo.findMembersByEmails(orgId, validEmails)
        : [],
      validEmails.length > 0 ? this.repo.findAccountsByEmails(validEmails) : [],
    ]);

    const memberByEmail = new Map(
      existingMembers.map((m) => [m.email.toLowerCase(), m]),
    );
    const accountByEmail = new Map(
      existingAccounts.map((a) => [a.email.toLowerCase(), a]),
    );
    const now = this.clock.now();

    const items: InviteResultItem[] = [];
    const classified: ClassifiedInvitation[] = [];

    const evaluatedInOrder = new Set<string>();

    for (const email of rawEmails) {
      const norm = email.trim().toLowerCase();
      if (evaluatedInOrder.has(norm)) {
        items.push({ email, outcome: 'SKIP' });
        continue;
      }
      evaluatedInOrder.add(norm);

      if (!EMAIL_RE.test(norm)) {
        items.push({ email, outcome: 'INVALID' });
        continue;
      }

      const existingMember = memberByEmail.get(norm);
      if (existingMember) {
        if (
          existingMember.status === 'JOINED' ||
          (!isInvitationExpired(existingMember, now) &&
            (existingMember.status === 'PENDING' ||
              existingMember.status === 'INACTIVE'))
        ) {
          items.push({ email, outcome: 'SKIP' });
          continue;
        }
      }

      const account = accountByEmail.get(norm);
      if (account) {
        const isUnactivatedTh2 =
          account.memberships.length > 0 &&
          account.memberships.every((m) => m.status === 'INACTIVE');
        if (isUnactivatedTh2) {
          const item: InviteResultItem = { email, outcome: 'TH2' };
          items.push(item);
          classified.push({
            item,
            normalizedEmail: norm,
            outcome: 'TH2',
            account,
          });
          continue;
        }

        const conflict = this.policy.inviteConflict(account, role);
        if (conflict) {
          items.push({ email, outcome: conflict });
          continue;
        }

        const item: InviteResultItem = { email, outcome: 'TH1' };
        items.push(item);
        classified.push({
          item,
          normalizedEmail: norm,
          outcome: 'TH1',
          account,
        });
        continue;
      }

      const item: InviteResultItem = { email, outcome: 'TH2' };
      items.push(item);
      classified.push({ item, normalizedEmail: norm, outcome: 'TH2' });
    }

    return { items, classified };
  }

  /**
   * Nghe EVENTS.invitationCreated (invite, resendInvitation, gửi lại kích hoạt, nhập danh sách lớp phát).
   * Quy tắc (RB-95): API không tự gửi email.
   * - TH1 (không có activationToken): không gửi gì ở đây; notifications tạo thông báo trong ứng dụng.
   * - TH2: nhờ Supabase gửi email kích hoạt (mẫu "Invite user", tài khoản đã xác minh thì "Magic link") dẫn tới
   *   `<web>/activate/<token>` (I-02).
   * - Chưa cấu hình Supabase (máy dev): ghi liên kết vào log để thử, trừ production. Gửi lỗi thì ghi log không kèm
   *   token, không ném lỗi (lời mời đã lưu, gửi lại được).
   */
  @OnEvent(EVENTS.invitationCreated)
  async onInvitationCreated(event: InvitationCreatedEvent): Promise<void> {
    if (!event.activationToken) return;
    const link = `${this.webOrigin().replace(/\/$/, '')}/activate/${event.activationToken}`;
    if (!this.supabase.isConfigured) {
      if (this.config.get('NODE_ENV', { infer: true }) !== 'production')
        this.logger.log(
          `Chưa nối Supabase, liên kết kích hoạt ${event.email}: ${link}`,
        );
      return;
    }
    try {
      await this.supabase.sendActivationEmail({
        email: event.email,
        redirectTo: link,
        orgName: event.orgName,
        invitedByName: event.invitedByName,
      });
    } catch (e) {
      this.logger.error(
        `Không gửi được email kích hoạt tới ${event.email}: ${(e as Error).message}`,
      );
    }
  }

  /** Gốc liên kết trong email: giá trị đầu của WEB_ORIGIN (nhiều giá trị cách nhau bằng dấu phẩy). */
  private webOrigin(): string {
    return this.config.get('WEB_ORIGIN', { infer: true }).split(',')[0].trim();
  }

  /** Phát sau khi ghi thành công; không đưa thông tin cá nhân hoặc nội dung bài vào audit. */
  private audit(
    actorId: string | null,
    action: AuditAction,
    targetId: string,
    orgId: string | null,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events.emit(EVENTS.auditAction, event);
  }
}
