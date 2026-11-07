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
  Paginated,
  QuizDetail,
  QuizSummary,
  QuizValidation,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import {
  DuplicateQuizDto,
  PublishQuizDto,
  QuizQueryDto,
  SaveQuizDto,
  UpdateQuizVisibilityDto,
} from './quizzes.dto';
import { QuizzesService } from './quizzes.service';

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Không viết nghiệp vụ, không gọi Prisma ở đây. Endpoint: docs/backend/rest-api.md, mục Quizzes.
 */
@ApiTags('quizzes')
@Controller('quizzes')
export class QuizzesController {
  constructor(private readonly quizzes: QuizzesService) {}

  @Get()
  @ApiOperation({ summary: 'Thư viện của tôi (T-01)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: QuizQueryDto,
  ): Promise<Paginated<QuizSummary>> {
    return this.quizzes.list(user, query);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo quiz nháp (T-01, RB-43)' })
  create(@CurrentUser() user: AuthUser): Promise<QuizDetail> {
    return this.quizzes.create(user);
  }

  @Get(':quizId')
  @ApiOperation({ summary: 'Nội dung đầy đủ cho chủ sở hữu (T-02)' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.get(user, quizId);
  }

  @Put(':quizId')
  @ApiOperation({ summary: 'Lưu bản nháp kèm version (T-02, BR-TEA-03)' })
  save(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: SaveQuizDto,
  ): Promise<QuizDetail> {
    return this.quizzes.save(user, quizId, dto);
  }

  @Patch(':quizId')
  @ApiOperation({ summary: 'Bật hoặc tắt công khai (T-03, RB-45)' })
  updateVisibility(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: UpdateQuizVisibilityDto,
  ): Promise<QuizDetail> {
    return this.quizzes.updateVisibility(user, quizId, dto);
  }

  @Delete(':quizId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá quiz chưa có hoạt động' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<void> {
    return this.quizzes.remove(user, quizId);
  }

  @Get(':quizId/validation')
  @ApiOperation({
    summary: 'Lỗi cần sửa trước khi xuất bản (T-03, RB-01, RB-02)',
  })
  validate(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizValidation> {
    return this.quizzes.validate(user, quizId);
  }

  @Post(':quizId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xuất bản, chọn công khai (T-03, RB-03, RB-45)' })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: PublishQuizDto,
  ): Promise<QuizDetail> {
    return this.quizzes.publish(user, quizId, dto);
  }

  @Post(':quizId/duplicate')
  @ApiOperation({
    summary: 'Nhân bản quiz của mình hoặc quiz công khai (RB-45)',
  })
  duplicate(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
    @Body() dto: DuplicateQuizDto,
  ): Promise<QuizDetail> {
    return this.quizzes.duplicate(user, quizId, dto);
  }

  @Get(':quizId/revision')
  @ApiOperation({ summary: 'Bản sửa của quiz đã xuất bản (T-02)' })
  getRevision(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.getRevision(user, quizId);
  }

  @Post(':quizId/revision')
  @ApiOperation({ summary: 'Tạo bản sửa (hoặc trả bản đang có) (RB-04)' })
  createRevision(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.createRevision(user, quizId);
  }

  @Post(':quizId/revision/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xuất bản bản sửa; hoạt động đã mở giữ bản cũ (RB-04)',
  })
  publishRevision(
    @CurrentUser() user: AuthUser,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ): Promise<QuizDetail> {
    return this.quizzes.publishRevision(user, quizId);
  }
}
