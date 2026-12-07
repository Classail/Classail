import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  requireOwner,
  requireRegularAccount,
} from '../../common/access/org-access';
import type { Tournament } from '../../generated/prisma/client';

/**
 * Quyền với giải đấu (RB-111 đến RB-113). Giải không thuộc tổ chức: mọi tài khoản thường tạo hoặc vào được; tài khoản
 * quản trị tổ chức thì không (RB-43). Sau khi tạo chỉ chủ giải sửa, thêm vòng, mở, chốt vòng và kết thúc giải.
 */
@Injectable()
export class TournamentsPolicy {
  /** Tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY (RB-43). */
  assertRegularAccount(user: AuthUser): void {
    requireRegularAccount(user);
  }

  /** Người khác chủ giải nhận NOT_OWNER (RB-19). */
  assertOwner(user: AuthUser, tournament: Pick<Tournament, 'ownerId'>): void {
    requireOwner(user, tournament.ownerId);
  }
}
