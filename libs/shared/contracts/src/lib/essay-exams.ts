// Bài kiểm tra tự luận trên giấy và rubric (E13, BRD v0.9 BR-17, BR-TEA-15, RB-75 đến RB-82, DR-20 đến DR-22).
// Đặc tả: docs/backend/essay-exams.md. F28 dựng bài, rubric, phiếu in và tách vùng câu; F29 chép chữ và gợi ý điểm
// bằng AI; F30 duyệt, công bố.
import type { Id, IsoDate, PageQuery } from './http';
import {
  paperSheetGeometry,
  type PaperSheetGeometry,
  type SheetRect,
} from './paper-exams';

export const ESSAY_EXAM_STATUSES = [
  'DRAFT',
  'COLLECTING',
  'PUBLISHED',
] as const;
/** NHÁP → ĐANG NHẬN BÀI → ĐÃ CÔNG BỐ (RB-75). */
export type EssayExamStatus = (typeof ESSAY_EXAM_STATUSES)[number];

export const ESSAY_SCRIPT_STATUSES = [
  'INCOMPLETE',
  'AI_PENDING',
  'NEEDS_REVIEW',
  'APPROVED',
] as const;
/**
 * Trạng thái bài làm của một sinh viên: INCOMPLETE (thiếu trang), AI_PENDING (đang chờ gợi ý), NEEDS_REVIEW (chờ
 * giảng viên duyệt), APPROVED (đã duyệt, RB-78).
 */
export type EssayScriptStatus = (typeof ESSAY_SCRIPT_STATUSES)[number];

export const ESSAY_PAGE_STATUSES = [
  'MATCHED',
  'NEEDS_REVIEW',
  'REJECTED',
] as const;
/** Trang ảnh: đã gom vào bài làm, chờ giảng viên xử lý (RB-77), hoặc giảng viên bỏ. */
export type EssayPageStatus = (typeof ESSAY_PAGE_STATUSES)[number];

/**
 * Lý do một trang chờ giảng viên xử lý (RB-77). Bốn lý do đầu do bộ đọc trang đặt; `NOT_IN_ROSTER` (MSSV đọc được
 * không có trong danh sách lớp) và `SCRIPT_APPROVED` (bài làm của MSSV đã duyệt) do máy chủ đặt khi gom trang.
 */
export const ESSAY_PAGE_ISSUES = [
  'QR_UNREADABLE',
  'WRONG_EXAM',
  'STUDENT_ID_UNREADABLE',
  'LOW_CONFIDENCE',
  'NOT_IN_ROSTER',
  'SCRIPT_APPROVED',
] as const;
export type EssayPageIssue = (typeof ESSAY_PAGE_ISSUES)[number];

/** Giới hạn của bài tự luận (RB-75). [Cần chốt] cùng BRD; đổi ở đây là đổi cho web, app và API. */
export const ESSAY_LIMITS = {
  titleMaxLength: 120,
  questions: { min: 1, max: 10 },
  questionTextMaxLength: 2000,
  sampleAnswerMaxLength: 4000,
  criteria: { min: 1, max: 6 },
  criterionMaxLength: 300,
  /** Điểm theo bước 0,25. */
  pointsStep: 0.25,
  questionPoints: { min: 0.25, max: 10 },
  /** Số dòng kẻ của khung trả lời một câu; một khung nằm trọn trong một trang. */
  answerLines: { min: 3, max: 16, default: 8 },
  /** Độ tin cậy dưới ngưỡng thì "Cần chấm tay" (RB-79, [Cần chốt]). */
  confidenceThreshold: 0.7,
  commentMaxLength: 2000,
  /** Xoá ảnh trang và ảnh vùng trả lời sau ngần này ngày kể từ khi công bố, giữ điểm (RB-53, đã chốt ở v0.9). */
  imageRetentionDays: 30,
} as const;

