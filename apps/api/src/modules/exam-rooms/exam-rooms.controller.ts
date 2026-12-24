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
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  ExamRoomView,
  ExamSeatingDetail,
  ExamSeatingSummary,
  SeatingReconcileReport,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { CreatedLocation } from '../../common/http/paginated';
import { RateLimit } from '../../common/http/rate-limit';
import {
  ArrangeSeatsDto,
  AttendanceDto,
  CreateExamSeatingDto,
  CreateIncidentDto,
  ExamRoomDto,
  MoveSeatDto,
  SeatingPdfQueryDto,
  SeatingQueryDto,
  UpdateExamSeatingDto,
} from './exam-rooms.dto';
import { ExamRoomsService } from './exam-rooms.service';

/**
 * Content-Disposition cho tên tệp có dấu (RFC 6266): `filename` bản ASCII không dấu cho client cũ, `filename*` bản
 * UTF-8 mã hoá phần trăm cho trình duyệt.
 */
export function attachmentDisposition(filename: string): string {
  const ascii = filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * Controller chỉ khai báo route và gọi đúng một hàm service. Hai gốc đường dẫn (/exam-rooms, /exam-seatings) nên
 * @Controller() để trống. Endpoint: docs/backend/rest-api.md, mục Exam rooms.
 */
@ApiTags('exam-rooms')
@Controller()
export class ExamRoomsController {
  constructor(private readonly rooms: ExamRoomsService) {}

  @Get('exam-rooms')
  @ApiOperation({ summary: 'Sơ đồ phòng của tôi (F45, RB-87)' })
  listRooms(@CurrentUser() user: AuthUser): Promise<ExamRoomView[]> {
    return this.rooms.listRooms(user);
  }

  @Post('exam-rooms')
  @CreatedLocation('/exam-rooms')
  @ApiOperation({ summary: 'Tạo sơ đồ phòng (RB-87)' })
  createRoom(
    @CurrentUser() user: AuthUser,
    @Body() dto: ExamRoomDto,
  ): Promise<ExamRoomView> {
    return this.rooms.createRoom(user, dto);
  }

  @Get('exam-rooms/:roomId')
  @ApiOperation({ summary: 'Một sơ đồ phòng' })
  getRoom(
    @CurrentUser() user: AuthUser,
    @Param('roomId', ParseUUIDPipe) roomId: string,
  ): Promise<ExamRoomView> {
    return this.rooms.getRoom(user, roomId);
  }

  @Patch('exam-rooms/:roomId')
  @ApiOperation({
    summary: 'Sửa sơ đồ; buổi thi đã tạo giữ bản sao cũ (RB-87)',
  })
  updateRoom(
    @CurrentUser() user: AuthUser,
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Body() dto: ExamRoomDto,
  ): Promise<ExamRoomView> {
    return this.rooms.updateRoom(user, roomId, dto);
  }

  @Delete('exam-rooms/:roomId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá sơ đồ; buổi thi đã tạo không đổi' })
  deleteRoom(
    @CurrentUser() user: AuthUser,
    @Param('roomId', ParseUUIDPipe) roomId: string,
  ): Promise<void> {
    return this.rooms.deleteRoom(user, roomId);
  }

  @Get('exam-seatings')
  @ApiOperation({ summary: 'Buổi thi của tôi (lọc classId) (F45)' })
  listSeatings(
    @CurrentUser() user: AuthUser,
    @Query() query: SeatingQueryDto,
  ): Promise<ExamSeatingSummary[]> {
    return this.rooms.listSeatings(user, query);
  }

  @Post('exam-seatings')
  @CreatedLocation('/exam-seatings')
  @ApiOperation({
    summary:
      'Tạo buổi thi cho một lớp trên một sơ đồ, gắn bài giấy tuỳ chọn (RB-88)',
  })
  createSeating(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExamSeatingDto,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.createSeating(user, dto);
  }

  @Get('exam-seatings/:seatingId')
  @ApiOperation({
    summary: 'Sơ đồ, người dự thi, ghế, mã đề, điểm danh, vi phạm',
  })
  getSeating(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.getSeating(user, seatingId);
  }

  @Patch('exam-seatings/:seatingId')
  @ApiOperation({
    summary: 'Sửa tên, giờ, ghi chú, danh sách dự thi (RB-88)',
  })
  updateSeating(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Body() dto: UpdateExamSeatingDto,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.updateSeating(user, seatingId, dto);
  }

  @Delete('exam-seatings/:seatingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xoá buổi thi' })
  deleteSeating(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
  ): Promise<void> {
    return this.rooms.deleteSeating(user, seatingId);
  }

  @Post('exam-seatings/:seatingId/arrange')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xếp chỗ và gán mã đề theo ghế (RB-89, RB-90)' })
  arrange(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Body() dto: ArrangeSeatsDto,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.arrange(user, seatingId, dto);
  }

  @Post('exam-seatings/:seatingId/move')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đổi chỗ, chuyển sang ghế trống (RB-89)' })
  move(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Body() dto: MoveSeatDto,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.move(user, seatingId, dto);
  }

  @Put('exam-seatings/:seatingId/attendance')
  @ApiOperation({ summary: 'Điểm danh một người (RB-91)' })
  setAttendance(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Body() dto: AttendanceDto,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.setAttendance(user, seatingId, dto);
  }

  @Post('exam-seatings/:seatingId/incidents')
  @ApiOperation({ summary: 'Ghi vi phạm (RB-91)' })
  createIncident(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Body() dto: CreateIncidentDto,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.createIncident(user, seatingId, dto);
  }

  @Delete('exam-seatings/:seatingId/incidents/:incidentId')
  @ApiOperation({ summary: 'Xoá một vi phạm ghi nhầm' })
  deleteIncident(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Param('incidentId', ParseUUIDPipe) incidentId: string,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.deleteIncident(user, seatingId, incidentId);
  }

  @Post('exam-seatings/:seatingId/finish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Kết thúc buổi thi, chốt điểm danh và vi phạm (RB-91)',
  })
  finish(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.finish(user, seatingId);
  }

  @Post('exam-seatings/:seatingId/reopen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mở lại trong 24 giờ sau khi kết thúc (RB-91)' })
  reopen(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
  ): Promise<ExamSeatingDetail> {
    return this.rooms.reopen(user, seatingId);
  }

  @Get('exam-seatings/:seatingId/pdf')
  @RateLimit('exportSeatingPdf')
  @ApiOperation({
    summary: 'PDF: kind=seat-list | sign-sheet | minutes (RB-90, RB-91)',
  })
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
    @Query() query: SeatingPdfQueryDto,
  ): Promise<StreamableFile> {
    const file = await this.rooms.pdf(user, seatingId, query);
    return new StreamableFile(file.data, {
      type: 'application/pdf',
      disposition: attachmentDisposition(file.filename),
    });
  }

  @Get('exam-seatings/:seatingId/reconcile')
  @ApiOperation({ summary: 'Đối chiếu điểm danh với phiếu đã quét (RB-92)' })
  reconcile(
    @CurrentUser() user: AuthUser,
    @Param('seatingId', ParseUUIDPipe) seatingId: string,
  ): Promise<SeatingReconcileReport> {
    return this.rooms.reconcile(user, seatingId);
  }
}
