import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type {
  InvitationView,
  InviteResponse,
  ActivationView,
  MemberStatus,
  MemberView,
  OrganizationView,
  Paginated,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { EVENTS, type InvitationCreatedEvent } from '../../common/events';
import type { Transitions } from '../../common/state-machine';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  MAIL_SERVICE,
  type MailService,
} from '../../infrastructure/mail/mail.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type {
  ActivateDto,
  CreateOrganizationDto,
  InviteDto,
  MemberQueryDto,
  UpdateMemberDto,
  UpdateOrganizationDto,
} from './organizations.dto';
import { toInvitationMail } from './organizations.mapper';
import { OrganizationsPolicy } from './organizations.policy';
import {
  ORGANIZATIONS_REPOSITORY,
  type OrganizationsRepository,
} from './organizations.repository';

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
  INACTIVE: ['PENDING', 'INACTIVE'],
  PENDING: ['JOINED', 'DECLINED', 'PENDING'],
  DECLINED: ['PENDING'],
  JOINED: [],
};

/**
 * Use case của tổ chức, thành viên, lời mời và kích hoạt (E9, SCRUM-96). Đặc tả sống: hành động createOrg, invite,
 * resendInvite, changeMemberRole, removeMember, acceptInvite, declineInvite, activateAccount và hàm isAdminAccount,
 * usedAsRegular, inviteConflict ở apps/web/src/mock/store.ts; màn A-01 (OrgCreate.tsx), A-02 (Members.tsx),
 * A-03 (InviteDialog.tsx), I-01 (Invitation.tsx), I-02 (Activate.tsx) ở apps/web/src/screens/admin.
 * Endpoint: docs/backend/rest-api.md, mục Organizations.
 *
 * Mọi hàm endpoint còn TODO. Xem mẫu đã làm ở modules/quizzes (list, get, findOwned) trước khi viết.
 * Gợi ý hàm riêng nên thêm khi viết thân hàm: findAsAdmin(user, orgId) (policy.assertAdminOf rồi repo.findById,
 * không có thì ORGANIZATION_NOT_FOUND), findMemberOf(orgId, memberId) (dòng thuộc tổ chức khác cũng là MEMBER_NOT_FOUND),
 * findInvitationFor(user, memberId) (INVITATION_NOT_FOUND rồi policy.assertRecipient), classify(orgId, emails, role).
 * Mọi mốc giờ lấy từ clock.now() (NFR-09). Token kích hoạt: newToken(), hashToken() ở common/auth/participant-token.decorator.ts.
 */
@Injectable()
export class OrganizationsService {
  // repo, policy, events, supabase để protected (không phải private) chỉ vì mọi thân hàm dùng tới còn TODO:
  // noUnusedLocals báo lỗi thuộc tính private chưa đọc. Đổi lại thành private khi đã dùng.
  constructor(
    @Inject(ORGANIZATIONS_REPOSITORY)
    protected readonly repo: OrganizationsRepository,
    protected readonly policy: OrganizationsPolicy,
    private readonly clock: ClockService,
    private readonly config: ConfigService<Env, true>,
    @Inject(MAIL_SERVICE) private readonly mail: MailService,
    protected readonly events: EventEmitter2,
    protected readonly supabase: SupabaseAdminService,
  ) {}

