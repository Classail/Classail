import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  LTI_LIMITS,
  LTI_PLATFORM_STATUSES,
  LTI_VENDORS,
  type LtiDeepLinkResponseRequest,
  type LtiLaunchOpenRequest,
  type LtiLaunchPreviewRequest,
  type LtiPlatformStatus,
  type LtiTicketRequest,
  type LtiVendor,
  type SaveLtiPlatformRequest,
  type SaveMyLtiPlatformRequest,
  type UpdateLtiSettingsRequest,
} from '@classail/contracts';

// Request DTO của mô-đun lti (F95, F96). Mỗi lớp `implements` kiểu ở @classail/contracts. Kiểm định dạng ở đây; trùng LMS,
// địa chỉ công khai, bỏ trùng danh sách ở service.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
/** Chuỗi rỗng sau khi trim thành null (trường tuỳ chọn có thể xoá). */
const trimToNull = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const t = value.trim();
  return t === '' ? null : t;
};
const trimList = ({ value }: TransformFnParams): unknown =>
  Array.isArray(value)
    ? value.map((v) => (typeof v === 'string' ? v.trim() : v))
    : value;

/** localhost và tên máy trong Docker không có TLD (Moodle Docker khi phát triển). */
const URL_OPTIONS = {
  require_tld: false,
  require_protocol: true,
  protocols: ['http', 'https'],
};
const urlMessage = 'Nhập địa chỉ đầy đủ, bắt đầu bằng http:// hoặc https://.';
/** LMS tự khai báo (RB-136): chỉ https; localhost và tên máy nội bộ không có TLD bị từ chối ngay. */
const PUBLIC_URL_OPTIONS = {
  require_protocol: true,
  protocols: ['https'],
  disallow_auth: true,
};
const publicUrlMessage = 'Nhập địa chỉ công khai, bắt đầu bằng https://.';
/** Tên miền, không có @ (bỏ @ đầu trước khi kiểm). */
const DOMAIN_RE = /^@?([a-z0-9-]+\.)+[a-z]{2,}$/i;

export class UpdateLtiSettingsDto implements UpdateLtiSettingsRequest {
  @ApiProperty({ description: 'Bật hay tắt tích hợp LMS cho toàn hệ thống' })
  @IsBoolean({ message: 'enabled phải là true hoặc false.' })
  enabled!: boolean;
}

export class SaveLtiPlatformDto implements SaveLtiPlatformRequest {
  @ApiProperty({ example: 'Moodle HCMUS', maxLength: LTI_LIMITS.nameMaxLength })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập tên hiển thị.' })
  @MaxLength(LTI_LIMITS.nameMaxLength, {
    message: `Tên tối đa ${LTI_LIMITS.nameMaxLength} ký tự.`,
  })
  name!: string;

  @ApiProperty({ enum: LTI_VENDORS })
  @IsIn(LTI_VENDORS, { message: 'Loại LMS không hợp lệ.' })
  vendor!: LtiVendor;

