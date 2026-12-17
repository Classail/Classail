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
  ActivationView,
  InvitationView,
  InviteResponse,
  MemberView,
  OrganizationView,
  OrgPlanUsage,
  Paginated,
  ResendActivationResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  ActivateDto,
  CreateOrganizationDto,
  InviteDto,
  MemberQueryDto,
  ResendActivationDto,
  UpdateMemberDto,
  UpdateOrganizationDto,
} from './organizations.dto';
import { OrganizationsService } from './organizations.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Organizations.
 * Ba nhóm đường dẫn (organizations, invitations, activations) nên @Controller() để trống, đường dẫn đầy đủ ở từng route.
 */
@ApiTags('organizations')
@Controller()
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Post('organizations')
  @CreatedLocation('/organizations')
  @ApiOperation({
    summary:
      'Đăng ký tổ chức; tài khoản thành tài khoản quản trị (A-01, BR-ORG-01, RB-44)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateOrganizationDto,
  ): Promise<OrganizationView> {
    return this.organizations.create(user, dto);
  }

  @Get('organizations/:orgId')
  @ApiOperation({ summary: 'Thông tin tổ chức (A-02, RB-43)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganizationView> {
    return this.organizations.get(user, orgId);
  }

  @Get('organizations/:orgId/plan')
  @ApiOperation({
    summary:
      'Gói dịch vụ, trạng thái gói và mức đã dùng của tổ chức (A-02, RB-117)',
  })
  plan(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrgPlanUsage> {
    return this.organizations.plan(user, orgId);
  }

  @Patch('organizations/:orgId')
  @ApiOperation({ summary: 'Sửa tên, tên miền (A-02)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: UpdateOrganizationDto,
  ): Promise<OrganizationView> {
    return this.organizations.update(user, orgId, dto);
  }

  @Get('organizations/:orgId/members')
  @ApiOperation({
    summary: 'Thành viên và lời mời, lọc role, status, q (A-02, BR-ORG-03)',
  })
  listMembers(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: MemberQueryDto,
  ): Promise<Paginated<MemberView>> {
    return this.organizations.listMembers(user, orgId, query);
  }

  @Patch('organizations/:orgId/members/:memberId')
  @ApiOperation({
    summary: 'Đổi vai trò giữa Giảng viên và Người học (A-02, RB-44)',
  })
  changeMemberRole(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberDto,
  ): Promise<MemberView> {
    return this.organizations.changeMemberRole(user, orgId, memberId, dto);
  }

  @Delete('organizations/:orgId/members/:memberId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Loại khỏi tổ chức, không xoá dữ liệu của họ (A-02, RB-34, RB-44)',
  })
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<void> {
    return this.organizations.removeMember(user, orgId, memberId);
  }

  @Post('organizations/:orgId/invitations/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Xem trước từng email: TH1, TH2, bỏ qua, không mời được (A-03, BR-ORG-02)',
  })
  previewInvitations(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: InviteDto,
  ): Promise<InviteResponse> {
    return this.organizations.previewInvitations(user, orgId, dto);
  }

  @Post('organizations/:orgId/invitations')
  @ApiOperation({
    summary:
      'Gửi lời mời cho nhiều email, trả kết quả từng email (A-03, RB-32, RB-44)',
  })
  invite(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: InviteDto,
  ): Promise<InviteResponse> {
    return this.organizations.invite(user, orgId, dto);
  }

  @Post('organizations/:orgId/members/:memberId/resend-invitation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gửi lại hoặc mời lại (A-02, RB-32)' })
  resendInvitation(
    @CurrentUser() user: AuthUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<MemberView> {
    return this.organizations.resendInvitation(user, orgId, memberId);
  }

  @Get('invitations/:memberId')
  @ApiOperation({ summary: 'Chi tiết lời mời cho người nhận (I-01)' })
  getInvitation(
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<InvitationView> {
    return this.organizations.getInvitation(user, memberId);
  }

  @Post('invitations/:memberId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Chấp nhận lời mời (I-01, RB-33, RB-44)' })
  acceptInvitation(
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<InvitationView> {
    return this.organizations.acceptInvitation(user, memberId);
  }

  @Post('invitations/:memberId/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Từ chối lời mời (I-01, RB-33)' })
  declineInvitation(
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<InvitationView> {
    return this.organizations.declineInvitation(user, memberId);
  }

  // Hai route kích hoạt không dùng người đăng nhập: token trong liên kết xác định lời mời.
  @Public()
  @Get('activations/:token')
  @ApiOperation({
    summary: 'Kiểm tra liên kết kích hoạt còn hạn (I-02, RB-32)',
  })
  getActivation(@Param('token') token: string): Promise<ActivationView> {
    return this.organizations.getActivation(token);
  }

  @Public()
  @Post('activations/:token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Đặt tên, mật khẩu, kích hoạt tài khoản TH2 (I-02, BR-ORG-04, RB-33)',
  })
  activate(
    @Param('token') token: string,
    @Body() dto: ActivateDto,
  ): Promise<InvitationView> {
    return this.organizations.activate(token, dto);
  }

  @Public()
  @RateLimit('resendEmail')
  @Post('activations/resend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gửi lại email kích hoạt cho sinh viên/người dùng TH2 (I-02, F12)',
  })
  resendActivation(
    @Body() dto: ResendActivationDto,
  ): Promise<ResendActivationResponse> {
    return this.organizations.resendActivationByEmail(dto.email);
  }

  @Public()
  @RateLimit('resendEmail')
  @Post('activations/:token/resend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Gửi lại email kích hoạt khi link kích hoạt đã hết hạn (I-02, F12)',
  })
  resendActivationByToken(
    @Param('token') token: string,
  ): Promise<ResendActivationResponse> {
    return this.organizations.resendActivationByToken(token);
  }
}
