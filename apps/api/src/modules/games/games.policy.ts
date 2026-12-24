import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireClassAccess,
  requireOwner,
} from '../../common/access/org-access';
import type { Game } from '../../generated/prisma/client';

/** Quyền với trò chơi lớp học (BRD v1.0 RB-83): tài khoản thường; chỉ chủ trò chơi. */
@Injectable()
export class GamesPolicy {
  /** Mọi tài khoản thường (RB-46); tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY (RB-43). */
  assertTeacher(user: AuthUser): void {
    requireClassAccess(user);
  }

  /** Trò chơi của người khác: NOT_OWNER (RB-19). */
  assertOwner(user: AuthUser, game: Pick<Game, 'ownerId'>): void {
    requireOwner(user, game.ownerId);
  }
}
