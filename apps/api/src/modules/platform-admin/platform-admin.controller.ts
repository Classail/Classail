import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AuditLogEntry,
  ModerationQueueItem,
  Paginated,
  PlatformQuizView,
  ReportQueueItem,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { PageQueryDto } from '../../common/http/pagination.dto';
import { AuditLogQueryDto, PlatformDecisionDto } from './platform-admin.dto';
import { PlatformAdminService } from './platform-admin.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Quản trị nền tảng (F52).
 */
@ApiTags('platform-admin')
@Controller('platform-admin')
export class PlatformAdminController {
  constructor(private readonly admin: PlatformAdminService) {}

  @Get('moderation-queue')
  @ApiOperation({
    summary: 'Hàng chờ duyệt: quiz AI nghi ngờ hoặc lỗi (RB-98, RB-99)',
  })
  moderationQueue(
    @CurrentUser() user: AuthUser,
    @Query() query: PageQueryDto,
  ): Promise<Paginated<ModerationQueueItem>> {
    return this.admin.moderationQueue(user, query);
  }

  @Get('report-queue')
  @ApiOperation({
    summary: 'Hàng báo cáo vi phạm chưa xử lý (RB-67, RB-98)',
  })
  reportQueue(
    @CurrentUser() user: AuthUser,
    @Query() query: PageQueryDto,
  ): Promise<Paginated<ReportQueueItem>> {
    return this.admin.reportQueue(user, query);
  }

  @Get('quizzes/:quizId')
  @ApiOperation({
    summary: 'Nội dung quiz, lịch sử kiểm duyệt và báo cáo (RB-98)',
  })
  getQuiz(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<PlatformQuizView> {
    return this.admin.getQuiz(user, quizId);
  }

  @Post('moderations/:moderationId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Duyệt cho công khai (RB-98, RB-99)' })
  approve(
    @CurrentUser() user: AuthUser,
    @Param('moderationId', ParseUUIDPipe) moderationId: string,
  ): Promise<PlatformQuizView> {
    return this.admin.approve(user, moderationId);
  }

  @Post('moderations/:moderationId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Từ chối kèm lý do gửi chủ quiz; quiz về riêng tư (RB-98, RB-99)',
  })
  reject(
    @CurrentUser() user: AuthUser,
    @Param('moderationId', ParseUUIDPipe) moderationId: string,
    @Body() dto: PlatformDecisionDto,
  ): Promise<PlatformQuizView> {
    return this.admin.reject(user, moderationId, dto);
  }

  @Post('quizzes/:quizId/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ẩn quiz khỏi trang công khai (RB-68)' })
  hide(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: PlatformDecisionDto,
  ): Promise<PlatformQuizView> {
    return this.admin.hide(user, quizId, dto);
  }

  @Post('quizzes/:quizId/unhide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bỏ ẩn quiz (RB-68)' })
  unhide(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<PlatformQuizView> {
    return this.admin.unhide(user, quizId);
  }

  @Post('quizzes/:quizId/reports/dismiss')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Bỏ qua báo cáo không vi phạm, quiz giữ nguyên (RB-98)',
  })
  dismissReports(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<PlatformQuizView> {
    return this.admin.dismissReports(user, quizId);
  }

  @Get('audit-logs')
  @ApiOperation({
    summary:
      'Nhật ký thao tác: lọc hành động, tổ chức, khoảng thời gian (RB-69)',
  })
  auditLogs(
    @CurrentUser() user: AuthUser,
    @Query() query: AuditLogQueryDto,
  ): Promise<Paginated<AuditLogEntry>> {
    return this.admin.auditLogs(user, query);
  }
}
