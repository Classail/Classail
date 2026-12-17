import type { PlanState } from '@classail/contracts';
import type { AuditLog, OrgRole, Plan } from '../../generated/prisma/client';

/** Bộ lọc đã đổi kiểu cho danh sách tổ chức; trường trống thì không lọc. */
export interface OrgListFilter {
  q?: string;
  planId?: string;
  suspended?: boolean;
  /** Dịch ra điều kiện ngày trên planExpiresAt theo `now`, khớp planStateOf (RB-117). */
  planState?: PlanState;
  /** Mốc tính trạng thái gói và lời mời còn hạn. */
  now: Date;
  skip: number;
  take: number;
}

/** Một tổ chức kèm số thành viên, tên quản trị viên, gói hiện tại. */
export interface OrgListRow {
  id: string;
  name: string;
  domain: string | null;
  planId: string | null;
  planExpiresAt: Date | null;
  suspendedAt: Date | null;
  suspendReason: string | null;
  createdAt: Date;
  plan: Pick<Plan, 'name' | 'maxMembers'> | null;
  /** Thành viên JOINED và lời mời còn hạn. */
  memberCount: number;
  adminNames: string[];
}

/** Chi tiết tổ chức: chỉ số đếm (RB-115). */
export interface OrgDetailRow extends OrgListRow {
  membersByRole: Partial<Record<OrgRole, number>>;
  classCount: number;
  subjectCount: number;
  activity30d: { liveSessions: number; assignments: number; attempts: number };
  auditLogs: AuditLog[];
}

export const ORG_ADMIN_REPOSITORY = Symbol('ORG_ADMIN_REPOSITORY');

export interface OrgAdminRepository {
  /** Mới tạo trước. planState dịch ra điều kiện ngày để phân trang đúng ở database. */
  list(filter: OrgListFilter): Promise<{ items: OrgListRow[]; total: number }>;
  /** Hạn mức thành viên của gói mã "standard" (tổ chức chưa gán gói dùng hạn mức này); null khi chưa có gói đó. */
  standardMaxMembers(): Promise<number | null>;
  /** `now`: mốc đếm lời mời còn hạn; `since30d`: mốc đầu của hoạt động 30 ngày. */
  findDetail(
    orgId: string,
    now: Date,
    since30d: Date,
  ): Promise<OrgDetailRow | null>;
  /**
   * Khoá (at, reason) hoặc mở khoá (null, null). Ghi có điều kiện theo trạng thái hiện tại: khoá khi đang mở, mở khi
   * đang khoá; trả false khi trạng thái đã đổi (quản trị khác vừa làm) để service không ghi nhật ký hai lần.
   */
  setSuspended(
    orgId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean>;
}
