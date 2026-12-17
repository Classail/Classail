// Kiểm tra giấy và chấm bằng ảnh (E12, BRD v0.7 BR-TEA-10, RB-47 đến RB-53, DR-13 đến DR-15).
// Đặc tả: docs/backend/paper-exams.md. Bố cục phiếu ở đây là hợp đồng chung giữa phần in phiếu, phần nhận dạng
// ảnh và app giảng viên: đổi toạ độ phải đổi cả ba, nên đổi ở đây và tăng PAPER_SHEET_SPEC_VERSION.
import type { ErrorCode } from './errors';
import type { Id, IsoDate, PageQuery } from './http';
import {
  gradeAnswer,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionSnapshot,
} from './question-types';
import { POINTS_PER_CORRECT } from './statuses';

export const PAPER_EXAM_STATUSES = ['DRAFT', 'SCANNING', 'PUBLISHED'] as const;
/** DRAFT: còn đổi bố cục, mã đề. SCANNING: đã chốt đề, nhận phiếu. PUBLISHED: đã công bố điểm vào bảng điểm lớp. */
export type PaperExamStatus = (typeof PAPER_EXAM_STATUSES)[number];

export const PAPER_SHEET_STATUSES = [
  'NEEDS_REVIEW',
  'CONFIRMED',
  'REJECTED',
] as const;
export type PaperSheetStatus = (typeof PAPER_SHEET_STATUSES)[number];

export const PAPER_SHEET_LAYOUTS = ['Q20', 'Q40', 'Q60'] as const;
export type PaperSheetLayout = (typeof PAPER_SHEET_LAYOUTS)[number];

export const PAPER_SHEET_SOURCES = ['CAMERA', 'UPLOAD'] as const;
export type PaperSheetSource = (typeof PAPER_SHEET_SOURCES)[number];

/** Lý do một phiếu phải chờ giảng viên xem lại (RB-50). Phiếu có ít nhất một lý do thì ở NEEDS_REVIEW. */
export const PAPER_SHEET_ISSUES = [
  /** Vùng MSSV thiếu chữ số hoặc một cột tô nhiều ô. */
  'STUDENT_ID_UNREADABLE',
  /** Vùng mã đề không đọc được hoặc mã không thuộc bài. */
  'VERSION_UNREADABLE',
  /** MSSV đọc được nhưng không có trong danh sách lớp. */
  'NOT_IN_ROSTER',
  /** Đã có phiếu khác cùng MSSV trong bài. */
  'DUPLICATE_STUDENT',
  /** Có ô tô mờ, không chắc đã tô hay chưa. */
  'LOW_CONFIDENCE',
  /** Câu một đáp án hoặc Đúng/Sai tô từ hai ô trở lên. */
  'MULTIPLE_MARKS',
  /** Mã QR thuộc bài kiểm tra khác. */
  'WRONG_EXAM',
] as const;
export type PaperSheetIssue = (typeof PAPER_SHEET_ISSUES)[number];

/** Xoá ảnh phiếu sau ngần này ngày kể từ khi bài công bố, giữ kết quả chấm (RB-53, đã chốt ở v0.9). */
export const PAPER_SHEET_IMAGE_RETENTION_DAYS = 30;

export const PAPER_LIMITS = {
  versions: { min: 1, max: 4 },
  studentIdDigits: 8,
  versionCodeDigits: 3,
  /** Số ô tô mỗi câu in trên phiếu (A đến E). Câu có ít lựa chọn hơn thì chỉ tính các ô đầu. */
  bubblesPerQuestion: 5,
  capacity: { Q20: 20, Q40: 40, Q60: 60 } as Record<PaperSheetLayout, number>,
  /** Một ảnh tối đa 10 MB, JPEG hoặc PNG. PDF quét tối đa 100 trang, mỗi trang một phiếu. */
  maxImageBytes: 10 * 1024 * 1024,
  imageTypes: ['image/jpeg', 'image/png'] as readonly string[],
  maxPdfPages: 100,
} as const;

