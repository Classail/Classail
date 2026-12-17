import {
  Body,
  type CallHandler,
  Controller,
  type ExecutionContext,
  Get,
  HttpCode,
  HttpStatus,
  type NestInterceptor,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { catchError, throwError } from 'rxjs';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  QUESTION_IMPORT_FORMATS,
  QUESTION_IMPORT_LIMITS,
  type QuestionImportFormat,
  type QuestionImportPreview,
  type QuizDetail,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AppError } from '../../common/errors/app-error';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  IMPORT_FILE_TOO_LARGE_MESSAGE,
  QuizImportService,
  type UploadedImportFile,
} from './quiz-import.service';

// Chặn sớm ngay mốc 2 MB và đổi PayloadTooLargeException của multer sang 413 IMPORT_FILE_TOO_LARGE (RB-61).
const fileUpload = FileInterceptor('file', {
  limits: { fileSize: QUESTION_IMPORT_LIMITS.maxBytes, files: 1 },
});
const importTooLarge: NestInterceptor = {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? new AppError(
                  'IMPORT_FILE_TOO_LARGE',
                  IMPORT_FILE_TOO_LARGE_MESSAGE,
                )
              : error,
          ),
        ),
      );
  },
};

const MIME: Record<QuestionImportFormat, string> = {
  json: 'application/json',
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

class ImportNewQuizBody {
  @IsOptional()
  @IsString()
  @MaxLength(120, { message: 'Tên quiz tối đa 120 ký tự.' })
  title?: string;
}

class ImportIntoQuizBody {
  @Type(() => Number)
  @IsInt({ message: 'version phải là số nguyên.' })
  @Min(1)
  version!: number;
}

class TemplateParams {
  @IsIn(QUESTION_IMPORT_FORMATS, {
    message: 'Định dạng là json, csv hoặc xlsx.',
  })
  format!: QuestionImportFormat;
}

const fileBody = (extra: Record<string, object> = {}) => ({
  schema: {
    type: 'object',
    required: ['file'],
    properties: {
      file: {
        type: 'string',
        format: 'binary',
        description:
          '.json, .csv (UTF-8) hoặc .xlsx, tối đa 2 MB và 100 câu (một quiz)',
      },
      ...extra,
    },
  },
});

/** Nhập câu hỏi từ file (F9). Endpoint: docs/backend/rest-api.md, mục Quizzes. */
@ApiTags('quizzes')
@Controller('quizzes')
export class QuizImportController {
  constructor(private readonly imports: QuizImportService) {}

  @Get('import/templates/:format')
  @ApiOperation({ summary: 'Tải file mẫu nhập câu hỏi (F9)' })
  async template(@Param() params: TemplateParams): Promise<StreamableFile> {
    const file = await this.imports.template(params.format);
    return new StreamableFile(file, {
      type: MIME[params.format],
      disposition: `attachment; filename="mau-cau-hoi.${params.format}"`,
    });
  }

  @RateLimit('importFile')
  @Post('import/preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(importTooLarge, fileUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody())
  @ApiOperation({
    summary: 'Đọc file câu hỏi và báo lỗi từng dòng, chưa ghi gì (F9, RB-61)',
  })
  preview(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: UploadedImportFile | undefined,
  ): Promise<QuestionImportPreview> {
    return this.imports.preview(user, file);
  }

  @RateLimit('importFile')
  @Post('import')
  @CreatedLocation('/quizzes')
  @UseInterceptors(importTooLarge, fileUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody({ title: { type: 'string' } }))
  @ApiOperation({
    summary: 'Tạo quiz nháp mới từ file; có lỗi thì không tạo gì (F9, RB-61)',
  })
  importAsNewQuiz(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: UploadedImportFile | undefined,
    @Body() body: ImportNewQuizBody,
  ): Promise<QuizDetail> {
    return this.imports.importAsNewQuiz(user, file, body.title);
  }

  @RateLimit('importFile')
  @Post(':quizId/import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(importTooLarge, fileUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody({ version: { type: 'integer' } }))
  @ApiOperation({ summary: 'Thêm câu từ file vào cuối quiz nháp (F9, RB-61)' })
  importIntoQuiz(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @UploadedFile() file: UploadedImportFile | undefined,
    @Body() body: ImportIntoQuizBody,
  ): Promise<QuizDetail> {
    return this.imports.importIntoQuiz(user, quizId, body.version, file);
  }
}
