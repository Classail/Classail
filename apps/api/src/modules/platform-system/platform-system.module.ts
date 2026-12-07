import { Module } from '@nestjs/common';
import { AccountAdminPrismaRepository } from './account-admin.prisma-repository';
import { ACCOUNT_ADMIN_REPOSITORY } from './account-admin.repository';
import { AccountAdminService } from './account-admin.service';
import { AiUsagePrismaRepository } from './ai-usage.prisma-repository';
import { AI_USAGE_REPOSITORY } from './ai-usage.repository';
import { AiUsageService } from './ai-usage.service';
import { OrgAdminPrismaRepository } from './org-admin.prisma-repository';
import { ORG_ADMIN_REPOSITORY } from './org-admin.repository';
import { OrgAdminService } from './org-admin.service';
import { OverviewPrismaRepository } from './overview.prisma-repository';
import { OVERVIEW_REPOSITORY } from './overview.repository';
import { OverviewService } from './overview.service';
import { PlansPrismaRepository } from './plans.prisma-repository';
import { PLANS_REPOSITORY } from './plans.repository';
import { PlansService } from './plans.service';
import { PlatformSystemController } from './platform-system.controller';
import { SystemNoticesController } from './system-notices.controller';
import { SystemNoticesPrismaRepository } from './system-notices.prisma-repository';
import { SYSTEM_NOTICES_REPOSITORY } from './system-notices.repository';
import { SystemNoticesService } from './system-notices.service';

/**
 * Quản trị hệ thống (E16, F67–F72): tổng quan, tổ chức, gói dịch vụ, tài khoản, chi phí AI, thông báo hệ thống.
 * Export PlansService để mô-đun khác áp hạn mức gói (RB-117).
 */
@Module({
  controllers: [PlatformSystemController, SystemNoticesController],
  providers: [
    OverviewService,
    OrgAdminService,
    PlansService,
    AccountAdminService,
    AiUsageService,
    SystemNoticesService,
    { provide: OVERVIEW_REPOSITORY, useClass: OverviewPrismaRepository },
    { provide: ORG_ADMIN_REPOSITORY, useClass: OrgAdminPrismaRepository },
    { provide: PLANS_REPOSITORY, useClass: PlansPrismaRepository },
    {
      provide: ACCOUNT_ADMIN_REPOSITORY,
      useClass: AccountAdminPrismaRepository,
    },
    { provide: AI_USAGE_REPOSITORY, useClass: AiUsagePrismaRepository },
    {
      provide: SYSTEM_NOTICES_REPOSITORY,
      useClass: SystemNoticesPrismaRepository,
    },
  ],
  exports: [PlansService],
})
export class PlatformSystemModule {}