/** Ngưỡng nhận dạng mặc định (F22 chỉnh theo bộ ảnh thử, ghi số mới ở docs/backend/paper-exams.md). */
export const PAPER_RECOGNITION = {
  /** Tỷ lệ điểm tối trong ô từ mức này trở lên là đã tô. */
  markedFill: 0.45,
  /** Từ mức này đến markedFill là ô mờ: đánh dấu LOW_CONFIDENCE. */
  ambiguousFill: 0.25,
} as const;

/** Phiên bản bố cục phiếu; in trong mã QR để phần nhận dạng biết đọc theo bố cục nào. */
export const PAPER_SHEET_SPEC_VERSION = 1;

/**
 * Nội dung mã QR in trên phiếu: `classail:paper:<spec>:<examId>` hoặc thêm `:<studentId>` khi in sẵn tên. Phiếu in trước
 * 17/12/2026 có tiền tố `aquora:`; hàm đọc nhận cả hai.
 */
export function paperSheetQrPayload(examId: Id, studentId?: string): string {
  return `classail:paper:${PAPER_SHEET_SPEC_VERSION}:${examId}${studentId ? `:${studentId}` : ''}`;
}

export function parsePaperSheetQr(
  payload: string,
): { spec: number; examId: Id; studentId: string | null } | null {
  const m =
    /^(?:classail|aquora):paper:(\d+):([0-9a-f-]{36})(?::(\d{8}))?$/i.exec(
      payload,
    );
  if (!m) return null;
  return { spec: Number(m[1]), examId: m[2], studentId: m[3] ?? null };
}

// ---------- Bố cục phiếu (milimét, gốc ở góc trên bên trái tờ A4 dọc) ----------

export interface SheetPoint {
  x: number;
  y: number;
}

export interface SheetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PaperSheetGeometry {
  spec: number;
  layout: PaperSheetLayout;
  page: { width: 210; height: 297 };
  /** Bốn ô vuông đen đặc ở bốn góc: trên trái, trên phải, dưới phải, dưới trái. Tâm và cạnh. */
  fiducials: SheetPoint[];
  fiducialSize: number;
  bubbleDiameter: number;
  qr: SheetRect;
  /** Vùng in tên bài, họ tên, lớp (chỉ để người đọc, không nhận dạng). */
  header: SheetRect;
  /** studentId[c][d]: tâm ô chữ số d (0 đến 9) ở cột c (0 đến 7, trái sang phải). */
  studentId: SheetPoint[][];
  /** versionCode[c][d]: tâm ô chữ số d ở cột c (0 đến 2). */
  versionCode: SheetPoint[][];
  /** answers[p][j]: tâm ô lựa chọn j (A = 0) của câu thứ p trên phiếu (p từ 0). */
  answers: SheetPoint[][];
}

const FIDUCIAL = { size: 8, inset: 14 };
const BUBBLE = 5;
const DIGIT = { pitchX: 7, pitchY: 6, top: 62 };
const ANSWER = {
  top: 135,
  rowPitch: 7,
  colPitch: 60,
  left: 20,
  label: 8,
  optionPitch: 7,
  rows: 20,
};

