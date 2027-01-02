import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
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
  NOTICE_TEXT_MAX_LENGTH,
  PLAN_CODE_PATTERN,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_FEATURES,
  PLAN_KINDS,
  PLAN_NAME_MAX_LENGTH,
  PLAN_PRICE_NOTE_MAX_LENGTH,
  PLAN_STATES,
  PLATFORM_ACCOUNT_STATUSES,
  PLATFORM_ORG_STATUSES,
  SUBSCRIPTION_NOTE_MAX_LENGTH,
  SUSPEND_REASON_MAX_LENGTH,
  SYSTEM_NOTICE_LEVELS,
  type AiUsageQuery,
  type AssignPlanRequest,
  type CreatePlanRequest,
  type OverviewTrendQuery,
  type PlanFeature,
  type PlanKind,
  type PlanLimits,
  type PlanState,
  type PlatformAccountQuery,
  type PlatformAccountStatus,
  type PlatformOrgQuery,
  type PlatformOrgStatus,
  type SaveSystemNoticeRequest,
  type SuspendRequest,
  type SystemNoticeLevel,
  type UpdatePlanRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun platform-system (E16). Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// Kiểm tra định dạng ở đây; quy tắc nghiệp vụ (khoảng thời gian hợp lệ, gói đang bán…) ở service.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
/** Chuỗi rỗng sau khi trim thành null (trường tuỳ chọn có thể xoá). */
const trimToNull = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const t = value.trim();
  return t === '' ? null : t;
};
const LIMIT_MAX = 1_000_000;

// ---------- Chung ----------

export class SuspendDto implements SuspendRequest {
  @ApiProperty({
    minLength: 1,
    maxLength: SUSPEND_REASON_MAX_LENGTH,
    example: 'Phát tán quiz lừa đảo, nhiều báo cáo vi phạm.',
    description: 'Lý do khoá (RB-116, RB-118)',
  })
  @Transform(trim)
  @IsString({ message: 'Lý do phải là chữ.' })
  @MinLength(1, { message: 'Ghi lý do khoá.' })
  @MaxLength(SUSPEND_REASON_MAX_LENGTH, {
    message: `Lý do tối đa ${SUSPEND_REASON_MAX_LENGTH} ký tự.`,
  })
  reason!: string;
}

// ---------- Tổng quan (F67) ----------

export class OverviewTrendQueryDto implements OverviewTrendQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: 90, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số ngày phải là số nguyên.' })
  @Min(1, { message: 'Số ngày tối thiểu là 1.' })
  @Max(90, { message: 'Số ngày tối đa là 90.' })
  days?: number;
}

// ---------- Tổ chức (F68) ----------

export class PlatformOrgQueryDto
  extends PageQueryDto
  implements PlatformOrgQuery
{
  @ApiPropertyOptional({ example: 'hcmus', description: 'Tên hoặc tên miền' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100, { message: 'Từ khoá tối đa 100 ký tự.' })
  override q?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'Id gói không hợp lệ.' })
  planId?: string;

  @ApiPropertyOptional({ enum: PLATFORM_ORG_STATUSES })
  @IsOptional()
  @IsIn(PLATFORM_ORG_STATUSES, { message: 'Trạng thái không hợp lệ.' })
  status?: PlatformOrgStatus;

  @ApiPropertyOptional({ enum: PLAN_STATES })
  @IsOptional()
  @IsIn(PLAN_STATES, { message: 'Trạng thái gói không hợp lệ.' })
  planState?: PlanState;
}

// ---------- Gói (F69) ----------

export class PlanLimitsDto implements PlanLimits {
  @ApiProperty({ example: 200 })
  @IsInt({ message: 'Hạn mức thành viên phải là số nguyên.' })
  @Min(0)
  @Max(LIMIT_MAX)
  maxMembers!: number;

  @ApiProperty({ example: 50 })
  @IsInt({ message: 'Hạn mức lớp phải là số nguyên.' })
  @Min(0)
  @Max(LIMIT_MAX)
  maxClasses!: number;

  @ApiProperty({ example: 5 })
  @IsInt({ message: 'Hạn mức live đồng thời phải là số nguyên.' })
  @Min(0)
  @Max(LIMIT_MAX)
  maxConcurrentLive!: number;

