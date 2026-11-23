import { ApiProperty } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import {
  PLATFORM_DECISION_REASON_MAX_LENGTH,
  type PlatformDecisionRequest,
} from '@aquora/contracts';

// Request DTO của mô-đun platform-admin. Mỗi lớp `implements` kiểu ở @aquora/contracts để không lệch hợp đồng.

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class PlatformDecisionDto implements PlatformDecisionRequest {
  @ApiProperty({
    minLength: 1,
    maxLength: PLATFORM_DECISION_REASON_MAX_LENGTH,
    example: 'Câu 3 có nội dung xúc phạm một nhóm người.',
    description: 'Lý do gửi chủ quiz (RB-98)',
  })
  @Transform(trim)
  @IsString({ message: 'Lý do phải là chữ.' })
  @MinLength(1, { message: 'Ghi lý do để chủ quiz biết cần sửa gì.' })
  @MaxLength(PLATFORM_DECISION_REASON_MAX_LENGTH, {
    message: `Lý do tối đa ${PLATFORM_DECISION_REASON_MAX_LENGTH} ký tự.`,
  })
  reason!: string;
}
