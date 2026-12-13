// Nhóm lớp học (SCRUM-92). Lớp chỉ có trong tổ chức (RB-46).
import type { Id, IsoDate } from './http';
import type { LiveForm } from './live';
import type { MemberStatus } from './statuses';
import type { Semester } from './subjects';

export interface ClassQuery {
  archived?: boolean;
  q?: string;
  /** Lọc theo môn; giá trị `none` là các lớp chưa phân loại. */
  subjectId?: Id | 'none';
  page?: number;
  pageSize?: number;
}

/** GET /classes (T-11) */
export interface ClassSummary {
  id: Id;
  name: string;
  /** Môn của lớp (F10, RB-55); null là "Chưa phân loại". */
  subjectId?: Id | null;
  subjectCode?: string | null;
  semester?: Semester | null;
  /** Ví dụ "2026-2027". */
  academicYear?: string | null;
  code: string;
  archived: boolean;
  memberCount: number;
  createdAt: IsoDate;
}

/** GET /classes/{id} (T-12) */
export interface ClassDetail extends ClassSummary {
  orgId: Id;
  orgName: string;
  liveForm: LiveForm | null;
}

/** POST /classes */
export interface CreateClassRequest {
  name: string;
}

/** PATCH /classes/{id} */
export interface UpdateClassRequest {
  name: string;
}

/** POST /classes/{id}/rotate-code */
export interface RotateCodeResponse {
  code: string;
}

/** GET /class-enrollments/{code} (S-02, BR-CLS-02, RB-21) */
export interface ClassCodeLookup {
  id: Id;
  name: string;
}

/** GET /classes/{id}/members */
export interface ClassMemberView {
  accountId: Id;
  name: string;
  email: string;
  studentId?: string | null;
  /**
   * Trạng thái dòng org_members của người học trong tổ chức của lớp: INACTIVE chưa kích hoạt (TH2), PENDING đã có
   * tài khoản nhưng chưa nhận lời mời vào tổ chức, DECLINED đã từ chối, JOINED đã tham gia.
   */
  status?: MemberStatus;
  joinedAt: IsoDate;
}

/** MSSV: đúng 8 chữ số, giữ dạng chuỗi (RB-56). */
export const STUDENT_ID_PATTERN = /^\d{8}$/;

/** Một dòng sinh viên trong file import (F11, SCRUM-146). */
export interface ImportStudentRow {
  studentId: string;
  name: string;
  email: string;
}

export type ImportStudentOutcome =
  | 'VALID'
  | 'ALREADY_IN_CLASS'
  | 'EXISTING_ACCOUNT'
  | 'DUPLICATE_IN_FILE'
  | 'DUPLICATE_STUDENT_ID_DIFF_EMAIL'
  | 'INVALID_STUDENT_ID'
  | 'INVALID_EMAIL'
  | 'MISSING_STUDENT_ID'
  | 'MISSING_NAME';

export interface ImportPreviewItem {
  row: number;
  studentId: string;
  name: string;
  email: string;
  outcome: ImportStudentOutcome;
  message?: string;
}

/** POST /classes/{id}/members/import/preview */
export interface ImportStudentsPreviewRequest {
  students: ImportStudentRow[];
}

export interface ImportStudentsPreviewResponse {
  total: number;
  validCount: number;
  errorCount: number;
  items: ImportPreviewItem[];
}

/** POST /classes/{id}/members/import */
export interface ImportStudentsRequest {
  students: ImportStudentRow[];
}

export interface ImportStudentsResponse {
  totalAdded: number;
  newAccountsCreated: number;
  alreadyInClass: number;
  items: ImportPreviewItem[];
}

/**
 * POST /classes/{id}/members — thêm một sinh viên không cần tệp (BRD v1.0 BR-27, RB-106). Kiểm tra như một dòng của
 * nhập danh sách lớp (RB-56): MSSV theo STUDENT_ID_PATTERN, họ tên, email.
 */
export type AddClassMemberRequest = ImportStudentRow;

export interface AddClassMemberResponse {
  member: ClassMemberView;
  /** true: email chưa có tài khoản, đã tạo tài khoản chờ kích hoạt và gửi email kích hoạt qua Supabase (RB-56, RB-95). */
  accountCreated: boolean;
}

/** POST /class-enrollments (S-02) */
export interface EnrollRequest {
  code: string;
}

export interface EnrollResponse {
  classId: Id;
  className: string;
  /** true: đã là thành viên từ trước, không tạo trùng (RB-21). */
  alreadyMember: boolean;
}

/** GET /me/classes (S-11) */
export interface MyClassView {
  id: Id;
  name: string;
  teacherName: string;
  orgName: string;
  /** S-11 tách lớp đang học và lớp đã lưu trữ. */
  archived: boolean;
  memberCount: number;
  joinedAt: IsoDate;
}
