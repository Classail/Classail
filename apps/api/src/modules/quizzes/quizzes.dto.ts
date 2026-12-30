import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ValidateBy,
  IsArray,
  IsBoolean,
  ValidateIf,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  QUIZ_STATUSES,
  QUIZ_VISIBILITY_CHOICES,
  type DuplicateQuizRequest,
  type PublishQuizRequest,
  type QuestionDraft,
  type QuestionImageRef,
  type QuestionType,
  OPTION_IMAGE_QUESTION_TYPES,
  QUESTION_TYPES,
  QUESTION_LIMITS,
  QUESTION_EXPLANATION_MAX_LENGTH,
  QUESTION_IMAGE_ALT_MAX_LENGTH,
  type QuizQuery,
  type QuizStatus,
  type QuizVisibilityChoice,
  type SaveQuizRequest,
  type UpdateQuizVisibilityRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun quizzes. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// Bản nháp cho phép chuỗi rỗng; điều kiện xuất bản (RB-01, RB-02) kiểm tra ở service, không ở đây.

export class QuizQueryDto extends PageQueryDto implements QuizQuery {
  @ApiPropertyOptional({ enum: QUIZ_STATUSES })
  @IsOptional()
  @IsIn(QUIZ_STATUSES)
  status?: QuizStatus;
}

export class MatchingPairDto {
  @ApiProperty({ maxLength: QUESTION_LIMITS.optionMaxLength })
  @IsString({ message: 'Phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_LIMITS.optionMaxLength, {
    message: 'Nội dung vượt giới hạn cho phép.',
  })
  left!: string;
  @IsString({ message: 'Phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_LIMITS.optionMaxLength, {
    message: 'Nội dung vượt giới hạn cho phép.',
  })
  right!: string;
}

/** Ảnh gắn vào câu hay lựa chọn (RB-155, RB-156); mô tả ảnh tính độ dài sau khi trim. */
export class QuestionImageRefDto implements QuestionImageRef {
  @ApiProperty({
    format: 'uuid',
    description: 'Id nhận từ POST /quizzes/{quizId}/images',
  })
  @IsUUID('all', { message: 'Mã ảnh không hợp lệ.' })
  imageId!: string;

  @ApiProperty({ maxLength: QUESTION_IMAGE_ALT_MAX_LENGTH })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_IMAGE_ALT_MAX_LENGTH, {
    message: `Mô tả ảnh tối đa ${QUESTION_IMAGE_ALT_MAX_LENGTH} ký tự.`,
  })
  alt!: string;
}

export class QuestionInputDto {
  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @ValidateIf((_o, v) => v !== undefined)
  @IsIn(QUESTION_TYPES, { message: 'Dạng câu hỏi không hợp lệ.' })
  type?: QuestionType;

  @ApiProperty({ maxLength: 500 })
  @IsString({ message: 'Phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_LIMITS.textMaxLength, {
    message: 'Nội dung vượt giới hạn cho phép.',
  })
  text!: string;

