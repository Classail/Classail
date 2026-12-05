import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  IsObject,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_TITLE_MAX_LENGTH,
  QUESTION_LIMITS,
  type AddAcceptedAnswerRequest,
  type AssignmentQuery,
  type AssignmentStatus,
  type CreateAssignmentRequest,
  type SaveAnswerRequest,
  type UpdateAssignmentRequest,
  type UpdateAttemptRequest,
} from '@aquora/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun assignments. Mỗi lớp `implements` kiểu ở @aquora/contracts để không lệch hợp đồng.
// Chỉ kiểm tra định dạng; giới hạn theo số câu của bài (questionIndex, currentIndex < số câu) kiểm tra ở service.

export class AssignmentQueryDto
  extends PageQueryDto
  implements AssignmentQuery
{
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Chỉ bài giao cho lớp này',
  })
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiPropertyOptional({ enum: ASSIGNMENT_STATUSES })
  @IsOptional()
  @IsIn(ASSIGNMENT_STATUSES)
  status?: AssignmentStatus;
}

export class CreateAssignmentDto implements CreateAssignmentRequest {
  @ApiProperty({ format: 'uuid', description: 'Quiz đã xuất bản của tôi' })
  @IsUUID()
  quizId!: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Lớp được giao; null: giao bằng link, mọi tài khoản thường có link đều làm được',
  })
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all', { message: 'classId là UUID của lớp hoặc null.' })
  classId!: string | null;
}

/** Số lựa chọn nhiều nhất của một câu chọn một (khảo sát tới 6); service kiểm theo đúng câu trong bản chụp. */
const MAX_CHOICE_OPTIONS = Math.max(
  QUESTION_LIMITS.choiceOptionCount,
  QUESTION_LIMITS.pollOptions.max,
);

export class SaveAnswerDto implements SaveAnswerRequest {
  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: MAX_CHOICE_OPTIONS - 1,
    description:
      'Chỉ số lựa chọn, từ 0 tới số lựa chọn của câu trừ 1 (Đúng/Sai: 0 Đúng, 1 Sai); null: bỏ chọn',
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt({ message: 'Lựa chọn phải là số nguyên.' })
  @Min(0, { message: 'Lựa chọn không được âm.' })
  @Max(MAX_CHOICE_OPTIONS - 1, {
    message: 'Lựa chọn vượt số lựa chọn của câu.',
  })
  choice?: number | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    description:
      'Câu trả lời theo dạng của câu hỏi; null: xoá câu trả lời đã lưu; không gửi: giữ nguyên.',
  })
  @IsOptional()
  @IsObject()
  response?: SaveAnswerRequest['response'];

  @ApiProperty({
    minimum: 1,
    description: 'Version của lượt làm đang giữ (AttemptView.version)',
  })
  @IsInt()
  @Min(1)
  version!: number;
}

export class UpdateAttemptDto implements UpdateAttemptRequest {
  @ApiProperty({ minimum: 0, description: 'Câu đang xem, tính từ 0' })
  @IsInt()
  @Min(0)
  currentIndex!: number;
}

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** PATCH /assignments/{id} (RB-105). Thiếu cả hai trường thì service trả VALIDATION_FAILED. */
export class UpdateAssignmentDto implements UpdateAssignmentRequest {
  @ApiPropertyOptional({ maxLength: ASSIGNMENT_TITLE_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Tên bài phải là chữ.' })
  @MinLength(1, { message: 'Tên bài không được để trống.' })
  @MaxLength(ASSIGNMENT_TITLE_MAX_LENGTH, {
    message: `Tên bài tối đa ${ASSIGNMENT_TITLE_MAX_LENGTH} ký tự.`,
  })
  title?: string;

  @ApiPropertyOptional({
    enum: ['OPEN'],
    description:
      'Mở lại bài đã đóng; đóng bài dùng POST /assignments/{id}/close',
  })
  @IsOptional()
  @IsIn(['OPEN'], { message: 'Chỉ mở lại được bài (status OPEN).' })
  status?: 'OPEN';
}

/** Thêm đáp án chấp nhận cho câu điền rồi chấm lại (RB-104); live.dto.ts có lớp cùng dạng cho phiên live. */
export class AddAcceptedAnswerDto implements AddAcceptedAnswerRequest {
  @ApiProperty({ maxLength: QUESTION_LIMITS.fillInAnswers.maxLength })
  @Transform(trim)
  @IsString({ message: 'Đáp án phải là chữ.' })
  @MinLength(1, { message: 'Đáp án không được để trống.' })
  @MaxLength(QUESTION_LIMITS.fillInAnswers.maxLength, {
    message: `Đáp án tối đa ${QUESTION_LIMITS.fillInAnswers.maxLength} ký tự.`,
  })
  answer!: string;
}
