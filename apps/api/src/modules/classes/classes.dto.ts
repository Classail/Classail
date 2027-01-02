import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  CLASS_KINDS,
  CLASS_MEMBER_ROLES,
  STUDENT_ID_PATTERN,
} from '@classail/contracts';
import type {
  AddClassMemberRequest,
  ClassKind,
  ClassMemberRole,
  ClassQuery,
  CreateClassRequest,
  EnrollRequest,
  ImportStudentRow,
  ImportStudentsRequest,
  LiveForm,
  SetClassMemberRoleRequest,
  UpdateClassRequest,
} from '@classail/contracts';
import { PageQueryDto } from '../../common/http/pagination.dto';

// Request DTO của mô-đun classes. Mỗi lớp `implements` kiểu ở @classail/contracts để không lệch hợp đồng.
// DTO chỉ kiểm tra định dạng; mã có tồn tại, lớp có lưu trữ hay không (RB-21) kiểm tra ở service.

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ImportStudentRowDto implements ImportStudentRow {
  @ApiProperty({ example: '22120001', pattern: '^\\d{8}$' })
  @Transform(trim)
  @IsString({ message: 'MSSV phải là chữ số dạng chuỗi.' })
  studentId!: string;

  @ApiProperty({ example: 'Trần Minh Khoa' })
  @Transform(trim)
  @IsString({ message: 'Họ tên phải là chữ.' })
  name!: string;

  @ApiProperty({ example: 'khoa.tm@hcmus.edu.vn' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'Email phải là chữ.' })
  email!: string;
}

/**
 * POST /classes/{id}/members — thêm một sinh viên (RB-106). Kiểm tra định dạng như một dòng nhập danh sách (RB-56):
 * MSSV đúng 8 chữ số, họ tên không rỗng, email hợp lệ. MSSV trùng trong tổ chức, đã có trong lớp kiểm tra ở service.
 */
export class AddClassMemberDto implements AddClassMemberRequest {
  @ApiProperty({ example: '22120001', pattern: '^\\d{8}$' })
  @Transform(trim)
  @IsString({ message: 'MSSV phải là chữ số dạng chuỗi.' })
  @Matches(STUDENT_ID_PATTERN, { message: 'MSSV gồm đúng 8 chữ số.' })
  studentId!: string;

  @ApiProperty({ example: 'Trần Minh Khoa', maxLength: 120 })
  @Transform(trim)
  @IsString({ message: 'Họ tên phải là chữ.' })
  @IsNotEmpty({ message: 'Thiếu họ tên.' })
  @MaxLength(120, { message: 'Họ tên tối đa 120 ký tự.' })
  name!: string;

  @ApiProperty({ example: 'khoa.tm@hcmus.edu.vn' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'Email phải là chữ.' })
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  email!: string;
}

/** PUT /classes/{id}/members/{accountId}/role — đặt hoặc thôi Admin (RB-142). */
export class SetClassMemberRoleDto implements SetClassMemberRoleRequest {
  @ApiProperty({ enum: CLASS_MEMBER_ROLES })
  @IsIn(CLASS_MEMBER_ROLES, {
    message: 'Vai trò chỉ nhận ADMIN hoặc MEMBER.',
  })
  role!: ClassMemberRole;
}

export class ImportStudentsDto implements ImportStudentsRequest {
  @ApiProperty({ type: [ImportStudentRowDto], maxItems: 500 })
  @IsArray({ message: 'Danh sách sinh viên phải là một mảng.' })
  @ArrayMaxSize(500, { message: 'Tối đa 500 dòng.' })
  @ValidateNested({ each: true })
  @Type(() => ImportStudentRowDto)
  students!: ImportStudentRowDto[];
}

/** `sort` cho phép createdAt, name (mặc định "-createdAt"); `q` tìm theo tên lớp. */
export class ClassQueryDto extends PageQueryDto implements ClassQuery {
  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Bỏ trống: mọi lớp; true: chỉ lớp lưu trữ; false: chỉ lớp đang dùng',
  })
  @IsOptional()
  // Query string luôn là chữ, và chuyển kiểu ngầm (enableImplicitConversion) đã biến 'false' thành true trước
  // khi tới đây, nên đọc giá trị gốc obj[key] rồi đổi 'true'/'false'; giá trị khác để IsBoolean báo lỗi.
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean({ message: 'archived chỉ nhận true hoặc false.' })
  archived?: boolean;

  @ApiPropertyOptional({
    description: 'UUID môn học hoặc none để lấy lớp chưa phân loại',
  })
  @IsOptional()
  @IsString()
  @ValidateIf((value: ClassQueryDto) => value.subjectId !== 'none')
  @IsUUID('all', { message: 'subjectId phải là UUID hoặc none.' })
  subjectId?: string;
}

export class CreateClassDto implements CreateClassRequest {
  @ApiProperty({ maxLength: 80, example: 'CSC10004 · Nhóm 2' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên lớp.' })
  @MaxLength(80, { message: 'Tên lớp tối đa 80 ký tự.' })
  name!: string;

  @ApiProperty({
    enum: CLASS_KINDS,
    description: 'Loại nhóm (RB-127), không đổi được sau khi tạo.',
  })
  @IsIn(CLASS_KINDS, { message: 'Hiện chỉ tạo được loại Lớp học (CLASS).' })
  kind!: ClassKind;
}

export class UpdateClassDto implements UpdateClassRequest {
  @ApiProperty({ maxLength: 80, example: 'CSC10004 · Nhóm 2' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nhập tên lớp.' })
  @MaxLength(80, { message: 'Tên lớp tối đa 80 ký tự.' })
  name!: string;
}

/**
 * PATCH /classes/{id}/live-form — biểu mẫu mặc định khi vào live của lớp (F13). DTO chỉ chắc `form` là một object;
 * cấu trúc trường (validateLiveForm ở contracts) kiểm tra ở service, lỗi trả VALIDATION_FAILED kèm issues.
 */
export class SetLiveFormDto {
  @ApiProperty({
    description:
      'Biểu mẫu { fields: [...] } theo LiveForm ở @classail/contracts',
    example: {
      fields: [
        {
          id: 'student-code',
          type: 'NUMBER',
          label: 'MSSV',
          required: true,
          minLength: 8,
          maxLength: 8,
          identifier: true,
        },
      ],
    },
  })
  @IsObject({ message: 'form phải là một đối tượng biểu mẫu.' })
  form!: LiveForm;
}

export class EnrollDto implements EnrollRequest {
  @ApiProperty({
    minLength: 6,
    maxLength: 6,
    example: 'K7M2QX',
    description:
      'Mã lớp 6 ký tự; không phân biệt hoa thường, khoảng trắng hai đầu bị bỏ',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 6, { message: 'Mã lớp gồm đúng 6 ký tự.' })
  @Matches(/^[A-Z0-9]{6}$/, { message: 'Mã lớp chỉ gồm chữ và số.' })
  code!: string;
}

/** Tham số đường dẫn GET /class-enrollments/{code}; mã được chuẩn hóa trước khi vào service. */
export class ClassCodeParamsDto implements Pick<EnrollRequest, 'code'> {
  @ApiProperty({
    minLength: 6,
    maxLength: 6,
    example: 'K7M2QX',
    description:
      'Mã lớp 6 ký tự; không phân biệt hoa thường, khoảng trắng hai đầu bị bỏ',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 6, { message: 'Mã lớp gồm đúng 6 ký tự.' })
  @Matches(/^[A-Z0-9]{6}$/, { message: 'Mã lớp chỉ gồm chữ và số.' })
  code!: string;
}
