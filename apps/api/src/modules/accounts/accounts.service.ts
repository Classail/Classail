import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENTS } from '../../common/events';
import type {
  AccountDeletionBlocker,
  AccountDeletionCheck,
  AccountExport,
  AvatarImageSource,
  InvitationView,
  MeResponse,
} from '@classail/contracts';
import {
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  LEGAL_TERMS_VERSION,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { reportError } from '../../common/errors/error-tracking';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { PlansService } from '../platform-system/plans.service';
import type {
  AcceptTermsDto,
  DeleteAccountDto,
  SetActiveOrganizationDto,
  UpdateAvatarDto,
  UpdateMeDto,
  UpdatePreferencesDto,
  UploadedAvatarFile,
} from './accounts.dto';
import {
  toAccountExport,
  toInvitationView,
  toMeResponse,
} from './accounts.mapper';
import { AccountsPolicy } from './accounts.policy';
import {
  ACCOUNTS_REPOSITORY,
  type AccountProfile,
  type AccountsRepository,
  type AnonymizeResult,
  type AvatarChange,
} from './accounts.repository';
import { AVATAR_INVALID_MESSAGE, AvatarImageStore } from './avatar.image-store';
import { GoogleAvatarSource } from './google-avatar.source';

/** Chép ảnh Google lỗi thì chờ một giờ mới thử lại, để mỗi lần mở trang không gọi Google. */
const GOOGLE_AVATAR_RETRY_MS = 60 * 60 * 1000;

/** GET /me chờ chép ảnh Google tối đa bấy lâu; quá thì trả hồ sơ chưa có ảnh, việc chép chạy tiếp. */
const GOOGLE_AVATAR_WAIT_MS = 3_000;

/**
 * Use case của hồ sơ, tổ chức đang làm việc và lời mời gửi tới tôi (E2, SCRUM-90). Đặc tả sống: hành động
 * updateName, setActiveOrg ở apps/web/src/mock/store.ts; màn C-07 (AccountPage.tsx), N-01 (NotificationsPage.tsx).
 *
 * Mẫu cách viết: QuizzesService.list() và get() ở modules/quizzes.
 */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);
  constructor(
    @Inject(ACCOUNTS_REPOSITORY) private readonly repo: AccountsRepository,
    private readonly policy: AccountsPolicy,
    private readonly clock: ClockService,
    private readonly supabase: SupabaseAdminService,
    protected readonly events: EventEmitter2,
    private readonly plans: PlansService,
    private readonly avatars: AvatarImageStore,
    private readonly google: GoogleAvatarSource,
  ) {}

  /**
   * GET /me — hồ sơ, tổ chức và vai trò, giao diện được dùng (C-07).
   * Quy tắc:
   * - repo.findProfile(user.id); không có thì ACCOUNT_NOT_FOUND.
   * - memberships chỉ gồm tổ chức JOINED, kèm tên tổ chức, không gồm không gian cá nhân (RB-122); không có vai trò toàn hệ thống (RB-31).
   * - modes = policy.modes(user): tài khoản thường có 'teacher' và 'learner' (RB-46), tài khoản quản trị chỉ có
   *   ['admin'] (RB-43). canTeachClasses = policy.canTeachClasses(user): true với mọi tài khoản thường (RB-46).
   * - emailVerified lấy từ supabase.loginProfile(user.id); khi supabase.isConfigured là false (chạy dev bằng
   *   X-Dev-Account-Id) trả false, không ném AUTH_NOT_CONFIGURED.
   * - plan: gói cá nhân, tính năng và mức đã dùng (PlansService.myPlan, RB-125, RB-134); tài khoản quản trị tổ chức null.
   * - Lần đầu thấy danh tính Google thì chép ảnh Google về kho (withGoogleAvatar, RB-151).
   * - Ghép bằng toMeResponse ở accounts.mapper.ts.
   */
  async getMe(user: AuthUser): Promise<MeResponse> {
    const profile = await this.repo.findProfile(user.id);
    if (!profile) {
      throw new AppError('ACCOUNT_NOT_FOUND', 'Không tìm thấy tài khoản.');
    }
    return this.buildMeResponse(profile, user);
  }

  /**
   * PATCH /me — đổi tên hiển thị (C-07, BR-TEA-01).
   * Quy tắc:
   * - Tên đã trim ở DTO, dài 1 đến 60 ký tự; sai thì 400 VALIDATION_FAILED do ValidationPipe trả.
   * - Mọi loại tài khoản, kể cả tài khoản quản trị, đổi được tên của mình (RB-43: trang tài khoản của mình).
   * - repo.updateName(user.id, dto.name) rồi trả MeResponse như getMe().
   */
  async updateMe(user: AuthUser, dto: UpdateMeDto): Promise<MeResponse> {
    const profile = await this.repo.updateName(user.id, dto.name);
    return this.buildMeResponse(profile, user);
  }

  /**
   * PATCH /me/preferences — lựa chọn cá nhân của tài khoản: giao diện (RB-97), ngôn ngữ (RB-96), DR-27.
   * Quy tắc:
   * - Chỉ đổi trường có gửi; body rỗng thì không ghi, trả MeResponse như getMe().
   * - Mọi loại tài khoản đổi được lựa chọn của mình; giá trị sai thì 400 VALIDATION_FAILED do DTO trả.
   */
  async updatePreferences(
    user: AuthUser,
    dto: UpdatePreferencesDto,
  ): Promise<MeResponse> {
    if (dto.theme === undefined && dto.locale === undefined) {
      return this.getMe(user);
    }
    const profile = await this.repo.updatePreferences(user.id, {
      theme: dto.theme,
      locale: dto.locale,
    });
    return this.buildMeResponse(profile, user);
  }

  /**
   * PUT /me/active-organization — chọn tổ chức đang làm việc (C-07, RB-31).
   * Quy tắc:
   * - policy.assertJoined(user, dto.organizationId): chỉ tổ chức đã tham gia (JOINED); sai thì ORGANIZATION_NOT_FOUND.
   * - Idempotent: chọn lại tổ chức đang chọn vẫn trả 200.
   * - repo.setActiveOrg(user.id, dto.organizationId) rồi trả MeResponse như getMe().
   */
  async setActiveOrganization(
    user: AuthUser,
    dto: SetActiveOrganizationDto,
  ): Promise<MeResponse> {
    if (dto.organizationId !== null) {
      this.policy.assertJoined(user, dto.organizationId);
    }
    const profile = await this.repo.setActiveOrg(user.id, dto.organizationId);
    return this.buildMeResponse(profile, user);
  }

  private async buildMeResponse(
    profile: AccountProfile,
    user: AuthUser,
  ): Promise<MeResponse> {
    let emailVerified = false;
    if (this.supabase.isConfigured) {
      try {
        const login = await this.supabase.loginProfile(user.id);
        emailVerified = login.emailConfirmed;
        if (login.googleAvatarUrl)
          profile = await this.withGoogleAvatar(profile, login.googleAvatarUrl);
      } catch {
        emailVerified = false;
      }
    }
    const [[avatar], provider] = await Promise.all([
      this.avatars.views([profile]),
      this.avatars.signedUrls(
        profile.providerAvatarPath ? [profile.providerAvatarPath] : [],
      ),
    ]);
    return toMeResponse(profile, {
      avatar,
      providerAvatar: provider.get(profile.providerAvatarPath ?? '') ?? null,
      emailVerified,
      modes: this.policy.modes(user),
      canTeachClasses: this.policy.canTeachClasses(user),
      plan: user.kind === 'REGULAR' ? await this.plans.myPlan(user.id) : null,
    });
  }

  // ---------- Ảnh đại diện (SCRUM-442; BR-50, RB-150, RB-151) ----------

  /**
   * PUT /me/avatar — chọn ảnh có sẵn, hoặc về ảnh Google/Microsoft (RB-150).
   * Quy tắc:
   * - PRESET: mã trong AVATAR_PRESETS (DTO kiểm). PROVIDER khi chưa có ảnh nhà cung cấp vẫn được: hiện chữ cái đầu.
   * - Ảnh tự tải lên trước đó bị xoá khỏi kho; bản chép ảnh nhà cung cấp giữ lại.
   */
  async updateAvatar(
    user: AuthUser,
    dto: UpdateAvatarDto,
  ): Promise<MeResponse> {
    const profile = await this.saveAvatar(user.id, {
      avatarChoice: dto.choice,
      avatarPreset: dto.choice === 'PRESET' ? (dto.preset ?? null) : null,
      avatarImagePath: null,
    });
    return this.buildMeResponse(profile, user);
  }

  /**
   * DELETE /me/avatar — gỡ ảnh: luôn hiện chữ cái đầu của tên, kể cả khi có ảnh Google/Microsoft (RB-150).
   * Bản chép ảnh nhà cung cấp giữ lại để chọn lại được. Gọi lặp an toàn.
   */
  async removeAvatar(user: AuthUser): Promise<MeResponse> {
    const profile = await this.saveAvatar(user.id, {
      avatarChoice: 'NONE',
      avatarPreset: null,
      avatarImagePath: null,
    });
    return this.buildMeResponse(profile, user);
  }

  /**
   * PUT /me/avatar/image — nhận tệp ảnh (RB-151).
   * Quy tắc:
   * - JPEG, PNG, WebP tối đa 2 MB; thiếu tệp, sai loại, đổi đuôi hay tệp hỏng thì ACCOUNT_AVATAR_INVALID (422). Giới
   *   hạn RATE_LIMITS.uploadAvatar gắn ở controller.
   * - source UPLOAD: thành ảnh đang dùng. MICROSOFT: chỉ thay ảnh nhà cung cấp, không đổi lựa chọn của người dùng,
   *   nên đăng nhập lại không ghi đè ảnh đã chọn.
   * - Ảnh bị thay thì xoá khỏi kho sau khi ghi database; ghi database lỗi thì xoá ảnh mới.
   */
  async putAvatarImage(
    user: AuthUser,
    file: UploadedAvatarFile | undefined,
    source: AvatarImageSource = 'UPLOAD',
  ): Promise<MeResponse> {
    if (
      !file ||
      !(AVATAR_MIME_TYPES as readonly string[]).includes(file.mimetype) ||
      file.size > AVATAR_MAX_BYTES
    )
      throw new AppError('ACCOUNT_AVATAR_INVALID', AVATAR_INVALID_MESSAGE);
    const path = await this.avatars.put(user.id, file.buffer);
    const profile = await this.saveAvatar(
      user.id,
      source === 'MICROSOFT'
        ? { providerAvatarPath: path }
        : { avatarChoice: 'UPLOAD', avatarPreset: null, avatarImagePath: path },
      path,
    );
    return this.buildMeResponse(profile, user);
  }

  /** Ghi database rồi xoá ảnh bị thay; ghi không được thì xoá `newPath` để không để lại tệp mồ côi. */
  private async saveAvatar(
    accountId: string,
    change: AvatarChange,
    newPath?: string,
  ): Promise<AccountProfile> {
    try {
      const saved = await this.repo.saveAvatar(accountId, change);
      if (!saved)
        throw new AppError('ACCOUNT_NOT_FOUND', 'Không tìm thấy tài khoản.');
      await this.avatars.remove(saved.replacedPaths);
      return saved.profile;
    } catch (error) {
      if (newPath) await this.avatars.remove([newPath]);
      throw error;
    }
  }

  /**
   * Chép ảnh Google về kho ở lần đăng nhập Google đầu tiên (RB-151); đã có ảnh nhà cung cấp thì thôi. Chỉ chép sau khi
   * đồng ý điều khoản (RB-62). Không ném lỗi: thiếu ảnh không được làm hỏng GET /me.
   */
  private async withGoogleAvatar(
    profile: AccountProfile,
    url: string,
  ): Promise<AccountProfile> {
    const now = this.clock.now();
    const retryBefore = new Date(now.getTime() - GOOGLE_AVATAR_RETRY_MS);
    if (
      profile.providerAvatarPath ||
      profile.termsVersion !== LEGAL_TERMS_VERSION ||
      (profile.providerAvatarCheckedAt &&
        profile.providerAvatarCheckedAt >= retryBefore)
    )
      return profile;
    const copy = async (): Promise<AccountProfile> => {
      try {
        if (
          !(await this.repo.claimProviderAvatar(profile.id, now, retryBefore))
        )
          return profile;
        const image = await this.google.download(url);
        if (!image) return profile;
        const path = await this.avatars.put(profile.id, image);
        return await this.saveAvatar(
          profile.id,
          { providerAvatarPath: path },
          path,
        );
      } catch (error) {
        this.logger.warn(
          `Chưa chép được ảnh Google của tài khoản ${profile.id}: ${(error as Error).message}`,
        );
        return profile;
      }
    };
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<AccountProfile>((resolve) => {
      timer = setTimeout(() => resolve(profile), GOOGLE_AVATAR_WAIT_MS);
    });
    try {
      return await Promise.race([copy(), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * GET /me/invitations — lời mời đang chờ gửi tới tôi (N-01, BR-ORG-04).
   * Quy tắc:
   * - Chỉ lời mời PENDING (TH1) hoặc INACTIVE (TH2) gửi tới user.id hoặc user.email; JOINED, DECLINED không trả.
   * - Lời mời quá hạn 7 ngày vẫn trả, kèm expired = true tính theo clock.now(), không theo giờ máy khách (RB-32, NFR-09).
   * - Mới mời trước. Chấp nhận, từ chối ở /invitations/{memberId} (mô-đun organizations).
   * Thân hàm chỉ uỷ cho repository và mapper; truy vấn nằm ở AccountsPrismaRepository.listInvitations.
   */
  async listInvitations(user: AuthUser): Promise<InvitationView[]> {
    const now = this.clock.now();
    const records = await this.repo.listInvitations(user.id, user.email);
    return records.map((r) => toInvitationView(r, now));
  }

  // ---------- Quyền dữ liệu cá nhân (F36, SCRUM-174; BRD v0.8 BR-14, RB-62 đến RB-66) ----------

  /**
   * POST /me/terms-acceptance — đồng ý điều khoản phiên bản hiện hành (RB-62).
   * Quy tắc:
   * - dto.termsVersion khác LEGAL_TERMS_VERSION (contracts) thì TERMS_VERSION_OUTDATED (409): web đang giữ trang cũ.
   * - repo.acceptTerms(user.id, dto.termsVersion, clock.now()); đồng ý lại cùng phiên bản vẫn 200 và ghi lại thời điểm.
   * - Trả MeResponse như getMe() (mustAcceptTerms = false).
   * - Mọi loại tài khoản, kể cả tài khoản quản trị tổ chức, đều phải đồng ý.
   */
  async acceptTerms(user: AuthUser, dto: AcceptTermsDto): Promise<MeResponse> {
    if (dto.termsVersion !== LEGAL_TERMS_VERSION) {
      throw new AppError(
        'TERMS_VERSION_OUTDATED',
        'Điều khoản đã được cập nhật. Hãy tải lại trang và xem phiên bản mới.',
      );
    }
    const profile = await this.repo.acceptTerms(
      user.id,
      dto.termsVersion,
      this.clock.now(),
    );
    return this.buildMeResponse(profile, user);
  }

  /**
   * GET /me/deletion-check — xoá được không và lý do chặn (RB-65), để web hiện trước khi hỏi email xác nhận.
   * Quy tắc:
   * - blockers = repo.findDeletionBlockers(user.id); canDelete = blockers rỗng.
   */
  async checkDeletion(user: AuthUser): Promise<AccountDeletionCheck> {
    const blockers = await this.repo.findDeletionBlockers(user.id);
    return { canDelete: blockers.length === 0, blockers };
  }

  /**
   * DELETE /me — xoá tài khoản của chính mình (RB-63, RB-64, RB-65). Không hoàn tác.
   * Quy tắc:
   * - dto.confirmEmail khác user.email (so không phân biệt chữ hoa) thì ACCOUNT_DELETE_CONFIRM_MISMATCH (400).
   * - repo.findDeletionBlockers(user.id) không rỗng thì ACCOUNT_DELETE_BLOCKED (409), thông báo nêu lý do bằng tiếng Việt.
   * - Xoá người dùng Supabase Auth trước khi ẩn danh. Supabase chưa cấu hình thì AUTH_NOT_CONFIGURED (503); xoá Auth lỗi thì
   *   INTERNAL_ERROR (500). Cả hai không ẩn danh, không phát audit, người dùng thử lại được.
   * - Người dùng Auth đã không còn thì supabase.deleteUser coi như xoá xong, nên gọi lại DELETE /me hoàn tất phần ẩn danh
   *   nếu lần trước xoá Auth xong mà ẩn danh lỗi. Ẩn danh lỗi sau khi đã xoá Auth thì ghi log mức error kèm id tài khoản,
   *   gửi reportError rồi ném lại lỗi.
   * - repo.anonymize kiểm lại lý do chặn trong chính giao dịch ẩn danh (SCRUM-368): live hay bài giao mở trong lúc gọi
   *   Supabase xoá Auth thì không ẩn danh, trả ACCOUNT_DELETE_BLOCKED (409) "Chưa hoàn tất xoá tài khoản vì …", không phát
   *   audit, ghi log mức error kèm id tài khoản và gửi reportError (tài khoản dở dang cần vận hành theo dõi). Người dùng kết thúc hoạt động đó rồi gọi lại DELETE /me để hoàn tất.
   * - Ẩn danh xong thì xoá ảnh đại diện khỏi kho (RB-64); xoá không được thì reportError kèm đường dẫn để vận hành xoá
   *   tay, người dùng vẫn nhận kết quả đã xoá.
   * - Phát EVENTS.auditAction { action: 'account.delete', actorId: user.id, targetId: user.id } (F38 ghi nhật ký).
   * - Guard (common/auth/supabase-jwt.guard.ts) phải từ chối tài khoản có deleted_at như không có tài khoản: token cũ
   *   còn hạn tới 1 giờ sau khi xoá.
   */
  async deleteMe(user: AuthUser, dto: DeleteAccountDto): Promise<void> {
    if (
      dto.confirmEmail.toLocaleLowerCase() !== user.email.toLocaleLowerCase()
    ) {
      throw new AppError(
        'ACCOUNT_DELETE_CONFIRM_MISMATCH',
        'Email xác nhận không khớp với tài khoản.',
      );
    }
    const blockers = await this.repo.findDeletionBlockers(user.id);
    if (blockers.length) {
      throw new AppError(
        'ACCOUNT_DELETE_BLOCKED',
        `Chưa thể xoá tài khoản vì ${deletionBlockerText(blockers)}.`,
      );
    }
    if (!this.supabase.isConfigured) {
      this.logger.error(
        `Không xoá được tài khoản ${user.id}: Supabase Admin API chưa được cấu hình.`,
      );
      throw new AppError(
        'AUTH_NOT_CONFIGURED',
        'Chưa xoá được tài khoản vì máy chủ chưa cấu hình đăng nhập, thử lại sau.',
      );
    }

    try {
      await this.supabase.deleteUser(user.id);
    } catch (error) {
      this.logger.error(
        `Không xoá được thông tin xác thực Supabase của tài khoản ${user.id}: ${(error as Error).message}`,
      );
      throw new AppError(
        'INTERNAL_ERROR',
        'Chưa xoá được tài khoản, thử lại sau.',
      );
    }

    let result: AnonymizeResult;
    try {
      result = await this.repo.anonymize(user.id, this.clock.now());
    } catch (error) {
      // Auth đã xoá mà dữ liệu chưa ẩn danh: người dùng gọi lại DELETE /me để hoàn tất (deleteUser bỏ qua Auth không còn).
      this.logger.error(
        `Đã xoá Supabase Auth nhưng chưa ẩn danh được tài khoản ${user.id}: ${(error as Error).message}`,
      );
      reportError(error);
      throw error;
    }
    const { blockers: lateBlockers, avatarPaths } = result;
    if (lateBlockers.length) {
      // Live hay bài giao mở trong lúc gọi Supabase (SCRUM-368): Auth đã xoá nhưng chưa ẩn danh. Người dùng còn token tới
      // khi hết hạn để kết thúc hoạt động đó và gọi lại DELETE /me. Không gọi lại thì tài khoản dở dang mãi (không đăng
      // nhập được, chưa ẩn danh), nên báo cả Sentry để vận hành hoàn tất tay.
      const message = `Đã xoá Supabase Auth nhưng chưa ẩn danh tài khoản ${user.id} vì phát sinh trong lúc xoá: ${lateBlockers.join(', ')}`;
      this.logger.error(message);
      reportError(new Error(message));
      throw new AppError(
        'ACCOUNT_DELETE_BLOCKED',
        `Chưa hoàn tất xoá tài khoản vì ${deletionBlockerText(lateBlockers)}. Kết thúc hoạt động đó rồi xoá lại.`,
      );
    }
    if (!(await this.avatars.remove(avatarPaths)))
      reportError(
        new Error(
          `Tài khoản đã xoá còn ảnh đại diện trong kho: ${avatarPaths.join(', ')}`,
        ),
      );
    this.events?.emit(EVENTS.auditAction, {
      action: 'account.delete',
      actorId: user.id,
      targetId: user.id,
      orgId: null,
    });
  }

  /**
   * GET /me/export — tải dữ liệu của tôi (RB-66).
   * Quy tắc:
   * - repo.findExportData(user.id) rồi toAccountExport(record, clock.now()) ở accounts.mapper.ts.
   * - Chỉ dữ liệu của chính người gọi; điểm bài về nhà chỉ có khi bài đã công bố (RB-16); không có đáp án đúng.
   * - Ảnh đại diện nhúng thẳng vào tệp (data URL), không dùng URL ký vì tệp tải về để giữ lâu.
   * - Giới hạn tần suất RATE_LIMITS.exportData (RB-70) do F37 gắn ở controller.
   */
  async exportMyData(user: AuthUser): Promise<AccountExport> {
    const record = await this.repo.findExportData(user.id);
    const [image, providerImage] = await Promise.all([
      this.avatars.readDataUrl(record.account.avatarImagePath),
      this.avatars.readDataUrl(record.account.providerAvatarPath),
    ]);
    return toAccountExport(record, this.clock.now(), { image, providerImage });
  }
}

/** Lý do chặn xoá tài khoản bằng tiếng Việt (RB-65), nối bằng dấu chấm phẩy. */
function deletionBlockerText(blockers: AccountDeletionBlocker[]): string {
  const labels: Record<AccountDeletionBlocker, string> = {
    ORG_ADMIN_WITH_MEMBERS: 'bạn đang là quản trị viên tổ chức còn thành viên',
    LIVE_RUNNING: 'bạn đang có phiên live chưa kết thúc',
    ASSIGNMENT_OPEN: 'bạn đang có bài giao còn mở',
    PAPER_EXAM_OPEN: 'bạn đang có bài kiểm tra giấy chưa công bố đã có phiếu',
  };
  return blockers.map((b) => labels[b]).join('; ');
}
