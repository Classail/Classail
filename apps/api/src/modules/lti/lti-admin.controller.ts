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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { LtiAdminState, LtiPlatformView } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { LtiAdminService } from './lti-admin.service';
import { SaveLtiPlatformDto, UpdateLtiSettingsDto } from './lti.dto';

/**
 * Quản trị tích hợp LMS trong apps/admin (F95): công tắc chung và danh sách LMS. Chỉ quản trị nền tảng; service kiểm
 * quyền. Endpoint: docs/backend/rest-api.md, mục Tích hợp LMS.
 */
@ApiTags('lti')
@Controller('platform-admin/lti')
export class LtiAdminController {
  constructor(private readonly admin: LtiAdminService) {}

  @Get()
  @ApiOperation({ summary: 'Công tắc, địa chỉ của Classail và danh sách LMS' })
  state(@CurrentUser() user: AuthUser): Promise<LtiAdminState> {
    return this.admin.state(user);
  }

  @Patch()
  @ApiOperation({ summary: 'Bật hay tắt tích hợp LMS' })
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateLtiSettingsDto,
  ): Promise<LtiAdminState> {
    return this.admin.updateSettings(user, dto);
  }

  @Post('platforms')
  @ApiOperation({ summary: 'Thêm LMS' })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: SaveLtiPlatformDto,
  ): Promise<LtiPlatformView> {
    return this.admin.create(user, dto);
  }

  @Patch('platforms/:platformId')
  @ApiOperation({ summary: 'Sửa, bật, tắt hay xác minh một LMS' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('platformId', ParseUUIDPipe) platformId: string,
    @Body() dto: SaveLtiPlatformDto,
  ): Promise<LtiPlatformView> {
    return this.admin.update(user, platformId, dto);
  }

  @Delete('platforms/:platformId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Xoá LMS (kèm ghép người dùng, liên kết hoạt động)',
  })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('platformId', ParseUUIDPipe) platformId: string,
  ): Promise<void> {
    return this.admin.remove(user, platformId);
  }
}
