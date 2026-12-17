import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type {
  AcceptedAnswerRegradeResult,
  CreateLiveResponse,
  JoinLiveResponse,
  LiveAnswerResponse,
  LiveAvatarCatalog,
  LiveHostView,
  LiveParticipantResult,
  LiveRoomLookup,
  ParticipantStateView,
  ParticipantView,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ParticipantToken } from '../../common/auth/participant-token.decorator';
import { Public } from '../../common/auth/public.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  AddLiveAcceptedAnswerDto,
  CreateLiveDto,
  JoinLiveDto,
  ModerateLiveAnswerDto,
  LiveAnswerDto,
  LiveRoomParamsDto,
  NextQuestionDto,
  UpdateLiveDto,
  UpdateParticipantDto,
} from './live.dto';
import { LiveService } from './live.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng hoặc token người chơi và gọi đúng một
 * hàm service. Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Live.
 * Route của người chơi là @Public(): khách xác thực bằng header X-Participant-Token (@ParticipantToken()).
 */
@ApiTags('live')
@Controller()
export class LiveController {
  constructor(private readonly live: LiveService) {}

  @Public()
  @Get('live-avatars')
  @ApiOperation({
    summary:
      'Danh mục con vật, màu và phụ kiện cho nhân vật live (G-01, G-02, RB-35)',
  })
  getAvatarCatalog(): LiveAvatarCatalog {
    return this.live.getAvatarCatalog();
  }

  // ---------- Chủ phiên (giáo viên) ----------

  @Get('live-sessions/:sessionId/questions/:index/results')
  questionResults(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    return this.live.questionResults(user, sessionId, index);
  }