  @ApiPropertyOptional({ type: [String], maxItems: 6 })
  @ValidateIf(
    (o) =>
      !o.type || ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'POLL'].includes(o.type),
  )
  @ValidateBy({
    name: 'choiceOptions',
    validator: {
      validate: (value, args) =>
        (args?.object as QuestionInputDto).type === 'POLL' ||
        (Array.isArray(value) && value.length === 4),
      defaultMessage: () => 'Mỗi câu trắc nghiệm có đúng 4 lựa chọn.',
    },
  })
  @IsArray({ message: 'Phải là danh sách.' })
  @ArrayMaxSize(6, { message: 'Danh sách vượt số phần tử cho phép.' })
  @IsString({ each: true, message: 'Mỗi phần tử phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_LIMITS.optionMaxLength, {
    each: true,
    message: 'Giá trị phần tử không hợp lệ.',
  })
  options!: string[];

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: 3 })
  @ValidateIf((o) => !o.type || o.type === 'SINGLE_CHOICE')
  @IsOptional()
  @IsInt({ message: 'Phải là số nguyên.' })
  @Min(0, { message: 'Giá trị nhỏ hơn giới hạn cho phép.' })
  @Max(3, { message: 'Giá trị vượt giới hạn cho phép.' })
  correctIndex: number | null = null;

  @ApiPropertyOptional({ type: [Number], maxItems: 4 })
  @ValidateIf((o) => o.type === 'MULTIPLE_CHOICE')
  @IsArray({ message: 'Phải là danh sách.' })
  @ArrayMaxSize(4, { message: 'Danh sách vượt số phần tử cho phép.' })
  @IsInt({ each: true, message: 'Giá trị phần tử không hợp lệ.' })
  @Min(0, { each: true, message: 'Giá trị phần tử không hợp lệ.' })
  @Max(3, { each: true, message: 'Giá trị phần tử không hợp lệ.' })
  correctIndexes: number[] = [];

  @ApiPropertyOptional({ type: Boolean, nullable: true })
  @ValidateIf((o) => o.type === 'TRUE_FALSE')
  @IsOptional()
  @IsBoolean({ message: 'Phải là giá trị true hoặc false.' })
  correct: boolean | null = null;

  @ApiPropertyOptional({ type: [String], maxItems: 10 })
  @ValidateIf((o) => o.type === 'FILL_IN')
  @IsArray({ message: 'Phải là danh sách.' })
  @ArrayMaxSize(QUESTION_LIMITS.fillInAnswers.max, {
    message: 'Danh sách vượt số phần tử cho phép.',
  })
  @IsString({ each: true, message: 'Mỗi phần tử phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_LIMITS.fillInAnswers.maxLength, {
    each: true,
    message: 'Giá trị phần tử không hợp lệ.',
  })
  acceptedAnswers: string[] = [];

  @ApiPropertyOptional({ type: Boolean, default: false })
  @ValidateIf((o) => o.type === 'FILL_IN')
  @IsBoolean({ message: 'Phải là giá trị true hoặc false.' })
  caseSensitive = false;
  @ApiPropertyOptional({ type: Boolean, default: false })
  @ValidateIf((o) => o.type === 'FILL_IN')
  @IsBoolean({ message: 'Phải là giá trị true hoặc false.' })
  ignoreDiacritics = false;
  @ApiPropertyOptional({ type: Boolean, default: false })
  @ValidateIf((o) => o.type === 'FILL_IN')
  @IsBoolean({ message: 'Phải là giá trị true hoặc false.' })
  ignoreWhitespace = false;
  @ApiPropertyOptional({ type: Boolean, default: false })
  @ValidateIf((o) => o.type === 'FILL_IN')
  @IsBoolean({ message: 'Phải là giá trị true hoặc false.' })
  numeric = false;

  @ApiPropertyOptional({ type: [String], maxItems: 6 })
  @ValidateIf((o) => o.type === 'ORDERING')
  @IsArray({ message: 'Phải là danh sách.' })
  @ArrayMaxSize(QUESTION_LIMITS.orderingItems.max, {
    message: 'Danh sách vượt số phần tử cho phép.',
  })
  @IsString({ each: true, message: 'Mỗi phần tử phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_LIMITS.optionMaxLength, {
    each: true,
    message: 'Giá trị phần tử không hợp lệ.',
  })
  items: string[] = [];

  @ApiPropertyOptional({ type: [MatchingPairDto], maxItems: 6 })
  @ValidateIf((o) => o.type === 'MATCHING')
  @IsArray({ message: 'Phải là danh sách.' })
  @ArrayMaxSize(QUESTION_LIMITS.matchingPairs.max, {
    message: 'Danh sách vượt số phần tử cho phép.',
  })
  @ValidateNested({ each: true, message: 'Giá trị phần tử không hợp lệ.' })
  @Type(() => MatchingPairDto)
  pairs: MatchingPairDto[] = [];

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: 2000,
    default: 500,
  })
  @ValidateIf((o) => o.type === 'OPEN_ENDED')
  @IsInt({ message: 'Phải là số nguyên.' })
  @Min(1, { message: 'Giá trị nhỏ hơn giới hạn cho phép.' })
  @Max(QUESTION_LIMITS.openEndedMaxLength.max, {
    message: 'Giá trị vượt giới hạn cho phép.',
  })
  maxLength: number = QUESTION_LIMITS.openEndedMaxLength.default;

  /**
   * Giải thích đáp án, mọi dạng câu (BR-24, RB-103). DTO chỉ kiểm tra kiểu và độ dài; lưu xuống bảng questions còn
   * toQuestionData trim chuỗi này và lưu rỗng thành null.
   */
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: QUESTION_EXPLANATION_MAX_LENGTH,
  })
  @IsOptional()
  @IsString({ message: 'Phải là chuỗi ký tự.' })
  @MaxLength(QUESTION_EXPLANATION_MAX_LENGTH, {
    message: `Giải thích tối đa ${QUESTION_EXPLANATION_MAX_LENGTH} ký tự.`,
  })
  explanation?: string | null;

  /** Ảnh của câu, mọi dạng (RB-155); null là gỡ ảnh. Ảnh có thuộc quiz hay không thì saveDraft kiểm. */
  @ApiPropertyOptional({ type: QuestionImageRefDto, nullable: true })
  @IsOptional()
  @IsObject({ message: 'Phải là một ảnh hoặc null.' })
  @ValidateNested()
  @Type(() => QuestionImageRefDto)
  image?: QuestionImageRefDto | null;

  @ApiPropertyOptional({
    type: [QuestionImageRefDto],
    nullable: true,
    minItems: QUESTION_LIMITS.choiceOptionCount,
    maxItems: QUESTION_LIMITS.choiceOptionCount,
    description:
      'Ảnh theo từng lựa chọn, null là lựa chọn không có ảnh; chỉ ở SINGLE_CHOICE và MULTIPLE_CHOICE',
  })
  @IsOptional()
  @ValidateBy({
    name: 'optionImages',
    validator: {
      validate: (value, args) =>
        OPTION_IMAGE_QUESTION_TYPES.includes(
          (args?.object as QuestionInputDto).type ?? 'SINGLE_CHOICE',
        ) &&
        Array.isArray(value) &&
        value.length === QUESTION_LIMITS.choiceOptionCount &&
        // ValidateNested coi mảng lồng nhau là hợp lệ nên phải chặn ở đây.
        !value.some(Array.isArray),
      defaultMessage: () =>
        'Ảnh lựa chọn chỉ có ở câu một đáp án, nhiều đáp án và gồm đúng 4 phần tử, mỗi phần tử là ảnh hoặc null.',
    },
  })
  @ValidateNested({ each: true, message: 'Phải là một ảnh hoặc null.' })
  // ValidateNested từ chối phần tử null nhưng bỏ qua undefined; toQuestionData ghi lại thành null.
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item) => item ?? undefined) : value,
  )
  @Type(() => QuestionImageRefDto)
  optionImages?: (QuestionImageRefDto | null)[] | null;
}

