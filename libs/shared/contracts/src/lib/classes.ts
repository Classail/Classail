// Nhóm lớp học (SCRUM-92). Mọi tài khoản thường tạo lớp và vào lớp, không cần tổ chức hay vai trò (RB-46, RB-122).
import type { AvatarView } from './accounts';
import type {
  ClassMemberRole,
  ClassOwnerView,
  ClassPrivacy,
  ClassRole,
  ClassStaffView,
} from './groups';
import type { Id, IsoDate } from './http';
import type { LiveForm } from './live';
import type { PlanFeature } from './platform-system';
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

/** Loại nhóm đang mở (RB-127): mới có Lớp học. Chọn lúc tạo, không đổi được; máy chủ từ chối loại ngoài danh sách. */
export const CLASS_KINDS = ['CLASS'] as const;
export type ClassKind = (typeof CLASS_KINDS)[number];

/** GET /classes (T-11) */
export interface ClassSummary {
  id: Id;
  name: string;
  /** Loại nhóm (RB-127). */
  kind?: ClassKind;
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
  /**
   * Tên tổ chức với lớp cũ thuộc một tổ chức (RB-135): tính năng theo gói của tổ chức đó, không theo `MeResponse.plan`.
   * null khi lớp nằm trong không gian cá nhân (RB-122).
   */
  orgName?: string | null;
  /** Vai trò của người gọi (đợt 2, RB-142). Thiếu khi máy chủ chưa có vai trò Admin: người gọi là Chủ nhóm. */
  myRole?: Exclude<ClassRole, 'MEMBER'>;
  /** Số bài giao đang mở của cả nhóm, gồm bài do Admin khác giao (đợt 2, RB-143). */
  openAssignmentCount?: number;
  /** Công khai hay Riêng tư (đợt 3, RB-144). */
  privacy?: ClassPrivacy;
  /** Số người chờ duyệt vào nhóm (đợt 3, RB-144). */
  pendingRequestCount?: number;
  /** Yêu cầu chờ lâu nhất gửi lúc này; null khi không có ai chờ (đợt 3). */
  oldestPendingRequestAt?: IsoDate | null;
  /**
   * Tính năng Pro của nhóm theo gói của Chủ nhóm, và phần chỉ còn xem sau khi Pro hết hạn (đợt 2, RB-126, RB-134).
   * Admin không được xét theo gói của mình; thiếu thì người gọi là Chủ nhóm, đọc `MeResponse.plan`.
   */
  features?: PlanFeature[];
  readOnlyFeatures?: PlanFeature[];
}

/** GET /classes/{id} (T-12) */
export interface ClassDetail extends ClassSummary {
  orgId: Id;
  /** Tên tổ chức với lớp cũ thuộc một tổ chức (RB-135); null khi lớp nằm trong không gian cá nhân (RB-122). */
  orgName: string | null;
  liveForm: LiveForm | null;
  /** Số Admin đang có và tối đa theo gói của Chủ nhóm (đợt 2, RB-125). */
  adminCount?: number;
  adminLimit?: number;
  /** Chủ nhóm, để Admin thấy trong danh sách thành viên (đợt 2, RB-142). */
  owner?: ClassOwnerView;
  /** Mô tả nhóm, rỗng khi chưa viết (đợt 3, DR-38). */
  description?: string;
  /** Hiện trong Cộng đồng; nhóm Công khai luôn true (đợt 3, RB-145). */
  listed?: boolean;
  /** Bị quản trị nền tảng ẩn và lý do; chỉ trả cho Chủ nhóm (đợt 3, RB-148). */
  hiddenAt?: IsoDate | null;
  hiddenReason?: string | null;
}

/** POST /classes */
export interface CreateClassRequest {
  name: string;
  /** Loại nhóm, bắt buộc, không đổi được sau khi tạo (RB-127). */
  kind: ClassKind;
  /** Tối đa CLASS_DESCRIPTION_MAX_LENGTH ký tự sau khi trim (đợt 3). */
  description?: string;
  /** Bỏ trống là PRIVATE (đợt 3, RB-144). */
  privacy?: ClassPrivacy;
}

/** PATCH /classes/{id}. Loại nhóm không đổi được (RB-127). */
export interface UpdateClassRequest {
  name: string;
  /** Tối đa CLASS_DESCRIPTION_MAX_LENGTH ký tự sau khi trim (đợt 3). */
  description?: string;
  /** Sang PUBLIC thì mọi yêu cầu đang chờ được duyệt trong hạn mức (đợt 3, RB-144). */
  privacy?: ClassPrivacy;
  /** Chỉ có tác dụng với nhóm Riêng tư (đợt 3, RB-145). */
  listed?: boolean;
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
   * JOINED đang dùng (kể cả người vào bằng mã), INACTIVE được nhập vào lớp nhưng chưa kích hoạt tài khoản (TH2). PENDING,
   * DECLINED chỉ có ở lớp cũ trong một tổ chức: chưa trả lời hoặc đã từ chối lời mời vào tổ chức; vẫn học lớp được.
   */
  status?: MemberStatus;
  joinedAt: IsoDate;
  /** Vai trò trong nhóm (đợt 2, RB-142). Thiếu thì là MEMBER. */
  role?: ClassMemberRole;
  /** Ảnh đại diện (RB-150), có ở GET /classes/{id}/members; null thì hiện chữ cái đầu của tên. */
  avatar?: AvatarView | null;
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
  /** Loại nhóm (RB-127). */
  kind?: ClassKind;
  /** null khi lớp nằm trong không gian cá nhân của chủ lớp (RB-122). */
  orgName: string | null;
  /** S-11 tách lớp đang học và lớp đã lưu trữ. */
  archived: boolean;
  memberCount: number;
  joinedAt: IsoDate;
  /** Công khai hay Riêng tư (đợt 3, RB-144). */
  privacy?: ClassPrivacy;
  /** Chủ nhóm và các Admin (đợt 2, RB-142); thành viên không thấy danh sách thành viên khác. */
  staff?: ClassStaffView[];
}