  @Post('live-sessions/:sessionId/questions/:index/accepted-answers')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Thêm đáp án chấp nhận cho câu điền của phiên đã kết thúc rồi chấm lại (RB-104)',
  })
  addAcceptedAnswer(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() dto: AddLiveAcceptedAnswerDto,
  ): Promise<AcceptedAnswerRegradeResult> {
    return this.live.addAcceptedAnswer(user, sessionId, index, dto);
  }

  @Patch('live-sessions/:sessionId/questions/:index/answers/:participantId')
  @HttpCode(HttpStatus.NO_CONTENT)
  moderateAnswer(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('index', ParseIntPipe) index: number,
    @Param('participantId', ParseUUIDPipe) participantId: string,
    @Body() dto: ModerateLiveAnswerDto,
  ) {
    return this.live.moderateAnswer(
      user,
      sessionId,
      index,
      participantId,
      dto.hidden,
    );
  }

  @Get('live-sessions/:sessionId/join-profile')
  getJoinProfile(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.live.getJoinProfile(user, sessionId);
  }

  @RateLimit('createLive')
  @Post('live-sessions')
  @CreatedLocation('/live-sessions')
  @ApiOperation({
    summary:
      'Tạo phiên live mở hoặc theo lớp, sinh PIN; live mở từ quiz công khai của người khác, bấm lại thì trả phòng CHỜ cũ với 200 (T-04, RB-04, RB-25, RB-38, RB-46, RB-128, RB-129)',
  })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateLiveDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CreateLiveResponse> {
    const created = await this.live.create(user, dto);
    // Trả lại phòng CHỜ cũ không phải tạo mới: 200, và RATE_LIMITS.createLive không tính lần này.
    if (created.resumed) res.status(HttpStatus.OK);
    return created;
  }

  @Get('live-sessions/:sessionId')
  @ApiOperation({
    summary:
      'Trạng thái cho màn host, câu hiện tại, serverTime (T-05 đến T-07, RB-16, RB-26)',
  })
  getHostView(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<LiveHostView> {
    return this.live.getHostView(user, sessionId);
  }

  @Patch('live-sessions/:sessionId')
  @ApiOperation({
    summary:
      'Cài đặt phiên: ẩn nhân vật mọi lúc; cách chuyển câu, thời gian mỗi câu, điểm tốc độ khi còn CHỜ (T-05, RB-42, RB-132)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: UpdateLiveDto,
  ): Promise<LiveHostView> {
    return this.live.update(user, sessionId, dto);
  }

  @Post('live-sessions/:sessionId/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Bắt đầu, cần ít nhất một người (T-05, RB-05, RB-07, RB-08)',
  })
  start(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<LiveHostView> {
    return this.live.start(user, sessionId);
  }

  @Post('live-sessions/:sessionId/next-question')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Chuyển câu ở chế độ giáo viên chuyển (T-06, RB-08, RB-27)',
  })
  nextQuestion(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: NextQuestionDto,
  ): Promise<LiveHostView> {
    return this.live.nextQuestion(user, sessionId, dto);
  }

  @Post('live-sessions/:sessionId/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kết thúc phiên (T-06, RB-05, RB-39)' })
  end(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<LiveHostView> {
    return this.live.end(user, sessionId);
  }

  @Get('live-sessions/:sessionId/participants')
  @ApiOperation({
    summary: 'Người trong sảnh và tiến độ (T-05, T-06, RB-38, RB-39)',
  })
  listParticipants(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<ParticipantView[]> {
    return this.live.listParticipants(user, sessionId);
  }

  // ---------- Người chơi (khách hoặc tài khoản) ----------

  @Public()
  @RateLimit('joinRoom')
  @Get('live-rooms/:pin')
  @ApiOperation({
    summary:
      'Tìm phòng theo PIN: không có, đang chờ, đã chạy, đã kết thúc (G-01, G-07, RB-06, RB-07)',
  })
  lookupRoom(@Param() params: LiveRoomParamsDto): Promise<LiveRoomLookup> {
    return this.live.lookupRoom(params.pin);
  }

  @Public()
  @RateLimit('joinRoom')
  @Post('live-sessions/:sessionId/participants')
  @ApiOperation({
    summary:
      'Vào phòng với tên và nhân vật, nhận participantToken (G-01, G-02, S-10, RB-22, RB-35, RB-40)',
  })
  join(
    @CurrentUser() user: AuthUser | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: JoinLiveDto,
  ): Promise<JoinLiveResponse> {
    return this.live.join(user, sessionId, dto);
  }

  @Public()
  @ApiSecurity('participant')
  @Get('live-sessions/:sessionId/participants/me')
  @ApiOperation({
    summary:
      'Trạng thái của tôi khi vào lại: câu hiện tại không có đáp án, serverTime (G-02 đến G-06, RB-16, RB-38, NFR-04)',
  })
  getMyState(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @ParticipantToken() token: string,
  ): Promise<ParticipantStateView> {
    return this.live.getMyState(sessionId, token);
  }

  @Public()
  @ApiSecurity('participant')
  @Get('live-sessions/:sessionId/participants/me/result')
  @ApiOperation({
    summary:
      'Kết quả từng câu của tôi sau khi phiên kết thúc, kèm đáp án đúng và giải thích (RB-16, RB-103)',
  })
  getMyResult(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @ParticipantToken() token: string,
  ): Promise<LiveParticipantResult> {
    return this.live.getMyResult(sessionId, token);
  }

  @Public()
  @ApiSecurity('participant')
  @Patch('live-sessions/:sessionId/participants/me')
  @ApiOperation({
    summary: 'Đổi nhân vật khi phòng còn CHỜ (G-02, RB-35, RB-36)',
  })
  updateMyAvatar(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @ParticipantToken() token: string,
    @Body() dto: UpdateParticipantDto,
  ): Promise<ParticipantStateView> {
    return this.live.updateMyAvatar(sessionId, token, dto);
  }

  @Public()
  @ApiSecurity('participant')
  @Put('live-sessions/:sessionId/participants/me/answers/:questionIndex')
  @ApiOperation({
    summary:
      'Trả lời một câu, gửi lặp không cộng điểm (G-03, G-04, RB-09, RB-10, RB-26)',
  })
  answer(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('questionIndex', ParseIntPipe) questionIndex: number,
    @ParticipantToken() token: string,
    @Body() dto: LiveAnswerDto,
  ): Promise<LiveAnswerResponse> {
    return this.live.answer(sessionId, token, questionIndex, dto);
  }

  @Public()
  @ApiSecurity('participant')
  @Delete('live-sessions/:sessionId/participants/me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Tự rời phòng khi còn CHỜ: gỡ khỏi danh sách của chủ phiên (RB-41, NFR-04)',
  })
  leave(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @ParticipantToken() token: string,
  ): Promise<void> {
    return this.live.leave(sessionId, token);
  }

  // ---------- Chủ phiên: đặt sau các route participants/me để route tĩnh khớp trước ----------

  @Delete('live-sessions/:sessionId/participants/:participantId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Loại người tham gia khi phòng còn CHỜ (T-05, RB-41)',
  })
  kick(
    @CurrentUser() user: AuthUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
  ): Promise<void> {
    return this.live.kick(user, sessionId, participantId);
  }
}
