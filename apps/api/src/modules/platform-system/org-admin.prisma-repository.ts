import { Injectable, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type {
  OrgAdminRepository,
  OrgDetailRow,
  OrgListFilter,
  OrgListRow,
} from './org-admin.repository';

/** Cài đặt OrgAdminRepository bằng Prisma (F68). */
@Injectable()
export class OrgAdminPrismaRepository implements OrgAdminRepository {
  constructor(protected readonly prisma: PrismaService) {}

  /**
   * TODO(SCRUM-315): tìm q theo name hoặc domain (contains, mode insensitive); include currentPlan; đếm thành viên
   * như OrganizationsService đếm hạn mức (JOINED và INVITED còn hạn); adminNames từ org_members role ADMIN JOINED.
   */
  list(filter: OrgListFilter): Promise<{ items: OrgListRow[]; total: number }> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): danh sách tổ chức ${JSON.stringify(filter)}`,
    );
  }

  /** TODO(SCRUM-315): số đếm theo vai trò, lớp, môn, hoạt động 30 ngày; 20 audit_logs gần nhất có targetId = orgId và action org.suspend, org.unsuspend, org.plan_assign. */
  findDetail(orgId: string, since30d: Date): Promise<OrgDetailRow | null> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): chi tiết tổ chức ${orgId} từ ${since30d.toISOString()}`,
    );
  }

  /** TODO(SCRUM-315): updateMany where suspendedAt null (khoá) hoặc not null (mở khoá); count 0 thì false. */
  setSuspended(
    orgId: string,
    at: Date | null,
    reason: string | null,
  ): Promise<boolean> {
    throw new NotImplementedException(
      `TODO(SCRUM-315): đặt khoá tổ chức ${orgId} = ${at?.toISOString() ?? 'null'} (${reason ?? ''})`,
    );
  }
}