/**
 * Hạn mức chi phí gọi AI mặc định (RB-81, [Cần chốt] khi có hợp đồng). Đơn vị USD, theo chi phí ước tính từ số token.
 * API đọc ESSAY_AI_BUDGET_EXAM_USD, ESSAY_AI_BUDGET_MONTH_USD để ghi đè.
 */
export const AI_GRADING_LIMITS = {
  perExamUsd: 5,
  perMonthUsd: 100,
} as const;

export interface EssayCriterion {
  description: string;
  points: number;
}

export interface EssayQuestionInput {
  text: string;
  /** Bằng tổng điểm các tiêu chí của rubric. */
  maxPoints: number;
  sampleAnswer: string;
  rubric: EssayCriterion[];
  answerLines: number;
}

/** POST /essay-exams */
export interface CreateEssayExamRequest {
  classId: Id;
  title: string;
  questions: EssayQuestionInput[];
}

/**
 * PATCH /essay-exams/{id}. Khi NHÁP sửa được mọi thứ; sau khi chốt chỉ sửa tên và rubric, đáp án mẫu (không đổi
 * số câu, nội dung câu, điểm tối đa, số dòng: phiếu đã in, RB-75).
 */
export interface UpdateEssayExamRequest {
  title?: string;
  questions?: EssayQuestionInput[];
  /** Tắt AI cho bài này thì giảng viên chấm tay toàn bộ (NFR-14). */
  aiEnabled?: boolean;
}

export interface EssayExamQuery extends PageQuery {
  classId?: Id;
  status?: EssayExamStatus;
}

export interface EssayExamSummary {
  id: Id;
  title: string;
  classId: Id;
  className: string;
  status: EssayExamStatus;
  questionCount: number;
  /** Tổng điểm tối đa; điểm công bố quy về thang 10 (RB-82). */
  totalPoints: number;
  pageCount: number;
  aiEnabled: boolean;
  scriptCount: number;
  createdAt: IsoDate;
  lockedAt: IsoDate | null;
  publishedAt: IsoDate | null;
}

export interface EssayQuestionView extends EssayQuestionInput {
  index: number;
}

export interface EssayExamDetail extends EssayExamSummary {
  questions: EssayQuestionView[];
  /** Vùng trả lời của từng câu trên phiếu in (milimét). */
  regions: EssayRegion[];
}

/** GET /essay-exams/{id}/pdf */
export const ESSAY_PDF_KINDS = ['sheet', 'roster-sheets'] as const;
export type EssayPdfKind = (typeof ESSAY_PDF_KINDS)[number];

// ---------- Phiếu tự luận (RB-76) ----------

export const ESSAY_SHEET_SPEC_VERSION = 1;

/**
 * Mốc góc, vùng QR, vùng tiêu đề và lưới tô MSSV trùng phiếu trắc nghiệm (paperSheetGeometry) để dùng chung bộ đọc
 * ảnh của F22. Vùng trả lời bắt đầu dưới lưới MSSV.
 */
export const ESSAY_PAGE = {
  answerTop: 130,
  answerBottom: 272,
  left: 20,
  width: 170,
  /** Dòng tiêu đề "Câu n (x điểm)" trong khung. */
  labelHeight: 8,
  linePitch: 8,
  gap: 4,
  padding: 2,
} as const;

export interface EssayRegion {
  questionIndex: number;
  /** Trang in, từ 1. */
  page: number;
  /** Khung cả câu (kể cả dòng tiêu đề). */
  box: SheetRect;
  /** Vùng viết câu trả lời: phần cắt gửi đi chép chữ (RB-80). */
  answer: SheetRect;
}

export type EssaySheetGeometry = Pick<
  PaperSheetGeometry,
  'page' | 'fiducials' | 'fiducialSize' | 'qr' | 'header' | 'studentId'
> & { spec: number };

export function essaySheetGeometry(): EssaySheetGeometry {
  const g = paperSheetGeometry('Q20');
  return {
    spec: ESSAY_SHEET_SPEC_VERSION,
    page: g.page,
    fiducials: g.fiducials,
    fiducialSize: g.fiducialSize,
    qr: g.qr,
    header: g.header,
    studentId: g.studentId,
  };
}