export class SaveQuizDto implements SaveQuizRequest {
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MaxLength(120, { message: 'Tên quiz tối đa 120 ký tự.' })
  title!: string;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự.' })
  description!: string;

  @ApiProperty({ type: [QuestionInputDto], maxItems: 100 })
  @IsArray()
  @ArrayMaxSize(100, { message: 'Một quiz tối đa 100 câu.' })
  @ValidateNested({ each: true })
  @Type(() => QuestionInputDto)
  questions!: QuestionDraft[];

  @ApiProperty({
    minimum: 1,
    description: 'Version đang sửa (QuizDetail.version)',
  })
  @IsInt()
  @Min(1)
  version!: number;
}

export class UpdateQuizVisibilityDto implements UpdateQuizVisibilityRequest {
  @ApiProperty({ enum: QUIZ_VISIBILITY_CHOICES })
  @IsIn(QUIZ_VISIBILITY_CHOICES, {
    message: 'Chế độ hiển thị phải là PRIVATE hoặc PUBLIC.',
  })
  visibility!: QuizVisibilityChoice;
}

export class PublishQuizDto implements PublishQuizRequest {
  @ApiProperty({ enum: QUIZ_VISIBILITY_CHOICES, default: 'PRIVATE' })
  @IsIn(QUIZ_VISIBILITY_CHOICES, {
    message: 'Chế độ hiển thị phải là PRIVATE hoặc PUBLIC.',
  })
  visibility!: QuizVisibilityChoice;
}

export class DuplicateQuizDto implements DuplicateQuizRequest {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;
}

/** Ảnh bìa nhận từ multipart, trường `file` (FileInterceptor của @nestjs/platform-express; RB-101). */
export interface UploadedCoverFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}
