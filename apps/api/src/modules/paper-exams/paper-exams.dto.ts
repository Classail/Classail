import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  type UploadPaperSheetFields,
  PAPER_EXAM_STATUSES,
  PAPER_LIMITS,
  PAPER_SHEET_LAYOUTS,
  PAPER_SHEET_SOURCES,
  PAPER_SHEET_STATUSES,
  type CreatePaperExamRequest,
  type PaperExamQuery,
  type PaperExamStatus,
  type PaperSheetLayout,
  type PaperSheetQuery,
  type PaperSheetSource,
  type PaperSheetStatus,
  type UpdatePaperAnswerKeyRequest,
  type UpdatePaperExamRequest,
  type UpdatePaperSheetRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun paper-exams. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// DTO chỉ kiểm tra định dạng; quyền, trạng thái bài (RB-48) và số câu (RB-47) kiểm tra ở service.

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class PaperExamQueryDto extends PageQueryDto implements PaperExamQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'classId phải là UUID.' })
  classId?: string;

  @ApiPropertyOptional({ enum: PAPER_EXAM_STATUSES })
  @IsOptional()
  @IsIn(PAPER_EXAM_STATUSES, {
    message: 'Trạng thái là DRAFT, SCANNING hoặc PUBLISHED.',
  })
  status?: PaperExamStatus;
}

export class CreatePaperExamDto implements CreatePaperExamRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'classId phải là UUID.' })
  classId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'quizId phải là UUID.' })
  quizId!: string;

  @ApiPropertyOptional({ maxLength: 120, example: 'Kiểm tra giữa kỳ CSC10004' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Tên bài không được để trống.' })
  @MaxLength(120)
  title?: string;

  @ApiProperty({ enum: PAPER_SHEET_LAYOUTS })
  @IsIn(PAPER_SHEET_LAYOUTS, { message: 'Bố cục phiếu là Q20, Q40 hoặc Q60.' })
  layout!: PaperSheetLayout;

  @ApiProperty({ minimum: 1, maximum: 4, example: 2 })
  @IsInt({ message: 'Số mã đề phải là số nguyên.' })
  @Min(PAPER_LIMITS.versions.min, { message: 'Ít nhất 1 mã đề.' })
  @Max(PAPER_LIMITS.versions.max, { message: 'Tối đa 4 mã đề.' })
  versionCount!: number;

  @ApiProperty({ example: true })
  @IsBoolean({ message: 'shuffleQuestions là true hoặc false.' })
  shuffleQuestions!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean({ message: 'shuffleOptions là true hoặc false.' })
  shuffleOptions!: boolean;
}

export class UpdatePaperExamDto implements UpdatePaperExamRequest {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Tên bài không được để trống.' })
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({ enum: PAPER_SHEET_LAYOUTS })
  @IsOptional()
  @IsIn(PAPER_SHEET_LAYOUTS, { message: 'Bố cục phiếu là Q20, Q40 hoặc Q60.' })
  layout?: PaperSheetLayout;

  @ApiPropertyOptional({ minimum: 1, maximum: 4 })
  @IsOptional()
  @IsInt({ message: 'Số mã đề phải là số nguyên.' })
  @Min(PAPER_LIMITS.versions.min, { message: 'Ít nhất 1 mã đề.' })
  @Max(PAPER_LIMITS.versions.max, { message: 'Tối đa 4 mã đề.' })
  versionCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean({ message: 'shuffleQuestions là true hoặc false.' })
  shuffleQuestions?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean({ message: 'shuffleOptions là true hoặc false.' })
  shuffleOptions?: boolean;
}

export class PaperExamQuestionParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'examId phải là UUID.' })
  examId!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt({ message: 'Vị trí câu phải là số nguyên.' })
  @Min(0, { message: 'Vị trí câu từ 0.' })
  index!: number;
}

export class UpdatePaperAnswerKeyDto implements UpdatePaperAnswerKeyRequest {
  @ApiPropertyOptional({ minimum: 0, maximum: 3, description: 'SINGLE_CHOICE' })
  @IsOptional()
  @IsInt({ message: 'Đáp án đúng phải là số nguyên.' })
  @Min(0, { message: 'Đáp án đúng từ A đến D.' })
  @Max(3, { message: 'Đáp án đúng từ A đến D.' })
  correctIndex?: number;

