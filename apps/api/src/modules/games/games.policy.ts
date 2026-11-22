import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireOwner,
  requireTeacherRole,
} from '../../common/access/org-access';
import type { Game } from '../../generated/prisma/client';

/** Quyền với trò chơi lớp học (BRD v1.0 RB-83): tài khoản có vai trò Giảng viên trong tổ chức; chỉ chủ trò chơi. */
@Injectable()
export class GamesPolicy {
  /** Cần vai trò Giảng viên ở ít nhất một tổ chức; thiếu thì ORG_ROLE_REQUIRED. */
  assertTeacher(user: AuthUser): void {
    requireTeacherRole(user);
  }

  /** Trò chơi của người khác: NOT_OWNER (RB-19). */
  assertOwner(user: AuthUser, game: Pick<Game, 'ownerId'>): void {
    requireOwner(user, game.ownerId);
  }
}
