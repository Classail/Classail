import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import type { PracticeAnswerRequest, PublicQuizQuery } from '@aquora/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun public-quizzes. Mỗi lớp `implements` kiểu ở @aquora/contracts để không lệch hợp đồng.

/** Tham số chung đủ dùng: `q` tìm theo tên quiz hoặc tác giả; `sort` mặc định "-plays" (plays, updatedAt, title). */
export class PublicQuizQueryDto
  extends PageQueryDto
  implements PublicQuizQuery {}

export class PracticeAnswerDto implements PracticeAnswerRequest {
  @ApiProperty({
    minimum: 0,
    maximum: 99,
    description: 'Vị trí câu, từ 0 (QuestionForPlayer.index)',
  })
  @IsInt()
  @Min(0)
  @Max(99, { message: 'Một quiz tối đa 100 câu.' })
  questionIndex!: number;

  @ApiProperty({ minimum: 0, maximum: 3, description: 'Lựa chọn, từ 0 đến 3' })
  @IsInt()
  @Min(0)
  @Max(3, { message: 'Mỗi câu có đúng 4 lựa chọn.' })
  choice!: number;
}