  /**
   * POST /organizations — đăng ký tổ chức (A-01).
   * Quy tắc:
   * - BR-ORG-01, RB-44: repo.findAccountWithUsage(user.id) (không có thì ACCOUNT_NOT_FOUND) rồi
   *   policy.assertCanCreateOrganization: tài khoản đã soạn quiz, tạo hay tham gia lớp, giao hay được giao bài, có lượt
   *   làm, mở live hoặc có vai trò Giảng viên/Người học ở tổ chức nào thì ACCOUNT_IN_USE. Tài khoản quản trị của tổ
   *   chức khác vẫn đăng ký thêm được.
   * - Tên đã trim ở DTO; domain chữ thường, chuỗi rỗng thì null. plan "enterprise", maxMembers 200 theo mặc định schema (gửi lời mời mà số thành viên JOINED, PENDING, INACTIVE
   *   vượt maxMembers thì ORG_MEMBER_LIMIT);
   *   chưa có thanh toán (dữ liệu mẫu ở A-01).
   * - repo.createWithAdmin trong một giao dịch: tạo tổ chức, dòng ADMIN JOINED cho người gọi (invitedById null,
   *   invitedAt = expiresAt = respondedAt = clock.now()), đặt activeOrgId của người gọi sang tổ chức mới.
   * - Trả toOrganizationView (memberCount 1). Frontend gọi lại GET /me để nhận modes ['admin'] (RB-43).
   */
  async create(
    user: AuthUser,
    dto: CreateOrganizationDto,
  ): Promise<OrganizationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): đăng ký tổ chức "${dto.name}" (tên miền ${dto.domain || 'không có'}) cho ${user.id}`,
    );
  }

  /**
   * GET /organizations/{orgId} — thông tin tổ chức (A-02).
   * Quy tắc: chỉ quản trị viên đã tham gia tổ chức này (policy.assertAdminOf, sai thì ADMIN_ACCOUNT_ONLY, RB-43);
   * không có thì ORGANIZATION_NOT_FOUND; memberCount chỉ đếm JOINED. Trả toOrganizationView.
   */
  async get(user: AuthUser, orgId: string): Promise<OrganizationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): đọc tổ chức ${orgId} cho quản trị viên ${user.id}`,
    );
  }

  /**
   * PATCH /organizations/{orgId} — sửa tên, tên miền (A-02).
   * Quy tắc: như get() (ADMIN_ACCOUNT_ONLY, ORGANIZATION_NOT_FOUND); chỉ ghi trường có trong dto; domain null hoặc
   * chuỗi rỗng thì xoá tên miền, có giá trị thì chữ thường. Trả toOrganizationView.
   */
  async update(
    user: AuthUser,
    orgId: string,
    dto: UpdateOrganizationDto,
  ): Promise<OrganizationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): sửa tổ chức ${orgId} (${Object.keys(dto).join(', ') || 'không có trường nào'}) cho ${user.id}`,
    );
  }

  /**
   * GET /organizations/{orgId}/members — thành viên và lời mời (A-02, BR-ORG-03).
   * Quy tắc:
   * - Chỉ quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY).
   * - Gồm mọi trạng thái: đã tham gia (JOINED), chờ chấp nhận (PENDING), chưa kích hoạt (INACTIVE), đã từ chối (DECLINED).
   * - Lọc role, status, q (tên hoặc email); sort cho phép invitedAt, name, email, mặc định invitedAt giảm dần (toOrderBy);
   *   phân trang bằng toSkipTake và paginate như QuizzesService.list.
   * - expired tính trong toMemberView với clock.now() (RB-32), để A-02 hiện "Hết hạn" và nút gửi lại.
   */
  async listMembers(
    user: AuthUser,
    orgId: string,
    query: MemberQueryDto,
  ): Promise<Paginated<MemberView>> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): liệt kê thành viên tổ chức ${orgId} (role ${query.role ?? 'mọi'}, status ${query.status ?? 'mọi'}) cho ${user.id}`,
    );
  }

  /**
   * PATCH /organizations/{orgId}/members/{memberId} — đổi vai trò (A-02, RB-44).
   * Quy tắc:
   * - Chỉ quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY); dòng không có hoặc thuộc tổ chức khác thì MEMBER_NOT_FOUND.
   * - Chỉ giữa TEACHER và LEARNER (policy.assertCanChangeRole): dòng đang ADMIN thì ROLE_CHANGE_NOT_ALLOWED; muốn đổi thì
   *   loại khỏi tổ chức rồi mời tài khoản phù hợp. DTO đã chặn role ADMIN (400 VALIDATION_FAILED).
   * - Áp dụng cho cả lời mời chưa trả lời; cùng vai trò thì trả nguyên, không ghi.
   * - Không đụng lớp, bài giao, kết quả đã có. Trả toMemberView(member, clock.now()).
   */
  async changeMemberRole(
    user: AuthUser,
    orgId: string,
    memberId: string,
    dto: UpdateMemberDto,
  ): Promise<MemberView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): đổi vai trò dòng ${memberId} ở tổ chức ${orgId} thành ${dto.role} cho ${user.id}`,
    );
  }

  /**
   * DELETE /organizations/{orgId}/members/{memberId} — loại khỏi tổ chức (A-02, RB-34, RB-44).
   * Quy tắc:
   * - Chỉ quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY); dòng phải thuộc orgId (MEMBER_NOT_FOUND).
   * - Tổ chức luôn còn ít nhất một quản trị viên đã tham gia: policy.assertCanRemove(member, repo.countJoinedAdmins(orgId))
   *   ném LAST_ADMIN (RB-44). Quản trị viên tự loại mình được khi còn người khác.
   * - repo.removeMember xoá dòng (với lời mời là huỷ lời mời) và bỏ activeOrgId nếu đang trỏ tới tổ chức này.
   * - RB-34: không xoá quiz, lớp, bài giao, kết quả của người đó; không xoá tài khoản hay người dùng Auth (kể cả TH2
   *   chưa kích hoạt).
   */
  async removeMember(
    user: AuthUser,
    orgId: string,
    memberId: string,
  ): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): loại dòng ${memberId} khỏi tổ chức ${orgId} cho ${user.id}`,
    );
  }

  /**
   * POST /organizations/{orgId}/invitations/preview — xem trước từng email (A-03, BR-ORG-02).
   * Quy tắc:
   * - Chỉ quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY). Không ghi gì, không gọi Supabase, không phát sự kiện.
   * - Phân loại mỗi email theo thứ tự nhập (giống invite trong apps/web/src/mock/store.ts):
   *   1. Trim, chữ thường; email trùng trong cùng yêu cầu thì lần sau là SKIP.
   *   2. INVALID: sai định dạng (/^[^\s@]+@[^\s@]+\.[^\s@]+$/).
   *   3. SKIP: tổ chức đã có dòng của email ở JOINED, hoặc PENDING/INACTIVE còn hạn (repo.findMembersByEmails).
   *      Dòng DECLINED hoặc lời mời đã hết hạn thì mời lại được (RB-32).
   *   4. Email đã có tài khoản (repo.findAccountsByEmails): policy.inviteConflict trả BUSY (mời Quản trị cho tài khoản
   *      đã dạy, học hoặc soạn quiz) hoặc ADMIN (mời Giảng viên/Người học cho tài khoản quản trị) theo RB-44; không xung
   *      đột thì TH1.
   *   5. Chưa có tài khoản thì TH2. Tài khoản do một lời mời TH2 khác tạo mà chưa kích hoạt (mọi dòng org_members của
   *      nó đều INACTIVE) cũng tính TH2.
   * - Trả toInviteResponse(items): sent là số email sẽ gửi (TH1 + TH2), skipped là phần còn lại.
   */
  async previewInvitations(
    user: AuthUser,
    orgId: string,
    dto: InviteDto,
  ): Promise<InviteResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): xem trước ${dto.emails.length} email vai trò ${dto.role} ở tổ chức ${orgId} cho ${user.id}`,
    );
  }

  /**
   * POST /organizations/{orgId}/invitations — gửi lời mời (A-03, RB-32, RB-44).
   * Quy tắc:
   * - Chỉ quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY); phân loại như previewInvitations (TH1, TH2, SKIP, BUSY, ADMIN,
   *   INVALID). SKIP, BUSY, ADMIN, INVALID không ghi gì.
   * - Mỗi email TH1 hoặc TH2: repo.upsertInvitation theo (orgId, email), tạo dòng mới hoặc ghi đè dòng DECLINED/hết hạn
   *   (DR-12); role theo dto, invitedById = user.id, invitedAt = clock.now(), expiresAt = invitedAt + INVITATION_TTL_MS.
   * - TH1: status PENDING, accountId của tài khoản sẵn có, không token; không tạo tài khoản mới (RB-32).
   * - TH2: supabase.createUser({ email, name: phần trước @, emailConfirmed: true }) không mật khẩu (trigger tạo dòng
   *   accounts cùng id); tài khoản TH2 chưa kích hoạt có sẵn thì dùng lại id, không gọi createUser lần nữa.
   *   token = newToken(); chỉ lưu hashToken(token) vào activationTokenHash; status INACTIVE (tài khoản chưa kích hoạt, RB-32).
   * - Ghi xong mỗi email: events.emit(EVENTS.invitationCreated, toInvitationCreatedEvent(member, user.name, token hoặc null)).
   *   onInvitationCreated gửi email qua MAIL_SERVICE; notifications tạo thông báo trong ứng dụng cho TH1 (BR-ORG-04).
   * - Trả toInviteResponse(items) theo thứ tự nhập.
   */
  async invite(
    user: AuthUser,
    orgId: string,
    dto: InviteDto,
  ): Promise<InviteResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): mời ${dto.emails.length} email vai trò ${dto.role} vào tổ chức ${orgId} (người mời ${user.id}, hạn tới ${new Date(this.clock.now().getTime() + INVITATION_TTL_MS).toISOString()})`,
    );
  }

  /**
   * POST /organizations/{orgId}/members/{memberId}/resend-invitation — gửi lại hoặc mời lại (A-02, RB-32).
   * Quy tắc:
   * - Chỉ quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY); dòng phải thuộc orgId (MEMBER_NOT_FOUND).
   * - Trạng thái mới qua assertTransition(MEMBER_TRANSITIONS, status, next, 'INVITATION_ALREADY_ANSWERED'):
   *   PENDING → PENDING (gửi lại, kể cả đã hết hạn); INACTIVE → INACTIVE (token mới, liên kết cũ hết hiệu lực);
   *   DECLINED → PENDING (mời lại). JOINED thì INVITATION_ALREADY_ANSWERED.
   * - Tài khoản đã kích hoạt (PENDING, DECLINED): repo.findAccountWithUsage rồi policy.inviteConflict với vai trò của
   *   dòng; có xung đột thì ACCOUNT_IN_USE (RB-44).
   * - repo.renewInvitation: invitedById = user.id, invitedAt = clock.now(), expiresAt = invitedAt + INVITATION_TTL_MS,
   *   respondedAt null, activationTokenHash mới (chỉ khi INACTIVE).
   * - Phát EVENTS.invitationCreated như invite() để gửi lại email và thông báo. Trả toMemberView(member, clock.now()).
   */
  async resendInvitation(
    user: AuthUser,
    orgId: string,
    memberId: string,
  ): Promise<MemberView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): gửi lại lời mời ${memberId} của tổ chức ${orgId} cho ${user.id} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * GET /invitations/{memberId} — chi tiết lời mời cho người nhận (I-01).
   * Quy tắc: repo.findMember, không có thì INVITATION_NOT_FOUND; chỉ người nhận (policy.assertRecipient, sai thì
   * NOT_OWNER). Trả mọi trạng thái để I-01 hiện chờ, đã chấp nhận, đã từ chối, hết hạn (toInvitationView với
   * clock.now(), RB-32). I-01 nhắc người nhận không bắt buộc tham gia (BR-ORG-04).
   */
  async getInvitation(
    user: AuthUser,
    memberId: string,
  ): Promise<InvitationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): đọc lời mời ${memberId} cho người nhận ${user.id}`,
    );
  }

  /**
   * POST /invitations/{memberId}/accept — chấp nhận (I-01, RB-33, RB-44).
   * Quy tắc:
   * - Như getInvitation: INVITATION_NOT_FOUND, NOT_OWNER.
   * - Đã JOINED thì trả lại lời mời (gọi lặp không lỗi). Còn lại qua
   *   assertTransition(MEMBER_TRANSITIONS, status, 'JOINED', 'INVITATION_ALREADY_ANSWERED'): DECLINED (hay INACTIVE)
   *   thì INVITATION_ALREADY_ANSWERED.
   * - expiresAt <= clock.now() thì INVITATION_EXPIRED; quản trị viên phải gửi lại (RB-32).
   * - RB-44 kiểm tra lại lúc chấp nhận vì tài khoản có thể đã đổi từ lúc mời: repo.findAccountWithUsage(user.id) rồi
   *   policy.inviteConflict(account, member.role); có xung đột thì ACCOUNT_IN_USE.
   * - repo.accept trong một giao dịch: JOINED, respondedAt = clock.now(), activeOrgId = orgId nếu đang null, đánh dấu đã
   *   đọc thông báo của lời mời. Trả toInvitationView; frontend gọi lại GET /me để thấy vai trò mới.
   */
  async acceptInvitation(
    user: AuthUser,
    memberId: string,
  ): Promise<InvitationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): chấp nhận lời mời ${memberId} của ${user.id} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * POST /invitations/{memberId}/decline — từ chối (I-01, RB-33).
   * Quy tắc:
   * - Như getInvitation: INVITATION_NOT_FOUND, NOT_OWNER.
   * - Đã DECLINED thì trả lại lời mời (gọi lặp không lỗi). Còn lại qua
   *   assertTransition(MEMBER_TRANSITIONS, status, 'DECLINED', 'INVITATION_ALREADY_ANSWERED'): JOINED (hay INACTIVE) thì
   *   INVITATION_ALREADY_ANSWERED; đã tham gia muốn rời thì nhờ quản trị viên loại khỏi tổ chức.
   * - expiresAt <= clock.now() thì INVITATION_EXPIRED.
   * - repo.decline: DECLINED, respondedAt = clock.now(), đánh dấu đã đọc thông báo. Không đổi gì ở tài khoản (RB-33).
   */
  async declineInvitation(
    user: AuthUser,
    memberId: string,
  ): Promise<InvitationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): từ chối lời mời ${memberId} của ${user.id} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * GET /activations/{token} — kiểm tra liên kết kích hoạt (I-02, RB-32). Route mở, không cần đăng nhập.
   * Quy tắc: repo.findMemberByActivationTokenHash(hashToken(token)); không có (sai, đã dùng, đã bị thay khi gửi lại) thì
   * INVITATION_NOT_FOUND. Hết hạn vẫn trả 200 với expired true để I-02 hiện trạng thái hết hạn (toActivationView với
   * clock.now()). Không trả token hay accountId.
   */
  async getActivation(token: string): Promise<ActivationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): kiểm tra liên kết kích hoạt ${token.slice(0, 6)}…`,
    );
  }

  /**
   * POST /activations/{token} — đặt tên, mật khẩu, kích hoạt tài khoản TH2 (I-02, BR-ORG-04). Route mở.
   * Quy tắc:
   * - Tìm như getActivation (INVITATION_NOT_FOUND); expiresAt <= clock.now() thì ACTIVATION_EXPIRED: tài khoản chưa
   *   kích hoạt không đăng nhập được cho đến khi được mời lại (RB-33).
   * - assertTransition(MEMBER_TRANSITIONS, status, 'PENDING', 'INVITATION_ALREADY_ANSWERED').
   * - supabase.setPassword(member.accountId, dto.password) (đồng thời xác nhận email); mật khẩu không lưu ở database
   *   của Aquora, không ghi log.
   * - repo.activate: tên dto.name (đã trim ở DTO) cho dòng org_members và accounts, status PENDING, xoá
   *   activationTokenHash (liên kết chỉ dùng một lần).
   * - Chưa tự tham gia tổ chức: người nhận đăng nhập bằng email và mật khẩu vừa đặt rồi chấp nhận hoặc từ chối ở I-01
   *   (BR-ORG-04). Trả toInvitationView để frontend mở I-01 theo memberId.
   */
  async activate(token: string, dto: ActivateDto): Promise<InvitationView> {
    throw new NotImplementedException(
      `TODO(SCRUM-96): kích hoạt tài khoản bằng liên kết ${token.slice(0, 6)}… cho "${dto.name}" lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * Nghe EVENTS.invitationCreated (invite, resendInvitation phát): gửi email mời (TH1, liên kết tới I-01) hoặc email
   * kích hoạt (TH2, liên kết tới I-02) qua MAIL_SERVICE. Nội dung soạn ở toInvitationMail (mapper).
   * Mẫu đã làm (một dòng); notifications nghe cùng sự kiện để tạo thông báo trong ứng dụng.
   */
  @OnEvent(EVENTS.invitationCreated)
  async onInvitationCreated(event: InvitationCreatedEvent): Promise<void> {
    await this.mail.send(toInvitationMail(event, this.webOrigin()));
  }

  /** Gốc liên kết trong email: giá trị đầu của WEB_ORIGIN (nhiều giá trị cách nhau bằng dấu phẩy). */
  private webOrigin(): string {
    return this.config.get('WEB_ORIGIN', { infer: true }).split(',')[0].trim();
  }
}