  @ApiProperty({ example: 2000 })
  @IsInt({ message: 'Hạn mức lượt AI phải là số nguyên.' })
  @Min(0)
  @Max(LIMIT_MAX)
  aiCallsPerMonth!: number;

  @ApiPropertyOptional({
    example: 3,
    description: 'LMS tự khai báo (RB-125); bỏ trống là 0.',
  })
  @IsOptional()
  @IsInt({ message: 'Hạn mức LMS phải là số nguyên.' })
  @Min(0)
  @Max(LIMIT_MAX)
  maxLms?: number;

  @ApiPropertyOptional({
    example: 10,
    description: 'Admin của mỗi nhóm (RB-142); bỏ trống là 1.',
  })
  @IsOptional()
  @IsInt({ message: 'Hạn mức Admin phải là số nguyên.' })
  @Min(0)
  @Max(LIMIT_MAX)
  maxAdmins?: number;
}

export class PartialPlanLimitsDto implements Partial<PlanLimits> {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMIT_MAX)
  maxMembers?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMIT_MAX)
  maxClasses?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMIT_MAX)
  maxConcurrentLive?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMIT_MAX)
  aiCallsPerMonth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMIT_MAX)
  maxLms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(LIMIT_MAX)
  maxAdmins?: number;
}

export class CreatePlanDto implements CreatePlanRequest {
  @ApiProperty({ example: 'standard', pattern: PLAN_CODE_PATTERN.source })
  @Transform(trim)
  @IsString()
  @Matches(PLAN_CODE_PATTERN, {
    message:
      'Mã gói 2 đến 32 ký tự chữ thường, số, gạch ngang và bắt đầu bằng chữ.',
  })
  code!: string;

