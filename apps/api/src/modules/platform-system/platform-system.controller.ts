import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AiUsageReport,
  OrgSubscriptionView,
  OverviewTrendPoint,
  Paginated,
  PlanView,
  PlatformAccountDetail,
  PlatformAccountListItem,
  PlatformOrgDetail,
  PlatformOrgListItem,
  SystemNoticeView,
  SystemOverview,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AccountAdminService } from './account-admin.service';
import { AiUsageService } from './ai-usage.service';
import { OrgAdminService } from './org-admin.service';
import { OverviewService } from './overview.service';
import {
  AiUsageQueryDto,
  AssignPlanDto,
  CreatePlanDto,
  OverviewTrendQueryDto,
  PlatformAccountQueryDto,
  PlatformOrgQueryDto,
  SaveSystemNoticeDto,
  SuspendDto,
  UpdatePlanDto,
} from './platform-system.dto';
import { PlansService } from './plans.service';
import { SystemNoticesService } from './system-notices.service';

/**
 * Quản trị hệ thống (E16, F67–F72) cho đội vận hành Classail. Mọi route chỉ dành cho quản trị nền tảng; service kiểm
 * quyền. Controller chỉ khai báo route và gọi đúng một hàm service. Endpoint: docs/backend/rest-api.md, mục
 * Quản trị hệ thống.
 */
@ApiTags('platform-system')
@Controller('platform-admin')
export class PlatformSystemController {
  constructor(
    private readonly overviewService: OverviewService,
    private readonly orgs: OrgAdminService,
    private readonly plans: PlansService,
    private readonly accounts: AccountAdminService,
    private readonly ai: AiUsageService,
    private readonly notices: SystemNoticesService,
  ) {}

  // ---------- F67 Tổng quan ----------

  @Get('overview')
  @ApiOperation({ summary: 'Tổng quan hệ thống (RB-115)' })
  overview(@CurrentUser() user: AuthUser): Promise<SystemOverview> {
    return this.overviewService.overview(user);
  }

  @Get('overview/trends')
  @ApiOperation({ summary: 'Xu hướng theo ngày (RB-115)' })
  trends(
    @CurrentUser() user: AuthUser,
    @Query() query: OverviewTrendQueryDto,
  ): Promise<OverviewTrendPoint[]> {
    return this.overviewService.trends(user, query);
  }

  // ---------- F68 Tổ chức ----------

  @Get('organizations')
  @ApiOperation({ summary: 'Danh sách tổ chức (RB-116)' })
  listOrgs(
    @CurrentUser() user: AuthUser,
    @Query() query: PlatformOrgQueryDto,
  ): Promise<Paginated<PlatformOrgListItem>> {
    return this.orgs.list(user, query);
  }

  @Get('organizations/:orgId')
  @ApiOperation({ summary: 'Chi tiết tổ chức, chỉ số đếm (RB-116)' })
  getOrg(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<PlatformOrgDetail> {
    return this.orgs.get(user, orgId);
  }

  @Post('organizations/:orgId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tạm khoá tổ chức (RB-116)' })
  suspendOrg(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: SuspendDto,
  ): Promise<PlatformOrgDetail> {
    return this.orgs.suspend(user, orgId, dto);
  }

