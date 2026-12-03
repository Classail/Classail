import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type {
  AuditAction,
  ActivationView,
  InvitationView,
  InviteOutcome,
  InviteResponse,
  InviteResultItem,
  MemberStatus,
  MemberView,
  OrganizationView,
  OrgRole,
  Paginated,
  ResendActivationResponse,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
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

/**
 * Chuyển trạng thái của một dòng org_members (DR-12). Kiểm tra bằng
 * assertTransition(MEMBER_TRANSITIONS, from, to, code) ở common/state-machine.ts.
 * - INACTIVE → PENDING: kích hoạt tài khoản TH2 (POST /activations/{token}). INACTIVE → INACTIVE: gửi lại liên kết kích hoạt.
 * - PENDING → JOINED | DECLINED: người nhận chấp nhận hoặc từ chối (RB-33). PENDING → PENDING: gửi lại, gia hạn.
 * - DECLINED → PENDING: mời lại (RB-32). Tài khoản đã từ chối thì đã kích hoạt, nên không quay về INACTIVE.
 * - JOINED: không chuyển tiếp; rời tổ chức là xoá dòng (removeMember, RB-34).
 * "Hết hạn" không phải trạng thái: lời mời PENDING/INACTIVE có expiresAt đã qua (isInvitationExpired ở mapper).
 */
export const MEMBER_TRANSITIONS: Transitions<MemberStatus> = {
  INACTIVE: ['PENDING', 'INACTIVE', 'JOINED'],
  PENDING: ['JOINED', 'DECLINED', 'PENDING'],
  DECLINED: ['PENDING'],
  JOINED: [],
};

@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    @Inject(ORGANIZATIONS_REPOSITORY)
    protected readonly repo: OrganizationsRepository,
    protected readonly policy: OrganizationsPolicy,
    private readonly clock: ClockService,
    private readonly config: ConfigService<Env, true>,
    protected readonly events: EventEmitter2,
    protected readonly supabase: SupabaseAdminService,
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
    const adminCount = await this.repo.countJoinedAdmins(orgId);
    this.policy.assertCanRemove(member, adminCount);
    await this.repo.removeMember(member);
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
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    for (const item of classified) {
      if (item.outcome === 'TH1') {
        const account = item.account!;
        const member = await this.repo.upsertInvitation({
          orgId,
          email: item.normalizedEmail,
          name: account.name,
          role: dto.role,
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
          role: dto.role,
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

    return toInviteResponse(items);
  }

  /**
   * POST /organizations/{orgId}/members/{memberId}/resend-invitation — gửi lại hoặc mời lại (A-02, RB-32).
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

    let token: string | null = null;
    let activationTokenHash: string | null = null;
    if (nextStatus === 'INACTIVE') {
      token = newToken();
      activationTokenHash = hashToken(token);
    }

    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    const renewed = await this.repo.renewInvitation(memberId, {
      status: nextStatus,
      invitedById: user.id,
      invitedAt: now,
      expiresAt,
      activationTokenHash,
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
      member.role === 'LEARNER' ? 'JOINED' : 'PENDING';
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
    );
    this.audit(
      member.accountId!,
      'account.activate',
      member.accountId!,
      member.orgId,
    );
    return toInvitationView(activated, now);
  }

  private readonly resendHistory = new Map<string, number[]>();

  private checkResendRateLimit(email: string): void {
    const key = email.toLowerCase().trim();
    const now = this.clock.now().getTime();
    const oneHourAgo = now - 60 * 60 * 1000;
    const timestamps = (this.resendHistory.get(key) ?? []).filter(
      (t) => t > oneHourAgo,
    );
    if (timestamps.length >= 3) {
      throw new AppError(
        'RATE_LIMITED',
        'Bạn đã yêu cầu gửi lại quá số lần cho phép trong một giờ. Vui lòng thử lại sau.',
      );
    }
    timestamps.push(now);
    this.resendHistory.set(key, timestamps);
  }

  /**
   * POST /activations/resend — gửi lại email kích hoạt cho sinh viên/người dùng TH2 (I-02, F12).
   * Giới hạn tối đa 3 lần/giờ mỗi email (RATE_LIMITED).
   */
  async resendActivationByEmail(
    email: string,
  ): Promise<ResendActivationResponse> {
    const normalizedEmail = email.toLowerCase().trim();
    this.checkResendRateLimit(normalizedEmail);

    const members =
      await this.repo.findMembersByEmailAcrossOrgs(normalizedEmail);
    if (!members.length) {
      throw new AppError(
        'INVITATION_NOT_FOUND',
        'Không tìm thấy thông tin kích hoạt cho email này.',
      );
    }

    if (members.some((m) => m.status === 'JOINED')) {
      throw new AppError(
        'INVITATION_ALREADY_ANSWERED',
        'Tài khoản này đã được kích hoạt. Vui lòng đăng nhập.',
      );
    }

    const inactiveMembers = members.filter((m) => m.status === 'INACTIVE');
    if (!inactiveMembers.length) {
      throw new AppError(
        'INVITATION_NOT_FOUND',
        'Không tìm thấy lời mời chờ kích hoạt cho email này.',
      );
    }

    const target = inactiveMembers[0];
    const token = newToken();
    const tokenHash = hashToken(token);
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    const renewed = await this.repo.updateActivationToken(
      target.id,
      tokenHash,
      expiresAt,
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

    return { resent: true };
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
    classified: {
      rawEmail: string;
      normalizedEmail: string;
      outcome: InviteOutcome;
      account?: AccountWithUsage;
    }[];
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
    const classified: {
      rawEmail: string;
      normalizedEmail: string;
      outcome: InviteOutcome;
      account?: AccountWithUsage;
    }[] = [];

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
          items.push({ email, outcome: 'TH2' });
          classified.push({
            rawEmail: email,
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

        items.push({ email, outcome: 'TH1' });
        classified.push({
          rawEmail: email,
          normalizedEmail: norm,
          outcome: 'TH1',
          account,
        });
        continue;
      }

      items.push({ email, outcome: 'TH2' });
      classified.push({
        rawEmail: email,
        normalizedEmail: norm,
        outcome: 'TH2',
      });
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
