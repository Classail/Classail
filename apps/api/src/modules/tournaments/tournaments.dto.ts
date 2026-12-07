import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
  ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
  LIVE_ADVANCE_MODES,
  TOURNAMENT_CODE_ALPHABET,
  TOURNAMENT_CODE_LENGTH,
  TOURNAMENT_DESCRIPTION_MAX_LENGTH,
  TOURNAMENT_MAX_PLAYERS,
  TOURNAMENT_NAME_MAX_LENGTH,
  type AddTournamentRoundRequest,
  type CreateTournamentRequest,
  type FinishTournamentRoundRequest,
  type JoinTournamentRequest,
  type LiveAdvanceMode,
  type TournamentRoundKind,
  type UpdateTournamentRequest,
} from '@aquora/contracts';
import { AntiCheatSettingsDto } from '../assignments/assignments.dto';

// Request DTO của mô-đun tournaments. DTO chỉ kiểm tra định dạng; trạng thái giải, quyền và số người kiểm tra ở service.

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const upperTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const TOURNAMENT_CODE = new RegExp(
  `^[${TOURNAMENT_CODE_ALPHABET}]{${TOURNAMENT_CODE_LENGTH}}$`,
);
const ROUND_KINDS = [
  'LIVE',
  'ASSIGNMENT',
] as const satisfies readonly TournamentRoundKind[];

export class CreateTournamentDto implements CreateTournamentRequest {
  @ApiProperty({
    example: 'Đấu trường CSC10004 HK1 2026-2027',
    maxLength: TOURNAMENT_NAME_MAX_LENGTH,
  })
  @Transform(trim)
  @IsString({ message: 'Tên giải phải là chuỗi.' })
  @IsNotEmpty({ message: 'Nhập tên giải.' })
  @MaxLength(TOURNAMENT_NAME_MAX_LENGTH, {
    message: `Tên giải tối đa ${TOURNAMENT_NAME_MAX_LENGTH} ký tự.`,
  })
  name!: string;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: TOURNAMENT_DESCRIPTION_MAX_LENGTH,
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Mô tả phải là chuỗi.' })
  @MaxLength(TOURNAMENT_DESCRIPTION_MAX_LENGTH, {
    message: `Mô tả tối đa ${TOURNAMENT_DESCRIPTION_MAX_LENGTH} ký tự.`,
  })
  description?: string | null;
}

export class UpdateTournamentDto implements UpdateTournamentRequest {
  @ApiPropertyOptional({ maxLength: TOURNAMENT_NAME_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Tên giải phải là chuỗi.' })
  @IsNotEmpty({ message: 'Nhập tên giải.' })
  @MaxLength(TOURNAMENT_NAME_MAX_LENGTH, {
    message: `Tên giải tối đa ${TOURNAMENT_NAME_MAX_LENGTH} ký tự.`,
  })
  name?: string;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: TOURNAMENT_DESCRIPTION_MAX_LENGTH,
    description: 'null: xoá mô tả.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Mô tả phải là chuỗi.' })
  @MaxLength(TOURNAMENT_DESCRIPTION_MAX_LENGTH, {
    message: `Mô tả tối đa ${TOURNAMENT_DESCRIPTION_MAX_LENGTH} ký tự.`,
  })
  description?: string | null;
}

export class JoinTournamentDto implements JoinTournamentRequest {
  @ApiProperty({
    example: 'K7M2QX',
    description: `${TOURNAMENT_CODE_LENGTH} ký tự chữ in hoa và số, không có 0, O, 1, I, L (RB-111).`,
  })
  @Transform(upperTrim)
  @Matches(TOURNAMENT_CODE, {
    message: `Mã giải gồm ${TOURNAMENT_CODE_LENGTH} ký tự chữ và số.`,
  })
  code!: string;

  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 16,
    description:
      'Tên hiển thị trong giải 1–16 ký tự; bỏ trống thì lấy tên tài khoản (RB-40).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Tên hiển thị phải là chuỗi.' })
  @Length(1, 16, { message: 'Tên hiển thị từ 1 đến 16 ký tự.' })
  name?: string;
}

/** Tuỳ chọn vòng live, như CreateLiveDto (RB-25, RB-38, RB-110). */
export class TournamentLiveRoundSettingsDto {
  @ApiPropertyOptional({ enum: LIVE_ADVANCE_MODES, default: 'TEACHER' })
  @IsOptional()
  @IsIn(LIVE_ADVANCE_MODES, {
    message: 'Cách chuyển câu là TEACHER hoặc AUTO.',
  })
  advanceMode?: LiveAdvanceMode;

  @ApiPropertyOptional({
    minimum: 10,
    maximum: 300,
    default: 30,
    description: 'Giây mỗi câu (RB-25).',
  })
  @IsOptional()
  @IsInt({ message: 'Thời lượng mỗi câu phải là số giây nguyên.' })
  @Min(10, { message: 'Thời lượng mỗi câu từ 10 đến 300 giây.' })
  @Max(300, { message: 'Thời lượng mỗi câu từ 10 đến 300 giây.' })
  questionDuration?: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Điểm theo tốc độ (RB-110).',
  })
  @IsOptional()
  @IsBoolean({ message: 'speedScoring chỉ nhận true hoặc false.' })
  speedScoring?: boolean;
}

/** Tuỳ chọn vòng bài tự làm, như CreateAssignmentDto (RB-107, RB-109). */
export class TournamentAssignmentRoundSettingsDto {
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
    maximum: ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
    description: 'Giới hạn thời gian mỗi lượt, phút; null: không giới hạn.',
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
    description: 'Biện pháp chống gian lận; null: không bật (RB-107).',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AntiCheatSettingsDto)
  antiCheat?: AntiCheatSettingsDto | null;
}

export class AddTournamentRoundDto implements AddTournamentRoundRequest {
  @ApiProperty({
    format: 'uuid',
    description: 'Quiz đã xuất bản của chủ giải (RB-112).',
  })
  @IsUUID('all', { message: 'quizId phải là UUID.' })
  quizId!: string;

  @ApiProperty({
    enum: ROUND_KINDS,
    description: 'LIVE: phiên live. ASSIGNMENT: bài tự làm.',
  })
  @IsIn(ROUND_KINDS, { message: 'Hình thức vòng là LIVE hoặc ASSIGNMENT.' })
  kind!: TournamentRoundKind;

  @ApiPropertyOptional({
    type: () => TournamentLiveRoundSettingsDto,
    description: 'Chỉ khi kind = LIVE.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TournamentLiveRoundSettingsDto)
  live?: TournamentLiveRoundSettingsDto;

  @ApiPropertyOptional({
    type: () => TournamentAssignmentRoundSettingsDto,
    description: 'Chỉ khi kind = ASSIGNMENT.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TournamentAssignmentRoundSettingsDto)
  assignment?: TournamentAssignmentRoundSettingsDto;
}

export class FinishTournamentRoundDto implements FinishTournamentRoundRequest {
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: TOURNAMENT_MAX_PLAYERS,
    description:
      'Chỉ giữ top N; người đồng hạng ở vị trí N đều được giữ. Bỏ trống: không loại (RB-113).',
  })
  @IsOptional()
  @IsInt({ message: 'Số người giữ lại phải là số nguyên.' })
  @Min(1, {
    message: `Số người giữ lại từ 1 đến ${TOURNAMENT_MAX_PLAYERS}.`,
  })
  @Max(TOURNAMENT_MAX_PLAYERS, {
    message: `Số người giữ lại từ 1 đến ${TOURNAMENT_MAX_PLAYERS}.`,
  })
  keepTopN?: number | null;
}
