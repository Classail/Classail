import {
  Body,
  type CallHandler,
  Controller,
  Delete,
  type ExecutionContext,
  Get,
  HttpCode,
  HttpStatus,
  type NestInterceptor,
  Patch,
  PayloadTooLargeException,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AVATAR_MAX_BYTES } from '@classail/contracts';
import { catchError, throwError } from 'rxjs';
import type {
  AccountDeletionCheck,
  AccountExport,
  InvitationView,
  MeResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AllowWithoutTerms } from '../../common/auth/public.decorator';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AppError } from '../../common/errors/app-error';
import { RateLimit } from '../../common/http/rate-limit';
import {
  AcceptTermsDto,
  AvatarImageQueryDto,
  DeleteAccountDto,
  SetActiveOrganizationDto,
  UpdateAvatarDto,
  UpdateMeDto,
  UpdatePreferencesDto,
  type UploadedAvatarFile,
} from './accounts.dto';
import { AccountsService } from './accounts.service';
import { AVATAR_INVALID_MESSAGE } from './avatar.image-store';

// Dừng nhận ngay khi vượt 2 MB và đổi lỗi của multer thành 422 tiếng Việt, như ảnh bìa quiz (RB-151).
const avatarUpload = FileInterceptor('file', {
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
});
const avatarTooLarge: NestInterceptor = {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? new AppError('ACCOUNT_AVATAR_INVALID', AVATAR_INVALID_MESSAGE)
              : error,
          ),
        ),
      );
  },
};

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

  @Put('avatar')
  @ApiOperation({
    summary: 'Chọn ảnh có sẵn hoặc dùng lại ảnh Google/Microsoft (RB-150)',
  })
  updateAvatar(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAvatarDto,
  ): Promise<MeResponse> {
    return this.accounts.updateAvatar(user, dto);
  }

  @RateLimit('uploadAvatar')
  @Put('avatar/image')
  @UseInterceptors(avatarTooLarge, avatarUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'JPEG, PNG hoặc WebP, tối đa 2 MB',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Tải ảnh đại diện lên, thay và xoá ảnh cũ (RB-150, RB-151)',
  })
  putAvatarImage(
    @CurrentUser() user: AuthUser,
    @Query() query: AvatarImageQueryDto,
    @UploadedFile() file: UploadedAvatarFile | undefined,
  ): Promise<MeResponse> {
    return this.accounts.putAvatarImage(user, file, query.source);
  }

  @Delete('avatar')
  @ApiOperation({
    summary: 'Gỡ ảnh đại diện, về chữ cái đầu của tên (RB-150)',
  })
  removeAvatar(@CurrentUser() user: AuthUser): Promise<MeResponse> {
    return this.accounts.removeAvatar(user);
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
