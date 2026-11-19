// Nhóm lớp học (SCRUM-92). Lớp chỉ có trong tổ chức (RB-46).
import type { Id, IsoDate } from './http';
import type { LiveForm } from './live';

export interface ClassQuery {
  archived?: boolean;
  q?: string;
  page?: number;
  pageSize?: number;
}

/** GET /classes (T-11) */
export interface ClassSummary {
  id: Id;
  name: string;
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
  joinedAt: IsoDate;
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