  @ApiPropertyOptional({ type: [Number], description: 'MULTIPLE_CHOICE' })
  @IsOptional()
  @IsArray({ message: 'Các đáp án đúng phải là danh sách.' })
  @ArrayMaxSize(4, { message: 'Tối đa 4 đáp án đúng.' })
  @IsInt({ each: true, message: 'Mỗi đáp án đúng phải là số nguyên.' })
  @Min(0, { each: true, message: 'Đáp án đúng từ A đến D.' })
  @Max(3, { each: true, message: 'Đáp án đúng từ A đến D.' })
  correctIndexes?: number[];

  @ApiPropertyOptional({ description: 'TRUE_FALSE' })
  @IsOptional()
  @IsBoolean({ message: 'Đáp án Đúng/Sai phải là true hoặc false.' })
  correct?: boolean;
}

export class PdfQueryDto {
  @ApiProperty({
    enum: ['exam', 'sheet', 'roster-sheets'],
    description:
      'exam: đề theo một mã đề; sheet: phiếu trống có QR; roster-sheets: phiếu in sẵn họ tên, MSSV cả lớp',
  })
  @IsIn(['exam', 'sheet', 'roster-sheets'], {
    message: 'kind là exam, sheet hoặc roster-sheets.',
  })
  kind!: 'exam' | 'sheet' | 'roster-sheets';

  @ApiPropertyOptional({
    example: '101',
    description: 'Bắt buộc khi kind = exam',
  })
  @IsOptional()
  @Matches(/^\d{3}$/, { message: 'Mã đề gồm 3 chữ số.' })
  version?: string;
}

export class PaperSheetQueryDto
  extends PageQueryDto
  implements PaperSheetQuery
{
  @ApiPropertyOptional({ enum: PAPER_SHEET_STATUSES })
  @IsOptional()
  @IsIn(PAPER_SHEET_STATUSES, {
    message: 'Trạng thái phiếu là NEEDS_REVIEW, CONFIRMED hoặc REJECTED.',
  })
  status?: PaperSheetStatus;
}

/** Trường đi kèm ảnh trong multipart/form-data của POST /paper-exams/{id}/sheets. */
export class UploadPaperSheetDto implements UploadPaperSheetFields {
  @ApiProperty({ enum: PAPER_SHEET_SOURCES, example: 'CAMERA' })
  @IsIn(PAPER_SHEET_SOURCES, { message: 'Nguồn ảnh là CAMERA hoặc UPLOAD.' })
  source!: PaperSheetSource;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Mã app sinh lúc chụp; gửi lại cùng mã thì trả phiếu đã có (RB-73)',
  })
  @IsOptional()
  @IsUUID('all', { message: 'clientUploadId phải là UUID.' })
  clientUploadId?: string;
}

export class UpdatePaperSheetDto implements UpdatePaperSheetRequest {
  @ApiPropertyOptional({ example: '20120001' })
  @IsOptional()
  @Matches(/^\d{8}$/, { message: 'MSSV gồm 8 chữ số.' })
  studentId?: string;

  @ApiPropertyOptional({ example: '101' })
  @IsOptional()
  @Matches(/^\d{3}$/, { message: 'Mã đề gồm 3 chữ số.' })
  versionCode?: string;

  @ApiPropertyOptional({
    description: 'Ô đã tô theo vị trí in: marks[p] là các ô (0 = A) ở câu p',
    type: 'array',
    items: { type: 'array', items: { type: 'integer' } },
  })
  @IsOptional()
  @IsArray({ message: 'Ô tô phải là danh sách theo từng câu.' })
  @ArrayMaxSize(60, { message: 'Phiếu có tối đa 60 câu.' })
  marks?: number[][];

  @ApiPropertyOptional({ enum: ['CONFIRMED', 'REJECTED'] })
  @IsOptional()
  @IsIn(['CONFIRMED', 'REJECTED'], {
    message: 'Chỉ xác nhận (CONFIRMED) hoặc loại (REJECTED).',
  })
  status?: 'CONFIRMED' | 'REJECTED';
}

/** Ảnh phiếu nhận từ multipart (FileInterceptor của @nestjs/platform-express). */
export interface UploadedSheetFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}