/** Toạ độ mọi phần tử của phiếu. Phần in PDF vẽ đúng các toạ độ này; phần nhận dạng đọc đúng các toạ độ này. */
export function paperSheetGeometry(
  layout: PaperSheetLayout,
): PaperSheetGeometry {
  const { inset, size } = FIDUCIAL;
  const digitGrid = (left: number, columns: number) =>
    Array.from({ length: columns }, (_, c) =>
      Array.from({ length: 10 }, (_, d) => ({
        x: left + DIGIT.pitchX / 2 + c * DIGIT.pitchX,
        y: DIGIT.top + DIGIT.pitchY / 2 + d * DIGIT.pitchY,
      })),
    );
  const count = PAPER_LIMITS.capacity[layout];
  const answers = Array.from({ length: count }, (_, p) => {
    const column = Math.floor(p / ANSWER.rows);
    const row = p % ANSWER.rows;
    const left = ANSWER.left + column * ANSWER.colPitch + ANSWER.label;
    return Array.from({ length: PAPER_LIMITS.bubblesPerQuestion }, (_, j) => ({
      x: left + ANSWER.optionPitch / 2 + j * ANSWER.optionPitch,
      y: ANSWER.top + ANSWER.rowPitch / 2 + row * ANSWER.rowPitch,
    }));
  });
  return {
    spec: PAPER_SHEET_SPEC_VERSION,
    layout,
    page: { width: 210, height: 297 },
    fiducials: [
      { x: inset, y: inset },
      { x: 210 - inset, y: inset },
      { x: 210 - inset, y: 297 - inset },
      { x: inset, y: 297 - inset },
    ],
    fiducialSize: size,
    bubbleDiameter: BUBBLE,
    qr: { x: 160, y: 24, width: 30, height: 30 },
    header: { x: 20, y: 24, width: 132, height: 30 },
    studentId: digitGrid(20, PAPER_LIMITS.studentIdDigits),
    versionCode: digitGrid(90, PAPER_LIMITS.versionCodeDigits),
    answers,
  };
}

// ---------- Mã đề và chấm phiếu ----------

export interface PaperExamVersionView {
  /** 3 chữ số, ví dụ "101". */
  code: string;
  /** questionOrder[p]: vị trí trong PaperExamDetail.questions của câu in ở vị trí p. */
  questionOrder: number[];
  /** optionOrders[p][j]: lựa chọn gốc của ô j ở câu in vị trí p. */
  optionOrders: number[][];
}

/**
 * Ô đã tô theo vị trí in (marks[p] là các ô j đã tô ở câu p) đổi về thứ tự câu và lựa chọn gốc.
 * Kết quả answers[i] là các lựa chọn gốc đã tô ở câu i, tăng dần; [] là bỏ trống.
 */
export function toOriginalAnswers(
  version: Pick<PaperExamVersionView, 'questionOrder' | 'optionOrders'>,
  marks: readonly (readonly number[])[],
): number[][] {
  const answers: number[][] = version.questionOrder.map(() => []);
  version.questionOrder.forEach((original, p) => {
    const order = version.optionOrders[p] ?? [];
    answers[original] = (marks[p] ?? [])
      .map((j) => order[j])
      .filter((x): x is number => x !== undefined)
      .sort((a, b) => a - b);
  });
  return answers;
}

/** Ô đã tô của một câu đổi thành câu trả lời để chấm bằng gradeAnswer. [] là bỏ trống. */
export function paperAnswerValue(
  question: AnyQuestionSnapshot,
  marked: readonly number[],
): AnswerValue | null {
  if (marked.length === 0) return null;
  const type = questionTypeOf(question);
  if (type === 'MULTIPLE_CHOICE') return { choices: [...marked] };
  // Một đáp án và Đúng/Sai tô nhiều ô: gửi dạng choices để gradeAnswer chấm sai (RB-50).
  return marked.length === 1 ? { choice: marked[0] } : { choices: [...marked] };
}

export interface PaperScore {
  questionCount: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  /** correctCount × POINTS_PER_CORRECT, cùng cách tính với live và bài tự làm (RB-17). */
  score: number;
  /** Tỷ lệ đúng, làm tròn 2 chữ số (RB-17). */
  accuracy: number;
  /** Điểm thang 10, làm tròn 2 chữ số (RB-51). */
  grade10: number;
}

