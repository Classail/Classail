import {
  All,
  Body,
  Catch,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Redirect,
  Req,
  UseFilters,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import {
  ApiConsumes,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type {
  LtiDeepLinkInfo,
  LtiDeepLinkResponse,
  LtiLaunchOpenResult,
  LtiLaunchPreview,
  LtiTicketResult,
  MyLtiPlatformView,
  MyLtiState,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { AppError } from '../../common/errors/app-error';
import { RateLimit } from '../../common/http/rate-limit';
import { LtiAdminService } from './lti-admin.service';
import {
  LtiDeepLinkResponseDto,
  LtiLaunchOpenDto,
  LtiLaunchPreviewDto,
  LtiTicketDto,
  SaveMyLtiPlatformDto,
} from './lti.dto';
import { LtiService } from './lti.service';

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);

/**
 * LMS gọi /lti/login và /lti/launch bằng trình duyệt (form POST, chuyển hướng) nên lỗi trả trang HTML tiếng Việt
 * thay vì JSON. Lỗi vẫn đi qua bộ giới hạn tần suất trước khi tới đây.
 */
@Catch()
class LtiHtmlErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('LtiHtmlErrorFilter');

  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = e instanceof AppError ? e.status : 500;
    if (!(e instanceof AppError)) this.logger.error(e);
    const message =
      e instanceof AppError && e.detail
        ? e.detail
        : 'Không mở được Classail từ LMS. Thử lại sau.';
    res
      .status(status)
      .type('html')
      .send(
        `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Classail</title>` +
          `<body style="font-family:system-ui;max-width:40rem;margin:4rem auto;padding:0 1rem">` +
          `<h1 style="font-size:1.25rem">Không mở được Classail</h1><p>${escapeHtml(message)}</p></body></html>`,
      );
  }
}

/**
 * Tích hợp LMS qua LTI 1.3 (F95, ADR-0013). Route mở cho LMS (login, launch, jwks), route cho trang /lti/* của web, và
 * LMS của tôi (F96, RB-136). Quản trị LMS và công tắc: lti-admin.controller.ts. Endpoint: docs/backend/rest-api.md, mục Tích hợp LMS.
 */
@ApiTags('lti')
@Controller('lti')
export class LtiController {
  constructor(
    private readonly lti: LtiService,
    private readonly platforms: LtiAdminService,
  ) {}

  @Public()
  @Get('jwks')
  @ApiOperation({ summary: 'JWKS công khai của Classail (LMS kiểm chữ ký)' })
  jwks() {
    return this.lti.jwks();
  }

  @Public()
  @Get('jwks/:keyId')
  @ApiOperation({
    summary: 'JWKS riêng của một người tự khai báo LMS (LMS kiểm chữ ký)',
  })
  ownerJwks(@Param('keyId') keyId: string) {
    return this.lti.ownerJwks(keyId);
  }

  /** LMS gửi OIDC initiation bằng GET hoặc POST form. */
  @Public()
  @All('login')
  @ApiExcludeEndpoint()
  @RateLimit('ltiLaunch')
  @UseFilters(LtiHtmlErrorFilter)
  @Redirect()
  async login(@Req() req: Request) {
    const params = { ...req.query, ...(req.body ?? {}) } as Record<
      string,
      unknown
    >;
    return { url: await this.lti.buildAuthRedirect(params), statusCode: 302 };
  }

  @Public()
  @Post('launch')
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOperation({
    summary:
      'LMS gửi id_token (form POST); chuyển tới web /lti/launch#t=<vé> hoặc #l=<mã>, lỗi trả trang HTML',
  })
  @RateLimit('ltiLaunch')
  @UseFilters(LtiHtmlErrorFilter)
  @Redirect()
  async launch(
    @Body() body: { id_token?: string; state?: string; error?: string },
  ) {
    if (body?.error)
      throw new AppError(
        'UNAUTHENTICATED',
        `LMS trả lỗi đăng nhập: ${String(body.error)}.`,
      );
    return {
      url: await this.lti.handleLaunch(body?.id_token ?? '', body?.state ?? ''),
      statusCode: 302,
    };
  }

  @Public()
  @Post('tickets/redeem')
  @HttpCode(200)
  @RateLimit('ltiLaunch')
  @ApiOperation({
    summary: 'Đổi vé một lần lấy phiên đăng nhập (trang /lti/launch)',
  })
  redeem(@Body() dto: LtiTicketDto): Promise<LtiTicketResult> {
    return this.lti.redeem(dto.ticket);
  }

  @Post('launches/preview')
  @HttpCode(200)
  @RateLimit('ltiLaunch')
  @ApiOperation({
    summary: 'Lần mở từ LMS tự khai báo: nội dung màn xác nhận nối tài khoản',
  })
  previewLaunch(
    @CurrentUser() user: AuthUser,
    @Body() dto: LtiLaunchPreviewDto,
  ): Promise<LtiLaunchPreview> {
    return this.lti.previewLaunch(user, dto.launch);
  }

  @Post('launches/open')
  @HttpCode(200)
  @RateLimit('ltiLaunch')
  @ApiOperation({
    summary: 'Nối tài khoản đang đăng nhập (lần đầu) rồi vào bài từ LMS',
  })
  openLaunch(
    @CurrentUser() user: AuthUser,
    @Body() dto: LtiLaunchOpenDto,
  ): Promise<LtiLaunchOpenResult> {
    return this.lti.openLaunch(user, dto);
  }

  @Get('platforms')
  @ApiOperation({ summary: 'LMS của tôi, địa chỉ của Classail để dán vào LMS' })
  myPlatforms(@CurrentUser() user: AuthUser): Promise<MyLtiState> {
    return this.platforms.myState(user);
  }

  @Post('platforms')
  @RateLimit('saveLms')
  @ApiOperation({ summary: 'Khai báo LMS của mình (cần gói Cá nhân Pro)' })
  createPlatform(
    @CurrentUser() user: AuthUser,
    @Body() dto: SaveMyLtiPlatformDto,
  ): Promise<MyLtiPlatformView> {
    return this.platforms.createMine(user, dto);
  }

  @Patch('platforms/:platformId')
  @RateLimit('saveLms')
  @ApiOperation({ summary: 'Sửa, bật hay tắt LMS của mình' })
  updatePlatform(
    @CurrentUser() user: AuthUser,
    @Param('platformId', ParseUUIDPipe) platformId: string,
    @Body() dto: SaveMyLtiPlatformDto,
  ): Promise<MyLtiPlatformView> {
    return this.platforms.updateMine(user, platformId, dto);
  }

  @Delete('platforms/:platformId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Xoá LMS của mình (kèm ghép người dùng, liên kết hoạt động)',
  })
  removePlatform(
    @CurrentUser() user: AuthUser,
    @Param('platformId', ParseUUIDPipe) platformId: string,
  ): Promise<void> {
    return this.platforms.removeMine(user, platformId);
  }

  @Get('deep-links/:id')
  @ApiOperation({ summary: 'Ngữ cảnh hộp chọn nội dung (giảng viên đã mở)' })
  deepLink(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<LtiDeepLinkInfo> {
    return this.lti.getDeepLink(id, user);
  }

  @Post('deep-links/:id/response')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Chọn bài giao, ký phản hồi Deep Linking gửi về LMS',
  })
  respondDeepLink(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: LtiDeepLinkResponseDto,
  ): Promise<LtiDeepLinkResponse> {
    return this.lti.respondDeepLink(id, user, dto.assignmentId);
  }
}
