import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  ESSAY_EXAM_STATUSES,
  ESSAY_LIMITS,
  ESSAY_PAGE_STATUSES,
  ESSAY_PDF_KINDS,
  type CreateEssayExamRequest,
  type EssayCriterion,
  type EssayCriterionScore,
  type EssayPageQuery,
  type EssayPageStatus,
  type ResolveEssayPageRequest,
  type ReviewEssayScriptRequest,
  type EssayExamQuery,
  type EssayExamStatus,
  type EssayPdfKind,
  type EssayQuestionInput,
  type UpdateEssayExamRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class EssayCriterionDto implements EssayCriterion {
  @ApiProperty({ example: 'Nêu đúng định nghĩa bảng băm' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Tiêu chí không được để trống.' })
  @MaxLength(ESSAY_LIMITS.criterionMaxLength)
  description!: string;

  @ApiProperty({ example: 1 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(ESSAY_LIMITS.questionPoints.max)
  points!: number;
}

export class EssayQuestionDto implements EssayQuestionInput {
  @ApiProperty({ example: 'Trình bày cách xử lý đụng độ bằng dò tuyến tính.' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nội dung câu không được để trống.' })
  @MaxLength(ESSAY_LIMITS.questionTextMaxLength)
  text!: string;

  @ApiProperty({ example: 3 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(ESSAY_LIMITS.questionPoints.min)
  @Max(ESSAY_LIMITS.questionPoints.max)
  maxPoints!: number;

  @ApiProperty({ example: '' })
  @Transform(trim)
  @IsString()
  @MaxLength(ESSAY_LIMITS.sampleAnswerMaxLength)
  sampleAnswer!: string;

  @ApiProperty({ type: [EssayCriterionDto] })
  @IsArray()
  @ArrayMinSize(ESSAY_LIMITS.criteria.min, {
    message: 'Rubric cần ít nhất một tiêu chí.',
  })
  @ArrayMaxSize(ESSAY_LIMITS.criteria.max, {
    message: `Rubric tối đa ${ESSAY_LIMITS.criteria.max} tiêu chí.`,
  })
  @ValidateNested({ each: true })
  @Type(() => EssayCriterionDto)
  rubric!: EssayCriterionDto[];

  @ApiProperty({ example: ESSAY_LIMITS.answerLines.default })
  @IsInt()
  @Min(ESSAY_LIMITS.answerLines.min)
  @Max(ESSAY_LIMITS.answerLines.max)
  answerLines!: number;
}

export class CreateEssayExamDto implements CreateEssayExamRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  classId!: string;

  @ApiProperty({ example: 'Kiểm tra giữa kỳ CSC10004 · tự luận' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Tên bài không được để trống.' })
  @MaxLength(ESSAY_LIMITS.titleMaxLength)
  title!: string;

  @ApiProperty({ type: [EssayQuestionDto] })
  @IsArray()
  @ArrayMinSize(ESSAY_LIMITS.questions.min, {
    message: 'Bài cần ít nhất một câu.',
  })
  @ArrayMaxSize(ESSAY_LIMITS.questions.max, {
    message: `Bài tối đa ${ESSAY_LIMITS.questions.max} câu.`,
  })
  @ValidateNested({ each: true })
  @Type(() => EssayQuestionDto)
  questions!: EssayQuestionDto[];
}

export class UpdateEssayExamDto implements UpdateEssayExamRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(ESSAY_LIMITS.titleMaxLength)
  title?: string;

  @ApiPropertyOptional({ type: [EssayQuestionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(ESSAY_LIMITS.questions.min)
  @ArrayMaxSize(ESSAY_LIMITS.questions.max)
  @ValidateNested({ each: true })
  @Type(() => EssayQuestionDto)
  questions?: EssayQuestionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aiEnabled?: boolean;
}

export class EssayExamQueryDto extends PageQueryDto implements EssayExamQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiPropertyOptional({ enum: ESSAY_EXAM_STATUSES })
  @IsOptional()
  @IsIn(ESSAY_EXAM_STATUSES)
  status?: EssayExamStatus;
}

export class EssayPdfQueryDto {
  @ApiProperty({
    enum: ESSAY_PDF_KINDS,
    description:
      'sheet: một bộ phiếu trống; roster-sheets: mỗi sinh viên một bộ có sẵn tên',
  })
  @IsIn(ESSAY_PDF_KINDS)
  kind!: EssayPdfKind;
}

export class UploadEssayPageDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Mã app sinh lúc chụp; gửi lại cùng mã thì trả trang đã có',
  })
  @IsOptional()
  @IsUUID()
  clientUploadId?: string;
}

// ---------- Duyệt bài làm, trang chờ (F30) ----------

export class EssayCriterionScoreDto implements EssayCriterionScore {
  @ApiProperty({ description: 'Vị trí tiêu chí trong rubric của câu' })
  @IsInt()
  @Min(0)
  criterion!: number;

  @ApiProperty({ example: 1.5 })
  @IsNumber()
  @Min(0)
  @Max(ESSAY_LIMITS.questionPoints.max)
  points!: number;
}

export class EssayAnswerReviewDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  questionIndex!: number;

  @ApiProperty({ type: [EssayCriterionScoreDto] })
  @IsArray()
  @ArrayMaxSize(ESSAY_LIMITS.criteria.max)
  @ValidateNested({ each: true })
  @Type(() => EssayCriterionScoreDto)
  scores!: EssayCriterionScoreDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(ESSAY_LIMITS.commentMaxLength)
  comment?: string;
}

export class ReviewEssayScriptDto implements ReviewEssayScriptRequest {
  @ApiPropertyOptional({ type: [EssayAnswerReviewDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ESSAY_LIMITS.questions.max)
  @ValidateNested({ each: true })
  @Type(() => EssayAnswerReviewDto)
  answers?: EssayAnswerReviewDto[];

  @ApiPropertyOptional({
    description: 'true: duyệt bài; câu chưa sửa lấy điểm AI gợi ý',
  })
  @IsOptional()
  @IsBoolean()
  approve?: boolean;
}

export class EssayPageQueryDto implements EssayPageQuery {
  @ApiPropertyOptional({ enum: ESSAY_PAGE_STATUSES })
  @IsOptional()
  @IsIn(ESSAY_PAGE_STATUSES)
  status?: EssayPageStatus;
}

export class ResolveEssayPageDto implements ResolveEssayPageRequest {
  @ApiPropertyOptional({
    example: '22120001',
    description: 'MSSV trong danh sách lớp',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d{1,20}$/, { message: 'MSSV chỉ gồm chữ số.' })
  studentId?: string;

  @ApiPropertyOptional({ description: 'Số trang (từ 1)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'true: bỏ trang này' })
  @IsOptional()
  @IsBoolean()
  reject?: boolean;
}