/** Chấm một phiếu theo câu và lựa chọn gốc (RB-51). */
export function gradePaperSheet(
  questions: readonly AnyQuestionSnapshot[],
  answers: readonly (readonly number[])[],
): PaperScore {
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  questions.forEach((question, i) => {
    const grade = gradeAnswer(
      question,
      paperAnswerValue(question, answers[i] ?? []),
    );
    if (grade === 'CORRECT') correct++;
    else if (grade === 'WRONG') wrong++;
    else if (grade === 'BLANK') blank++;
  });
  const total = questions.length;
  const ratio = total > 0 ? correct / total : 0;
  return {
    questionCount: total,
    correctCount: correct,
    wrongCount: wrong,
    blankCount: blank,
    score: correct * POINTS_PER_CORRECT,
    accuracy: Math.round(ratio * 10000) / 100,
    grade10: Math.round(ratio * 1000) / 100,
  };
}

// ---------- Request và response ----------

/** POST /paper-exams (F21) */
export interface CreatePaperExamRequest {
  classId: Id;
  quizId: Id;
  /** Bỏ trống thì lấy tên quiz. */
  title?: string;
  layout: PaperSheetLayout;
  versionCount: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

/** PATCH /paper-exams/{id}: chỉ khi DRAFT. Đổi bố cục, số mã đề hay cách trộn thì sinh lại mã đề. */
export interface UpdatePaperExamRequest {
  title?: string;
  layout?: PaperSheetLayout;
  versionCount?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
}

export interface PaperExamQuery extends PageQuery {
  classId?: Id;
  status?: PaperExamStatus;
}

export interface PaperExamSummary {
  id: Id;
  title: string;
  classId: Id;
  className: string;
  quizId: Id;
  status: PaperExamStatus;
  layout: PaperSheetLayout;
  versionCount: number;
  questionCount: number;
  sheetCount: number;
  needsReviewCount: number;
  createdAt: IsoDate;
  lockedAt: IsoDate | null;
  publishedAt: IsoDate | null;
}

/** GET /paper-exams/{id}: chủ bài thấy đáp án. */
export interface PaperExamDetail extends PaperExamSummary {
  /** Bản chụp các câu in được, theo thứ tự quiz (RB-04, RB-47). */
  questions: AnyQuestionSnapshot[];
  /** Câu của quiz bị loại vì không in được lên phiếu (RB-47). */
  excludedQuestions: { quizIndex: number; type: string; text: string }[];
  versions: PaperExamVersionView[];
}

/** PATCH /paper-exams/{id}/questions/{index}: sửa đáp án đúng rồi chấm lại mọi phiếu (F23, RB-52). */
export interface UpdatePaperAnswerKeyRequest {
  /** SINGLE_CHOICE */
  correctIndex?: number;
  /** MULTIPLE_CHOICE */
  correctIndexes?: number[];
  /** TRUE_FALSE */
  correct?: boolean;
}

/** Kết quả thô của phần nhận dạng một ảnh phiếu (F22). Lưu cùng phiếu để giảng viên xem lại. */
export interface PaperRecognition {
  spec: number;
  /** 8 chữ số; null khi không đọc được. */
  studentId: string | null;
  versionCode: string | null;
  qrPayload: string | null;
  /** marks[p]: các ô j đã tô ở câu in vị trí p. */
  marks: number[][];
  /** fill[p][j]: tỷ lệ điểm tối 0 đến 1 trong ô, để giao diện xem lại tô màu theo độ đậm. */
  fill: number[][];
  /** 0 đến 1: mức chắc chắn thấp nhất trên phiếu. */
  confidence: number;
  issues: PaperSheetIssue[];
}

/**
 * Trường chữ của POST /paper-exams/{id}/sheets (multipart/form-data, kèm tệp `image`).
 * clientUploadId: UUID app sinh lúc chụp; gửi lại cùng mã (hàng đợi khi mất mạng, RB-73) thì máy chủ trả phiếu đã
 * có thay vì tạo phiếu mới.
 */
export interface UploadPaperSheetFields {
  source: PaperSheetSource;
  clientUploadId?: Id;
}

export interface PaperSheetQuery extends PageQuery {
  status?: PaperSheetStatus;
}

export interface PaperSheetView {
  id: Id;
  examId: Id;
  status: PaperSheetStatus;
  source: PaperSheetSource;
  studentId: string | null;
  /** Sinh viên khớp MSSV trong danh sách lớp; null khi chưa khớp. */
  accountId: Id | null;
  studentName: string | null;
  versionCode: string | null;
  /** null khi chưa chấm được (thiếu mã đề). */
  result: PaperScore | null;
  issues: PaperSheetIssue[];
  scannedAt: IsoDate;
  reviewedAt: IsoDate | null;
}

/** GET /paper-sheets/{id} */
export interface PaperSheetDetail extends PaperSheetView {
  /** URL ký có hạn tới ảnh phiếu (RB-53); không lưu URL này. null khi ảnh đã xoá theo hạn giữ ảnh. */
  imageUrl: string | null;
  imageUrlExpiresAt: IsoDate | null;
  recognition: PaperRecognition;
  /** Ô đã chốt theo vị trí in (giống recognition.marks nếu chưa sửa tay). */
  marks: number[][];
}

/**
 * POST /paper-exams/{id}/sheet-files: một phần tử mỗi trang PDF, theo thứ tự trang. Trang lỗi (kho ảnh, đọc ảnh) không
 * chặn các trang khác; gửi lại cùng tệp thì trang đã lưu được trả lại, chỉ trang lỗi xử lý lại (mã tải lên suy từ nội
 * dung tệp và số trang).
 */
export interface PaperPdfPageResult {
  /** Số trang trong PDF, từ 1. */
  page: number;
  /** Phiếu đã lưu từ trang này; null khi trang lỗi. */
  sheet: PaperSheetView | null;
  /** Lỗi riêng của trang; null khi đã lưu. */
  error: { code: ErrorCode; message: string } | null;
}

/** PATCH /paper-sheets/{id}: giảng viên sửa và xác nhận (F22 hàng chờ, RB-50). */
export interface UpdatePaperSheetRequest {
  studentId?: string;
  versionCode?: string;
  /** Ô đã tô theo vị trí in. */
  marks?: number[][];
  status?: Exclude<PaperSheetStatus, 'NEEDS_REVIEW'>;
}

export interface PaperResultRow {
  sheetId: Id;
  studentId: string | null;
  accountId: Id | null;
  name: string | null;
  versionCode: string | null;
  status: PaperSheetStatus;
  result: PaperScore | null;
  /** Có phiếu khác cùng MSSV/tài khoản (G6). */
  duplicate?: boolean;
}

export interface PaperQuestionStat {
  index: number;
  text: string;
  type: string;
  answeredCount: number;
  correctCount: number;
  accuracy: number;
  /** optionCounts[k]: số phiếu tô lựa chọn gốc k. */
  optionCounts: number[];
  /** Lựa chọn sai bị tô nhiều nhất; null khi không ai chọn sai. */
  mostChosenWrong: number | null;
}

/** GET /paper-exams/{id}/results (F23): chỉ tính phiếu CONFIRMED. */
export interface PaperExamResults {
  examId: Id;
  title: string;
  questionCount: number;
  sheetCount: number;
  confirmedCount: number;
  averageGrade10: number;
  averageAccuracy: number;
  rows: PaperResultRow[];
  questions: PaperQuestionStat[];
  /** Sinh viên trong lớp chưa có phiếu được xác nhận. */
  missingStudents: { accountId: Id; name: string; studentId: string | null }[];
}

/** POST /paper-exams/{id}/publish (F23) */
export interface PublishPaperExamResponse {
  publishedAt: IsoDate;
  /** Số sinh viên có điểm được đưa vào bảng điểm lớp. */
  gradedCount: number;
}
