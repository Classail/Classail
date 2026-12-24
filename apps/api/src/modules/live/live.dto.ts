import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Allow,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LIVE_ADVANCE_MODES,
  LIVE_KINDS,
  LIVE_THEME_AUTO,
  LIVE_THEMES_RELEASED,
  QUESTION_LIMITS,
  type AddAcceptedAnswerRequest,
  type AvatarInput,
  type NextQuestionRequest,
  type CreateLiveRequest,
  type JoinLiveRequest,
  type LiveForm,
  type LiveFormAnswers,
  type LiveAdvanceMode,
  type LiveAnswerRequest,
  type LiveKind,
  type LiveThemeChoice,
  type UpdateLiveRequest,
  type UpdateParticipantRequest,
} from '@classail/contracts';

// Request DTO của mô-đun live. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// DTO chỉ kiểm tra định dạng. Quy tắc theo trạng thái phiên (RB-06, RB-07, RB-36), độ dài tên sau khi trim
// (RB-40, NAME_INVALID) và giá trị nhân vật có trong danh mục (RB-35) kiểm tra ở service.

/** Lựa chọn chủ đề nhận qua API (RB-139): tự động hoặc một chủ đề đã phát hành. */
const LIVE_THEME_CHOICES: LiveThemeChoice[] = [
  LIVE_THEME_AUTO,
  ...LIVE_THEMES_RELEASED,
];

export class AvatarInputDto implements AvatarInput {
  @ApiProperty({
    maxLength: 32,
    example: 'cat',
    description: 'Con vật trong danh mục cố định (RB-35)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Chọn con vật cho nhân vật.' })
  @MaxLength(32)
  skin!: string;

  @ApiProperty({
    maxLength: 32,
    example: '#FF9A3D',
    description: 'Màu trong danh mục cố định (RB-35)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Chọn màu cho nhân vật.' })
  @MaxLength(32)
  color!: string;

  @ApiProperty({
    maxLength: 32,
    example: 'crown',
    description: 'Phụ kiện trong danh mục cố định (RB-35)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Chọn phụ kiện cho nhân vật.' })
  @MaxLength(32)
  accessory!: string;
}

export class CreateLiveDto implements CreateLiveRequest {
  @Allow()
  @ApiPropertyOptional({ description: 'Biểu mẫu riêng của phiên live lớp.' })
  form?: LiveForm;
  @ApiProperty({ format: 'uuid', description: 'Quiz đã xuất bản (RB-03)' })
  @IsUUID('all', { message: 'quizId phải là UUID.' })
  quizId!: string;

  @ApiProperty({
    enum: LIVE_KINDS,
    description:
      'OPEN: nhập tên. CLASS: vào bằng PIN và biểu mẫu, gắn kết quả theo MSSV (F14).',
  })
  @IsIn(LIVE_KINDS)
  kind!: LiveKind;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Bắt buộc khi kind = CLASS; live mở thì bỏ qua.',
  })
  @ValidateIf((dto: CreateLiveDto) => dto.kind === 'CLASS')
  @IsUUID('all', { message: 'Live lớp cần chọn lớp.' })
  classId?: string;

  @ApiPropertyOptional({
    enum: LIVE_ADVANCE_MODES,
    default: 'TEACHER',
    description:
      'TEACHER: giáo viên chuyển câu. AUTO: mỗi người tự sang câu (RB-38). Đổi được trong sảnh khi còn CHỜ, không đổi sau khi bắt đầu (RB-37, RB-132).',
  })
  @IsOptional()
  @IsIn(LIVE_ADVANCE_MODES)
  advanceMode?: LiveAdvanceMode;

  @ApiPropertyOptional({
    minimum: 10,
    maximum: 300,
    default: 30,
    description: 'Giây mỗi câu (RB-25).',
  })
  @IsOptional()
  @IsInt()
  @Min(10, { message: 'Thời lượng mỗi câu từ 10 đến 300 giây.' })
  @Max(300, { message: 'Thời lượng mỗi câu từ 10 đến 300 giây.' })
  questionDuration?: number;

  @ApiPropertyOptional({
    default: false,
    description:
      'Điểm theo tốc độ: câu đúng 50 đến 100 điểm theo thời gian trả lời; đổi được trong sảnh khi còn CHỜ, không đổi sau khi bắt đầu (RB-110, RB-132).',
  })
  @IsOptional()
  @IsBoolean()
  speedScoring?: boolean;
}

/** Gửi trường nào đổi trường đó; service chặn request không có trường nào (VALIDATION_FAILED). */
export class UpdateLiveDto implements UpdateLiveRequest {
  @ApiPropertyOptional({
    description:
      'true: ẩn nhân vật trên màn chiếu (sảnh và bảng xếp hạng của giáo viên); đổi được ở mọi trạng thái (RB-42).',
  })
  @IsOptional()
  @IsBoolean()
  hideAvatars?: boolean;

  @ApiPropertyOptional({
    enum: LIVE_ADVANCE_MODES,
    description:
      'Cách chuyển câu; chỉ đổi khi phòng còn CHỜ (RB-37, RB-132), không thì LIVE_ALREADY_STARTED.',
  })
  @IsOptional()
  @IsIn(LIVE_ADVANCE_MODES)
  advanceMode?: LiveAdvanceMode;