  @ApiProperty({
    example: 'https://courses.fit.hcmus.edu.vn',
    description: 'Platform ID (issuer)',
  })
  @Transform(trim)
  @IsUrl(URL_OPTIONS, { message: urlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  issuer!: string;

  @ApiProperty({ example: 'Tq3bWl1zKbBnVHc' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập Client ID.' })
  @MaxLength(LTI_LIMITS.idMaxLength)
  clientId!: string;

  @ApiProperty({ type: [String], example: ['1'] })
  @Transform(trimList)
  @IsArray({ message: 'Deployment ID phải là một danh sách.' })
  @ArrayMaxSize(LTI_LIMITS.deploymentsMax, {
    message: `Tối đa ${LTI_LIMITS.deploymentsMax} Deployment ID.`,
  })
  @IsString({ each: true })
  @MaxLength(LTI_LIMITS.idMaxLength, { each: true })
  deploymentIds!: string[];

  @ApiProperty({ example: 'https://courses.fit.hcmus.edu.vn/mod/lti/auth.php' })
  @Transform(trim)
  @IsUrl(URL_OPTIONS, { message: urlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  authUrl!: string;

  @ApiProperty({
    example: 'https://courses.fit.hcmus.edu.vn/mod/lti/token.php',
  })
  @Transform(trim)
  @IsUrl(URL_OPTIONS, { message: urlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  tokenUrl!: string;

  @ApiProperty({
    example: 'https://courses.fit.hcmus.edu.vn/mod/lti/certs.php',
  })
  @Transform(trim)
  @IsUrl(URL_OPTIONS, { message: urlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  jwksUrl!: string;

  @ApiProperty({ type: [String], example: ['hcmus.edu.vn'] })
  @Transform(trimList)
  @IsArray({ message: 'Tên miền email phải là một danh sách.' })
  @ArrayMaxSize(LTI_LIMITS.emailDomainsMax, {
    message: `Tối đa ${LTI_LIMITS.emailDomainsMax} tên miền.`,
  })
  @Matches(DOMAIN_RE, {
    each: true,
    message: 'Tên miền email không hợp lệ, ví dụ hcmus.edu.vn.',
  })
  emailDomains!: string[];

  @ApiPropertyOptional({
    enum: LTI_PLATFORM_STATUSES,
    description: 'Xác minh hay bỏ xác minh LMS tự khai báo; bỏ trống: giữ',
  })
  @IsOptional()
  @IsIn(LTI_PLATFORM_STATUSES, { message: 'Mức tin của LMS không hợp lệ.' })
  status?: LtiPlatformStatus;

  @ApiPropertyOptional({
    nullable: true,
    deprecated: true,
    description: 'Không còn dùng; giá trị bị bỏ qua',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsUUID('4', { message: 'Tổ chức không hợp lệ.' })
  orgId?: string | null;

  @ApiPropertyOptional({ description: 'Mặc định bật; bỏ trống khi sửa: giữ' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

/** LMS của tôi (RB-136): như trên nhưng mọi địa chỉ phải https, không có tên miền email hay mức tin. */
export class SaveMyLtiPlatformDto implements SaveMyLtiPlatformRequest {
  @ApiProperty({
    example: 'Moodle khoa CNTT',
    maxLength: LTI_LIMITS.nameMaxLength,
  })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập tên hiển thị.' })
  @MaxLength(LTI_LIMITS.nameMaxLength, {
    message: `Tên tối đa ${LTI_LIMITS.nameMaxLength} ký tự.`,
  })
  name!: string;

  @ApiProperty({ enum: LTI_VENDORS })
  @IsIn(LTI_VENDORS, { message: 'Loại LMS không hợp lệ.' })
  vendor!: LtiVendor;

  @ApiProperty({
    example: 'https://courses.fit.hcmus.edu.vn',
    description: 'Platform ID (issuer)',
  })
  @Transform(trim)
  @IsUrl(PUBLIC_URL_OPTIONS, { message: publicUrlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  issuer!: string;

  @ApiProperty({ example: 'Tq3bWl1zKbBnVHc' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập Client ID.' })
  @MaxLength(LTI_LIMITS.idMaxLength)
  clientId!: string;

  @ApiProperty({ type: [String], example: ['1'] })
  @Transform(trimList)
  @IsArray({ message: 'Deployment ID phải là một danh sách.' })
  @ArrayMaxSize(LTI_LIMITS.deploymentsMax, {
    message: `Tối đa ${LTI_LIMITS.deploymentsMax} Deployment ID.`,
  })
  @IsString({ each: true })
  @MaxLength(LTI_LIMITS.idMaxLength, { each: true })
  deploymentIds!: string[];

  @ApiProperty({ example: 'https://courses.fit.hcmus.edu.vn/mod/lti/auth.php' })
  @Transform(trim)
  @IsUrl(PUBLIC_URL_OPTIONS, { message: publicUrlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  authUrl!: string;

  @ApiProperty({
    example: 'https://courses.fit.hcmus.edu.vn/mod/lti/token.php',
  })
  @Transform(trim)
  @IsUrl(PUBLIC_URL_OPTIONS, { message: publicUrlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  tokenUrl!: string;

  @ApiProperty({
    example: 'https://courses.fit.hcmus.edu.vn/mod/lti/certs.php',
  })
  @Transform(trim)
  @IsUrl(PUBLIC_URL_OPTIONS, { message: publicUrlMessage })
  @MaxLength(LTI_LIMITS.urlMaxLength)
  jwksUrl!: string;

  @ApiPropertyOptional({ description: 'Mặc định bật; bỏ trống khi sửa: giữ' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class LtiTicketDto implements LtiTicketRequest {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  ticket!: string;
}

export class LtiLaunchPreviewDto implements LtiLaunchPreviewRequest {
  @ApiProperty({ description: 'Mã ở #l=… của trang /lti/launch' })
  @IsString()
  @MaxLength(200)
  launch!: string;
}

export class LtiLaunchOpenDto implements LtiLaunchOpenRequest {
  @ApiProperty({ description: 'Mã ở #l=… của trang /lti/launch' })
  @IsString()
  @MaxLength(200)
  launch!: string;

  @ApiPropertyOptional({
    description: 'Đồng ý nối tài khoản, bắt buộc ở lần đầu',
  })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
}

export class LtiDeepLinkResponseDto implements LtiDeepLinkResponseRequest {
  @ApiProperty()
  @IsUUID('all', { message: 'Chọn một bài giao.' })
  assignmentId!: string;
}
