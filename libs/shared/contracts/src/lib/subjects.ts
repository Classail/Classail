// Môn học và kho quiz theo môn (F10, BRD v0.7 BR-TEA-11, RB-54, RB-55). Endpoint: docs/backend/rest-api.md mục Subjects.
import type { ClassSummary } from './classes';
import type { Id, IsoDate, PageQuery } from './http';
import type { QuizStatus } from './statuses';

/** HK3 là học kỳ hè. */
export const SEMESTERS = ['HK1', 'HK2', 'HK3'] as const;
export type Semester = (typeof SEMESTERS)[number];

/** Năm học dạng "2026-2027": năm sau bằng năm trước cộng 1. */
export const ACADEMIC_YEAR_PATTERN = /^(\d{4})-(\d{4})$/;

export function isAcademicYear(value: string): boolean {
  const m = ACADEMIC_YEAR_PATTERN.exec(value);
  return !!m && Number(m[2]) === Number(m[1]) + 1;
}

export interface SubjectQuery extends PageQuery {
  /** Bỏ trống: môn đang dùng; true: chỉ môn lưu trữ. */
  archived?: boolean;
}

/** GET /subjects: môn học của tôi trong tổ chức đang làm việc. */
export interface SubjectSummary {
  id: Id;
  /** Mã môn, ví dụ CSC10004. */
  code: string;
  name: string;
  archived: boolean;
  classCount: number;
  quizCount: number;
  createdAt: IsoDate;
}

/** Các lớp của môn trong một học kỳ, mới nhất trước. */
export interface SubjectTermGroup {
  academicYear: string | null;
  semester: Semester | null;
  classes: ClassSummary[];
}

export interface SubjectQuizItem {
  id: Id;
  title: string;
  status: QuizStatus;
  questionCount: number;
  updatedAt: IsoDate;
  addedAt: IsoDate;
}

/** GET /subjects/{id} */
export interface SubjectDetail extends SubjectSummary {
  orgId: Id;
  /** Tên tổ chức của môn cũ thuộc tổ chức (theo gói của tổ chức, RB-135); null: môn cá nhân, theo gói của chủ môn. */
  orgName?: string | null;
  terms: SubjectTermGroup[];
  quizzes: SubjectQuizItem[];
}

/** POST /subjects: môn thuộc tổ chức đang làm việc của người gọi. */
export interface CreateSubjectRequest {
  code: string;
  name: string;
}

/** PATCH /subjects/{id} */
export interface UpdateSubjectRequest {
  code?: string;
  name?: string;
  archived?: boolean;
}

/** POST /subjects/{id}/quizzes: thêm quiz của tôi vào kho của môn; quiz đã có thì bỏ qua. */
export interface AddSubjectQuizzesRequest {
  quizIds: Id[];
}

/** POST /subjects/{id}/classes: tạo lớp mới của môn (F10). */
export interface CreateSubjectClassRequest {
  name: string;
  semester: Semester;
  academicYear: string;
  /** Sao chép form thông tin live từ một lớp cũ của cùng môn. */
  copyLiveFormFromClassId?: Id;
}

/** PUT /subjects/{id}/classes/{classId}: xếp lớp có sẵn (ví dụ lớp "Chưa phân loại") vào môn. */
export interface AssignClassToSubjectRequest {
  semester: Semester;
  academicYear: string;
}
