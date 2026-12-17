import {
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type {
  ActivityReport,
  ActivityView,
  HistoryItem,
  LeaderboardView,
  Paginated,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { PARTICIPANT_TOKEN_HEADER } from '../../common/auth/participant-token.decorator';
import { Public } from '../../common/auth/public.decorator';
import { ActivityQueryDto, HistoryQueryDto } from './reports.dto';
import { ReportsService } from './reports.service';

const CSV_CONTENT_TYPE = 'text/csv; charset=utf-8';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Reports (E7, SCRUM-95).
 * Route thuộc nhiều tài nguyên (activities, live-sessions, assignments, me) nên @Controller() không có tiền tố.
 */
@ApiTags('reports')
@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('activities')
  @ApiOperation({
    summary:
      'Danh sách hoạt động của tôi: live và bài giao, lọc type (T-10, BR-TEA-08)',
  })
  listActivities(
    @CurrentUser() user: AuthUser,
    @Query() query: ActivityQueryDto,
  ): Promise<Paginated<ActivityView>> {
    return this.reports.listActivities(user, query);
  }

  @Public()
  @Get('live-sessions/:sessionId/leaderboard')
  @ApiHeader({
    name: PARTICIPANT_TOKEN_HEADER,
    required: false,
    description: 'Người chơi: token nhận khi vào phòng. Chủ phiên dùng Bearer.',
  })
  @ApiOperation({
    summary:
      'Bảng xếp hạng cuối phiên: chủ phiên thấy toàn bộ, người chơi thấy top 10 và hạng mình (T-07, G-05, RB-28, RB-29)',
  })
  getLeaderboard(
    @CurrentUser() user: AuthUser | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Headers(PARTICIPANT_TOKEN_HEADER) participantToken?: string,
  ): Promise<LeaderboardView> {
    return this.reports.getLeaderboard(user, sessionId, participantToken);
  }

  @Get('live-sessions/:sessionId/report')
  @ApiOperation({
    summary:
      'Báo cáo phiên live: từng người, từng câu, chế độ chuyển câu (T-09, RB-17, RB-18, BR-TEA-08)',
  })
  getLiveReport(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<ActivityReport> {
    return this.reports.getLiveReport(user, sessionId);
  }

  @Get('assignments/:assignmentId/report')
  @ApiOperation({
    summary:
      'Báo cáo bài giao: lượt chốt, tỷ lệ đúng từng câu (T-09, RB-17, RB-30)',
  })
  getAssignmentReport(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ): Promise<ActivityReport> {
    return this.reports.getAssignmentReport(user, assignmentId);
  }

  @Get('live-sessions/:sessionId/report.csv')
  @Header('Content-Type', CSV_CONTENT_TYPE)
  @Header('Content-Disposition', 'attachment; filename="bao-cao-live.csv"')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary: 'Xuất CSV báo cáo phiên live (T-09, RB-17, RB-18, RB-29)',
  })
  exportLiveReportCsv(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<string> {
    return this.reports.exportLiveReportCsv(user, sessionId);
  }

  @Get('assignments/:assignmentId/report.csv')
  @Header('Content-Type', CSV_CONTENT_TYPE)
  @Header('Content-Disposition', 'attachment; filename="bao-cao-bai-giao.csv"')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary: 'Xuất CSV báo cáo bài giao (T-09, RB-17, RB-29, RB-30)',
  })
  exportAssignmentReportCsv(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ): Promise<string> {
    return this.reports.exportAssignmentReportCsv(user, assignmentId);
  }

  @Get('me/history')
  @ApiOperation({
    summary: 'Lịch sử làm bài và live của tôi (S-09, RB-16, RB-30)',
  })
  listHistory(
    @CurrentUser() user: AuthUser,
    @Query() query: HistoryQueryDto,
  ): Promise<Paginated<HistoryItem>> {
    return this.reports.listHistory(user, query);
  }
}
