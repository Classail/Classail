import type {
  PaperExamStatus,
  PaperSheetIssue,
  PaperSheetLayout,
  PaperSheetSource,
  PaperSheetStatus,
} from '@classail/contracts';
import type {
  Classroom,
  PaperExam,
  PaperExamVersion,
  PaperSheet,
  Prisma,
  Question,
  Quiz,
} from '../../generated/prisma/client';

export const PAPER_EXAMS_REPOSITORY = Symbol('PAPER_EXAMS_REPOSITORY');

/** Một dòng ở danh sách bài kiểm tra giấy: kèm tên lớp và số phiếu theo trạng thái. */
export type PaperExamListItem = PaperExam & {
  classroom: Pick<Classroom, 'name' | 'orgId'>;
  _count: { versions: number; sheets: number };
  needsReviewCount: number;
};

/** Bài kiểm tra giấy đầy đủ cho chủ bài (F21): mã đề theo thứ tự code. */
export type PaperExamWithVersions = PaperExamListItem & {
  versions: PaperExamVersion[];
};

/** Quiz cùng câu hỏi theo position, để chụp các câu in được (RB-47). */
export type QuizForPaper = Pick<Quiz, 'id' | 'ownerId' | 'title' | 'status'> & {
  questions: Question[];
};

/** Phiếu kèm bài và mã đề để chấm (F22, F23). */
export type PaperSheetWithExam = PaperSheet & {
  exam: PaperExam & {
    classroom: Pick<Classroom, 'orgId'>;
    versions: PaperExamVersion[];
  };
  account: { name: string } | null;
};

/** Sinh viên trong danh sách lớp: tài khoản, tên, MSSV lấy từ thành viên tổ chức (RB-49). */
export interface RosterStudent {
  accountId: string;
  name: string;
  studentId: string | null;
  /** Phòng, nhãn ghế và mã đề theo buổi thi của bài (F46, RB-90); không có buổi thi thì bỏ trống. */
  room?: string | null;
  seat?: string | null;
  versionCode?: string | null;
}

/** Chỗ của một sinh viên trong buổi thi gắn bài giấy (exam_participants, RB-89, RB-90). */
export interface SeatAssignment {
  accountId: string;
  seatingId: string;
  roomName: string;
  /** Bản sao RoomLayout của buổi thi */
  layout: Prisma.JsonValue;
  seatIndex: number | null;
  versionCode: string | null;
}

export interface PaperExamListFilter {
  ownerId: string;
  classId?: string;
  status?: PaperExamStatus;
  q?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'createdAt' | 'title', 'asc' | 'desc'>>;
}

export interface NewPaperExamVersion {
  code: string;
  questionOrder: number[];
  optionOrders: number[][];
}

export interface NewPaperExam {
  ownerId: string;
  classId: string;
  quizId: string;
  title: string;
  layout: PaperSheetLayout;
  versionCount: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  /** AnyQuestionSnapshot[] */
  questions: Prisma.InputJsonValue;
  /** { quizIndex, type, text }[] */
  excluded: Prisma.InputJsonValue;
  versions: NewPaperExamVersion[];
}

export interface PaperExamPatch {
  title?: string;
  layout?: PaperSheetLayout;
  versionCount?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  status?: PaperExamStatus;
  questions?: Prisma.InputJsonValue;
  lockedAt?: Date | null;
  publishedAt?: Date | null;
  /** Có giá trị thì xoá mã đề cũ và tạo lại trong cùng giao dịch. */
  versions?: NewPaperExamVersion[];
}

export interface PaperSheetListFilter {
  examId: string;
  status?: PaperSheetStatus;
  skip: number;
  take: number;
  orderBy: Partial<Record<'scannedAt' | 'studentId', 'asc' | 'desc'>>;
}

export interface NewPaperSheet {
  examId: string;
  versionId: string | null;
  studentId: string | null;
  accountId: string | null;
  source: PaperSheetSource;
  imagePath: string;
  status: PaperSheetStatus;
  /** PaperRecognition */
  recognition: Prisma.InputJsonValue;
  /** number[][] theo vị trí in */
  marks: Prisma.InputJsonValue;
  /** PaperScore hoặc null */
  result: Prisma.InputJsonValue | null;
  issues: PaperSheetIssue[];
  scannedAt: Date;
  /** Mã app sinh lúc chụp (RB-73); null khi tải từ web. */
  clientUploadId: string | null;
}

