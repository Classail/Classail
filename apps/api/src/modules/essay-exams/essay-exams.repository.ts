import type { EssayCriterion, EssayExamStatus } from '@aquora/contracts';
import type {
  Classroom,
  EssayExam,
  EssayQuestion,
  Prisma,
} from '../../generated/prisma/client';

/** Bài kèm tên lớp, câu theo thứ tự và số bài làm. */
export type EssayExamWithQuestions = EssayExam & {
  classroom: Pick<Classroom, 'name'>;
  questions: EssayQuestion[];
  _count: { scripts: number; pages: number };
};

export interface EssayExamListFilter {
  ownerId: string;
  classId?: string;
  status?: EssayExamStatus;
  q?: string;
  skip: number;
  take: number;
  orderBy: Prisma.EssayExamOrderByWithRelationInput;
}

export interface EssayQuestionData {
  text: string;
  maxPoints: number;
  sampleAnswer: string;
  rubric: EssayCriterion[];
  answerLines: number;
}

export interface NewEssayExam {
  ownerId: string;
  classId: string;
  title: string;
  pageCount: number;
  questions: EssayQuestionData[];
}

export interface EssayExamPatch {
  title?: string;
  aiEnabled?: boolean;
  pageCount?: number;
  status?: EssayExamStatus;
  lockedAt?: Date;
  /** Có thì thay toàn bộ câu (xoá câu cũ, tạo lại theo thứ tự) trong cùng giao dịch. */
  questions?: EssayQuestionData[];
}

/** Một sinh viên trong danh sách lớp để in phiếu có sẵn tên (RB-76). */
export interface EssayRosterStudent {
  accountId: string;
  name: string;
  studentId: string | null;
}

export const ESSAY_EXAMS_REPOSITORY = Symbol('ESSAY_EXAMS_REPOSITORY');

/** Truy cập dữ liệu bài tự luận. Repository không quyết định nghiệp vụ; việc đó ở service và policy. */
export interface EssayExamsRepository {
  listExams(
    filter: EssayExamListFilter,
  ): Promise<{ items: EssayExamWithQuestions[]; total: number }>;
  findExamById(id: string): Promise<EssayExamWithQuestions | null>;
  findClassById(classId: string): Promise<Classroom | null>;
  /** Sinh viên chưa bị loại khỏi lớp, theo tên; MSSV lấy từ org_members (RB-56). */
  listRoster(classId: string): Promise<EssayRosterStudent[]>;
  createExam(data: NewEssayExam): Promise<EssayExamWithQuestions>;
  updateExam(
    id: string,
    patch: EssayExamPatch,
  ): Promise<EssayExamWithQuestions>;
  deleteExam(id: string): Promise<void>;
}
