import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ATTENDANCE_STATUSES,
  INCIDENT_ACTIONS,
  ROOM_LIMITS,
  SEATING_ORDERS,
  SEATING_SPACINGS,
  type ArrangeSeatsRequest,
  type AttendanceRequest,
  type AttendanceStatus,
  type CreateExamSeatingRequest,
  type CreateIncidentRequest,
  type ExamRoomInput,
  type IncidentAction,
  type MoveSeatRequest,
  type RoomLayout,
  type SeatingOrder,
  type SeatingSpacing,
  type UpdateExamSeatingRequest,
} from '@classail/contracts';

// Request DTO của mô-đun exam-rooms. DTO chỉ kiểm tra định dạng; sơ đồ kiểm bằng validateRoom (@classail/contracts),
// quyền và quy tắc RB-87 đến RB-92 ở service.

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const L = ROOM_LIMITS;

export class ExamRoomDto implements ExamRoomInput {
  @ApiProperty({ example: 'I.42' })
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên phòng.' })
  @MaxLength(L.nameMaxLength, {
    message: `Tên phòng tối đa ${L.nameMaxLength} ký tự.`,
  })
  @Transform(trim)
  name!: string;

  @ApiProperty({
    description: 'RoomLayout ở @classail/contracts',
    type: Object,
  })
  @IsObject({ message: 'Sơ đồ phải là đối tượng.' })
  layout!: RoomLayout;
}

export class SeatingQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4', { message: 'Mã lớp không hợp lệ.' })
  classId?: string;
}

export class CreateExamSeatingDto implements CreateExamSeatingRequest {
  @ApiProperty()
  @IsUUID('4', { message: 'Mã lớp không hợp lệ.' })
  classId!: string;

  @ApiProperty()
  @IsUUID('4', { message: 'Mã sơ đồ phòng không hợp lệ.' })
  roomId!: string;

  @ApiProperty({ example: 'Giữa kỳ CSC10004 · phòng I.42' })
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên buổi thi.' })
  @MaxLength(L.titleMaxLength, {
    message: `Tên buổi thi tối đa ${L.titleMaxLength} ký tự.`,
  })
  @Transform(trim)
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('4', { message: 'Mã bài kiểm tra giấy không hợp lệ.' })
  paperExamId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsISO8601({}, { message: 'Giờ bắt đầu không hợp lệ.' })
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thời lượng phải là số phút.' })
  @Min(L.duration.min, {
    message: `Thời lượng từ ${L.duration.min} đến ${L.duration.max} phút.`,
  })
  @Max(L.duration.max, {
    message: `Thời lượng từ ${L.duration.min} đến ${L.duration.max} phút.`,
  })
  durationMin?: number | null;
}

export class UpdateExamSeatingDto implements UpdateExamSeatingRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên buổi thi.' })
  @MaxLength(L.titleMaxLength, {
    message: `Tên buổi thi tối đa ${L.titleMaxLength} ký tự.`,
  })
  @Transform(trim)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsISO8601({}, { message: 'Giờ bắt đầu không hợp lệ.' })
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thời lượng phải là số phút.' })
  @Min(L.duration.min, {
    message: `Thời lượng từ ${L.duration.min} đến ${L.duration.max} phút.`,
  })
  @Max(L.duration.max, {
    message: `Thời lượng từ ${L.duration.min} đến ${L.duration.max} phút.`,
  })
  durationMin?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(L.noteMaxLength, {
    message: `Ghi chú tối đa ${L.noteMaxLength} ký tự.`,
  })
  note?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true, message: 'Mã sinh viên không hợp lệ.' })
  participantIds?: string[];
}

export class ArrangeSeatsDto implements ArrangeSeatsRequest {
  @ApiProperty({ enum: SEATING_ORDERS })
  @IsIn(SEATING_ORDERS, { message: 'Cách xếp không hợp lệ.' })
  order!: SeatingOrder;

  @ApiProperty({ enum: SEATING_SPACINGS })
  @IsIn(SEATING_SPACINGS, { message: 'Cách giãn cách không hợp lệ.' })
  spacing!: SeatingSpacing;
}

export class MoveSeatDto implements MoveSeatRequest {
  @ApiProperty()
  @IsUUID('4', { message: 'Mã sinh viên không hợp lệ.' })
  accountId!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt({ message: 'Ghế không hợp lệ.' })
  @Min(0, { message: 'Ghế không hợp lệ.' })
  @Max(L.rows.max * L.cols.max - 1, { message: 'Ghế không hợp lệ.' })
  seatIndex!: number;
}

export class AttendanceDto implements AttendanceRequest {
  @ApiProperty()
  @IsUUID('4', { message: 'Mã sinh viên không hợp lệ.' })
  accountId!: string;

  @ApiProperty({ enum: ATTENDANCE_STATUSES, nullable: true })
  @IsOptional()
  @IsIn([...ATTENDANCE_STATUSES, null], {
    message: 'Trạng thái điểm danh không hợp lệ.',
  })
  status!: AttendanceStatus | null;
}

export class CreateIncidentDto implements CreateIncidentRequest {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('4', { message: 'Mã sinh viên không hợp lệ.' })
  accountId?: string | null;

  @ApiProperty({ example: 'Sử dụng tài liệu' })
  @IsString()
  @IsNotEmpty({ message: 'Nhập hành vi vi phạm.' })
  @MaxLength(L.incidentMaxLength, {
    message: `Tối đa ${L.incidentMaxLength} ký tự.`,
  })
  @Transform(trim)
  behavior!: string;

  @ApiProperty({ enum: INCIDENT_ACTIONS })
  @IsIn(INCIDENT_ACTIONS, { message: 'Cách xử lý không hợp lệ.' })
  action!: IncidentAction;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(L.incidentMaxLength, {
    message: `Tối đa ${L.incidentMaxLength} ký tự.`,
  })
  @Transform(trim)
  note?: string;
}

export class SeatingPdfQueryDto {
  @ApiProperty({ enum: ['seat-list', 'sign-sheet', 'minutes'] })
  @IsIn(['seat-list', 'sign-sheet', 'minutes'], {
    message: 'Loại PDF không hợp lệ.',
  })
  kind!: 'seat-list' | 'sign-sheet' | 'minutes';
}
