import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { InvitationView, MeResponse } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { SetActiveOrganizationDto, UpdateMeDto } from './accounts.dto';
import { AccountsService } from './accounts.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Accounts, notifications.
 * Thông báo (/me/notifications) nằm ở mô-đun notifications.
 */
@ApiTags('accounts')
@Controller('me')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Hồ sơ, tổ chức, vai trò và giao diện được dùng (C-07, RB-43, RB-46)',
  })
  getMe(@CurrentUser() user: AuthUser): Promise<MeResponse> {
    return this.accounts.getMe(user);
  }

  @Patch()
  @ApiOperation({ summary: 'Đổi tên hiển thị (C-07, BR-TEA-01)' })
  updateMe(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMeDto,
  ): Promise<MeResponse> {
    return this.accounts.updateMe(user, dto);
  }

  @Put('active-organization')
  @ApiOperation({
    summary:
      'Chọn tổ chức đang làm việc, chỉ tổ chức đã tham gia (C-07, RB-31)',
  })
  setActiveOrganization(
    @CurrentUser() user: AuthUser,
    @Body() dto: SetActiveOrganizationDto,
  ): Promise<MeResponse> {
    return this.accounts.setActiveOrganization(user, dto);
  }

  @Get('invitations')
  @ApiOperation({
    summary:
      'Lời mời đang chờ gửi tới tôi, kèm cờ hết hạn (N-01, BR-ORG-04, RB-32)',
  })
  listInvitations(@CurrentUser() user: AuthUser): Promise<InvitationView[]> {
    return this.accounts.listInvitations(user);
  }
}
