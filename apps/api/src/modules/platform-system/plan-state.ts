import {
  PLAN_EXPIRING_DAYS,
  PLAN_GRACE_DAYS,
  type PlanState,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Chỉ quản trị nền tảng (RB-98); người khác, kể cả quản trị tổ chức, nhận 403 PLATFORM_ADMIN_ONLY. */
export function assertPlatformAdmin(user: AuthUser): void {
  if (!user.isPlatformAdmin)
    throw new AppError(
      'PLATFORM_ADMIN_ONLY',
      'Chỉ quản trị nền tảng Classail dùng được chức năng này.',
    );
}

/**
 * Trạng thái gói của tổ chức tại thời điểm `now` (RB-117). Dùng chung cho danh sách tổ chức (F68), tổng quan (F67),
 * áp hạn mức (F69).
 * - Chưa gán gói: NONE.
 * - Không hết hạn hoặc còn hơn PLAN_EXPIRING_DAYS ngày: ACTIVE; còn từ PLAN_EXPIRING_DAYS ngày trở xuống: EXPIRING.
 * - Quá hạn chưa tới PLAN_GRACE_DAYS ngày: GRACE (vẫn dùng bình thường); từ đó trở đi: READ_ONLY.
 */
export function planStateOf(
  org: { planId: string | null; planExpiresAt: Date | null },
  now: Date,
): PlanState {
  if (!org.planId) return 'NONE';
  if (!org.planExpiresAt) return 'ACTIVE';
  const left = org.planExpiresAt.getTime() - now.getTime();
  if (left > PLAN_EXPIRING_DAYS * DAY_MS) return 'ACTIVE';
  if (left > 0) return 'EXPIRING';
  if (-left < PLAN_GRACE_DAYS * DAY_MS) return 'GRACE';
  return 'READ_ONLY';
}

/** Hết ân hạn: expiresAt + PLAN_GRACE_DAYS; null khi không hết hạn. */
export function graceEndsAt(expiresAt: Date | null): Date | null {
  return expiresAt
    ? new Date(expiresAt.getTime() + PLAN_GRACE_DAYS * DAY_MS)
    : null;
}
