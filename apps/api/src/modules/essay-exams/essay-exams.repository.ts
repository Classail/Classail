import type { EssayCriterion, EssayExamStatus } from '@aquora/contracts';
import type { EssayCriterionScore, EssayScriptStatus } from '@aquora/contracts';
import type {
  Classroom,
  EssayAnswer,
  EssayExam,
  EssayPage,
  EssayQuestion,
  EssayScript,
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

export interface NewEssayPage {
  examId: string;
  scriptId: string | null;
  pageNumber: number | null;
  imagePath: string;
  qrPayload: string | null;
  studentIdRead: string | null;
  status: 'MATCHED' | 'NEEDS_REVIEW';
  issues: string[];
  clientUploadId: string | null;
  scannedAt: Date;
}

/** Bài làm cần gợi ý điểm: bài thi (câu, rubric, bật AI) và các câu trả lời. */
export type ScriptForGrading = EssayScript & {
  exam: EssayExam & { questions: EssayQuestion[] };
  answers: EssayAnswer[];
};

export interface EssaySuggestionData {
  transcript: string;
  aiScores: EssayCriterionScore[];
  aiComment: string;
  aiConfidence: number;
  needsManual: boolean;
}

export interface NewAiCall {
  examId: string;
  questionIndex: number;
  model: string;
  units: number;
  costUsd: number;
  ok: boolean;
  errorCode: string | null;
  at: Date;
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

  // ---------- Nhận trang và gợi ý điểm (F29) ----------

  findPageByClientUploadId(
    examId: string,
    clientUploadId: string,
  ): Promise<EssayPage | null>;
  /** Bài làm của sinh viên trong bài (unique examId + studentId); tạo nếu chưa có. */
  findOrCreateScript(
    examId: string,
    studentId: string,
    accountId: string | null,
  ): Promise<EssayScript>;
  /** Trùng (examId, clientUploadId) thì ném lỗi Prisma P2002. */
  createPage(data: NewEssayPage): Promise<EssayPage>;
  /**
   * Ghi ảnh vùng trả lời của một câu; chụp lại trang thì thay ảnh cũ và xoá gợi ý cũ. Trả đường dẫn ảnh cũ để xoá.
   */
  upsertAnswerRegion(
    scriptId: string,
    questionIndex: number,
    regionPath: string,
  ): Promise<string | null>;
  /** Số trang khác nhau đã khớp (MATCHED) của bài làm. */
  countMatchedPages(scriptId: string): Promise<number>;
  setScriptStatus(scriptId: string, status: EssayScriptStatus): Promise<void>;
  findScriptForGrading(scriptId: string): Promise<ScriptForGrading | null>;
  saveSuggestion(answerId: string, data: EssaySuggestionData): Promise<void>;
  markManual(answerIds: string[]): Promise<void>;
  recordAiCall(data: NewAiCall): Promise<void>;
  /** Tổng chi phí ước tính đã gọi AI của một bài, và của mọi bài từ một thời điểm (RB-81). */
  sumAiCost(examId: string): Promise<number>;
  sumAiCostSince(since: Date): Promise<number>;
  listScriptIdsByStatus(status: EssayScriptStatus): Promise<string[]>;
  /**
   * Xoá gợi ý AI chưa duyệt của mọi bài làm trong bài (rubric đổi, RB-75) và chuyển các bài đó về AI_PENDING. Trả id
   * các bài làm đã đặt lại.
   */
  resetSuggestions(examId: string): Promise<string[]>;
}
