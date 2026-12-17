import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateBy,
} from 'class-validator';
import {
  SEMESTERS,
  isAcademicYear,
  type AddSubjectQuizzesRequest,
  type AssignClassToSubjectRequest,
  type CreateSubjectClassRequest,
  type CreateSubjectRequest,
  type Semester,
  type SubjectQuery,
  type UpdateSubjectRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun subjects. DTO chỉ kiểm tra định dạng; mã môn trùng (RB-54) và quyền kiểm tra ở service.

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const upperTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const SUBJECT_CODE = /^[A-Z]{2,5}\d{3,6}$/;

const IsValidAcademicYear = () =>
  ValidateBy({
    name: 'isAcademicYear',
    validator: {
      validate: (value) => typeof value === 'string' && isAcademicYear(value),
      defaultMessage: () => 'Năm học có dạng 2026-2027.',
    },
  });

export class SubjectQueryDto extends PageQueryDto implements SubjectQuery {
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean({ message: 'archived chỉ nhận true hoặc false.' })
  archived?: boolean;
}

export class CreateSubjectDto implements CreateSubjectRequest {
  @ApiProperty({ example: 'CSC10004' })
  @Transform(upperTrim)
  @Matches(SUBJECT_CODE, {
    message: 'Mã môn gồm chữ in hoa rồi chữ số, ví dụ CSC10004.',
  })
  code!: string;

  @ApiProperty({ example: 'Cấu trúc dữ liệu và giải thuật', maxLength: 120 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên môn.' })
  @MaxLength(120, { message: 'Tên môn tối đa 120 ký tự.' })
  name!: string;
}

export class UpdateSubjectDto implements UpdateSubjectRequest {
  @ApiPropertyOptional({ example: 'CSC10004' })
  @IsOptional()
  @Transform(upperTrim)
  @Matches(SUBJECT_CODE, {
    message: 'Mã môn gồm chữ in hoa rồi chữ số, ví dụ CSC10004.',
  })
  code?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên môn.' })
  @MaxLength(120, { message: 'Tên môn tối đa 120 ký tự.' })
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean({ message: 'archived chỉ nhận true hoặc false.' })
  archived?: boolean;
}

export class AddSubjectQuizzesDto implements AddSubjectQuizzesRequest {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray({ message: 'Danh sách quiz phải là một mảng.' })
  @ArrayMinSize(1, { message: 'Chọn ít nhất một quiz.' })
  @ArrayMaxSize(100, { message: 'Mỗi lần thêm tối đa 100 quiz.' })
  @IsUUID('all', { each: true, message: 'quizIds phải là UUID.' })
  quizIds!: string[];
}

export class CreateSubjectClassDto implements CreateSubjectClassRequest {
  @ApiProperty({ example: '24CLC03', maxLength: 80 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên lớp.' })
  @MaxLength(80, { message: 'Tên lớp tối đa 80 ký tự.' })
  name!: string;

  @ApiProperty({ enum: SEMESTERS })
  @IsIn(SEMESTERS, { message: 'Học kỳ là HK1, HK2 hoặc HK3.' })
  semester!: Semester;

  @ApiProperty({ example: '2026-2027' })
  @IsValidAcademicYear()
  academicYear!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('all', { message: 'copyLiveFormFromClassId phải là UUID.' })
  copyLiveFormFromClassId?: string;
}

export class AssignClassToSubjectDto implements AssignClassToSubjectRequest {
  @ApiProperty({ enum: SEMESTERS })
  @IsIn(SEMESTERS, { message: 'Học kỳ là HK1, HK2 hoặc HK3.' })
  semester!: Semester;

  @ApiProperty({ example: '2026-2027' })
  @IsValidAcademicYear()
  academicYear!: string;
}
