import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type {
  AcceptTermsRequest,
  DeleteAccountRequest,
  SetActiveOrganizationRequest,
  UpdateMeRequest,
} from '@aquora/contracts';

// Request DTO của mô-đun accounts. Mỗi lớp `implements` kiểu ở @aquora/contracts để không lệch hợp đồng.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateMeDto implements UpdateMeRequest {
  @ApiProperty({ minLength: 1, maxLength: 40, example: 'Nguyễn Thu Hà' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Tên hiển thị không được để trống.' })
  @MaxLength(40, { message: 'Tên hiển thị tối đa 40 ký tự.' })
  name!: string;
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
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  termsVersion!: string;
}

export class DeleteAccountDto implements DeleteAccountRequest {
  @ApiProperty({
    example: 'minh.tran@hcmus.edu.vn',
    description: 'Nhập lại email của tài khoản để xác nhận (RB-63)',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Nhập email của bạn để xác nhận.' })
  @MaxLength(320)
  confirmEmail!: string;
}
