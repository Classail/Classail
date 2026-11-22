import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  IsObject,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  ASSIGNMENT_STATUSES,
  type AssignmentQuery,
  type AssignmentStatus,
  type CreateAssignmentRequest,
  type SaveAnswerRequest,
  type UpdateAttemptRequest,
} from '@aquora/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun assignments. Mỗi lớp `implements` kiểu ở @aquora/contracts để không lệch hợp đồng.
// Chỉ kiểm tra định dạng; giới hạn theo số câu của bài (questionIndex, currentIndex < số câu) kiểm tra ở service.

export class AssignmentQueryDto
  extends PageQueryDto
  implements AssignmentQuery
{
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Chỉ bài giao cho lớp này',
  })
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiPropertyOptional({ enum: ASSIGNMENT_STATUSES })
  @IsOptional()
  @IsIn(ASSIGNMENT_STATUSES)
  status?: AssignmentStatus;
}

export class CreateAssignmentDto implements CreateAssignmentRequest {
  @ApiProperty({ format: 'uuid', description: 'Quiz đã xuất bản của tôi' })
  @IsUUID()
  quizId!: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Lớp được giao; null: giao bằng link, mọi tài khoản thường có link đều làm được',
  })
  @ValidateIf((_, value) => value !== null)
  @IsUUID('all', { message: 'classId là UUID của lớp hoặc null.' })
  classId!: string | null;
}

export class SaveAnswerDto implements SaveAnswerRequest {
  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 3,
    description: 'Lựa chọn 0 đến 3; null: bỏ chọn',
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0, { message: 'Lựa chọn từ 0 đến 3.' })
  @Max(3, { message: 'Lựa chọn từ 0 đến 3.' })
  choice?: number | null;

  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    description: 'Câu trả lời theo dạng của câu hỏi.',
  })
  @IsOptional()
  @IsObject()
  response?: SaveAnswerRequest['response'];

  @ApiProperty({
    minimum: 1,
    description: 'Version của lượt làm đang giữ (AttemptView.version)',
  })
  @IsInt()
  @Min(1)
  version!: number;
}

export class UpdateAttemptDto implements UpdateAttemptRequest {
  @ApiProperty({ minimum: 0, description: 'Câu đang xem, tính từ 0' })
  @IsInt()
  @Min(0)
  currentIndex!: number;
}
