import type { Id, Mode, OrgRole } from '@aquora/contracts';
import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';

// Quy tắc vai trò theo tổ chức (BRD RB-43, RB-44, RB-46). Giống apps/web/src/mock/store.ts (modesFor,
// canTeachClasses, isAdminAccount) để frontend và backend hiểu quyền như nhau. Policy của mô-đun gọi các hàm này.

// Tổ chức bị quản trị nền tảng tạm khoá (RB-116): guard bỏ khỏi user.memberships và ghi vào user.suspendedOrgIds,
// user.suspendedMemberships. Các hàm require* ném 403 ORG_SUSPENDED trước khi kiểm vai trò; giao diện được dùng
// (modesFor, isAdminAccount, canTeachClasses) vẫn tính cả tổ chức bị khoá để màn của tổ chức hiện câu báo khoá thay vì
// biến mất. Tài khoản cá nhân, quiz riêng, live PIN tự do không gọi require* theo tổ chức nên vẫn dùng được.

const ORG_SUSPENDED_DETAIL =
  'Tổ chức đang bị tạm khoá. Liên hệ đội vận hành Aquora.';

export function hasRole(user: AuthUser, role: OrgRole, orgId?: Id): boolean {
  return user.memberships.some(
    (m) => m.role === role && (orgId === undefined || m.orgId === orgId),
  );
}

/** Mọi tổ chức đã tham gia, kể cả tổ chức đang bị khoá: chỉ dùng để chọn giao diện, không dùng để cho phép. */
function allMemberships(user: AuthUser) {
  return [...user.memberships, ...(user.suspendedMemberships ?? [])];
}

/** Người gọi là thành viên của `orgId` và tổ chức đó đang bị tạm khoá (RB-116). */
export function isOrgSuspended(user: AuthUser, orgId: Id): boolean {
  return user.suspendedOrgIds?.includes(orgId) ?? false;
}

/** Tổ chức `orgId` của người gọi đang bị khoá thì 403 ORG_SUSPENDED (RB-116). */
export function requireOrgNotSuspended(user: AuthUser, orgId: Id): void {
  if (isOrgSuspended(user, orgId))
    throw new AppError('ORG_SUSPENDED', ORG_SUSPENDED_DETAIL);
}

/**
 * Chặn trước khi kiểm vai trò (RB-116):
 * - Có `orgId`: tổ chức đó bị khoá thì ORG_SUSPENDED.
 * - Không có `orgId` (cần vai trò ở một tổ chức bất kỳ): không còn tổ chức hoạt động nào có vai trò này nhưng có ở
 *   tổ chức bị khoá thì ORG_SUSPENDED; còn tổ chức hoạt động thì để hàm gọi kiểm vai trò như thường.
 */
function assertRoleOrgNotSuspended(
  user: AuthUser,
  role: OrgRole,
  orgId?: Id,
): void {
  if (orgId !== undefined) return requireOrgNotSuspended(user, orgId);
  if (
    !hasRole(user, role) &&
    user.suspendedMemberships?.some((m) => m.role === role)
  )
    throw new AppError('ORG_SUSPENDED', ORG_SUSPENDED_DETAIL);
}

/** Tài khoản quản trị tổ chức: chỉ có vai trò Quản trị, chỉ dùng cổng quản trị (RB-43). */
export function isAdminAccount(user: AuthUser): boolean {
  const all = allMemberships(user);
  return all.length > 0 && all.every((m) => m.role === 'ADMIN');
}

/** Lớp và giao bài cần vai trò Giảng viên ở một tổ chức (RB-46). */
export function canTeachClasses(user: AuthUser): boolean {
  return allMemberships(user).some((m) => m.role === 'TEACHER');
}

/** Giao diện được dùng: mọi tài khoản thường soạn quiz; Người học trong tổ chức mở giao diện Người học (RB-46). */
export function modesFor(user: AuthUser): Mode[] {
  if (isAdminAccount(user)) return ['admin'];
  const roles = new Set(allMemberships(user).map((m) => m.role));
  const modes: Mode[] = ['teacher'];
  if (roles.has('LEARNER')) modes.push('learner');
  if (roles.has('ADMIN')) modes.push('admin');
  return modes;
}

/** Soạn quiz, mở live, tự chơi có tài khoản: chỉ tài khoản thường (RB-43). */
export function requireRegularAccount(user: AuthUser): void {
  if (isAdminAccount(user))
    throw new AppError(
      'REGULAR_ACCOUNT_ONLY',
      'Tài khoản quản trị tổ chức chỉ dùng cổng quản trị.',
    );
}

/** Tạo lớp, giao bài, live lớp (RB-46). */
export function requireTeacherRole(user: AuthUser, orgId?: Id): void {
  assertRoleOrgNotSuspended(user, 'TEACHER', orgId);
  if (!hasRole(user, 'TEACHER', orgId))
    throw new AppError(
      'ORG_ROLE_REQUIRED',
      'Cần vai trò Giảng viên trong tổ chức để dùng lớp và giao bài.',
    );
}

/** Vào lớp bằng mã, làm bài được giao, live lớp (RB-46). */
export function requireLearnerRole(user: AuthUser, orgId?: Id): void {
  assertRoleOrgNotSuspended(user, 'LEARNER', orgId);
  if (!hasRole(user, 'LEARNER', orgId))
    throw new AppError(
      'ORG_ROLE_REQUIRED',
      'Cần vai trò Người học trong tổ chức để vào lớp và làm bài được giao.',
    );
}

/** Cổng quản trị của một tổ chức (RB-43). */
export function requireAdminOf(user: AuthUser, orgId: Id): void {
  requireOrgNotSuspended(user, orgId);
  if (!hasRole(user, 'ADMIN', orgId))
    throw new AppError(
      'ADMIN_ACCOUNT_ONLY',
      'Chỉ quản trị viên của tổ chức này dùng được chức năng.',
    );
}

/** Dữ liệu thuộc về người khác (RB-19). */
export function requireOwner(user: AuthUser, ownerId: Id): void {
  if (user.id !== ownerId)
    throw new AppError('NOT_OWNER', 'Nội dung này thuộc về người khác.');
}
