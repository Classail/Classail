import type {
  AccountKind,
  AuditLog,
  OrgRole,
} from '../../generated/prisma/client';

export interface AccountListFilter {
  q?: string;
  status?: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  skip: number;
  take: number;
}

export interface AccountListRow {
  id: string;
  email: string;
  name: string;
  isPlatformAdmin: boolean;
  suspendedAt: Date | null;
  suspendReason: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  memberships: { orgId: string; orgName: string; role: OrgRole }[];
}

export interface AccountDetailRow extends AccountListRow {
  kind: AccountKind;
  /** Không gian cá nhân (RB-122); null khi chưa có. */
  space: { suspendedAt: Date | null; suspendReason: string | null } | null;
  publicQuizCount: number;
  reportCount: number;
  auditLogs: AuditLog[];
}

export const ACCOUNT_ADMIN_REPOSITORY = Symbol('ACCOUNT_ADMIN_REPOSITORY');

export interface AccountAdminRepository {
  /** Mới tạo trước. */
  list(
    filter: AccountListFilter,
  ): Promise<{ items: AccountListRow[]; total: number }>;
  findDetail(accountId: string): Promise<AccountDetailRow | null>;
  /**
   * Khoá (at, reason) hoặc mở khoá (null, null), có điều kiện theo trạng thái hiện tại; trả false khi đã đổi.
   * Khoá thì quiz công khai của tài khoản thôi hiện ở trang công khai (đọc theo suspendedAt của chủ quiz, không sửa quiz).
   */
  setSuspended(
    accountId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean>;
  /** Như setSuspended nhưng cho không gian cá nhân của tài khoản (RB-124); chưa có không gian thì false. */
  setSpaceSuspended(
    accountId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean>;
}
