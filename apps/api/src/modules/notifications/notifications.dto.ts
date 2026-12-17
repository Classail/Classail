import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import type {
  NotificationQuery,
  UpdateNotificationRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun notifications. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.

/**
 * ValidationPipe bật enableImplicitConversion nên chuỗi "false" bị đổi thành true. Đọc giá trị gốc từ `obj`:
 * "true"/"false" (query string) thành boolean, giá trị khác giữ nguyên cho @IsBoolean báo lỗi.
 */
const toStrictBoolean = ({ obj, key }: TransformFnParams): unknown => {
  const raw: unknown = (obj as Record<string, unknown>)[key];
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return raw;
};

export class NotificationQueryDto
  extends PageQueryDto
  implements NotificationQuery
{
  @ApiPropertyOptional({ description: 'true: chỉ thông báo chưa đọc' })
  @IsOptional()
  @Transform(toStrictBoolean)
  @IsBoolean({ message: 'unread phải là true hoặc false.' })
  unread?: boolean;
}

export class UpdateNotificationDto implements UpdateNotificationRequest {
  @ApiProperty({ description: 'true: đã đọc, false: đánh dấu chưa đọc' })
  @Transform(toStrictBoolean)
  @IsBoolean({ message: 'read phải là true hoặc false.' })
  read!: boolean;
}
