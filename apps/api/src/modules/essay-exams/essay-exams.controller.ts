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
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  PAPER_LIMITS,
  type ApproveConfidentResponse,
  type EssayExamDetail,
  type EssayExamSummary,
  type EssayPageReceipt,
  type EssayScriptDetail,
  type EssayScriptView,
  type Paginated,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CreateEssayExamDto,
  EssayExamQueryDto,
  EssayPdfQueryDto,
  UpdateEssayExamDto,
  UploadEssayPageDto,
} from './essay-exams.dto';
import {
  EssayExamsService,
  type UploadedEssayPage,
} from './essay-exams.service';

const pageUpload = FileInterceptor('image', {
  limits: { fileSize: PAPER_LIMITS.maxImageBytes, files: 1 },
});

/**
 * Controller chỉ khai báo route và gọi đúng một hàm service. Hai gốc đường dẫn (/essay-exams, /essay-scripts) nên
 * @Controller() để trống. Endpoint: docs/backend/rest-api.md, mục Essay exams.
 */
@ApiTags('essay-exams')
@Controller()
export class EssayExamsController {
  constructor(private readonly exams: EssayExamsService) {}

  @Get('essay-exams')
  @ApiOperation({
    summary: 'Bài tự luận tôi tạo (lọc classId, status, q) (F28)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: EssayExamQueryDto,
  ): Promise<Paginated<EssayExamSummary>> {
    return this.exams.list(user, query);
  }

  @Post('essay-exams')
  @ApiOperation({
    summary: 'Tạo bài tự luận có rubric cho một lớp (F28, BR-TEA-15, RB-75)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateEssayExamDto,
  ): Promise<EssayExamDetail> {
    return this.exams.create(user, dto);
  }

  @Get('essay-exams/:examId')
  @ApiOperation({
    summary: 'Chi tiết bài: câu, rubric, đáp án mẫu, vùng trả lời (F28)',
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<EssayExamDetail> {
    return this.exams.get(user, examId);
  }

  @Patch('essay-exams/:examId')
  @ApiOperation({ summary: 'Sửa tên, câu, rubric, bật tắt AI (F28, RB-75)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Body() dto: UpdateEssayExamDto,
  ): Promise<EssayExamDetail> {
    return this.exams.update(user, examId, dto);
  }

  @Delete('essay-exams/:examId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá bài nháp (F28)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<void> {
    return this.exams.remove(user, examId);
  }

  @Post('essay-exams/:examId/lock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Chốt đề, sang đang nhận bài (F28, RB-75)' })
  lock(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<EssayExamDetail> {
    return this.exams.lock(user, examId);
  }

  @Get('essay-exams/:examId/pdf')
  @ApiProduces('application/pdf')
  @ApiOperation({
    summary: 'PDF phiếu tự luận trống hoặc in sẵn tên cả lớp (F28, RB-76)',
  })
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Query() query: EssayPdfQueryDto,
  ): Promise<StreamableFile> {
    const file = await this.exams.pdf(user, examId, query);
    return new StreamableFile(file.data, {
      type: 'application/pdf',
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  @Post('essay-exams/:examId/pages')
  @UseInterceptors(pageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'JPEG hoặc PNG, tối đa 10 MB',
        },
        clientUploadId: { type: 'string', format: 'uuid' },
      },
    },
  })
  @ApiOperation({
    summary: 'Gửi một ảnh trang phiếu tự luận (F29, RB-76, RB-77)',
  })
  uploadPage(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @UploadedFile() image: UploadedEssayPage | undefined,
    @Body() dto: UploadEssayPageDto,
  ): Promise<EssayPageReceipt> {
    return this.exams.uploadPage(user, examId, image, dto);
  }

  @Get('essay-exams/:examId/scripts')
  @ApiOperation({ summary: 'Bài làm của bài tự luận (F30)' })
  listScripts(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<EssayScriptView[]> {
    return this.exams.listScripts(user, examId);
  }

  @Get('essay-scripts/:scriptId')
  @ApiOperation({
    summary: 'Một bài làm: chữ AI chép, điểm gợi ý, ảnh từng câu (F30, RB-78)',
  })
  getScript(
    @CurrentUser() user: AuthUser,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
  ): Promise<EssayScriptDetail> {
    return this.exams.getScript(user, scriptId);
  }

  @Patch('essay-scripts/:scriptId')
  @ApiOperation({
    summary: 'Sửa điểm, nhận xét, duyệt bài làm (F30, RB-78, RB-82)',
  })
  reviewScript(
    @CurrentUser() user: AuthUser,
    @Param('scriptId', ParseUUIDPipe) scriptId: string,
  ): Promise<EssayScriptDetail> {
    return this.exams.reviewScript(user, scriptId);
  }

  @Post('essay-exams/:examId/approve-confident')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Duyệt hàng loạt bài mà mọi câu trên ngưỡng tin cậy (F30, RB-79)',
  })
  approveConfident(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<ApproveConfidentResponse> {
    return this.exams.approveConfident(user, examId);
  }

  @Post('essay-exams/:examId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Công bố điểm vào bảng điểm lớp (F30, RB-82)' })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<EssayExamDetail> {
    return this.exams.publish(user, examId);
  }
}
