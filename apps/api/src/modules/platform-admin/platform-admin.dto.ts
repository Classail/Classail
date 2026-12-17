import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  AUDIT_ACTIONS,
  PLATFORM_DECISION_REASON_MAX_LENGTH,
  type AuditAction,
  type AuditLogQuery,
  type PlatformDecisionRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun platform-admin. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.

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

/** Bộ lọc nhật ký thao tác (RB-69): hành động, tổ chức, khoảng thời gian from <= at < to. */
export class AuditLogQueryDto extends PageQueryDto implements AuditLogQuery {
  @ApiPropertyOptional({ enum: AUDIT_ACTIONS, example: 'org.member_remove' })
  @IsOptional()
  @IsIn(AUDIT_ACTIONS, { message: 'Hành động không hợp lệ.' })
  action?: AuditAction;

  @ApiPropertyOptional({ format: 'uuid', description: 'Id tổ chức' })
  @IsOptional()
  @IsUUID('all', { message: 'Id tổ chức không hợp lệ.' })
  orgId?: string;

  @ApiPropertyOptional({
    example: '2026-12-01T00:00:00.000Z',
    description: 'Từ thời điểm này (tính cả mốc)',
  })
  @IsOptional()
  @IsISO8601({}, { message: 'Thời điểm bắt đầu không hợp lệ.' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-04T00:00:00.000Z',
    description: 'Trước thời điểm này (không tính mốc)',
  })
  @IsOptional()
  @IsISO8601({}, { message: 'Thời điểm kết thúc không hợp lệ.' })
  to?: string;
}
