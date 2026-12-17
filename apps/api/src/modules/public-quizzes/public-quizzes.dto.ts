import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  QUESTION_LIMITS,
  QUIZ_RATING_STARS,
  QUIZ_REPORT_NOTE_MAX_LENGTH,
  QUIZ_REPORT_REASONS,
  type PracticeAnswerRequest,
  type PublicQuizQuery,
  type QuizReportReason,
  type RateQuizRequest,
  type ReportQuizRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun public-quizzes. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.

/** Tham số chung đủ dùng: `q` tìm trong tên quiz, mô tả, tác giả (không phân biệt dấu); `sort` mặc định "-plays" (plays, updatedAt, title). */
export class PublicQuizQueryDto
  extends PageQueryDto
  implements PublicQuizQuery {}

export class PracticeAnswerDto implements PracticeAnswerRequest {
  @ApiProperty({
    minimum: 0,
    maximum: 99,
    description: 'Vị trí câu, từ 0 (QuestionForPlayer.index)',
  })
  @IsInt()
  @Min(0)
  @Max(99, { message: 'Một quiz tối đa 100 câu.' })
  questionIndex!: number;

  // Câu thăm dò có tới 6 lựa chọn; số lựa chọn thật của câu do service kiểm tra (validateAnswerValue).
  @ApiPropertyOptional({
    minimum: 0,
    maximum: QUESTION_LIMITS.pollOptions.max - 1,
    description:
      'Lựa chọn, từ 0: câu chọn một, Đúng/Sai (0 Đúng, 1 Sai), thăm dò',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(QUESTION_LIMITS.pollOptions.max - 1, {
    message: 'Lựa chọn nằm ngoài số lựa chọn của câu.',
  })
  choice?: number;

  @ApiPropertyOptional({
    type: Object,
    description:
      'Câu trả lời theo dạng câu hỏi (AnswerValue); có thì bỏ qua choice.',
  })
  @IsOptional()
  @IsObject()
  response?: PracticeAnswerRequest['response'];
}

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ReportQuizDto implements ReportQuizRequest {
  @ApiProperty({ enum: QUIZ_REPORT_REASONS, example: 'INAPPROPRIATE' })
  @IsIn(QUIZ_REPORT_REASONS, { message: 'Chọn một lý do báo cáo.' })
  reason!: QuizReportReason;

  @ApiProperty({
    required: false,
    maxLength: QUIZ_REPORT_NOTE_MAX_LENGTH,
    example: 'Câu 3 chứa nội dung quảng cáo.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(QUIZ_REPORT_NOTE_MAX_LENGTH, {
    message: `Ghi chú tối đa ${QUIZ_REPORT_NOTE_MAX_LENGTH} ký tự.`,
  })
  note?: string;
}

/** PUT /public-quizzes/{quizId}/rating (RB-102). */
export class RateQuizDto implements RateQuizRequest {
  @ApiProperty({
    minimum: QUIZ_RATING_STARS.min,
    maximum: QUIZ_RATING_STARS.max,
    example: 4,
  })
  @IsInt({ message: 'Số sao phải là số nguyên.' })
  @Min(QUIZ_RATING_STARS.min, { message: 'Chọn từ 1 đến 5 sao.' })
  @Max(QUIZ_RATING_STARS.max, { message: 'Chọn từ 1 đến 5 sao.' })
  stars!: number;
}
