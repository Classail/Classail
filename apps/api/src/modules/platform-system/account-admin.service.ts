import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  Paginated,
  PlatformAccountDetail,
  PlatformAccountListItem,
  PlatformAccountPersonal,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type AuditActionEvent } from '../../common/events';
import { paginate, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type {
  PlatformAccountQueryDto,
  SuspendDto,
} from './platform-system.dto';
import { toAuditLogEntry } from '../platform-admin/platform-admin.mapper';
import {
  ACCOUNT_ADMIN_REPOSITORY,
  type AccountAdminRepository,
  type AccountDetailRow,
  type AccountListRow,
} from './account-admin.repository';
import { assertPlatformAdmin } from './plan-state';
import { PlansService } from './plans.service';

/** Số lượt đọc lastSignInAt từ Supabase Auth chạy cùng lúc (trang tối đa 100 dòng). */
const SIGN_IN_CONCURRENCY = 10;

function statusOf(
  row: Pick<AccountListRow, 'deletedAt' | 'suspendedAt'>,
): PlatformAccountListItem['status'] {
  if (row.deletedAt) return 'DELETED';
  return row.suspendedAt ? 'SUSPENDED' : 'ACTIVE';
}

function toListItem(
  row: AccountListRow,
  lastSignInAt: Date | null,
): PlatformAccountListItem {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    status: statusOf(row),
    isPlatformAdmin: row.isPlatformAdmin,
    createdAt: row.createdAt.toISOString(),
    lastSignInAt: lastSignInAt?.toISOString() ?? null,
    memberships: row.memberships,
  };
}

function toDetail(
  row: AccountDetailRow,
  lastSignInAt: Date | null,
  personal: PlatformAccountPersonal | null,
): PlatformAccountDetail {
  return {
    ...toListItem(row, lastSignInAt),
    suspendedAt: row.suspendedAt?.toISOString() ?? null,
    suspendReason: row.suspendReason,
    publicQuizCount: row.publicQuizCount,
    reportCount: row.reportCount,
    personal,
    auditLogs: row.auditLogs.map(toAuditLogEntry),
  };
}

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
 * - Chi tiết kèm gói cá nhân, lịch sử gói và trạng thái khoá lớp (`personal`), trừ tài khoản quản trị tổ chức và đã xoá.
 * - Khoá lớp của tài khoản (RB-124) là khoá không gian cá nhân: chủ và người học nhận 403 ORG_SUSPENDED ở mọi lớp của
 *   chủ, chủ không tạo được lớp mới; soạn quiz, live bằng PIN và đăng nhập vẫn dùng được. Chưa có không gian thì 422
 *   ACCOUNT_HAS_NO_CLASSES. Khoá khi đang khoá, mở khi đang mở: trả chi tiết hiện tại, không ghi nhật ký.
 * - Phát EVENTS.auditAction account.suspend, account.unsuspend, account.classes_suspend, account.classes_unsuspend
 *   { targetId: accountId, orgId: null } (RB-69).
 */
@Injectable()
export class AccountAdminService {
  private readonly logger = new Logger(AccountAdminService.name);

  constructor(
    @Inject(ACCOUNT_ADMIN_REPOSITORY)
    private readonly repo: AccountAdminRepository,
    private readonly supabase: SupabaseAdminService,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
    private readonly plans: PlansService,
  ) {}

  /** GET /platform-admin/accounts. */
  async list(
    user: AuthUser,
    query: PlatformAccountQueryDto,
  ): Promise<Paginated<PlatformAccountListItem>> {
    assertPlatformAdmin(user);
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.list({
      q: query.q,
      status: query.status,
      skip,
      take,
    });
    const signIns = await this.lastSignIns(items.map((a) => a.id));
    return paginate(
      items.map((a, i) => toListItem(a, signIns[i] ?? null)),
      total,
      query,
    );
  }

  /** GET /platform-admin/accounts/{accountId}. Tài khoản đã xoá vẫn xem được (trạng thái DELETED), không khoá được. */
  async get(user: AuthUser, accountId: string): Promise<PlatformAccountDetail> {
    assertPlatformAdmin(user);
    return this.detail(accountId);
  }

  /** POST /platform-admin/accounts/{accountId}/suspend. */
  async suspend(
    user: AuthUser,
    accountId: string,
    dto: SuspendDto,
  ): Promise<PlatformAccountDetail> {
    assertPlatformAdmin(user);
    const target = await this.findLive(accountId);
    if (target.isPlatformAdmin || target.id === user.id)
      throw new AppError(
        'CANNOT_SUSPEND_PLATFORM_ADMIN',
        'Không khoá được tài khoản quản trị nền tảng hay chính mình.',
      );
    const changed = await this.repo.setSuspended(
      accountId,
      this.clock.now(),
      dto.reason,
    );
    // Gọi Supabase cả khi tài khoản đã khoá từ trước: lần trước Supabase lỗi thì lần bấm lại sẽ cấm được.
    await this.ban(accountId, true);
    if (changed) this.audit(user, 'account.suspend', accountId);
    return this.detail(accountId);
  }

