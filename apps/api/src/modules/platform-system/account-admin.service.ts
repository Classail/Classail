import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  Paginated,
  PlatformAccountDetail,
  PlatformAccountListItem,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type {
  PlatformAccountQueryDto,
  SuspendDto,
} from './platform-system.dto';
import {
  ACCOUNT_ADMIN_REPOSITORY,
  type AccountAdminRepository,
} from './account-admin.repository';

/**
 * Quản lý tài khoản ở mức hệ thống (F70, BR-36, RB-118).
 *
 * Quy tắc:
 * - Chỉ quản trị nền tảng (assertPlatformAdmin).
 * - Tra cứu theo email hoặc tên (ít nhất 2 ký tự); lọc ACTIVE, SUSPENDED, DELETED; mới tạo trước. lastSignInAt đọc từ
 *   Supabase Auth (SupabaseAdminService.lastSignInAt); lỗi thì null, không làm hỏng danh sách.
 * - Chi tiết chỉ có tổ chức và vai trò (chỉ đọc), số quiz công khai, số báo cáo vi phạm, nhật ký; không có bài làm, điểm.
 * - Khoá kèm lý do (1–500 ký tự): suspendedAt; cấm đăng nhập ở Supabase Auth (SupabaseAdminService.setBanned true);
 *   API từ chối mọi request của tài khoản bằng 403 ACCOUNT_SUSPENDED (SupabaseJwtGuard); quiz công khai của tài khoản
 *   thôi hiện ở trang công khai tới khi mở khoá. Không khoá được tài khoản quản trị nền tảng hay chính mình (422
 *   CANNOT_SUSPEND_PLATFORM_ADMIN); tài khoản đã xoá: 404 ACCOUNT_NOT_FOUND.
 * - Mở khoá: suspendedAt, suspendReason null; bỏ cấm ở Supabase Auth.
 * - Ghi database trước, gọi Supabase sau; Supabase lỗi thì ghi log lỗi, vẫn trả thành công (guard đã chặn API) và lần
 *   bấm lại sẽ gọi lại Supabase.
 * - Không đổi vai trò trong tổ chức, không cấp cờ quản trị nền tảng (RB-98, chỉ SQL), không xoá tài khoản (RB-63).
 * - Phát EVENTS.auditAction account.suspend, account.unsuspend { targetId: accountId, orgId: null } (RB-69).
 */
@Injectable()
export class AccountAdminService {
  constructor(
    @Inject(ACCOUNT_ADMIN_REPOSITORY)
    protected readonly repo: AccountAdminRepository,
    protected readonly supabase: SupabaseAdminService,
    protected readonly clock: ClockService,
    protected readonly events: EventEmitter2,
  ) {}

  /** GET /platform-admin/accounts. */
  async list(
    user: AuthUser,
    query: PlatformAccountQueryDto,
  ): Promise<Paginated<PlatformAccountListItem>> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): tra cứu tài khoản cho ${user.id} (${query.q ?? ''})`,
    );
  }

  /** GET /platform-admin/accounts/{accountId}. */
  async get(user: AuthUser, accountId: string): Promise<PlatformAccountDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): chi tiết tài khoản ${accountId} cho ${user.id}`,
    );
  }

  /** POST /platform-admin/accounts/{accountId}/suspend. */
  async suspend(
    user: AuthUser,
    accountId: string,
    dto: SuspendDto,
  ): Promise<PlatformAccountDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): ${user.id} khoá tài khoản ${accountId}: ${dto.reason}`,
    );
  }

  /** POST /platform-admin/accounts/{accountId}/unsuspend. */
  async unsuspend(
    user: AuthUser,
    accountId: string,
  ): Promise<PlatformAccountDetail> {
    throw new NotImplementedException(
      `TODO(SCRUM-317): ${user.id} mở khoá tài khoản ${accountId}`,
    );
  }
}
