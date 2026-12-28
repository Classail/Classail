import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  Paginated,
  PracticeAnswerResponse,
  PublicQuizDetail,
  PublicQuizSummary,
  QuizRatingState,
  QuizReportReceipt,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { RateLimit } from '../../common/http/rate-limit';
import {
  PracticeAnswerDto,
  PublicQuizQueryDto,
  RateQuizDto,
  ReportQuizDto,
} from './public-quizzes.dto';
import { PublicQuizzesService } from './public-quizzes.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng (nếu có) và gọi đúng một hàm service.
 * Mọi route mở (@Public): khách không token vẫn gọi được. Endpoint: docs/backend/rest-api.md, mục Public quizzes.
 */
@ApiTags('public-quizzes')
@Controller('public-quizzes')
export class PublicQuizzesController {
  constructor(private readonly publicQuizzes: PublicQuizzesService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary:
      'Danh sách quiz công khai; q tìm trong tên, mô tả, tác giả, không phân biệt dấu; mặc định nhiều lượt chơi trước (C-01, P-01, BR-GST-06)',
  })
  list(
    @Query() query: PublicQuizQueryDto,
  ): Promise<Paginated<PublicQuizSummary>> {
    return this.publicQuizzes.list(query);
  }

  @Public()
  @Get(':quizRef')
  @ApiOperation({
    summary:
      'Thông tin và câu hỏi để tự chơi theo id hoặc slug, không có đáp án; có token thì kèm myRating (P-02, RB-45, RB-102, RB-152)',
  })
  get(
    @CurrentUser() user: AuthUser | undefined,
    @Param('quizRef') quizRef: string,
  ): Promise<PublicQuizDetail> {
    return this.publicQuizzes.get(quizRef, user);
  }

  @Public()
  @Post(':quizId/practice-answers')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Gửi một câu, máy chủ trả đúng hay sai và đáp án câu đó (P-02, RB-45)',
  })
  answerPractice(
    @CurrentUser() user: AuthUser | undefined,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: PracticeAnswerDto,
  ): Promise<PracticeAnswerResponse> {
    return this.publicQuizzes.answerPractice(user, quizId, dto);
  }

  @Public()
  @RateLimit('recordPlay')
  @Post(':quizId/plays')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Ghi một lượt chơi xong, chỉ tăng plays (P-02, RB-45)',
  })
  recordPlay(
    @CurrentUser() user: AuthUser | undefined,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<void> {
    return this.publicQuizzes.recordPlay(user, quizId);
  }

  @RateLimit('reportQuiz')
  @Post(':quizId/reports')
  @ApiOperation({
    summary: 'Báo cáo quiz công khai vi phạm, cần đăng nhập (P-02, RB-67, F38)',
  })
  report(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: ReportQuizDto,
  ): Promise<QuizReportReceipt> {
    return this.publicQuizzes.report(user, quizId, dto);
  }

  @Put(':quizId/rating')
  @ApiOperation({
    summary:
      'Chấm hoặc đổi số sao, cần đăng nhập và đã tự chơi xong quiz (P-02, RB-102)',
  })
  rate(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: RateQuizDto,
  ): Promise<QuizRatingState> {
    return this.publicQuizzes.rate(user, quizId, dto);
  }

  @Delete(':quizId/rating')
  @ApiOperation({ summary: 'Gỡ đánh giá của mình (P-02, RB-102)' })
  removeRating(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizRatingState> {
    return this.publicQuizzes.removeRating(user, quizId);
  }
}