  @ApiPropertyOptional({
    minimum: 10,
    maximum: 300,
    description:
      'Giây mỗi câu; chỉ đổi khi phòng còn CHỜ (RB-25, RB-132), không thì LIVE_ALREADY_STARTED.',
  })
  @IsOptional()
  @IsInt()
  @Min(10, { message: 'Thời lượng mỗi câu từ 10 đến 300 giây.' })
  @Max(300, { message: 'Thời lượng mỗi câu từ 10 đến 300 giây.' })
  questionDuration?: number;

  @ApiPropertyOptional({
    description:
      'Điểm theo tốc độ; chỉ đổi khi phòng còn CHỜ (RB-110, RB-132), không thì LIVE_ALREADY_STARTED.',
  })
  @IsOptional()
  @IsBoolean()
  speedScoring?: boolean;

  @ApiPropertyOptional({
    enum: LIVE_THEME_CHOICES,
    description:
      'Chủ đề của phòng, AUTO là tự động theo ngày; chỉ đổi khi phòng còn CHỜ (RB-139), không thì LIVE_ALREADY_STARTED.',
  })
  @ValidateIf((dto: UpdateLiveDto) => dto.themeChoice !== undefined)
  @IsIn(LIVE_THEME_CHOICES, { message: 'Chủ đề không có trong danh sách.' })
  themeChoice?: LiveThemeChoice;
}

/** Tham số đường dẫn GET /live-rooms/{pin}. */
export class LiveRoomParamsDto {
  @ApiProperty({ example: '482913', pattern: '^\\d{6}$' })
  @Matches(/^\d{6}$/, { message: 'PIN gồm 6 chữ số.' })
  pin!: string;
}

export class JoinLiveDto implements JoinLiveRequest {
  @IsOptional()
  @IsString()
  @MaxLength(256)
  participantToken?: string;
  @Allow()
  @ApiPropertyOptional({ description: 'Giá trị biểu mẫu vào live lớp.' })
  formAnswers?: LiveFormAnswers;
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 16,
    description:
      'Tên hiển thị 1–16 ký tự sau khi trim (service trả NAME_INVALID nếu không đạt). Live lớp ưu tiên trường tên của biểu mẫu, rồi tên tài khoản hoặc tên này (RB-40).',
  })
  @IsOptional()
  @IsString({ message: 'Tên hiển thị phải là chữ.' })
  name?: string;

  @ApiPropertyOptional({ type: AvatarInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AvatarInputDto)
  avatar?: AvatarInputDto;
}

export class UpdateParticipantDto implements UpdateParticipantRequest {
  @ApiPropertyOptional({ type: AvatarInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AvatarInputDto)
  avatar?: AvatarInputDto;
}

/** Chỉ số lựa chọn lớn nhất mà một câu có thể có (một đáp án 4 lựa chọn, khảo sát tối đa 6). */
const MAX_CHOICE_INDEX =
  Math.max(QUESTION_LIMITS.choiceOptionCount, QUESTION_LIMITS.pollOptions.max) -
  1;

export class LiveAnswerDto implements LiveAnswerRequest {
  @ApiPropertyOptional({
    minimum: 0,
    maximum: MAX_CHOICE_INDEX,
    description: `Chỉ số lựa chọn, 0 đến ${MAX_CHOICE_INDEX}; máy chủ còn kiểm theo số lựa chọn của câu`,
  })
  @IsOptional()
  @IsInt({ message: 'Lựa chọn phải là số nguyên.' })
  @Min(0, { message: `Lựa chọn từ 0 đến ${MAX_CHOICE_INDEX}.` })
  @Max(MAX_CHOICE_INDEX, {
    message: `Lựa chọn từ 0 đến ${MAX_CHOICE_INDEX}.`,
  })
  choice?: number;

  @ApiPropertyOptional({
    type: Object,
    description:
      'Câu trả lời theo dạng câu hỏi; có trường này thì choice bị bỏ qua.',
  })
  @IsOptional()
  @IsObject()
  response?: LiveAnswerRequest['response'];
}

export class ModerateLiveAnswerDto {
  @IsBoolean()
  hidden!: boolean;
}

export class NextQuestionDto implements NextQuestionRequest {
  @ApiProperty({
    minimum: 0,
    description: 'Câu đang mở mà host nhìn thấy (LiveHostView.currentIndex)',
  })
  @IsInt()
  @Min(0)
  fromIndex!: number;
}

/** POST /live-sessions/{id}/questions/{questionIndex}/accepted-answers (RB-104); cùng dạng với bài giao. */
export class AddLiveAcceptedAnswerDto implements AddAcceptedAnswerRequest {
  @ApiProperty({ maxLength: QUESTION_LIMITS.fillInAnswers.maxLength })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Đáp án phải là chữ.' })
  @MinLength(1, { message: 'Đáp án không được để trống.' })
  @MaxLength(QUESTION_LIMITS.fillInAnswers.maxLength, {
    message: `Đáp án tối đa ${QUESTION_LIMITS.fillInAnswers.maxLength} ký tự.`,
  })
  answer!: string;
}
