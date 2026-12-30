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
  Param,
  ParseUUIDPipe,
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
import { catchError, throwError } from 'rxjs';
import {
  QUESTION_IMAGE_MAX_BYTES,
  QUIZ_COVER_MAX_BYTES,
  type ErrorCode,
  type Paginated,
  type QuestionImageOwnerView,
  type QuizDetail,
  type QuizSummary,
  type QuizValidation,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AppError } from '../../common/errors/app-error';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import { QUESTION_IMAGE_INVALID_MESSAGE } from '../question-images/question-images.image-store';
import type { UploadedQuestionImage } from '../question-images/question-images.service';
import { QUIZ_COVER_INVALID_MESSAGE } from './quiz-cover.image-store';
import {
  DuplicateQuizDto,
  PublishQuizDto,
  QuizQueryDto,
  SaveQuizDto,
  UpdateQuizVisibilityDto,
  type UploadedCoverFile,
} from './quizzes.dto';
import { QuizzesService } from './quizzes.service';

// Chặn sớm ngay mốc 2 MB (multer cho qua <= QUIZ_COVER_MAX_BYTES, cắt ngay khi vượt để không nạp tệp lớn vào RAM)
// và đổi PayloadTooLargeException của multer thành 422 QUIZ_COVER_INVALID bằng tiếng Việt (RB-101, AC-40). Ảnh câu hỏi
// chặn cùng cách với QUESTION_IMAGE_INVALID (RB-155).
const coverUpload = FileInterceptor('file', {
  limits: { fileSize: QUIZ_COVER_MAX_BYTES, files: 1 },
});
const questionImageUpload = FileInterceptor('file', {
  limits: { fileSize: QUESTION_IMAGE_MAX_BYTES, files: 1 },
});
const tooLargeAs = (code: ErrorCode, message: string): NestInterceptor => ({
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? new AppError(code, message)
              : error,
          ),
        ),
      );
  },
});
const coverTooLarge = tooLargeAs(
  'QUIZ_COVER_INVALID',
  QUIZ_COVER_INVALID_MESSAGE,
);
const questionImageTooLarge = tooLargeAs(
  'QUESTION_IMAGE_INVALID',
  QUESTION_IMAGE_INVALID_MESSAGE,
);

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Quizzes.
 */
@ApiTags('quizzes')
@Controller('quizzes')
export class QuizzesController {
  constructor(private readonly quizzes: QuizzesService) {}

  @Get()
  @ApiOperation({ summary: 'Thư viện của tôi (T-01)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: QuizQueryDto,
  ): Promise<Paginated<QuizSummary>> {
    return this.quizzes.list(user, query);
  }

  @Post()
  @CreatedLocation('/quizzes')
  @ApiOperation({ summary: 'Tạo quiz nháp (T-01, RB-43)' })
  create(@CurrentUser() user: AuthUser): Promise<QuizDetail> {
    return this.quizzes.create(user);
  }

  @Get(':quizId')
  @ApiOperation({ summary: 'Nội dung đầy đủ cho chủ sở hữu (T-02)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.get(user, quizId);
  }

  @Put(':quizId')
  @ApiOperation({ summary: 'Lưu bản nháp kèm version (T-02, BR-TEA-03)' })
  save(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: SaveQuizDto,
  ): Promise<QuizDetail> {
    return this.quizzes.save(user, quizId, dto);
  }

  @RateLimit('publishQuiz')
  @Patch(':quizId')
  @ApiOperation({ summary: 'Bật hoặc tắt công khai (T-03, RB-45)' })
  updateVisibility(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: UpdateQuizVisibilityDto,
  ): Promise<QuizDetail> {
    return this.quizzes.updateVisibility(user, quizId, dto);
  }

  @Delete(':quizId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá quiz chưa có hoạt động' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<void> {
    return this.quizzes.remove(user, quizId);
  }

  @Get(':quizId/validation')
  @ApiOperation({
    summary: 'Lỗi cần sửa trước khi xuất bản (T-03, RB-01, RB-02)',
  })
  validate(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizValidation> {
    return this.quizzes.validate(user, quizId);
  }

  @RateLimit('publishQuiz')
  @Post(':quizId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xuất bản, chọn công khai (T-03, RB-03, RB-45)' })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: PublishQuizDto,
  ): Promise<QuizDetail> {
    return this.quizzes.publish(user, quizId, dto);
  }

  @Post(':quizId/duplicate')
  @CreatedLocation('/quizzes')
  @ApiOperation({
    summary: 'Nhân bản quiz của mình hoặc quiz công khai (RB-45)',
  })
  duplicate(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: DuplicateQuizDto,
  ): Promise<QuizDetail> {
    return this.quizzes.duplicate(user, quizId, dto);
  }

  @Get(':quizId/revision')
  @ApiOperation({ summary: 'Bản sửa của quiz đã xuất bản (T-02)' })
  getRevision(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.getRevision(user, quizId);
  }

  @Post(':quizId/revision')
  @CreatedLocation('/quizzes')
  @ApiOperation({ summary: 'Tạo bản sửa (hoặc trả bản đang có) (RB-04)' })
  createRevision(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.createRevision(user, quizId);
  }

  @RateLimit('publishQuiz')
  @Post(':quizId/revision/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xuất bản bản sửa; hoạt động đã mở giữ bản cũ (RB-04)',
  })
  publishRevision(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.publishRevision(user, quizId);
  }

  @Put(':quizId/cover')
  @UseInterceptors(coverTooLarge, coverUpload)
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
    summary: 'Tải ảnh bìa, thay ảnh cũ; trả quiz kèm URL ảnh có hạn (RB-101)',
  })
  putCover(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @UploadedFile() file: UploadedCoverFile | undefined,
  ): Promise<QuizDetail> {
    return this.quizzes.putCover(user, quizId, file);
  }

  @Delete(':quizId/cover')
  @ApiOperation({ summary: 'Gỡ ảnh bìa (RB-101)' })
  removeCover(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.removeCover(user, quizId);
  }

  @RateLimit('uploadQuestionImage')
  @Post(':quizId/images')
  @UseInterceptors(questionImageTooLarge, questionImageUpload)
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
    summary:
      'Tải một ảnh cho câu hỏi của quiz nháp; ảnh vào câu khi lưu quiz (RB-155)',
  })
  uploadImage(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @UploadedFile() file: UploadedQuestionImage | undefined,
  ): Promise<QuestionImageOwnerView> {
    return this.quizzes.uploadImage(user, quizId, file);
  }
}