export interface PaperSheetPatch {
  versionId?: string | null;
  studentId?: string | null;
  accountId?: string | null;
  status?: PaperSheetStatus;
  marks?: Prisma.InputJsonValue;
  result?: Prisma.InputJsonValue | null;
  issues?: PaperSheetIssue[];
  reviewedAt?: Date | null;
  reviewedBy?: string | null;
}

/**
 * Truy cập dữ liệu kiểm tra giấy. Service chỉ biết interface này (ADR-0002 mục 4).
 * Cài đặt Prisma ở paper-exams.prisma-repository.ts.
 */
export interface PaperExamsRepository {
  listExams(
    filter: PaperExamListFilter,
  ): Promise<{ items: PaperExamListItem[]; total: number }>;
  findExamById(id: string): Promise<PaperExamWithVersions | null>;
  findQuizForPaper(quizId: string): Promise<QuizForPaper | null>;
  findClassById(classId: string): Promise<Classroom | null>;
  createExam(data: NewPaperExam): Promise<PaperExamWithVersions>;
  updateExam(id: string, patch: PaperExamPatch): Promise<PaperExamWithVersions>;
  deleteExam(id: string): Promise<void>;
  /** Sinh viên đang trong lớp (removedAt null), kèm MSSV của thành viên tổ chức (RB-49). */
  listRoster(classId: string): Promise<RosterStudent[]>;
  /** Chỗ ngồi và mã đề của sinh viên trong các buổi thi gắn bài (F46), buổi tạo trước đứng trước. */
  listSeatAssignments(examId: string): Promise<SeatAssignment[]>;

  listSheets(
    filter: PaperSheetListFilter,
  ): Promise<{ items: PaperSheetWithExam[]; total: number }>;
  /** Mọi phiếu của bài, để chấm lại (RB-52) và tổng hợp kết quả (F23). */
  listAllSheets(examId: string): Promise<PaperSheetWithExam[]>;
  findSheetById(id: string): Promise<PaperSheetWithExam | null>;
  /** Phiếu khác của cùng bài có cùng MSSV, không tính phiếu REJECTED (DUPLICATE_STUDENT). */
  findSheetsByStudentId(
    examId: string,
    studentId: string,
  ): Promise<PaperSheet[]>;
  /** Phiếu của bài có mã tải lên này (RB-73); null khi chưa có. */
  findSheetByClientUploadId(
    examId: string,
    clientUploadId: string,
  ): Promise<PaperSheetWithExam | null>;
  /** Trùng (examId, clientUploadId) thì ném lỗi Prisma P2002; service xử lý. */
  createSheet(data: NewPaperSheet): Promise<PaperSheetWithExam>;
  updateSheet(id: string, patch: PaperSheetPatch): Promise<PaperSheetWithExam>;
  /** Cập nhật kết quả nhiều phiếu trong một giao dịch (chấm lại khi sửa đáp án, RB-52). */
  updateSheetResults(
    updates: { id: string; result: Prisma.InputJsonValue | null }[],
  ): Promise<void>;
  /**
   * Sửa đáp án và chấm lại mọi phiếu trong một giao dịch (RB-52): ghi `questions` mới, đọc `marks` và mã đề của từng
   * phiếu ngay trong giao dịch (không dùng bản đọc trước đó) rồi ghi kết quả `grade` trả về (null: chưa chấm được).
   * Trả bài đã cập nhật.
   */
  regradeExam(
    examId: string,
    questions: Prisma.InputJsonValue,
    grade: (sheet: {
      marks: Prisma.JsonValue;
      version: PaperExamVersion | null;
    }) => Prisma.InputJsonValue | null,
  ): Promise<PaperExamWithVersions>;
  deleteSheet(id: string): Promise<void>;

  // ---------- Xoá ảnh 30 ngày sau khi công bố (RB-53, SCRUM-184) ----------

  /** Bài đã công bố trước `before` mà chưa xoá ảnh. */
  listExamsToPurge(before: Date): Promise<string[]>;
  /** Đường dẫn ảnh mọi phiếu của bài, kể cả phiếu đã loại. */
  listSheetImagePaths(examId: string): Promise<string[]>;
  /** Ghi mốc đã xoá ảnh của bài; điểm và phiếu giữ nguyên. */
  markImagesPurged(examId: string, at: Date): Promise<void>;
}
