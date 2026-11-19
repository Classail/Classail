import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  ClassDetail,
  ClassCodeLookup,
  ClassMemberView,
  ClassSummary,
  EnrollResponse,
  MyClassView,
  Paginated,
  RotateCodeResponse,
  LiveForm,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import {
  ClassCodeParamsDto,
  ClassQueryDto,
  CreateClassDto,
  EnrollDto,
  UpdateClassDto,
} from './classes.dto';
import { ClassesService } from './classes.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Classes.
 * Một controller cho ba gốc đường dẫn (/classes, /class-enrollments, /me/classes) nên @Controller() để trống.
 */
@ApiTags('classes')
@Controller()
export class ClassesController {
  constructor(private readonly classes: ClassesService) {}

  @Public()
  @Get('class-enrollments/:code')
  @ApiOperation({
    summary:
      'Tra cứu mã lớp cho link hoặc QR, không trả dữ liệu cá nhân (S-02, BR-CLS-02, RB-21)',
  })
  lookupByCode(@Param() params: ClassCodeParamsDto): Promise<ClassCodeLookup> {
    return this.classes.lookupByCode(params.code);
  }

  @Get('classes')
  @ApiOperation({ summary: 'Lớp tôi dạy, lọc archived (T-11, RB-46)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ClassQueryDto,
  ): Promise<Paginated<ClassSummary>> {
    return this.classes.list(user, query);
  }

  @Post('classes')
  @ApiOperation({ summary: 'Tạo lớp, sinh mã (T-11, BR-09, RB-21, RB-46)' })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateClassDto,
  ): Promise<ClassDetail> {
    return this.classes.create(user, dto);
  }

  @Get('classes/:classId')
  @ApiOperation({ summary: 'Chi tiết lớp cho chủ lớp (T-12, RB-19)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassDetail> {
    return this.classes.get(user, classId);
  }

  @Patch('classes/:classId/live-form')
  @ApiOperation({ summary: 'Đặt biểu mẫu mặc định khi vào live của lớp' })
  setLiveForm(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() body: { form: LiveForm },
  ): Promise<ClassDetail> {
    return this.classes.setLiveForm(user, classId, body.form);
  }

  @Patch('classes/:classId')
  @ApiOperation({ summary: 'Đổi tên lớp (T-12)' })
  rename(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: UpdateClassDto,
  ): Promise<ClassDetail> {
    return this.classes.rename(user, classId, dto);
  }

  @Post('classes/:classId/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lưu trữ lớp, không nhận người mới (T-12, RB-21)' })
  archive(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassDetail> {
    return this.classes.archive(user, classId);
  }

  @Post('classes/:classId/rotate-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đổi mã lớp, mã cũ hết hiệu lực (T-12, RB-21)' })
  rotateCode(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<RotateCodeResponse> {
    return this.classes.rotateCode(user, classId);
  }

  @Get('classes/:classId/members')
  @ApiOperation({ summary: 'Danh sách lớp cho chủ lớp (T-12, AC-11)' })
  listMembers(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassMemberView[]> {
    return this.classes.listMembers(user, classId);
  }

  @Delete('classes/:classId/members/:accountId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Loại người học khỏi lớp, giữ lịch sử (T-12, RB-23)',
  })
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<void> {
    return this.classes.removeMember(user, classId, accountId);
  }

  @Post('class-enrollments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Vào lớp bằng mã, gọi lặp không tạo trùng (S-02, RB-21, RB-46, AC-11)',
  })
  enroll(
    @CurrentUser() user: AuthUser,
    @Body() dto: EnrollDto,
  ): Promise<EnrollResponse> {
    return this.classes.enroll(user, dto);
  }

  @Get('me/classes')
  @ApiOperation({ summary: 'Lớp của tôi (S-11, RB-46)' })
  listMine(@CurrentUser() user: AuthUser): Promise<MyClassView[]> {
    return this.classes.listMine(user);
  }
}