/** Chiều cao khung của một câu (mm). */
export function essayBoxHeight(answerLines: number): number {
  return (
    ESSAY_PAGE.labelHeight +
    answerLines * ESSAY_PAGE.linePitch +
    ESSAY_PAGE.padding
  );
}

/**
 * Xếp khung các câu lên trang theo thứ tự: câu không đủ chỗ ở trang hiện tại thì sang trang sau; một khung không tách
 * qua hai trang. Trả số trang và vùng từng câu.
 */
export function essayLayout(answerLines: readonly number[]): {
  pageCount: number;
  regions: EssayRegion[];
} {
  const { answerTop, answerBottom, left, width, labelHeight, gap, padding } =
    ESSAY_PAGE;
  const regions: EssayRegion[] = [];
  let page = 1;
  let y = answerTop;
  answerLines.forEach((lines, questionIndex) => {
    const h = essayBoxHeight(lines);
    if (y + h > answerBottom && y > answerTop) {
      page += 1;
      y = answerTop;
    }
    regions.push({
      questionIndex,
      page,
      box: { x: left, y, width, height: h },
      answer: {
        x: left + padding,
        y: y + labelHeight,
        width: width - 2 * padding,
        height: h - labelHeight - padding,
      },
    });
    y += h + gap;
  });
  return { pageCount: answerLines.length ? page : 0, regions };
}

/** Nội dung QR mỗi trang: mã bài, số trang, MSSV in sẵn (nếu có) (RB-76). */
export function essaySheetQrPayload(
  examId: Id,
  page: number,
  studentId?: string,
): string {
  return `classail:essay:${ESSAY_SHEET_SPEC_VERSION}:${examId}:${page}${studentId ? `:${studentId}` : ''}`;
}

export function parseEssaySheetQr(
  payload: string,
): { spec: number; examId: Id; page: number; studentId: string | null } | null {
  const m =
    /^(?:classail|aquora):essay:(\d+):([0-9a-f-]{36}):(\d{1,2})(?::(\d{8}))?$/i.exec(
      payload,
    );
  if (!m) return null;
  return {
    spec: Number(m[1]),
    examId: m[2],
    page: Number(m[3]),
    studentId: m[4] ?? null,
  };
}

/** Kết quả đọc một ảnh trang phiếu tự luận (F28): chưa gắn sinh viên, chưa chấm. */
export interface EssayPageReading {
  spec: number;
  qrPayload: string | null;
  examId: Id | null;
  page: number | null;
  /** MSSV in sẵn trong QR, nếu không thì MSSV tô trên trang; null khi không đọc được. */
  studentId: string | null;
  /** Các câu nằm trên trang này, theo thứ tự in. */
  questionIndexes: number[];
}

// ---------- Duyệt điểm (F30), gợi ý AI (F29) ----------

export interface EssayCriterionScore {
  /** Vị trí tiêu chí trong rubric của câu. */
  criterion: number;
  points: number;
}

export const ESSAY_MANUAL_REASONS = [
  'LOW_CONFIDENCE',
  'ILLEGIBLE',
  'AI_ERROR',
  'AI_DISABLED',
  'BUDGET',
] as const;
/**
 * Lý do một câu cần chấm tay (RB-79, RB-81): AI không chắc (độ tin cậy dưới ngưỡng), chữ không đọc được, AI lỗi hay
 * từ chối, AI tắt cho bài hoặc chưa cấu hình, chạm hạn mức chi phí của bài hay của tháng.
 */
export type EssayManualReason = (typeof ESSAY_MANUAL_REASONS)[number];

