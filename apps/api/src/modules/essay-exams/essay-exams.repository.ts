import type { EssayCriterion, EssayExamStatus } from '@classail/contracts';
import type {
  EssayCriterionScore,
  EssayManualReason,
  EssayPageStatus,
  EssayScriptStatus,
} from '@classail/contracts';
import type {
  Account,
  Classroom,
  EssayAnswer,
  EssayExam,
  EssayPage,
  EssayQuestion,
  EssayScoreEvent,
  EssayScript,
  Prisma,
} from '../../generated/prisma/client';

/** Bài kèm tên lớp, câu theo thứ tự và số bài làm. */
export type EssayExamWithQuestions = EssayExam & {
  classroom: Pick<Classroom, 'name' | 'orgId'>;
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
  publishedAt?: Date;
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
  exam: EssayExam & {
    questions: EssayQuestion[];
    classroom: { orgId: string };
  };
  answers: EssayAnswer[];
};

export interface EssaySuggestionData {
  transcript: string;
  aiScores: EssayCriterionScore[];
  aiComment: string;
  aiConfidence: number;
  needsManual: boolean;
  /** Có khi needsManual: LOW_CONFIDENCE hoặc ILLEGIBLE. */
  manualReason: EssayManualReason | null;
}

export interface NewAiCall {
  examId: string;
  questionIndex: number;
  model: string;
  units: number;
  costUsd: number;
  ok: boolean;
  errorCode: string | null;
  /** Số lần gửi yêu cầu, kể cả thử lại (RB-81). */
  attempts: number;
  /** Chủ bài thi: tài khoản phát sinh lượt gọi (RB-119). Tổ chức lấy theo lớp của bài thi khi ghi. */
  accountId: string;
  /** Token vào, token ra, thời gian phản hồi (RB-119); null khi lỗi trước khi biết. */
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number | null;
  at: Date;
}

/** Bài làm kèm số trang đã khớp và tên tài khoản sinh viên (danh sách bài làm, F30). */
export type EssayScriptRow = EssayScript & {
  account: Pick<Account, 'name'> | null;
  pages: Pick<EssayPage, 'pageNumber'>[];
};

/** Một dòng lịch sử điểm kèm tên giảng viên (RB-82). */
export type EssayScoreEventRow = EssayScoreEvent & {
  actor: Pick<Account, 'name'> | null;
};

/** Bài làm đầy đủ để duyệt: bài thi (câu, rubric), câu trả lời, trang đã khớp, lịch sử điểm (cũ trước). */
export type EssayScriptFull = EssayScriptRow & {
  exam: EssayExamWithQuestions;
  answers: EssayAnswer[];
  scoreEvents: EssayScoreEventRow[];
};

/** Điểm chốt của một câu do giảng viên sửa hoặc nhận từ gợi ý AI (RB-78, RB-82). */
export interface EssayFinalAnswer {
  questionIndex: number;
  finalScores: EssayCriterionScore[];
  finalComment: string | null;
}

export interface EssayReviewData {
  answers: EssayFinalAnswer[];
  reviewerId: string;
  at: Date;
  status: EssayScriptStatus;
  /** Có khi duyệt: điểm thang 10 và người duyệt; null thì xoá thông tin duyệt cũ (bài quay lại chờ duyệt). */
  approval: { grade10: number } | null;
}

