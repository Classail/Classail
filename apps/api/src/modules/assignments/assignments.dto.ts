import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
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
  ValidateNested,
} from 'class-validator';
import {
  ANTI_CHEAT_MAX_VIOLATIONS_MAX,
  ANTI_CHEAT_MAX_VIOLATIONS_MIN,
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
  ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
  ASSIGNMENT_TITLE_MAX_LENGTH,
  ATTEMPT_VIOLATION_TYPES,
  QUESTION_LIMITS,
  type AddAcceptedAnswerRequest,
  type AntiCheatSettings,
  type AttemptViolationType,
  type RecordViolationRequest,
  type AssignmentQuery,
  type AssignmentStatus,
  type CreateAssignmentRequest,
  type SaveAnswerRequest,
  type UpdateAssignmentRequest,
  type UpdateAttemptRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun assignments. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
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

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
    maximum: ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
    description:
      'Giới hạn thời gian mỗi lượt, phút; null: không giới hạn (RB-109)',
  })
  @IsOptional()
  @IsInt({ message: 'Giới hạn thời gian phải là số phút nguyên.' })
  @Min(ASSIGNMENT_TIME_LIMIT_MIN_MINUTES, {
    message: `Giới hạn thời gian từ ${ASSIGNMENT_TIME_LIMIT_MIN_MINUTES} đến ${ASSIGNMENT_TIME_LIMIT_MAX_MINUTES} phút.`,
  })
  @Max(ASSIGNMENT_TIME_LIMIT_MAX_MINUTES, {
    message: `Giới hạn thời gian từ ${ASSIGNMENT_TIME_LIMIT_MIN_MINUTES} đến ${ASSIGNMENT_TIME_LIMIT_MAX_MINUTES} phút.`,
  })
  timeLimitMinutes?: number | null;

  @ApiPropertyOptional({
    type: () => AntiCheatSettingsDto,
    nullable: true,
    description: 'Biện pháp chống gian lận; null: không bật (RB-107)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AntiCheatSettingsDto)
  antiCheat?: AntiCheatSettingsDto | null;
}

/** Cài đặt chống gian lận khi giao bài (RB-107). */
export class AntiCheatSettingsDto implements AntiCheatSettings {
  @ApiProperty({ description: '(a) Ghi nhận rời trang' })
  @IsBoolean()
  detectLeavePage!: boolean;

  @ApiProperty({ description: '(b) Yêu cầu toàn màn hình trên máy tính' })
  @IsBoolean()
  requireFullscreen!: boolean;

  @ApiProperty({ description: '(c) Chặn sao chép, cắt, dán, chuột phải' })
  @IsBoolean()
  blockCopy!: boolean;

  @ApiProperty({ description: '(d) Làm mờ đề khi rời trang' })
  @IsBoolean()
  blurOnLeave!: boolean;

  @ApiProperty({ description: '(e) Hình mờ họ tên và MSSV' })
  @IsBoolean()
  watermark!: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: ANTI_CHEAT_MAX_VIOLATIONS_MIN,
    maximum: ANTI_CHEAT_MAX_VIOLATIONS_MAX,
    description:
      '(f) Vượt số lần vi phạm này thì tự chốt lượt; null: chỉ ghi nhận',
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt({ message: 'Số lần vi phạm tối đa phải là số nguyên.' })
  @Min(ANTI_CHEAT_MAX_VIOLATIONS_MIN, {
    message: `Số lần vi phạm tối đa từ ${ANTI_CHEAT_MAX_VIOLATIONS_MIN} đến ${ANTI_CHEAT_MAX_VIOLATIONS_MAX}.`,
  })
  @Max(ANTI_CHEAT_MAX_VIOLATIONS_MAX, {
    message: `Số lần vi phạm tối đa từ ${ANTI_CHEAT_MAX_VIOLATIONS_MIN} đến ${ANTI_CHEAT_MAX_VIOLATIONS_MAX}.`,
  })
  maxViolations!: number | null;
}

/** POST /attempts/{attemptId}/violations (RB-108). */
export class RecordViolationDto implements RecordViolationRequest {
  @ApiProperty({
    format: 'uuid',
    description: 'Mã sự kiện do trình duyệt sinh',
  })
  @IsUUID('all', { message: 'eventId phải là UUID.' })
  eventId!: string;

  @ApiProperty({ enum: ATTEMPT_VIOLATION_TYPES })
  @IsIn(ATTEMPT_VIOLATION_TYPES, { message: 'Loại vi phạm không hợp lệ.' })
  type!: AttemptViolationType;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Giờ thiết bị, chỉ để tham khảo',
  })
  @IsOptional()
  @IsDateString({}, { message: 'clientAt phải là thời điểm ISO 8601.' })
  clientAt?: string;
}

/** Số lựa chọn nhiều nhất của một câu chọn một (khảo sát tới 6); service kiểm theo đúng câu trong bản chụp. */
const MAX_CHOICE_OPTIONS = Math.max(
  QUESTION_LIMITS.choiceOptionCount,
  QUESTION_LIMITS.pollOptions.max,
);

export class SaveAnswerDto implements SaveAnswerRequest {
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: MAX_CHOICE_OPTIONS - 1,
    description:
      'Chỉ số lựa chọn, từ 0 tới số lựa chọn của câu trừ 1 (Đúng/Sai: 0 Đúng, 1 Sai); null hay không gửi: bỏ chọn (câu dạng khác chỉ gửi response)',
  })
  @IsOptional()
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
  @IsObject({ message: 'Câu trả lời phải là một đối tượng.' })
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
