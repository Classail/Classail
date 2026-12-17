import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ACCOUNT_LIMITS,
  MEMBER_STATUSES,
  ORG_ROLES,
  type ActivateRequest,
  type CreateOrganizationRequest,
  type InviteRequest,
  type MemberQuery,
  type MemberStatus,
  type OrgRole,
  type ResendActivationRequest,
  type UpdateMemberRequest,
  type UpdateOrganizationRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun organizations. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// Quy tắc nghiệp vụ (RB-44, hạn lời mời, phân loại email) kiểm tra ở service và policy, không ở đây.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Tên miền như hcmus.edu.vn; chuỗi rỗng nghĩa là không có tên miền. */
const DOMAIN_PATTERN =
  /^$|^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const DOMAIN_MESSAGE = 'Tên miền chưa đúng định dạng, ví dụ hcmus.edu.vn.';

/** Vai trò đổi được sau khi mời (RB-44): không có Quản trị. */
const MEMBER_ROLES = [
  'TEACHER',
  'LEARNER',
] as const satisfies readonly OrgRole[];

export class CreateOrganizationDto implements CreateOrganizationRequest {
  @ApiProperty({
    minLength: 2,
    maxLength: 120,
    example: 'Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên',
  })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Tên tổ chức cần ít nhất 2 ký tự.' })
  @MaxLength(120, { message: 'Tên tổ chức tối đa 120 ký tự.' })
  name!: string;

  @ApiPropertyOptional({
    maxLength: 253,
    example: 'hcmus.edu.vn',
    description: 'Tên miền email, không bắt buộc; chuỗi rỗng coi như không có',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(253, { message: 'Tên miền tối đa 253 ký tự.' })
  @Matches(DOMAIN_PATTERN, { message: DOMAIN_MESSAGE })
  domain?: string;
}

export class UpdateOrganizationDto implements UpdateOrganizationRequest {
  @ApiPropertyOptional({ minLength: 2, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Tên tổ chức cần ít nhất 2 ký tự.' })
  @MaxLength(120, { message: 'Tên tổ chức tối đa 120 ký tự.' })
  name?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 253,
    example: 'hcmus.edu.vn',
    description: 'null hoặc chuỗi rỗng: xoá tên miền',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(253, { message: 'Tên miền tối đa 253 ký tự.' })
  @Matches(DOMAIN_PATTERN, { message: DOMAIN_MESSAGE })
  domain?: string | null;
}

export class MemberQueryDto extends PageQueryDto implements MemberQuery {
  @ApiPropertyOptional({ enum: ORG_ROLES })
  @IsOptional()
  @IsIn(ORG_ROLES, { message: 'Vai trò không hợp lệ.' })
  role?: OrgRole;

  @ApiPropertyOptional({ enum: MEMBER_STATUSES })
  @IsOptional()
  @IsIn(MEMBER_STATUSES, { message: 'Trạng thái thành viên không hợp lệ.' })
  status?: MemberStatus;
}

export class UpdateMemberDto implements UpdateMemberRequest {
  @ApiProperty({ enum: MEMBER_ROLES })
  @IsIn(MEMBER_ROLES, {
    message: 'Chỉ đổi vai trò giữa Giảng viên và Người học.',
  })
  role!: (typeof MEMBER_ROLES)[number];
}

export class InviteDto implements InviteRequest {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: 50,
    example: ['minh.tran@hcmus.edu.vn', 'khanh.hg@csc.hcmus.edu.vn'],
    description:
      'Email sai định dạng không làm hỏng cả yêu cầu: service trả outcome INVALID cho email đó',
  })
  @IsArray({ message: 'Danh sách email phải là một mảng.' })
  @ArrayMinSize(1, { message: 'Nhập ít nhất một email.' })
  @ArrayMaxSize(50, { message: 'Mỗi lần mời tối đa 50 email.' })
  @IsString({ each: true, message: 'Mỗi email phải là chữ.' })
  @MaxLength(254, { each: true, message: 'Email tối đa 254 ký tự.' })
  emails!: string[];

  @ApiProperty({ enum: ORG_ROLES })
  @IsIn(ORG_ROLES, {
    message: 'Vai trò chỉ là Giảng viên, Người học hoặc Quản trị viên.',
  })
  role!: OrgRole;
}

export class ActivateDto implements ActivateRequest {
  @ApiProperty({
    minLength: 1,
    maxLength: ACCOUNT_LIMITS.nameMaxLength,
    example: 'Hoàng Gia Khánh',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Tên hiển thị không được để trống.' })
  @MaxLength(ACCOUNT_LIMITS.nameMaxLength, {
    message: `Tên hiển thị tối đa ${ACCOUNT_LIMITS.nameMaxLength} ký tự.`,
  })
  name!: string;

  @ApiProperty({ minLength: 8, maxLength: 72, format: 'password' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu cần ít nhất 8 ký tự.' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự.' })
  password!: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MESSAGE = 'Email chưa đúng định dạng, ví dụ ban@hcmus.edu.vn.';

export class ResendActivationDto implements ResendActivationRequest {
  @ApiProperty({
    maxLength: 254,
    example: 'sinhvien@hcmus.edu.vn',
    description: 'Email nhận lại liên kết kích hoạt',
  })
  @Transform(trim)
  @IsString()
  @MaxLength(254, { message: 'Email tối đa 254 ký tự.' })
  @Matches(EMAIL_PATTERN, { message: EMAIL_MESSAGE })
  email!: string;
}
