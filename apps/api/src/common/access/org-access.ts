import type { Id, Mode, OrgRole } from '@classail/contracts';
import type { AuthUser } from '../auth/auth-user';
import { AppError } from '../errors/app-error';

// Quyền không phụ thuộc vai trò trong tổ chức (BRD RB-46, RB-123, ADR-0015): lớp, môn, bài giao, live, bảng điểm chỉ
// xét chủ lớp (requireOwner), thành viên lớp hoặc người được giao; `requireClassAccess` chỉ chặn tài khoản quản trị tổ
// chức (RB-43) và chỗ chứa đang bị khoá (RB-116). Vai trò (hasRole, requireAdminOf) chỉ còn dùng ở mô-đun
// organizations và giải đấu cấp tổ chức. Policy của mô-đun gọi các hàm này, không tự viết lại.

// Tổ chức hoặc không gian cá nhân bị quản trị nền tảng tạm khoá (RB-116, RB-124): guard bỏ khỏi user.memberships và ghi
// vào user.suspendedOrgIds (gồm cả chỗ chứa của lớp mình làm chủ hay đang học mà mình không có dòng thành viên). Các hàm
// require* nhận `orgId` ném 403 ORG_SUSPENDED. Quiz riêng, live PIN tự do không gọi require* theo tổ chức nên vẫn dùng được.

const ORG_SUSPENDED_DETAIL =
  'Tổ chức đang bị tạm khoá. Liên hệ đội vận hành Classail.';
/** Người gọi không phải thành viên tổ chức nào bị khoá: chủ lớp cá nhân, người học, người vào lớp bằng mã (RB-122). */
const CLASS_SUSPENDED_DETAIL =
  'Lớp học đang bị tạm khoá. Liên hệ đội vận hành Classail.';

export function hasRole(user: AuthUser, role: OrgRole, orgId?: Id): boolean {
  return user.memberships.some(
    (m) => m.role === role && (orgId === undefined || m.orgId === orgId),
  );
}

/** Mọi tổ chức đã tham gia, kể cả tổ chức đang bị khoá: chỉ dùng để chọn giao diện, không dùng để cho phép. */
function allMemberships(user: AuthUser) {
  return [...user.memberships, ...(user.suspendedMemberships ?? [])];
}

/** `orgId` là tổ chức hoặc chỗ chứa lớp của người gọi và đang bị tạm khoá (RB-116). */
export function isOrgSuspended(user: AuthUser, orgId: Id): boolean {
  return user.suspendedOrgIds?.includes(orgId) ?? false;
}

/** Tổ chức `orgId` của người gọi đang bị khoá thì 403 ORG_SUSPENDED (RB-116). */
export function requireOrgNotSuspended(user: AuthUser, orgId: Id): void {
  if (!isOrgSuspended(user, orgId)) return;
  const member = user.suspendedMemberships?.some((m) => m.orgId === orgId);
  throw orgSuspended(member ? ORG_SUSPENDED_DETAIL : CLASS_SUSPENDED_DETAIL);
}

/** Lỗi 403 ORG_SUSPENDED khi nơi gọi tự đọc `suspendedAt` của chỗ chứa (người gọi chưa liên quan tới lớp, ví dụ vào lớp bằng mã). */
export function orgSuspended(detail = CLASS_SUSPENDED_DETAIL): AppError {
  return new AppError('ORG_SUSPENDED', detail);
}

/** Tài khoản quản trị tổ chức: kind ORG_ADMIN, chỉ dùng cổng quản trị (RB-43, DR-01). */
export function isAdminAccount(user: AuthUser): boolean {
  return user.kind === 'ORG_ADMIN';
}

/** Tạo lớp và giao bài: mọi tài khoản thường (RB-46, RB-123). */
export function canTeachClasses(user: AuthUser): boolean {
  return !isAdminAccount(user);
}

/** Giao diện được dùng: tài khoản thường có cả giao diện dạy và học (RB-46); tài khoản quản trị chỉ có 'admin' (RB-43). */
export function modesFor(user: AuthUser): Mode[] {
  if (isAdminAccount(user)) return ['admin'];
  const modes: Mode[] = ['teacher', 'learner'];
  if (allMemberships(user).some((m) => m.role === 'ADMIN')) modes.push('admin');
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

/**
 * Dùng lớp, môn, bài giao, bảng điểm (RB-46, RB-123): tài khoản thường (REGULAR_ACCOUNT_ONLY, RB-43) và, khi có `orgId`
 * (chỗ chứa của lớp hay môn), chỗ chứa đó không bị khoá (ORG_SUSPENDED, RB-116). Không xét vai trò trong tổ chức. Đây
 * chưa phải quyền trên lớp: nơi gọi còn phải kiểm chủ lớp (requireOwner), thành viên lớp hoặc người được giao.
 */
export function requireClassAccess(user: AuthUser, orgId?: Id): void {
  requireRegularAccount(user);
  if (orgId !== undefined) requireOrgNotSuspended(user, orgId);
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
