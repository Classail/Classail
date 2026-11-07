import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  QUIZ_STATUSES,
  QUIZ_VISIBILITIES,
  type DuplicateQuizRequest,
  type PublishQuizRequest,
  type QuestionInput,
  type QuizQuery,
  type QuizStatus,
  type QuizVisibility,
  type SaveQuizRequest,
  type UpdateQuizVisibilityRequest,
} from '@aquora/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun quizzes. Mỗi lớp `implements` kiểu ở @aquora/contracts để không lệch hợp đồng.
// Bản nháp cho phép chuỗi rỗng; điều kiện xuất bản (RB-01, RB-02) kiểm tra ở service, không ở đây.

export class QuizQueryDto extends PageQueryDto implements QuizQuery {
  @ApiPropertyOptional({ enum: QUIZ_STATUSES })
  @IsOptional()
  @IsIn(QUIZ_STATUSES)
  status?: QuizStatus;
}

export class QuestionInputDto implements QuestionInput {
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MaxLength(500, { message: 'Câu hỏi tối đa 500 ký tự.' })
  text!: string;

  @ApiProperty({ type: [String], minItems: 4, maxItems: 4 })
  @IsArray()
  @ArrayMinSize(4, { message: 'Mỗi câu có đúng 4 lựa chọn.' })
  @ArrayMaxSize(4, { message: 'Mỗi câu có đúng 4 lựa chọn.' })
  @IsString({ each: true })
  @MaxLength(200, { each: true, message: 'Lựa chọn tối đa 200 ký tự.' })
  options!: [string, string, string, string];

  @ApiProperty({ type: Number, nullable: true, minimum: 0, maximum: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  correctIndex!: number | null;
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
  questions!: QuestionInputDto[];

  @ApiProperty({
    minimum: 1,
    description: 'Version đang sửa (QuizDetail.version)',
  })
  @IsInt()
  @Min(1)
  version!: number;
}

export class UpdateQuizVisibilityDto implements UpdateQuizVisibilityRequest {
  @ApiProperty({ enum: QUIZ_VISIBILITIES })
  @IsIn(QUIZ_VISIBILITIES)
  visibility!: QuizVisibility;
}

export class PublishQuizDto implements PublishQuizRequest {
  @ApiProperty({ enum: QUIZ_VISIBILITIES, default: 'PRIVATE' })
  @IsIn(QUIZ_VISIBILITIES)
  visibility!: QuizVisibility;
}

export class DuplicateQuizDto implements DuplicateQuizRequest {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;
}
