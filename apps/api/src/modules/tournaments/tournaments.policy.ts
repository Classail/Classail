import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  hasRole,
  requireAdminOf,
  requireClassAccess,
  requireOrgNotSuspended,
  requireClassAction,
  requireOwner,
  requireRegularAccount,
} from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import type { Tournament } from '../../generated/prisma/client';
import type { TournamentClass } from './tournaments.repository';

/** Giải kèm danh sách người dẫn, đủ để xét vai trò người xem. */
type TournamentRoles = Pick<Tournament, 'ownerId'> & {
  hosts: readonly { accountId: string }[];
};

/**
 * Quyền với giải đấu (RB-43, RB-111 đến RB-113). Giải thuộc một tổ chức hoặc một lớp, không có giải công khai.
 * - Người tạo: quản trị tổ chức (scope ORG) hoặc chủ lớp (scope CLASS). Người tạo giải cấp lớp cũng là
 *   người dẫn.
 * - Người dẫn: thêm vòng bằng quiz của mình, mở và chốt vòng. Người tạo hoặc người dẫn sửa tên, mô tả, loại người chơi
 *   khi còn đăng ký, kết thúc giải. Chỉ người tạo đổi danh sách người dẫn.
 * - Người chơi: thành viên của phạm vi, không phải người tạo hay người dẫn của giải; tài khoản quản trị tổ chức không
 *   chơi (RB-43).
 */
@Injectable()
export class TournamentsPolicy {
  /** Tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY (RB-43): vào giải, thêm, mở, chốt vòng. */
  assertRegularAccount(user: AuthUser): void {
    requireRegularAccount(user);
  }

  /** Tổ chức hay chỗ chứa lớp của giải đang bị khoá thì ORG_SUSPENDED (RB-116), kể cả với người tạo và người dẫn. */
  assertNotSuspended(user: AuthUser, tournament: Pick<Tournament, 'orgId'>) {
    requireOrgNotSuspended(user, tournament.orgId);
  }

  isCreator(user: AuthUser, tournament: Pick<Tournament, 'ownerId'>): boolean {
    return tournament.ownerId === user.id;
  }

  isHost(user: AuthUser, tournament: TournamentRoles): boolean {
    return tournament.hosts.some((host) => host.accountId === user.id);
  }

  /** Người tạo hoặc người dẫn: không chơi trong giải, thấy mã giải và toàn bộ bảng điểm. */
  isManager(user: AuthUser, tournament: TournamentRoles): boolean {
    return this.isCreator(user, tournament) || this.isHost(user, tournament);
  }

  /** Thêm, mở, chốt vòng: chỉ người dẫn (RB-112). */
  assertHost(user: AuthUser, tournament: TournamentRoles): void {
    if (!this.isHost(user, tournament))
      throw new AppError(
        'TOURNAMENT_HOST_ONLY',
        'Chỉ người dẫn giải thêm, mở và chốt vòng.',
      );
  }

  /** Sửa tên, mô tả, loại người chơi, kết thúc giải: người tạo hoặc người dẫn (RB-111, RB-113). */
  assertManager(user: AuthUser, tournament: TournamentRoles): void {
    if (!this.isManager(user, tournament))
      throw new AppError(
        'TOURNAMENT_HOST_ONLY',
        'Chỉ người tạo hoặc người dẫn giải làm được việc này.',
      );
  }

  /** Đổi danh sách người dẫn: chỉ người tạo (NOT_OWNER, RB-19). */
  assertCreator(user: AuthUser, tournament: Pick<Tournament, 'ownerId'>): void {
    requireOwner(user, tournament.ownerId);
  }

  /**
   * Tạo giải cấp tổ chức: quản trị của tổ chức đang chọn (RB-43, RB-111). Chưa chọn tổ chức hoặc không phải quản trị
   * thì ADMIN_ACCOUNT_ONLY; tổ chức bị khoá thì ORG_SUSPENDED.
   */
  assertCanCreateOrgTournament(user: AuthUser): string {
    if (user.activeOrgId === null)
      throw new AppError(
        'ADMIN_ACCOUNT_ONLY',
        'Chọn tổ chức trước khi tạo giải cấp tổ chức.',
      );
    requireAdminOf(user, user.activeOrgId);
    return user.activeOrgId;
  }

  /**
   * Tạo giải cấp lớp: tài khoản thường là Chủ nhóm (Admin không được, RB-143), không xét vai trò trong tổ chức (REGULAR_ACCOUNT_ONLY, ORG_SUSPENDED
   * hoặc NOT_OWNER; RB-46). Lớp đã lưu trữ thì CLASS_ARCHIVED.
   */
  assertCanCreateClassTournament(user: AuthUser, cls: TournamentClass): void {
    requireClassAccess(user, cls.orgId);
    requireClassAction(
      user,
      { ownerId: cls.ownerId, members: [] },
      'createTournament',
    );
    if (cls.archivedAt !== null)
      throw new AppError(
        'CLASS_ARCHIVED',
        'Lớp đã lưu trữ, không tạo giải được.',
      );
  }

  /**
   * Người chơi được của giải cấp tổ chức: thành viên JOINED có vai trò Giảng viên hoặc Người học (RB-111). Tổ chức bị
   * khoá thì ORG_SUSPENDED. Giải cấp lớp xét bằng repo.isClassMember ở service.
   */
  isOrgPlayer(user: AuthUser, orgId: string): boolean {
    requireOrgNotSuspended(user, orgId);
    return hasRole(user, 'TEACHER', orgId) || hasRole(user, 'LEARNER', orgId);
  }

  /** Người ngoài phạm vi nhận TOURNAMENT_OUT_OF_SCOPE, kể cả khi có mã giải (RB-111). */
  outOfScope(): AppError {
    return new AppError(
      'TOURNAMENT_OUT_OF_SCOPE',
      'Giải này chỉ dành cho thành viên của tổ chức hoặc lớp tổ chức giải.',
    );
  }
}