/** Nhãn ngắn hiện cạnh cờ "Cần chấm tay" trên web và app. */
export const ESSAY_MANUAL_REASON_LABELS: Record<EssayManualReason, string> = {
  LOW_CONFIDENCE: 'AI không chắc',
  ILLEGIBLE: 'Chữ khó đọc',
  AI_ERROR: 'AI lỗi',
  AI_DISABLED: 'AI đang tắt',
  BUDGET: 'Hết hạn mức AI',
};

/** Nhãn cờ chấm tay của một câu: "Cần chấm tay" kèm lý do nếu có. */
export function manualLabel(reason: EssayManualReason | null): string {
  return reason
    ? `Cần chấm tay · ${ESSAY_MANUAL_REASON_LABELS[reason]}`
    : 'Cần chấm tay';
}

export const ESSAY_SCORE_EVENT_KINDS = [
  'AI_SUGGESTED',
  'MANUAL_REQUIRED',
  'LECTURER_SCORED',
  'SUGGESTION_CLEARED',
  'FINAL_CLEARED',
] as const;
/**
 * Sự kiện trong lịch sử điểm một câu (RB-82): AI gợi ý, câu chuyển chấm tay, giảng viên lưu điểm chốt, gợi ý bị bỏ
 * (chụp lại trang, trang chuyển bài khác, sửa rubric), điểm chốt bị bỏ vì rubric đổi.
 */
export type EssayScoreEventKind = (typeof ESSAY_SCORE_EVENT_KINDS)[number];

export const ESSAY_SCORE_EVENT_LABELS: Record<EssayScoreEventKind, string> = {
  AI_SUGGESTED: 'AI gợi ý',
  MANUAL_REQUIRED: 'Chuyển chấm tay',
  LECTURER_SCORED: 'Giảng viên chấm',
  SUGGESTION_CLEARED: 'Bỏ gợi ý AI',
  FINAL_CLEARED: 'Bỏ điểm chốt (rubric đổi)',
};

export interface EssayScoreEventView {
  kind: EssayScoreEventKind;
  /** Có ở AI_SUGGESTED và LECTURER_SCORED. */
  scores: EssayCriterionScore[] | null;
  comment: string | null;
  confidence: number | null;
  reason: EssayManualReason | null;
  /** Tên giảng viên; null khi AI hoặc hệ thống. */
  actorName: string | null;
  at: IsoDate;
}

/**
 * Một dòng lịch sử điểm để hiện trên web và app, không kèm thời điểm: loại sự kiện, người, tổng điểm, độ tin cậy, lý do.
 * Ví dụ "Giảng viên chấm · Nguyễn Thu Hà · 2,5 điểm".
 */
export function scoreEventSummary(e: EssayScoreEventView): string {
  const parts = [ESSAY_SCORE_EVENT_LABELS[e.kind]];
  if (e.actorName) parts.push(e.actorName);
  if (e.scores) {
    const total = e.scores.reduce((sum, c) => sum + c.points, 0);
    parts.push(
      `${String(Math.round(total * 100) / 100).replace('.', ',')} điểm`,
    );
  }
  if (e.kind === 'AI_SUGGESTED' && e.confidence !== null)
    parts.push(`tin cậy ${Math.round(e.confidence * 100)}%`);
  if (e.reason) parts.push(ESSAY_MANUAL_REASON_LABELS[e.reason]);
  return parts.join(' · ');
}

export interface EssayAnswerView {
  questionIndex: number;
  /** Chữ AI chép lại; null khi chưa có hoặc AI tắt. */
  transcript: string | null;
  aiScores: EssayCriterionScore[] | null;
  aiComment: string | null;
  /** 0 đến 1; chỉ giảng viên thấy (RB-78). */
  aiConfidence: number | null;
  needsManual: boolean;
  /** Lý do cần chấm tay; null khi needsManual = false hoặc câu chấm tay từ trước khi có lý do. */
  manualReason: EssayManualReason | null;
  finalScores: EssayCriterionScore[] | null;
  finalComment: string | null;
  reviewedAt: IsoDate | null;
  /** Lịch sử điểm của câu, cũ trước (RB-82); chỉ giảng viên thấy. */
  history: EssayScoreEventView[];
}

