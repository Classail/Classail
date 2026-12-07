import type { Id, Mode, OrgRole } from '@aquora/contracts';
import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';

// Quy tắc vai trò theo tổ chức (BRD RB-43, RB-44, RB-46). Giống apps/web/src/mock/store.ts (modesFor,
// canTeachClasses, isAdminAccount) để frontend và backend hiểu quyền như nhau. Policy của mô-đun gọi các hàm này.

// TODO(SCRUM-315): các hàm require* dưới đây ném 403 ORG_SUSPENDED "Tổ chức đang bị tạm khoá. Liên hệ đội vận hành
// Aquora." khi orgId nằm trong user.suspendedOrgIds (guard điền), trước khi kiểm vai trò (RB-116).
export function hasRole(user: AuthUser, role: OrgRole, orgId?: Id): boolean {
  return user.memberships.some(
    (m) => m.role === role && (orgId === undefined || m.orgId === orgId),
  );
}

/** Tài khoản quản trị tổ chức: chỉ có vai trò Quản trị, chỉ dùng cổng quản trị (RB-43). */
export function isAdminAccount(user: AuthUser): boolean {
  return (
    user.memberships.length > 0 &&
    user.memberships.every((m) => m.role === 'ADMIN')
  );
}

/** Lớp và giao bài cần vai trò Giảng viên ở một tổ chức (RB-46). */
export function canTeachClasses(user: AuthUser): boolean {
  return hasRole(user, 'TEACHER');
}

/** Giao diện được dùng: mọi tài khoản thường soạn quiz; Người học trong tổ chức mở giao diện Người học (RB-46). */
export function modesFor(user: AuthUser): Mode[] {
  if (isAdminAccount(user)) return ['admin'];
  const modes: Mode[] = ['teacher'];
  if (hasRole(user, 'LEARNER')) modes.push('learner');
  if (hasRole(user, 'ADMIN')) modes.push('admin');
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
  if (!hasRole(user, 'TEACHER', orgId))
    throw new AppError(
      'ORG_ROLE_REQUIRED',
      'Cần vai trò Giảng viên trong tổ chức để dùng lớp và giao bài.',
    );
}

/** Vào lớp bằng mã, làm bài được giao, live lớp (RB-46). */
export function requireLearnerRole(user: AuthUser, orgId?: Id): void {
  if (!hasRole(user, 'LEARNER', orgId))
    throw new AppError(
      'ORG_ROLE_REQUIRED',
      'Cần vai trò Người học trong tổ chức để vào lớp và làm bài được giao.',
    );
}

/** Cổng quản trị của một tổ chức (RB-43). */
export function requireAdminOf(user: AuthUser, orgId: Id): void {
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
