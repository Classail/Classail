import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  ACTIVITY_TYPES,
  type ActivityQuery,
  type ActivityType,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun reports. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// Mô-đun chỉ đọc nên chỉ có DTO truy vấn; id trên đường dẫn kiểm tra bằng ParseUUIDPipe ở controller.

/** GET /activities (T-10). Kế thừa page, pageSize, q (tìm theo tên); luôn mới nhất trước. */
export class ActivityQueryDto extends PageQueryDto implements ActivityQuery {
  @ApiPropertyOptional({
    enum: ACTIVITY_TYPES,
    description: 'Bỏ trống thì lấy cả live và bài giao',
  })
  @IsOptional()
  @IsIn(ACTIVITY_TYPES, { message: 'type chỉ nhận LIVE hoặc ASSIGNMENT.' })
  type?: ActivityType;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Chỉ live lớp và bài giao của nhóm (lớp) này',
  })
  @IsOptional()
  @IsUUID('all', { message: 'classId là UUID của lớp.' })
  classId?: string;
}

/** GET /me/history (S-09). Chỉ dùng page, pageSize; luôn mới nhất trước. */
export class HistoryQueryDto extends PageQueryDto {}