  @ApiProperty({ example: 'Tiêu chuẩn', maxLength: PLAN_NAME_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập tên gói.' })
  @MaxLength(PLAN_NAME_MAX_LENGTH, {
    message: `Tên gói tối đa ${PLAN_NAME_MAX_LENGTH} ký tự.`,
  })
  name!: string;

  @ApiPropertyOptional({ maxLength: PLAN_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(PLAN_DESCRIPTION_MAX_LENGTH, {
    message: `Mô tả tối đa ${PLAN_DESCRIPTION_MAX_LENGTH} ký tự.`,
  })
  description?: string | null;

  @ApiPropertyOptional({ enum: PLAN_KINDS, default: 'ORGANIZATION' })
  @IsOptional()
  @IsIn(PLAN_KINDS, { message: 'Loại gói không hợp lệ.' })
  kind?: PlanKind;

  @ApiPropertyOptional({ enum: PLAN_FEATURES, isArray: true })
  @IsOptional()
  @IsArray({ message: 'Danh sách tính năng không hợp lệ.' })
  @ArrayUnique({ message: 'Tính năng bị lặp.' })
  @IsIn(PLAN_FEATURES, { each: true, message: 'Tính năng không hợp lệ.' })
  features?: PlanFeature[];

  @ApiProperty({ type: PlanLimitsDto })
  @ValidateNested()
  @Type(() => PlanLimitsDto)
  limits!: PlanLimitsDto;

  @ApiPropertyOptional({
    example: '2.000.000 đ/năm',
    maxLength: PLAN_PRICE_NOTE_MAX_LENGTH,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(PLAN_PRICE_NOTE_MAX_LENGTH, {
    message: `Ghi chú giá tối đa ${PLAN_PRICE_NOTE_MAX_LENGTH} ký tự.`,
  })
  priceNote?: string | null;
}

export class UpdatePlanDto implements UpdatePlanRequest {
  @ApiPropertyOptional({ maxLength: PLAN_NAME_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập tên gói.' })
  @MaxLength(PLAN_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ maxLength: PLAN_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(PLAN_DESCRIPTION_MAX_LENGTH)
  description?: string | null;

  @ApiPropertyOptional({ enum: PLAN_FEATURES, isArray: true })
  @IsOptional()
  @IsArray({ message: 'Danh sách tính năng không hợp lệ.' })
  @ArrayUnique({ message: 'Tính năng bị lặp.' })
  @IsIn(PLAN_FEATURES, { each: true, message: 'Tính năng không hợp lệ.' })
  features?: PlanFeature[];

  @ApiPropertyOptional({ type: PartialPlanLimitsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartialPlanLimitsDto)
  limits?: PartialPlanLimitsDto;

  @ApiPropertyOptional({ maxLength: PLAN_PRICE_NOTE_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(PLAN_PRICE_NOTE_MAX_LENGTH)
  priceNote?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean({ message: 'Trạng thái bán phải là true hoặc false.' })
  active?: boolean;
}

export class AssignPlanDto implements AssignPlanRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'Id gói không hợp lệ.' })
  planId!: string;

  @ApiProperty({ example: '2026-12-08T00:00:00.000+07:00' })
  @IsISO8601({}, { message: 'Ngày bắt đầu không hợp lệ.' })
  startsAt!: string;

  @ApiProperty({
    example: '2027-12-08T00:00:00.000+07:00',
    nullable: true,
    description: 'null: không hết hạn',
  })
  @IsOptional()
  @IsISO8601({}, { message: 'Ngày hết hạn không hợp lệ.' })
  expiresAt!: string | null;

  @ApiPropertyOptional({
    example: 'HĐ 12/2026-HCMUS, đã nhận chuyển khoản',
    maxLength: SUBSCRIPTION_NOTE_MAX_LENGTH,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(SUBSCRIPTION_NOTE_MAX_LENGTH, {
    message: `Ghi chú tối đa ${SUBSCRIPTION_NOTE_MAX_LENGTH} ký tự.`,
  })
  note?: string | null;
}

// ---------- Tài khoản (F70) ----------

export class PlatformAccountQueryDto
  extends PageQueryDto
  implements PlatformAccountQuery
{
  @ApiPropertyOptional({ example: 'ha.nt@hcmus.edu.vn' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Nhập ít nhất 2 ký tự để tìm.' })
  @MaxLength(100, { message: 'Từ khoá tối đa 100 ký tự.' })
  override q?: string;

  @ApiPropertyOptional({ enum: PLATFORM_ACCOUNT_STATUSES })
  @IsOptional()
  @IsIn(PLATFORM_ACCOUNT_STATUSES, { message: 'Trạng thái không hợp lệ.' })
  status?: PlatformAccountStatus;
}

// ---------- Chi phí AI (F71) ----------

export class AiUsageQueryDto implements AiUsageQuery {
  @ApiProperty({ example: '2026-12-01T00:00:00.000+07:00' })
  @IsISO8601({}, { message: 'Thời điểm bắt đầu không hợp lệ.' })
  from!: string;

  @ApiProperty({ example: '2027-01-01T00:00:00.000+07:00' })
  @IsISO8601({}, { message: 'Thời điểm kết thúc không hợp lệ.' })
  to!: string;
}

// ---------- Thông báo hệ thống (F72) ----------

export class SaveSystemNoticeDto implements SaveSystemNoticeRequest {
  @ApiProperty({ enum: SYSTEM_NOTICE_LEVELS })
  @IsIn(SYSTEM_NOTICE_LEVELS, { message: 'Mức thông báo không hợp lệ.' })
  level!: SystemNoticeLevel;

  @ApiProperty({
    example: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
    maxLength: NOTICE_TEXT_MAX_LENGTH,
  })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập nội dung tiếng Việt.' })
  @MaxLength(NOTICE_TEXT_MAX_LENGTH, {
    message: `Nội dung tối đa ${NOTICE_TEXT_MAX_LENGTH} ký tự.`,
  })
  textVi!: string;

  @ApiProperty({
    example: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
    maxLength: NOTICE_TEXT_MAX_LENGTH,
  })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập nội dung tiếng Anh.' })
  @MaxLength(NOTICE_TEXT_MAX_LENGTH, {
    message: `Nội dung tối đa ${NOTICE_TEXT_MAX_LENGTH} ký tự.`,
  })
  textEn!: string;

  @ApiProperty({ example: '2026-12-10T21:30:00.000+07:00' })
  @IsISO8601({}, { message: 'Giờ bắt đầu không hợp lệ.' })
  startsAt!: string;

  @ApiProperty({ example: '2026-12-10T23:00:00.000+07:00' })
  @IsISO8601({}, { message: 'Giờ kết thúc không hợp lệ.' })
  endsAt!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('all', { message: 'Id tổ chức không hợp lệ.' })
  orgId?: string | null;
}