export interface EssayScriptView {
  id: Id;
  examId: Id;
  studentId: string | null;
  accountId: Id | null;
  studentName: string | null;
  status: EssayScriptStatus;
  pagesReceived: number;
  /** Tổng điểm đã duyệt, thang 10; null khi chưa duyệt. */
  grade10: number | null;
  approvedAt: IsoDate | null;
}

export interface EssayScriptDetail extends EssayScriptView {
  answers: EssayAnswerView[];
  /** URL có hạn 10 phút của ảnh vùng trả lời từng câu (RB-53). */
  answerImageUrls: (string | null)[];
}

/** PATCH /essay-scripts/{id}: sửa điểm, nhận xét; approve = true để duyệt (RB-78, RB-82). */
export interface ReviewEssayScriptRequest {
  answers?: {
    questionIndex: number;
    scores: EssayCriterionScore[];
    comment?: string;
  }[];
  approve?: boolean;
}

/** GET /essay-exams/{id}/pages?status=: trang ảnh đã nhận, để xử lý trang chờ (RB-77). */
export interface EssayPageQuery {
  status?: EssayPageStatus;
}

export interface EssayPageView {
  id: Id;
  scriptId: Id | null;
  /** MSSV đọc được trên trang (hoặc giảng viên gán). */
  studentId: string | null;
  page: number | null;
  status: EssayPageStatus;
  issues: EssayPageIssue[];
  scannedAt: IsoDate;
  /** URL có hạn 10 phút; null khi ảnh đã xoá theo RB-53. */
  imageUrl: string | null;
}

/**
 * PATCH /essay-pages/{id}: gán trang chờ cho sinh viên (MSSV trong danh sách lớp) và số trang, hoặc bỏ trang
 * (reject = true). Gán xong thì cắt vùng câu như trang đọc được, đủ trang thì xếp hàng gợi ý điểm (RB-77).
 */
export interface ResolveEssayPageRequest {
  studentId?: string;
  page?: number;
  reject?: boolean;
}

/** POST /essay-exams/{id}/approve-confident: duyệt hàng loạt bài mà mọi câu đều trên ngưỡng (RB-79). */
export interface ApproveConfidentResponse {
  approvedCount: number;
  skippedCount: number;
}

/**
 * GET /essay-exams/{id}/my-result: điểm và nhận xét đã duyệt của tôi sau khi công bố (RB-78). Không có độ tin cậy,
 * điểm AI gợi ý hay chữ AI chép.
 */
export interface MyEssayResult {
  examId: Id;
  title: string;
  classId: Id;
  className: string;
  publishedAt: IsoDate;
  totalPoints: number;
  points: number;
  grade10: number;
  questions: {
    index: number;
    text: string;
    maxPoints: number;
    points: number;
    rubric: (EssayCriterion & { awarded: number })[];
    comment: string | null;
  }[];
}

/** Trường chữ của POST /essay-exams/{id}/pages (multipart, kèm tệp `image`). */
export interface UploadEssayPageFields {
  clientUploadId?: Id;
}

/** Kết quả nhận một ảnh trang (F29, F30). */
export interface EssayPageReceipt {
  pageId: Id;
  scriptId: Id | null;
  studentId: string | null;
  page: number | null;
  status: 'MATCHED' | 'NEEDS_REVIEW';
}

/**
 * Câu đã sửa mà còn ô điểm tiêu chí để trống (web và app chặn Lưu, Duyệt và báo câu nào, thay vì bỏ câu đó âm thầm;
 * khi duyệt, máy chủ sẽ lấy điểm AI cho câu bị bỏ). Trả vị trí câu theo thứ tự trên màn.
 */
export function incompleteScoreRows(
  rows: readonly { dirty: boolean; scores: readonly string[] }[],
): number[] {
  return rows.flatMap((r, i) =>
    r.dirty && r.scores.some((v) => v.trim() === '') ? [i] : [],
  );
}
