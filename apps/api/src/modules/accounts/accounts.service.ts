import { Inject, Injectable } from '@nestjs/common';
import type { InvitationView, MeResponse } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type { SetActiveOrganizationDto, UpdateMeDto } from './accounts.dto';
import { toInvitationView, toMeResponse } from './accounts.mapper';
import { AccountsPolicy } from './accounts.policy';
import {
  ACCOUNTS_REPOSITORY,
  type AccountProfile,
  type AccountsRepository,
} from './accounts.repository';

/**
 * Use case của hồ sơ, tổ chức đang làm việc và lời mời gửi tới tôi (E2, SCRUM-90). Đặc tả sống: hành động
 * updateName, setActiveOrg ở apps/web/src/mock/store.ts; màn C-07 (AccountPage.tsx), N-01 (NotificationsPage.tsx).
 *
 * Mẫu cách viết: QuizzesService.list() và get() ở modules/quizzes.
 */
@Injectable()
export class AccountsService {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY) private readonly repo: AccountsRepository,
    private readonly policy: AccountsPolicy,
    private readonly clock: ClockService,
    private readonly supabase: SupabaseAdminService,
  ) {}

  /**
   * GET /me — hồ sơ, tổ chức và vai trò, giao diện được dùng (C-07).
   * Quy tắc:
   * - repo.findProfile(user.id); không có thì ACCOUNT_NOT_FOUND.
   * - memberships chỉ gồm tổ chức JOINED, kèm tên tổ chức; không có vai trò toàn hệ thống (RB-31).
   * - modes = policy.modes(user): tài khoản quản trị chỉ có ['admin'] (RB-43); có vai trò Người học thì
   *   thêm 'learner' (RB-46). canTeachClasses = policy.canTeachClasses(user) (RB-46).
   * - emailVerified = supabase.isEmailConfirmed(user.id); khi supabase.isConfigured là false (chạy dev bằng
   *   X-Dev-Account-Id) trả false, không ném AUTH_NOT_CONFIGURED.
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
        emailVerified = await this.supabase.isEmailConfirmed(user.id);
      } catch {
        emailVerified = false;
      }
    }
    return toMeResponse(profile, {
      emailVerified,
      modes: this.policy.modes(user),
      canTeachClasses: this.policy.canTeachClasses(user),
    });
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
}
