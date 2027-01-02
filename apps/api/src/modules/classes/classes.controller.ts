import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AddClassMemberResponse,
  ClassDetail,
  ClassCodeLookup,
  ClassMemberView,
  ClassSummary,
  EnrollResponse,
  ImportStudentsPreviewResponse,
  ImportStudentsResponse,
  MyClassView,
  Paginated,
  RotateCodeResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  AddClassMemberDto,
  ClassCodeParamsDto,
  ClassQueryDto,
  CreateClassDto,
  EnrollDto,
  ImportStudentsDto,
  SetClassMemberRoleDto,
  SetLiveFormDto,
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
  @RateLimit('joinClass')
  @Get('class-enrollments/:code')
  @ApiOperation({
    summary:
      'Tra cứu mã lớp cho link hoặc QR, không trả dữ liệu cá nhân (S-02, BR-CLS-02, RB-21)',
  })
  lookupByCode(@Param() params: ClassCodeParamsDto): Promise<ClassCodeLookup> {
    return this.classes.lookupByCode(params.code);
  }

  @Get('classes')
  @ApiOperation({
    summary:
      'Nhóm tôi là Chủ nhóm hoặc Admin, lọc archived (T-11, RB-46, RB-142)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ClassQueryDto,
  ): Promise<Paginated<ClassSummary>> {
    return this.classes.list(user, query);
  }

  @Post('classes')
  @CreatedLocation('/classes')
  @ApiOperation({ summary: 'Tạo lớp, sinh mã (T-11, BR-09, RB-21, RB-46)' })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateClassDto,
  ): Promise<ClassDetail> {
    return this.classes.create(user, dto);
  }

  @Get('classes/:classId')
  @ApiOperation({
    summary: 'Chi tiết lớp cho Chủ nhóm và Admin (T-12, RB-19, RB-142)',
  })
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
    @Body() dto: SetLiveFormDto,
  ): Promise<ClassDetail> {
    return this.classes.setLiveForm(user, classId, dto.form);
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

  @Post('classes/:classId/unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mở lại lớp đã lưu trữ, nhận người và hoạt động mới (T-12, RB-24)',
  })
  unarchive(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassDetail> {
    return this.classes.unarchive(user, classId);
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
  @ApiOperation({
    summary: 'Danh sách lớp cho Chủ nhóm và Admin (T-12, AC-11, RB-142)',
  })
  listMembers(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<ClassMemberView[]> {
    return this.classes.listMembers(user, classId);
  }

  @Get('classes/members/template')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="mau_nhap_sinh_vien.csv"',
  )
  @ApiOperation({ summary: 'Tải file mẫu nhập sinh viên vào lớp (F11)' })
  getImportTemplate(): string {
    return this.classes.getImportTemplate();
  }

  @Post('classes/:classId/members')
  @ApiOperation({
    summary:
      'Thêm một sinh viên vào lớp (MSSV, họ tên, email) không cần tệp (RB-56, RB-106)',
  })
  addMember(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: AddClassMemberDto,
  ): Promise<AddClassMemberResponse> {
    return this.classes.addMember(user, classId, dto);
  }

  @RateLimit('importFile')
  @Post('classes/:classId/members/import/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xem trước danh sách sinh viên nhập vào lớp (F11)',
  })
  previewImport(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: ImportStudentsDto,
  ): Promise<ImportStudentsPreviewResponse> {
    return this.classes.previewImportStudents(user, classId, dto);
  }

  @RateLimit('importFile')
  @Post('classes/:classId/members/import')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Nhập danh sách sinh viên vào lớp (F11)',
  })
  importStudents(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: ImportStudentsDto,
  ): Promise<ImportStudentsResponse> {
    return this.classes.importStudents(user, classId, dto);
  }

  @Post('classes/:classId/members/:accountId/resend-activation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gửi lại email kích hoạt cho một sinh viên chưa kích hoạt (F11)',
  })
  resendActivation(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<{ resent: true }> {
    return this.classes.resendActivation(user, classId, accountId);
  }

  @Post('classes/:classId/members/resend-all-activations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Gửi lại email kích hoạt cho tất cả sinh viên chưa kích hoạt trong lớp (F11)',
  })
  resendAllActivations(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<{ resentCount: number }> {
    return this.classes.resendAllActivations(user, classId);
  }

  @Put('classes/:classId/members/:accountId/role')
  @ApiOperation({ summary: 'Đặt hoặc thôi Admin, chỉ Chủ nhóm (RB-142)' })
  setMemberRole(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() dto: SetClassMemberRoleDto,
  ): Promise<ClassMemberView> {
    return this.classes.setMemberRole(user, classId, accountId, dto);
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

  @RateLimit('joinClass')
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

  @Delete('me/classes/:classId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Rời nhóm (RB-142, RB-159)' })
  leave(
    @CurrentUser() user: AuthUser,
    @Param('classId', ParseUUIDPipe) classId: string,
  ): Promise<void> {
    return this.classes.leave(user, classId);
  }
}