export type EssayPageWithExam = EssayPage & { exam: EssayExamWithQuestions };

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
   * Ghi ảnh vùng trả lời của một câu; chụp lại trang thì thay ảnh cũ và xoá gợi ý cũ (ghi SUGGESTION_CLEARED vào lịch
   * sử nếu đã có gợi ý hay cờ chấm tay). Trả đường dẫn ảnh cũ để xoá.
   */
  upsertAnswerRegion(
    scriptId: string,
    questionIndex: number,
    regionPath: string,
  ): Promise<string | null>;
  /** Số trang khác nhau đã khớp (MATCHED) của bài làm. */
  countMatchedPages(scriptId: string): Promise<number>;
  /** Ảnh mới nhất đã khớp (MATCHED) của bài làm ở số trang này (trang chụp lại nhiều lần); null khi không có. */
  findMatchedPage(
    scriptId: string,
    pageNumber: number,
  ): Promise<EssayPage | null>;
  /**
   * Đổi trạng thái; trạng thái khác APPROVED thì xoá grade10, người và lúc duyệt cùng lệnh (RB-82). Thu hồi lượt chấm
   * AI đang giữ bài: lượt cũ dừng ở lần gia hạn kế tiếp.
   */
  setScriptStatus(scriptId: string, status: EssayScriptStatus): Promise<void>;
  findScriptForGrading(scriptId: string): Promise<ScriptForGrading | null>;
  /** Lưu gợi ý AI và ghi AI_SUGGESTED vào lịch sử điểm cùng giao dịch (RB-82). */
  saveSuggestion(answerId: string, data: EssaySuggestionData): Promise<void>;
  /** Đánh dấu chấm tay kèm lý do; ghi MANUAL_REQUIRED vào lịch sử từng câu (RB-79, RB-82). */
  markManual(answerIds: string[], reason: EssayManualReason): Promise<void>;
  recordAiCall(data: NewAiCall): Promise<void>;
  /** Ghi mốc đã báo chủ bài chạm hạn mức chi phí AI (RB-81). */
  markBudgetNotified(examId: string, at: Date): Promise<void>;
  /** Tổng chi phí ước tính đã gọi AI của một bài, và của mọi bài từ một thời điểm (RB-81). */
  sumAiCost(examId: string): Promise<number>;
  sumAiCostSince(since: Date): Promise<number>;
  /** Id bài làm AI_PENDING chưa có lượt chấm nào giữ, hoặc lượt giữ đã hết hạn trước `now`. */
  listScriptsToGrade(now: Date): Promise<string[]>;
  /**
   * Nhận lượt chấm AI của một bài bằng một câu lệnh: chỉ khi bài còn AI_PENDING và không lượt nào khác còn hạn. Trả
   * false khi không nhận được (bản API khác đang chấm, bài đã đổi trạng thái).
   */
  claimScript(
    scriptId: string,
    lease: string,
    now: Date,
    until: Date,
  ): Promise<boolean>;
  /** Gia hạn lượt chấm; false khi lượt đã bị thu hồi, bị bản khác nhận hoặc bài không còn AI_PENDING. */
  renewScript(scriptId: string, lease: string, until: Date): Promise<boolean>;
  /**
   * Xong một lượt chấm: mọi câu có ảnh đã có gợi ý hoặc cờ chấm tay thì chuyển NEEDS_REVIEW, không thì giữ AI_PENDING;
   * cả hai đều trả lượt. Lượt không còn hiệu lực thì không đổi gì.
   */
  finishGrading(scriptId: string, lease: string): Promise<void>;
  /**
   * Xoá gợi ý AI chưa duyệt của mọi bài làm trong bài (rubric đổi, RB-75) và chuyển các bài đó về AI_PENDING, thu hồi
   * lượt chấm đang giữ; câu có gợi ý hay cờ chấm tay thì ghi SUGGESTION_CLEARED vào lịch sử. Trả id các bài làm đã
   * đặt lại.
   */
  resetSuggestions(examId: string): Promise<string[]>;

  // ---------- Duyệt và công bố (F30) ----------

  /** Bài làm của bài, theo MSSV. */
  listScripts(examId: string): Promise<EssayScriptRow[]>;
  findScriptById(scriptId: string): Promise<EssayScriptFull | null>;
  /** Bài làm của tài khoản trong bài (trang kết quả của sinh viên). */
  findScriptByAccount(
    examId: string,
    accountId: string,
  ): Promise<EssayScriptFull | null>;
  /** Bài làm chờ duyệt kèm câu trả lời (duyệt hàng loạt, RB-79). */
  listScriptsForApproval(examId: string): Promise<EssayScriptFull[]>;
  /**
   * Ghi điểm chốt các câu (tạo câu trả lời nếu chưa có) và trạng thái bài làm trong một giao dịch. Câu có điểm hoặc
   * nhận xét khác bản đang lưu thì ghi LECTURER_SCORED (người, thời điểm) vào lịch sử (RB-82).
   */
  saveReview(scriptId: string, data: EssayReviewData): Promise<void>;
  /** Số bài làm chưa APPROVED và số trang NEEDS_REVIEW của bài (chặn công bố). */
  countPending(examId: string): Promise<{ scripts: number; pages: number }>;

  listPages(examId: string, status?: EssayPageStatus): Promise<EssayPage[]>;
  findPageById(pageId: string): Promise<EssayPageWithExam | null>;
  updatePage(
    pageId: string,
    data: {
      scriptId: string | null;
      pageNumber: number | null;
      studentIdRead: string | null;
      status: EssayPageStatus;
    },
  ): Promise<EssayPage>;

  /** Bài đã công bố trước `before` mà chưa xoá ảnh (RB-53). */
  listExamsToPurge(before: Date): Promise<string[]>;
  /** Đường dẫn mọi ảnh trang và ảnh vùng trả lời của bài. */
  listImagePaths(examId: string): Promise<string[]>;
  /** Bỏ đường dẫn ảnh vùng trả lời và ghi mốc đã xoá ảnh. */
  markImagesPurged(examId: string, at: Date): Promise<void>;

  // ---------- Sửa lỗi gom trang, rubric (SCRUM-181) ----------

  /**
   * Gỡ ảnh vùng trả lời và gợi ý AI của các câu khỏi một bài làm (trang bị chuyển hay bỏ); giữ điểm chốt nếu có; câu
   * có gợi ý hay cờ chấm tay thì ghi SUGGESTION_CLEARED vào lịch sử. Trả đường dẫn ảnh đã gỡ để xoá.
   */
  clearAnswerRegions(
    scriptId: string,
    questionIndexes: number[],
  ): Promise<string[]>;
  /** Xoá bài làm không còn trang nào gắn và không có điểm chốt nào. Trả true khi đã xoá. */
  deleteScriptIfEmpty(scriptId: string): Promise<boolean>;
  /**
   * Rubric của các câu đổi số hay điểm tiêu chí (RB-75): xoá điểm chốt, nhận xét chốt, người và lúc chấm của các câu
   * đó ở mọi bài làm của bài, ghi FINAL_CLEARED vào lịch sử (điểm cũ còn ở dòng LECTURER_SCORED trước đó); bài làm
   * đã duyệt có câu bị xoá thì về NEEDS_REVIEW và bỏ thông tin duyệt. Trả id bài làm bị ảnh hưởng.
   */
  resetFinalScores(
    examId: string,
    questionIndexes: number[],
  ): Promise<string[]>;
}
