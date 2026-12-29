// Bảng điểm lớp và điểm của sinh viên (F16, BRD v0.7 BR-TEA-13, BR-LRN-09, RB-60). Endpoint: rest-api.md mục Gradebook.
import type { AvatarView } from './accounts';
import type { Id, IsoDate } from './http';

export const GRADEBOOK_ACTIVITY_TYPES = [
  'ASSIGNMENT',
  'LIVE',
  'PAPER_EXAM',
  'ESSAY_EXAM',
] as const;
export type GradebookActivityType = (typeof GRADEBOOK_ACTIVITY_TYPES)[number];

/**
 * Một cột: một hoạt động đã công bố của lớp (bài về nhà đã đóng, live lớp đã kết thúc, kiểm tra giấy đã công bố, bài
 * tự luận đã công bố). ESSAY_EXAM: questionCount là số câu tự luận, ô có score là tổng điểm đã duyệt (RB-82).
 */
export interface GradebookColumn {
  activityId: Id;
  type: GradebookActivityType;
  title: string;
  /** Mốc công bố: đóng bài, kết thúc phiên, công bố kiểm tra giấy. Cột xếp theo mốc này. */
  publishedAt: IsoDate;
  questionCount: number;
  /** Số câu có chấm; không bao gồm POLL/OPEN_ENDED. */
  gradedQuestionCount?: number;
}

/** Một ô; null ở mảng cells là sinh viên không tham gia hoạt động (để trống, không tính 0, RB-60). */
export interface GradebookCell {
  /** Số câu đúng; ESSAY_EXAM luôn 0 (chấm theo rubric, xem score). */
  correctCount: number;
  /** correctCount × POINTS_PER_CORRECT (RB-17); ESSAY_EXAM là tổng điểm giảng viên đã duyệt. */
  score: number;
  /** Thang 10, làm tròn 2 chữ số. */
  grade10: number;
}

export interface GradebookRow {
  accountId: Id;
  studentId: string | null;
  name: string;
  /** false: sinh viên do giảng viên nhập chưa kích hoạt. */
  activated: boolean;
  /**
   * true: đã rời lớp (bị loại khỏi danh sách) nhưng có ít nhất một điểm; hiện nhãn "Đã rời lớp", xếp cuối (RB-60, G9).
   * Người rời lớp không có điểm nào không có dòng.
   */
  left: boolean;
  /** cells[k] ứng với columns[k]. */
  cells: (GradebookCell | null)[];
  /** Trung bình thang 10 của các ô có điểm; null khi chưa có ô nào. */
  average10: number | null;
  /** Ảnh đại diện (RB-150); null thì hiện chữ cái đầu của tên. */
  avatar?: AvatarView | null;
}

/** GET /classes/{id}/gradebook: chỉ chủ lớp. */
export interface ClassGradebook {
  classId: Id;
  className: string;
  columns: GradebookColumn[];
  rows: GradebookRow[];
}

/** GET /me/grades: điểm đã công bố của tôi ở mọi lớp (BR-LRN-09). Không có dòng của người khác. */
export interface MyGradesView {
  classes: {
    classId: Id;
    className: string;
    subjectCode: string | null;
    columns: GradebookColumn[];
    cells: (GradebookCell | null)[];
    average10: number | null;
  }[];
}
