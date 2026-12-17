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
  type Paginated,
  type PaperExamDetail,
  type PaperExamResults,
  type PaperExamSummary,
  type PaperSheetDetail,
  type PaperPdfPageResult,
  type PaperSheetView,
  type PublishPaperExamResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  CreatePaperExamDto,
  PaperExamQueryDto,
  PaperExamQuestionParamsDto,
  PaperSheetQueryDto,
  PdfQueryDto,
  UpdatePaperAnswerKeyDto,
  UpdatePaperExamDto,
  UpdatePaperSheetDto,
  UploadPaperSheetDto,
  type UploadedSheetFile,
} from './paper-exams.dto';
import { PaperExamsService } from './paper-exams.service';
import { PaperSheetsService } from './paper-sheets.service';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const imageUpload = FileInterceptor('image', {
  limits: { fileSize: PAPER_LIMITS.maxImageBytes, files: 1 },
});
const pdfUpload = FileInterceptor('file', {
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
});

/**
 * Controller chỉ khai báo route, nhận DTO đã kiểm tra, lấy người dùng và gọi đúng một hàm service.
 * Hai gốc đường dẫn (/paper-exams, /paper-sheets) nên @Controller() để trống.
 * Endpoint: docs/backend/rest-api.md, mục Paper exams.
 */
@ApiTags('paper-exams')
@Controller()
export class PaperExamsController {
  constructor(
    private readonly exams: PaperExamsService,
    private readonly sheets: PaperSheetsService,
  ) {}