  /** POST /platform-admin/accounts/{accountId}/unsuspend. */
  async unsuspend(
    user: AuthUser,
    accountId: string,
  ): Promise<PlatformAccountDetail> {
    assertPlatformAdmin(user);
    await this.findLive(accountId);
    const changed = await this.repo.setSuspended(accountId, null, null);
    await this.ban(accountId, false);
    if (changed) this.audit(user, 'account.unsuspend', accountId);
    return this.detail(accountId);
  }

  /** POST /platform-admin/accounts/{accountId}/classes/suspend. */
  suspendClasses(
    user: AuthUser,
    accountId: string,
    dto: SuspendDto,
  ): Promise<PlatformAccountDetail> {
    return this.switchClasses(user, accountId, dto.reason);
  }

  /** POST /platform-admin/accounts/{accountId}/classes/unsuspend. */
  unsuspendClasses(
    user: AuthUser,
    accountId: string,
  ): Promise<PlatformAccountDetail> {
    return this.switchClasses(user, accountId, null);
  }

  private async switchClasses(
    user: AuthUser,
    accountId: string,
    reason: string | null,
  ): Promise<PlatformAccountDetail> {
    assertPlatformAdmin(user);
    const target = await this.findLive(accountId);
    if (!target.space)
      throw new AppError(
        'ACCOUNT_HAS_NO_CLASSES',
        'Tài khoản này chưa tạo lớp nào nên chưa có gì để khoá.',
      );
    const changed = await this.repo.setSpaceSuspended(
      accountId,
      reason === null ? null : this.clock.now(),
      reason,
    );
    if (changed)
      this.audit(
        user,
        reason === null
          ? 'account.classes_unsuspend'
          : 'account.classes_suspend',
        accountId,
      );
    return this.detail(accountId);
  }

  private async detail(accountId: string): Promise<PlatformAccountDetail> {
    const row = await this.repo.findDetail(accountId);
    if (!row) throw this.notFound();
    const [[lastSignInAt], personal] = await Promise.all([
      this.lastSignIns([row.id]),
      this.personalOf(row),
    ]);
    return toDetail(row, lastSignInAt ?? null, personal);
  }

  private async personalOf(
    row: AccountDetailRow,
  ): Promise<PlatformAccountPersonal | null> {
    if (row.deletedAt || row.kind !== 'REGULAR') return null;
    const [plan, subscriptions] = await Promise.all([
      this.plans.myPlan(row.id),
      this.plans.accountSubscriptions(row.id),
    ]);
    return {
      plan,
      subscriptions,
      space: row.space && {
        suspendedAt: row.space.suspendedAt?.toISOString() ?? null,
        suspendReason: row.space.suspendReason,
      },
    };
  }

  /** Tài khoản còn tồn tại và chưa xoá; không thì 404 ACCOUNT_NOT_FOUND. */
  private async findLive(accountId: string): Promise<AccountDetailRow> {
    const row = await this.repo.findDetail(accountId);
    if (!row || row.deletedAt) throw this.notFound();
    return row;
  }

  private notFound() {
    return new AppError('ACCOUNT_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  /**
   * Lần đăng nhập gần nhất từ Supabase Auth, cùng thứ tự với `ids`; chạy song song từng nhóm SIGN_IN_CONCURRENCY
   * lượt. Lỗi (Supabase chưa cấu hình, không tìm thấy người dùng Auth…) thì null, không làm hỏng danh sách.
   */
  private async lastSignIns(ids: string[]): Promise<(Date | null)[]> {
    const result: (Date | null)[] = [];
    for (let i = 0; i < ids.length; i += SIGN_IN_CONCURRENCY) {
      const chunk = ids.slice(i, i + SIGN_IN_CONCURRENCY);
      result.push(
        ...(await Promise.all(
          chunk.map((id) => this.supabase.lastSignInAt(id).catch(() => null)),
        )),
      );
    }
    return result;
  }

  /**
   * Cấm, bỏ cấm ở Supabase Auth sau khi đã ghi database. Lỗi thì chỉ ghi log: guard đã chặn API theo suspendedAt, lần
   * bấm lại sẽ gọi lại Supabase.
   */
  private async ban(accountId: string, banned: boolean): Promise<void> {
    try {
      await this.supabase.setBanned(accountId, banned);
    } catch (e) {
      this.logger.error(
        `Không ${banned ? 'cấm' : 'bỏ cấm'} được đăng nhập ở Supabase Auth cho tài khoản ${accountId}: ${(e as Error).message}`,
      );
    }
  }

  private audit(
    user: AuthUser,
    action: AuditActionEvent['action'],
    targetId: string,
  ) {
    const event: AuditActionEvent = {
      actorId: user.id,
      action,
      targetId,
      orgId: null,
    };
    this.events.emit(EVENTS.auditAction, event);
  }
}
