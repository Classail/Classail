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
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  ClassSummary,
  Paginated,
  SubjectDetail,
  SubjectSummary,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import {
  AddSubjectQuizzesDto,
  AssignClassToSubjectDto,
  CreateSubjectClassDto,
  CreateSubjectDto,
  SubjectQueryDto,
  UpdateSubjectDto,
} from './subjects.dto';
import { SubjectsService } from './subjects.service';

/** Controller chỉ khai báo route và gọi đúng một hàm service. Endpoint: docs/backend/rest-api.md, mục Subjects. */
@ApiTags('subjects')
@Controller('subjects')
export class SubjectsController {
  constructor(private readonly subjects: SubjectsService) {}

  @Get()
  @ApiOperation({
    summary: 'Môn học của tôi trong tổ chức đang làm việc (F10, BR-TEA-11)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: SubjectQueryDto,
  ): Promise<Paginated<SubjectSummary>> {
    return this.subjects.list(user, query);
  }

  @Post()
  @CreatedLocation('/subjects')
  @ApiOperation({
    summary:
      'Tạo môn học; mã môn không trùng giữa các môn của tôi (F10, RB-54)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateSubjectDto,
  ): Promise<SubjectDetail> {
    return this.subjects.create(user, dto);
  }

  @Get(':subjectId')
  @ApiOperation({ summary: 'Môn kèm lớp theo học kỳ và kho quiz (F10)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
  ): Promise<SubjectDetail> {
    return this.subjects.get(user, subjectId);
  }

  @Patch(':subjectId')
  @ApiOperation({ summary: 'Đổi mã, tên, lưu trữ môn (F10, RB-54)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Body() dto: UpdateSubjectDto,
  ): Promise<SubjectDetail> {
    return this.subjects.update(user, subjectId, dto);
  }

  @Post(':subjectId/quizzes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Thêm quiz của tôi vào kho của môn (F10, RB-55)' })
  addQuizzes(
    @CurrentUser() user: AuthUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Body() dto: AddSubjectQuizzesDto,
  ): Promise<SubjectDetail> {
    return this.subjects.addQuizzes(user, subjectId, dto);
  }

  @Delete(':subjectId/quizzes/:quizId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Bỏ quiz khỏi kho của môn, không xoá quiz (F10)' })
  removeQuiz(
    @CurrentUser() user: AuthUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<void> {
    return this.subjects.removeQuiz(user, subjectId, quizId);
  }

  @Post(':subjectId/classes')
  @CreatedLocation('/classes')
  @ApiOperation({
    summary:
      'Tạo lớp mới của môn, chọn học kỳ, chép form live từ lớp cũ (F10, RB-55)',
  })
  createClass(
    @CurrentUser() user: AuthUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Body() dto: CreateSubjectClassDto,
  ): Promise<ClassSummary> {
    return this.subjects.createClass(user, subjectId, dto);
  }

  @Put(':subjectId/classes/:classId')
  @ApiOperation({ summary: 'Xếp lớp có sẵn vào môn và học kỳ (F10, RB-55)' })
  assignClass(
    @CurrentUser() user: AuthUser,
    @Param('subjectId', ParseUUIDPipe) subjectId: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: AssignClassToSubjectDto,
  ): Promise<ClassSummary> {
    return this.subjects.assignClass(user, subjectId, classId, dto);
  }
}
