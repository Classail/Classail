import type { GradebookActivityType } from '@classail/contracts';
import type { ClassAccessRef } from '../../common/access/org-access';
import type { AvatarFields } from '../accounts/avatar.image-store';
import type { Classroom } from '../../generated/prisma/client';

export const GRADEBOOK_REPOSITORY = Symbol('GRADEBOOK_REPOSITORY');

/** Sinh viên của lớp (cả người đã rời lớp), kèm MSSV và trạng thái kích hoạt từ thành viên tổ chức. */
export interface GradebookStudent {
  accountId: string;
  name: string;
  /** Cột ảnh đại diện, service ký URL (RB-150). */
  avatar: AvatarFields;
  studentId: string | null;
  activated: boolean;
  /** Không còn học: đã rời lớp (`class_members.removed_at` khác null, RB-60) hoặc đang là Admin (RB-142). */
  left: boolean;
}

/**
 * Kết quả của một sinh viên ở một hoạt động, đã chấm (số câu đúng trên số câu chấm được). Bài tự luận chấm theo
 * rubric nên có sẵn điểm: `points` (tổng điểm đã duyệt) và `grade10` (thang 10, RB-82), correctCount để 0.
 */
export interface GradebookResult {
  accountId: string;
  correctCount: number;
  points?: number;
  grade10?: number;
}

/** Một hoạt động đã công bố của lớp kèm kết quả từng sinh viên (RB-60). */
export interface GradebookActivity {
  activityId: string;
  type: GradebookActivityType;
  title: string;
  publishedAt: Date;
  /** Số câu chấm được (RB-17a). */
  questionCount: number;
  gradedQuestionCount?: number;
  results: GradebookResult[];
}

/** Truy cập dữ liệu bảng điểm. Service chỉ biết interface này (ADR-0002 mục 4). */
export interface GradebookRepository {
  /** Lớp kèm các Admin đang hoạt động, đủ để xét quyền xem bảng điểm (RB-143). */
  findClass(classId: string): Promise<(Classroom & ClassAccessRef) | null>;
  /** Mọi thành viên của lớp kể cả đã rời hay đang là Admin (left = true); service bỏ những người này khi không có điểm. */
  listStudents(classId: string): Promise<GradebookStudent[]>;
  /**
   * Hoạt động đã công bố của lớp:
   * - ASSIGNMENT: bài giao cho lớp đã CLOSED; kết quả là lượt SUBMITTED, AUTO_CLOSED.
   * - LIVE: phiên CLASS của lớp đã ENDED; kết quả theo linkedAccountId (RB-58), người "Ngoài danh sách" và người bị
   *   mời ra khỏi phòng (kickedAt khác null, RB-41) không vào.
   * - PAPER_EXAM: bài kiểm tra giấy của lớp đã PUBLISHED; kết quả là phiếu CONFIRMED có accountId.
   * - ESSAY_EXAM: bài tự luận của lớp đã PUBLISHED (publishedAt); kết quả là bài làm APPROVED có accountId, kèm
   *   points (tổng finalScores) và grade10 của bài làm; questionCount là số câu (F30, RB-82).
   */
  listPublishedActivities(classId: string): Promise<GradebookActivity[]>;
  /**
   * Như listPublishedActivities cho nhiều lớp trong một lượt truy vấn mỗi nguồn, nhưng chỉ tải bài làm, lượt chơi,
   * phiếu của `accountId` (GET /me/grades, RB-60). Mỗi hoạt động kèm classId; danh sách lớp rỗng thì trả [].
   */
  listMyPublishedActivities(
    accountId: string,
    classIds: readonly string[],
  ): Promise<(GradebookActivity & { classId: string })[]>;
  /** Lớp tôi đang học (chưa bị loại), kèm mã môn. */
  listMyClasses(
    accountId: string,
  ): Promise<
    { classId: string; className: string; subjectCode: string | null }[]
  >;
}
