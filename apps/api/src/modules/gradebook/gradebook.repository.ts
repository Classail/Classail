import type { GradebookActivityType } from '@aquora/contracts';
import type { Classroom } from '../../generated/prisma/client';

export const GRADEBOOK_REPOSITORY = Symbol('GRADEBOOK_REPOSITORY');

/** Sinh viên đang trong lớp, kèm MSSV và trạng thái kích hoạt từ thành viên tổ chức. */
export interface GradebookStudent {
  accountId: string;
  name: string;
  studentId: string | null;
  activated: boolean;
}

/** Kết quả của một sinh viên ở một hoạt động, đã chấm (số câu đúng trên số câu chấm được). */
export interface GradebookResult {
  accountId: string;
  correctCount: number;
}

/** Một hoạt động đã công bố của lớp kèm kết quả từng sinh viên (RB-60). */
export interface GradebookActivity {
  activityId: string;
  type: GradebookActivityType;
  title: string;
  publishedAt: Date;
  /** Số câu chấm được (RB-17a). */
  questionCount: number;
  results: GradebookResult[];
}

/** Truy cập dữ liệu bảng điểm. Service chỉ biết interface này (ADR-0002 mục 4). */
export interface GradebookRepository {
  findClass(classId: string): Promise<Classroom | null>;
  listStudents(classId: string): Promise<GradebookStudent[]>;
  /**
   * Hoạt động đã công bố của lớp:
   * - ASSIGNMENT: bài giao cho lớp đã CLOSED; kết quả là lượt SUBMITTED, AUTO_CLOSED.
   * - LIVE: phiên CLASS của lớp đã ENDED; kết quả theo linkedAccountId (RB-58), người "Ngoài danh sách" không vào.
   * - PAPER_EXAM: bài kiểm tra giấy của lớp đã PUBLISHED; kết quả là phiếu CONFIRMED có accountId.
   */
  listPublishedActivities(classId: string): Promise<GradebookActivity[]>;
  /** Lớp tôi đang học (chưa bị loại), kèm mã môn. */
  listMyClasses(
    accountId: string,
  ): Promise<
    { classId: string; className: string; subjectCode: string | null }[]
  >;
}