  @Get('paper-exams')
  @ApiOperation({
    summary: 'Bài kiểm tra giấy tôi tạo, lọc lớp và trạng thái (F21)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: PaperExamQueryDto,
  ): Promise<Paginated<PaperExamSummary>> {
    return this.exams.list(user, query);
  }

  @Post('paper-exams')
  @CreatedLocation('/paper-exams')
  @ApiOperation({
    summary:
      'Tạo bài kiểm tra giấy từ quiz đã xuất bản, gắn một lớp (F21, RB-47, RB-48)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePaperExamDto,
  ): Promise<PaperExamDetail> {
    return this.exams.create(user, dto);
  }

  @Get('paper-exams/:examId')
  @ApiOperation({
    summary: 'Chi tiết bài cho chủ bài: câu, đáp án, mã đề (F21)',
  })
  get(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<PaperExamDetail> {
    return this.exams.get(user, examId);
  }

  @Patch('paper-exams/:examId')
  @ApiOperation({
    summary: 'Đổi tên, bố cục, số mã đề, cách trộn; chỉ khi DRAFT (F21, RB-48)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Body() dto: UpdatePaperExamDto,
  ): Promise<PaperExamDetail> {
    return this.exams.update(user, examId, dto);
  }

  @Delete('paper-exams/:examId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá bài chưa có phiếu (F21)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<void> {
    return this.exams.remove(user, examId);
  }

  @Post('paper-exams/:examId/versions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trộn lại mọi mã đề; chỉ khi DRAFT (F21)' })
  regenerateVersions(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<PaperExamDetail> {
    return this.exams.regenerateVersions(user, examId);
  }

  @Post('paper-exams/:examId/lock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Chốt đề: DRAFT sang SCANNING, sau đó mới quét phiếu (F21, RB-48)',
  })
  lock(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<PaperExamDetail> {
    return this.exams.lock(user, examId);
  }

  @Get('paper-exams/:examId/pdf')
  @ApiProduces('application/pdf')
  @ApiOperation({
    summary:
      'PDF đề theo mã đề, phiếu trống hoặc phiếu in sẵn tên cả lớp (F21)',
  })
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Query() query: PdfQueryDto,
  ): Promise<StreamableFile> {
    const file = await this.exams.pdf(user, examId, query);
    const name =
      query.kind === 'exam' ? `de-${query.version}` : 'phieu-tra-loi';
    return new StreamableFile(file, {
      type: 'application/pdf',
      disposition: `attachment; filename="${name}.pdf"`,
    });
  }

  @Patch('paper-exams/:examId/questions/:index')
  @ApiOperation({
    summary: 'Sửa đáp án đúng của một câu rồi chấm lại mọi phiếu (F23, RB-52)',
  })
  updateAnswerKey(
    @CurrentUser() user: AuthUser,
    @Param() params: PaperExamQuestionParamsDto,
    @Body() dto: UpdatePaperAnswerKeyDto,
  ): Promise<PaperExamDetail> {
    return this.exams.updateAnswerKey(user, params.examId, params.index, dto);
  }

  @Get('paper-exams/:examId/results')
  @ApiOperation({
    summary: 'Kết quả và thống kê từng câu, chỉ phiếu đã xác nhận (F23)',
  })
  results(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<PaperExamResults> {
    return this.exams.results(user, examId);
  }

  @Get('paper-exams/:examId/results.xlsx')
  @ApiProduces(XLSX)
  @ApiOperation({ summary: 'Xuất Excel kết quả (F23)' })
  async exportResults(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<StreamableFile> {
    const file = await this.exams.exportResults(user, examId);
    return new StreamableFile(file, {
      type: XLSX,
      disposition: 'attachment; filename="ket-qua-kiem-tra-giay.xlsx"',
    });
  }

  @Post('paper-exams/:examId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Công bố điểm vào bảng điểm lớp (F23, RB-51)' })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
  ): Promise<PublishPaperExamResponse> {
    return this.exams.publish(user, examId);
  }

  @RateLimit('uploadPaperSheet')
  @Post('paper-exams/:examId/sheets')
  @CreatedLocation('/paper-sheets')
  @UseInterceptors(imageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image', 'source'],
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'JPEG hoặc PNG, tối đa 10 MB',
        },
        source: { type: 'string', enum: ['CAMERA', 'UPLOAD'] },
      },
    },
  })
  @ApiOperation({
    summary: 'Gửi một ảnh phiếu: nhận dạng, chấm, lưu (F22, RB-50)',
  })
  uploadSheet(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @UploadedFile() image: UploadedSheetFile | undefined,
    @Body() dto: UploadPaperSheetDto,
  ): Promise<PaperSheetView> {
    return this.sheets.upload(user, examId, image, dto);
  }

  @RateLimit('uploadPaperSheet')
  @Post('paper-exams/:examId/sheet-files')
  @UseInterceptors(pdfUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'PDF quét, mỗi trang một phiếu',
        },
      },
    },
  })
  @ApiOperation({
    summary:
      'Gửi một PDF quét từ máy scan, mỗi trang một phiếu; trả kết quả từng trang (F22)',
  })
  uploadSheetPdf(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @UploadedFile() file: UploadedSheetFile | undefined,
  ): Promise<PaperPdfPageResult[]> {
    return this.sheets.uploadPdf(user, examId, file);
  }

  @Get('paper-exams/:examId/sheets')
  @ApiOperation({
    summary:
      'Phiếu của bài, lọc trạng thái (hàng chờ xem lại: NEEDS_REVIEW) (F22)',
  })
  listSheets(
    @CurrentUser() user: AuthUser,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Query() query: PaperSheetQueryDto,
  ): Promise<Paginated<PaperSheetView>> {
    return this.sheets.list(user, examId, query);
  }

  @Get('paper-sheets/:sheetId')
  @ApiOperation({
    summary: 'Phiếu kèm URL ảnh có hạn và kết quả nhận dạng (F22, RB-53)',
  })
  getSheet(
    @CurrentUser() user: AuthUser,
    @Param('sheetId', ParseUUIDPipe) sheetId: string,
  ): Promise<PaperSheetDetail> {
    return this.sheets.get(user, sheetId);
  }

  @Patch('paper-sheets/:sheetId')
  @ApiOperation({
    summary: 'Sửa MSSV, mã đề, ô tô rồi xác nhận hoặc loại phiếu (F22, RB-50)',
  })
  updateSheet(
    @CurrentUser() user: AuthUser,
    @Param('sheetId', ParseUUIDPipe) sheetId: string,
    @Body() dto: UpdatePaperSheetDto,
  ): Promise<PaperSheetView> {
    return this.sheets.update(user, sheetId, dto);
  }

  @Delete('paper-sheets/:sheetId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá phiếu và ảnh (F22)' })
  removeSheet(
    @CurrentUser() user: AuthUser,
    @Param('sheetId', ParseUUIDPipe) sheetId: string,
  ): Promise<void> {
    return this.sheets.remove(user, sheetId);
  }
}
