import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  ACCOUNT_LIMITS,
  LOCALES,
  THEME_PREFERENCES,
  type Locale,
  type ThemePreference,
  type UpdatePreferencesRequest,
  type AcceptTermsRequest,
  type DeleteAccountRequest,
  type SetActiveOrganizationRequest,
  type UpdateMeRequest,
} from '@classail/contracts';

// Request DTO của mô-đun accounts. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateMeDto implements UpdateMeRequest {
  @ApiProperty({
    minLength: 1,
    maxLength: ACCOUNT_LIMITS.nameMaxLength,
    example: 'Nguyễn Thu Hà',
  })
  @Transform(trim)
  @IsString({ message: 'Tên hiển thị phải là chữ.' })
  @MinLength(1, { message: 'Tên hiển thị không được để trống.' })
  @MaxLength(ACCOUNT_LIMITS.nameMaxLength, {
    message: `Tên hiển thị tối đa ${ACCOUNT_LIMITS.nameMaxLength} ký tự.`,
  })
  name!: string;
}

export class UpdatePreferencesDto implements UpdatePreferencesRequest {
  @ApiProperty({
    enum: THEME_PREFERENCES,
    required: false,
    description: 'Giao diện Sáng, Tối, Theo máy (RB-97)',
  })
  @IsOptional()
  @IsIn(THEME_PREFERENCES, {
    message: 'Giao diện phải là LIGHT, DARK hoặc SYSTEM.',
  })
  theme?: ThemePreference;

  @ApiProperty({
    enum: LOCALES,
    required: false,
    description: 'Ngôn ngữ giao diện web (RB-96)',
  })
  @IsOptional()
  @IsIn(LOCALES, { message: 'Ngôn ngữ phải là VI hoặc EN.' })
  locale?: Locale;
}

export class SetActiveOrganizationDto implements SetActiveOrganizationRequest {
  @ApiProperty({
    format: 'uuid',
    nullable: true,
    type: String,
    description:
      'Tổ chức đã tham gia (MeResponse.memberships[].orgId); null là về tài khoản cá nhân',
  })
  @ValidateIf((_: unknown, value: unknown) => value !== null)
  @IsUUID('all', { message: 'organizationId phải là UUID hoặc null.' })
  organizationId!: string | null;
}

export class AcceptTermsDto implements AcceptTermsRequest {
  @ApiProperty({
    example: '1.0',
    description: 'Phải bằng LEGAL_TERMS_VERSION ở contracts (RB-62)',
  })
  @IsString({ message: 'Phiên bản điều khoản phải là chữ.' })
  @MinLength(1, { message: 'Thiếu phiên bản điều khoản.' })
  @MaxLength(20, { message: 'Phiên bản điều khoản tối đa 20 ký tự.' })
  termsVersion!: string;
}

export class DeleteAccountDto implements DeleteAccountRequest {
  @ApiProperty({
    example: 'minh.tran@hcmus.edu.vn',
    description: 'Nhập lại email của tài khoản để xác nhận (RB-63)',
  })
  @Transform(trim)
  @IsString({ message: 'Email xác nhận phải là chữ.' })
  @MinLength(1, { message: 'Nhập email của bạn để xác nhận.' })
  @MaxLength(320, { message: 'Email tối đa 320 ký tự.' })
  confirmEmail!: string;
}