  @Post('organizations/:orgId/unsuspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mở khoá tổ chức (RB-116)' })
  unsuspendOrg(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<PlatformOrgDetail> {
    return this.orgs.unsuspend(user, orgId);
  }

  // ---------- F69 Gói dịch vụ ----------

  @Get('plans')
  @ApiOperation({ summary: 'Danh mục gói (RB-117)' })
  listPlans(@CurrentUser() user: AuthUser): Promise<PlanView[]> {
    return this.plans.listPlans(user);
  }

  @Post('plans')
  @ApiOperation({ summary: 'Tạo gói (RB-117)' })
  createPlan(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePlanDto,
  ): Promise<PlanView> {
    return this.plans.createPlan(user, dto);
  }

  @Patch('plans/:planId')
  @ApiOperation({ summary: 'Sửa gói, ngừng bán (RB-117)' })
  updatePlan(
    @CurrentUser() user: AuthUser,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: UpdatePlanDto,
  ): Promise<PlanView> {
    return this.plans.updatePlan(user, planId, dto);
  }

  @Post('organizations/:orgId/subscriptions')
  @ApiOperation({ summary: 'Gán, gia hạn, đổi gói của tổ chức (RB-117)' })
  assignPlan(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: AssignPlanDto,
  ): Promise<OrgSubscriptionView> {
    return this.plans.assignPlan(user, orgId, dto);
  }

  // ---------- F70 Tài khoản ----------

  @Get('accounts')
  @ApiOperation({ summary: 'Tra cứu tài khoản (RB-118)' })
  listAccounts(
    @CurrentUser() user: AuthUser,
    @Query() query: PlatformAccountQueryDto,
  ): Promise<Paginated<PlatformAccountListItem>> {
    return this.accounts.list(user, query);
  }

  @Get('accounts/:accountId')
  @ApiOperation({ summary: 'Chi tiết tài khoản (RB-118)' })
  getAccount(
    @CurrentUser() user: AuthUser,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<PlatformAccountDetail> {
    return this.accounts.get(user, accountId);
  }

  @Post('accounts/:accountId/subscriptions')
  @ApiOperation({ summary: 'Gán, gia hạn, đổi gói cá nhân (RB-125)' })
  assignPersonalPlan(
    @CurrentUser() user: AuthUser,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() dto: AssignPlanDto,
  ): Promise<OrgSubscriptionView> {
    return this.plans.assignPersonalPlan(user, accountId, dto);
  }

  @Post('accounts/:accountId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Khoá tài khoản (RB-118)' })
  suspendAccount(
    @CurrentUser() user: AuthUser,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() dto: SuspendDto,
  ): Promise<PlatformAccountDetail> {
    return this.accounts.suspend(user, accountId, dto);
  }

  @Post('accounts/:accountId/unsuspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mở khoá tài khoản (RB-118)' })
  unsuspendAccount(
    @CurrentUser() user: AuthUser,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<PlatformAccountDetail> {
    return this.accounts.unsuspend(user, accountId);
  }

  @Post('accounts/:accountId/classes/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tạm khoá các lớp của tài khoản (RB-124)' })
  suspendAccountClasses(
    @CurrentUser() user: AuthUser,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() dto: SuspendDto,
  ): Promise<PlatformAccountDetail> {
    return this.accounts.suspendClasses(user, accountId, dto);
  }

  @Post('accounts/:accountId/classes/unsuspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mở khoá các lớp của tài khoản (RB-124)' })
  unsuspendAccountClasses(
    @CurrentUser() user: AuthUser,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<PlatformAccountDetail> {
    return this.accounts.unsuspendClasses(user, accountId);
  }

  // ---------- F71 AI ----------

  @Get('ai-usage')
  @ApiOperation({ summary: 'Lượt gọi AI và chi phí (RB-119)' })
  aiUsage(
    @CurrentUser() user: AuthUser,
    @Query() query: AiUsageQueryDto,
  ): Promise<AiUsageReport> {
    return this.ai.report(user, query);
  }

  // ---------- F72 Thông báo hệ thống ----------

  @Get('notices')
  @ApiOperation({ summary: 'Danh sách thông báo hệ thống (RB-120)' })
  listNotices(@CurrentUser() user: AuthUser): Promise<SystemNoticeView[]> {
    return this.notices.list(user);
  }

  @Post('notices')
  @ApiOperation({ summary: 'Tạo thông báo hệ thống (RB-120)' })
  createNotice(
    @CurrentUser() user: AuthUser,
    @Body() dto: SaveSystemNoticeDto,
  ): Promise<SystemNoticeView> {
    return this.notices.create(user, dto);
  }

  @Patch('notices/:noticeId')
  @ApiOperation({ summary: 'Sửa thông báo hệ thống (RB-120)' })
  updateNotice(
    @CurrentUser() user: AuthUser,
    @Param('noticeId', ParseUUIDPipe) noticeId: string,
    @Body() dto: SaveSystemNoticeDto,
  ): Promise<SystemNoticeView> {
    return this.notices.update(user, noticeId, dto);
  }

  @Delete('notices/:noticeId')
  @ApiOperation({ summary: 'Gỡ thông báo hệ thống, giữ lịch sử (RB-120)' })
  removeNotice(
    @CurrentUser() user: AuthUser,
    @Param('noticeId', ParseUUIDPipe) noticeId: string,
  ): Promise<SystemNoticeView> {
    return this.notices.remove(user, noticeId);
  }
}
