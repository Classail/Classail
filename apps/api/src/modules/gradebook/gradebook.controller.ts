import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { ClassGradebook, MyGradesView } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { GradebookService } from './gradebook.service';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Controller chỉ khai báo route và gọi đúng một hàm service. Endpoint: docs/backend/rest-api.md, mục Gradebook. */
@ApiTags('gradebook')
@Controller()
export class GradebookController {
  constructor(private readonly gradebook: GradebookService) {}

  @Get('classes/:classId/gradebook')
  @ApiOperation({
    summary:
      'Bảng điểm lớp: hoạt động đã công bố, trung bình thang 10 (F16, RB-60)',
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassGradebook> {
    return this.gradebook.getClassGradebook(user, classId);
  }

  @Get('classes/:classId/gradebook.xlsx')
  @ApiProduces(XLSX)
  @ApiOperation({ summary: 'Xuất Excel bảng điểm lớp (F16)' })
  async export(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<StreamableFile> {
    const file = await this.gradebook.exportClassGradebook(user, classId);
    return new StreamableFile(file, {
      type: XLSX,
      disposition: 'attachment; filename="bang-diem.xlsx"',
    });
  }

  @Get('me/grades')
  @ApiOperation({
    summary: 'Điểm đã công bố của tôi ở mọi lớp (F16, BR-LRN-09)',
  })
  mine(@CurrentUser() user: AuthUser): Promise<MyGradesView> {
    return this.gradebook.getMyGrades(user);
  }
}
