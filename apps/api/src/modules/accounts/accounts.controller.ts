import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AccountDeletionCheck,
  AccountExport,
  InvitationView,
  MeResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AllowWithoutTerms } from '../../common/auth/public.decorator';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RateLimit } from '../../common/http/rate-limit';
import {
  AcceptTermsDto,
  DeleteAccountDto,
  SetActiveOrganizationDto,
  UpdateMeDto,
  UpdatePreferencesDto,
} from './accounts.dto';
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
  @AllowWithoutTerms()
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

  @Patch('preferences')
  @ApiOperation({
    summary:
      'Lưu lựa chọn cá nhân: giao diện Sáng, Tối, Theo máy (RB-97), ngôn ngữ Việt, Anh (RB-96)',
  })
  updatePreferences(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePreferencesDto,
  ): Promise<MeResponse> {
    return this.accounts.updatePreferences(user, dto);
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

  @Post('terms-acceptance')
  @AllowWithoutTerms()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đồng ý điều khoản phiên bản hiện hành (RB-62, F36)',
  })
  acceptTerms(
    @CurrentUser() user: AuthUser,
    @Body() dto: AcceptTermsDto,
  ): Promise<MeResponse> {
    return this.accounts.acceptTerms(user, dto);
  }

  @Get('deletion-check')
  @AllowWithoutTerms()
  @ApiOperation({
    summary: 'Có xoá được tài khoản không và lý do chặn (C-07, RB-65, F36)',
  })
  checkDeletion(@CurrentUser() user: AuthUser): Promise<AccountDeletionCheck> {
    return this.accounts.checkDeletion(user);
  }

  @Delete()
  @AllowWithoutTerms()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Xoá tài khoản của tôi, xác nhận bằng email (C-07, RB-63 đến RB-65, F36)',
  })
  deleteMe(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeleteAccountDto,
  ): Promise<void> {
    return this.accounts.deleteMe(user, dto);
  }

  @RateLimit('exportData')
  @Get('export')
  @AllowWithoutTerms()
  @ApiOperation({ summary: 'Tải dữ liệu của tôi (C-07, RB-66, F36)' })
  exportMyData(@CurrentUser() user: AuthUser): Promise<AccountExport> {
    return this.accounts.exportMyData(user);
  }
}
