import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AcceptedAnswerRegradeResult,
  AssignmentDetail,
  AssignmentSummary,
  AttemptResult,
  AttemptView,
  MyAssignmentView,
  Paginated,
  RecordViolationResponse,
  SaveAnswerResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import {
  AddAcceptedAnswerDto,
  AssignmentQueryDto,
  CreateAssignmentDto,
  RecordViolationDto,
  SaveAnswerDto,
  UpdateAssignmentDto,
  UpdateAttemptDto,
} from './assignments.dto';
import { RateLimit } from '../../common/http/rate-limit';
import { AssignmentsService } from './assignments.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Assignments.
 * Route đủ đường dẫn vì mô-đun có ba gốc: /assignments, /me/assignments, /attempts.
 */
@ApiTags('assignments')
@Controller()
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Post('assignments')
  @CreatedLocation('/assignments')
  @ApiOperation({
    summary:
      'Giao bài cho lớp hoặc mở link, chụp nội dung quiz (T-04, RB-03, RB-04, RB-22, RB-46)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAssignmentDto,
  ): Promise<AssignmentDetail> {
    return this.assignments.create(user, dto);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'Bài tôi đã giao (T-10, RB-46)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: AssignmentQueryDto,
  ): Promise<Paginated<AssignmentSummary>> {
    return this.assignments.list(user, query);
  }

  @Get('assignments/:assignmentId')
  @ApiOperation({
    summary: 'Theo dõi: chưa làm, đang làm, đã nộp, bị chốt (T-08, RB-30)',
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ): Promise<AssignmentDetail> {
    return this.assignments.get(user, assignmentId);
  }

  @Patch('assignments/:assignmentId')
  @ApiOperation({
    summary:
      'Sửa tên bài hoặc mở lại bài đã đóng; không đổi câu hỏi hay lớp (RB-04, RB-12, RB-105)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: UpdateAssignmentDto,
  ): Promise<AssignmentDetail> {
    return this.assignments.update(user, assignmentId, dto);
  }

  @Post('assignments/:assignmentId/questions/:questionIndex/accepted-answers')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Thêm đáp án chấp nhận cho câu điền trong bản chụp rồi chấm lại mọi lượt (RB-104)',
  })
  addAcceptedAnswer(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Param('questionIndex', ParseIntPipe) questionIndex: number,
    @Body() dto: AddAcceptedAnswerDto,
  ): Promise<AcceptedAnswerRegradeResult> {
    return this.assignments.addAcceptedAnswer(
      user,
      assignmentId,
      questionIndex,
      dto,
    );
  }

  @Post('assignments/:assignmentId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Đóng bài, chốt mọi lượt đang làm, công bố kết quả (T-08, RB-12, RB-15, RB-20)',
  })
  close(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ): Promise<AssignmentDetail> {
    return this.assignments.close(user, assignmentId);
  }

  @Get('me/assignments')
  @ApiOperation({ summary: 'Bài được giao cho tôi (S-01, RB-16, RB-46)' })
  listMine(@CurrentUser() user: AuthUser): Promise<MyAssignmentView[]> {
    return this.assignments.listMine(user);
  }

  @Get('me/assignments/:assignmentId')
  @ApiOperation({
    summary:
      'Thông tin một bài của tôi trước khi bắt đầu, gồm bài giao bằng link (S-03, RB-22, RB-109)',
  })
  getMine(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ): Promise<MyAssignmentView> {
    return this.assignments.getMine(user, assignmentId);
  }

  @Post('assignments/:assignmentId/attempts')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Bắt đầu lượt làm, đã có thì trả lượt cũ (S-03, RB-11, RB-22, RB-46)',
  })
  startAttempt(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ): Promise<AttemptView> {
    return this.assignments.startAttempt(user, assignmentId);
  }

  @Get('attempts/:attemptId')
  @ApiOperation({
    summary:
      'Câu hỏi (không có đáp án), câu trả lời đã lưu, version (S-04, RB-13, RB-16)',
  })
  getAttempt(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ): Promise<AttemptView> {
    return this.assignments.getAttempt(user, attemptId);
  }

  @Put('attempts/:attemptId/answers/:questionIndex')
  @ApiOperation({
    summary:
      'Lưu một câu trả lời kèm version; version cũ trả 409 VERSION_CONFLICT (S-04, S-08, RB-13, RB-20)',
  })
  saveAnswer(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Param('questionIndex', ParseIntPipe) questionIndex: number,
    @Body() dto: SaveAnswerDto,
  ): Promise<SaveAnswerResponse> {
    return this.assignments.saveAnswer(user, attemptId, questionIndex, dto);
  }

  @Patch('attempts/:attemptId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Nhớ câu đang xem (S-04, RB-13)' })
  updateAttempt(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() dto: UpdateAttemptDto,
  ): Promise<void> {
    return this.assignments.updateAttempt(user, attemptId, dto);
  }

  @Post('attempts/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Nộp bài; nộp lặp trả cùng trạng thái (S-05, RB-14, RB-20)',
  })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ): Promise<AttemptView> {
    return this.assignments.submit(user, attemptId);
  }

  @Get('attempts/:attemptId/result')
  @ApiOperation({
    summary: 'Kết quả sau khi công bố (S-06, S-07, RB-16, RB-17, RB-18)',
  })
  getResult(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ): Promise<AttemptResult> {
    return this.assignments.getResult(user, attemptId);
  }

  @Post('attempts/:attemptId/violations')
  @HttpCode(HttpStatus.OK)
  @RateLimit('recordViolation')
  @ApiOperation({
    summary:
      'Ghi một vi phạm khi làm bài; máy chủ đếm và tự chốt khi vượt giới hạn (RB-107, RB-108)',
  })
  recordViolation(
    @CurrentUser() user: AuthUser,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() dto: RecordViolationDto,
  ): Promise<RecordViolationResponse> {
    return this.assignments.recordViolation(user, attemptId, dto);
  }
}
