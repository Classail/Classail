// Dạng câu hỏi (E11, BRD v0.7 RB-02a đến RB-02h, RB-17a). Đặc tả: docs/backend/question-types.md.
//
// Câu trắc nghiệm một đáp án cũ giữ nguyên kiểu QuestionInput, QuestionSnapshot, QuestionForPlayer (không có `type`
// hoặc `type: 'SINGLE_CHOICE'`), nên dữ liệu và bản chụp đã có vẫn đọc được. Các dạng mới dùng kiểu Any… ở dưới;
// endpoint chuyển sang kiểu Any… theo bảng "Việc của từng feature" trong docs/backend/question-types.md.
import type { Id, IsoDate, QuestionForPlayer, QuestionSnapshot } from './http';
import type { QuestionInput } from './quizzes';

export const QUESTION_TYPES = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'FILL_IN',
  'ORDERING',
  'MATCHING',
  'POLL',
  'OPEN_ENDED',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Dạng không chấm: không tính vào tổng điểm, số câu và độ chính xác (RB-17a). */
export const UNGRADED_QUESTION_TYPES: readonly QuestionType[] = [
  'POLL',
  'OPEN_ENDED',
];

/** Dạng in được lên phiếu tô của kiểm tra giấy (RB-47). Dạng khác bị loại khi tạo bài kiểm tra giấy. */
export const PAPER_QUESTION_TYPES: readonly QuestionType[] = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
];

/** Giới hạn theo dạng (RB-02a đến RB-02h). [Cần chốt] trong BRD v0.7; đổi ở đây là đổi cho cả web và API. */
export const QUESTION_LIMITS = {
  textMaxLength: 500,
  optionMaxLength: 200,
  /** MULTIPLE_CHOICE dùng đúng 4 lựa chọn như SINGLE_CHOICE để giao diện và phiếu tô giống nhau. */
  choiceOptionCount: 4,
  pollOptions: { min: 2, max: 6 },
  orderingItems: { min: 3, max: 6 },
  matchingPairs: { min: 3, max: 6 },
  fillInAnswers: { min: 1, max: 10, maxLength: 100 },
  openEndedMaxLength: { default: 500, max: 2000 },
} as const;

/**
 * Giải thích đáp án (BRD v1.0 BR-24, RB-103): chuỗi tuỳ chọn, tối đa bấy nhiêu ký tự sau khi trim; rỗng lưu là null.
 * Nhập, xuất giải thích qua tệp chưa có (QUESTION_IMPORT_COLUMNS không có cột này): làm sau.
 */
export const QUESTION_EXPLANATION_MAX_LENGTH = 1000;

/**
 * Trường giải thích dùng chung cho mọi dạng câu khi soạn và trong bản chụp (RB-103). Chủ quiz luôn thấy; người học
 * chỉ thấy sau khi công bố (RB-16) ở kết quả bài tự làm, kết quả live đã kết thúc và lúc trang tự chơi hiện đáp án.
 * Câu gửi cho người làm (AnyQuestionForPlayer) không bao giờ có trường này. Thiếu hoặc null là không có giải thích.
 */
export interface QuestionExplanation {
  explanation?: string | null;
}

// ---------- Ảnh trong câu hỏi (BRD v1.0 RB-155 đến RB-157; khung API ở docs/backend/due-date-and-question-images.md) ----------

/**
 * Dung lượng tối đa của tệp gửi lên `POST /quizzes/{id}/images`. Người soạn chọn được ảnh tới 15 MB, cả HEIC: web đổi
 * sang JPEG và thu nhỏ trước khi gửi, như ảnh bìa (RB-101).
 */
export const QUESTION_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/** Loại tệp API nhận; máy chủ đọc lại bằng thư viện ảnh nên đổi đuôi tệp không qua được. */
export const QUESTION_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const QUESTION_IMAGE_ALT_MAX_LENGTH = 200;

/** Dạng có ảnh ở từng lựa chọn. Dạng khác chỉ có ảnh của câu. */
export const OPTION_IMAGE_QUESTION_TYPES: readonly QuestionType[] = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
];

/** Ảnh để hiện cho người làm, người xem báo cáo. URL không nói lên nội dung ảnh hay lựa chọn đúng (RB-157). */
export interface QuestionImage {
  /** URL ký có hạn; hết hạn thì gọi lại endpoint đã trả câu này. */
  url: string;
  urlExpiresAt: IsoDate;
  /** Kích thước ảnh đã lưu, để giữ chỗ trước khi ảnh tải xong. */
  width: number;
  height: number;
  /** Mô tả ảnh; chuỗi rỗng khi người soạn chưa nhập. */
  alt: string;
}

/** Ảnh gắn vào câu khi lưu quiz: id nhận từ `POST /quizzes/{id}/images`. */
export interface QuestionImageRef {
  imageId: Id;
  /** Tối đa QUESTION_IMAGE_ALT_MAX_LENGTH ký tự sau khi trim; được để rỗng. */
  alt: string;
}

/** Ảnh trong editor: đủ để hiện và để gửi lại khi lưu. */
export interface QuestionImageOwnerView extends QuestionImage {
  imageId: Id;
}

/**
 * Ảnh của câu khi soạn. `optionImages` chỉ có ở OPTION_IMAGE_QUESTION_TYPES, mỗi phần tử ứng với lựa chọn cùng vị trí,
 * null là lựa chọn không có ảnh. Lựa chọn có ảnh được để trống chữ (RB-155).
 */
export interface QuestionMediaInput {
  image?: QuestionImageRef | null;
  optionImages?: (QuestionImageRef | null)[] | null;
}

/** Ảnh đi cùng câu gửi cho người làm. Trường tuỳ chọn: thiếu hoặc null là không có ảnh. */
export interface QuestionMediaView {
  image?: QuestionImage | null;
  optionImages?: (QuestionImage | null)[] | null;
}

/** Nhãn hai lựa chọn của TRUE_FALSE; lựa chọn 0 là Đúng, 1 là Sai. */
export const TRUE_FALSE_OPTIONS = ['Đúng', 'Sai'] as const;

export function questionTypeOf(question: {
  type?: QuestionType;
}): QuestionType {
  return question.type ?? 'SINGLE_CHOICE';
}

export function isGradedType(type: QuestionType): boolean {
  return !UNGRADED_QUESTION_TYPES.includes(type);
}

// ---------- Nội dung câu khi soạn (chủ sở hữu thấy đáp án) ----------

type Four = [string, string, string, string];

export type SingleChoiceInput = QuestionInput & { type?: 'SINGLE_CHOICE' };

export interface MultipleChoiceInput {
  type: 'MULTIPLE_CHOICE';
  text: string;
  options: Four;
  /** Ít nhất một, tăng dần, không trùng. Đúng khi chọn đủ và không chọn thừa; không có điểm từng phần. */
  correctIndexes: number[];
}

export interface TrueFalseInput {
  type: 'TRUE_FALSE';
  text: string;
  /** null khi còn là nháp. */
  correct: boolean | null;
}

/** Cách so câu trả lời điền với đáp án chấp nhận (RB-02d). */
export interface FillInMatching {
  /** false: không phân biệt chữ hoa, chữ thường. */
  caseSensitive: boolean;
  /** true: bỏ dấu tiếng Việt khi so ("Hà Nội" khớp "ha noi"). */
  ignoreDiacritics: boolean;
  /** true: bỏ mọi khoảng trắng khi so; false: chỉ gộp khoảng trắng liền nhau và bỏ ở hai đầu. */
  ignoreWhitespace: boolean;
  /** true: so theo giá trị số ("0,5" khớp "0.50"); câu trả lời không phải số là sai. */
  numeric: boolean;
}

export interface FillInInput extends FillInMatching {
  type: 'FILL_IN';
  text: string;
  acceptedAnswers: string[];
}

export interface OrderingInput {
  type: 'ORDERING';
  text: string;
  /** Thứ tự đúng. Người làm thấy các mục đã trộn. */
  items: string[];
}

export interface MatchingPair {
  left: string;
  right: string;
}

export interface MatchingInput {
  type: 'MATCHING';
  text: string;
  /** Mỗi vế trái ghép đúng với vế phải cùng dòng. Người làm thấy vế phải đã trộn. */
  pairs: MatchingPair[];
}

export interface PollInput {
  type: 'POLL';
  text: string;
  options: string[];
}

export interface OpenEndedInput {
  type: 'OPEN_ENDED';
  text: string;
  /** Số ký tự tối đa của câu trả lời; mặc định QUESTION_LIMITS.openEndedMaxLength.default. */
  maxLength: number;
}

/** Câu khi soạn, mọi dạng; `explanation` tuỳ chọn (RB-103). */
export type AnyQuestionInput = (
  | SingleChoiceInput
  | MultipleChoiceInput
  | TrueFalseInput
  | FillInInput
  | OrderingInput
  | MatchingInput
  | PollInput
  | OpenEndedInput
) &
  QuestionExplanation;

/** Câu khi lưu quiz: nội dung kèm ảnh (RB-155). Nhập câu hỏi qua tệp không có ảnh nên vẫn dùng AnyQuestionInput. */
export type QuestionDraft = AnyQuestionInput & QuestionMediaInput;

// ---------- Bản chụp khi mở hoạt động (có đáp án, chỉ ở máy chủ, RB-04) ----------

export type SingleChoiceSnapshot = QuestionSnapshot & {
  type?: 'SINGLE_CHOICE';
};

export interface MultipleChoiceSnapshot {
  type: 'MULTIPLE_CHOICE';
  text: string;
  options: Four;
  correctIndexes: number[];
}

export interface TrueFalseSnapshot {
  type: 'TRUE_FALSE';
  text: string;
  correct: boolean;
}

export interface FillInSnapshot extends FillInMatching {
  type: 'FILL_IN';
  text: string;
  acceptedAnswers: string[];
}

export interface OrderingSnapshot {
  type: 'ORDERING';
  text: string;
  /** Thứ tự đúng. */
  items: string[];
  /** Thứ tự hiện cho người làm: mục thứ k trên màn hình là items[displayOrder[k]]. Trộn một lần lúc chụp. */
  displayOrder: number[];
}

export interface MatchingSnapshot {
  type: 'MATCHING';
  text: string;
  pairs: MatchingPair[];
  /** Vế phải thứ k trên màn hình là pairs[rightOrder[k]].right. Trộn một lần lúc chụp. */
  rightOrder: number[];
}

export interface PollSnapshot {
  type: 'POLL';
  text: string;
  options: string[];
}

export interface OpenEndedSnapshot {
  type: 'OPEN_ENDED';
  text: string;
  maxLength: number;
}

/**
 * Bản chụp mọi dạng; `explanation` chụp cùng câu khi mở hoạt động (RB-04, RB-103), bản chụp cũ không có trường này.
 * Ảnh chụp theo id: đổi hay gỡ ảnh ở quiz gốc không đổi hoạt động đã mở (RB-157).
 * FILL_IN: chủ hoạt động thêm được đáp án chấp nhận vào bản chụp sau khi giao (RB-104), quiz gốc không đổi.
 */
export type AnyQuestionSnapshot = (
  | SingleChoiceSnapshot
  | MultipleChoiceSnapshot
  | TrueFalseSnapshot
  | FillInSnapshot
  | OrderingSnapshot
  | MatchingSnapshot
  | PollSnapshot
  | OpenEndedSnapshot
) &
  QuestionExplanation &
  QuestionMediaInput;

// ---------- Câu gửi cho người làm: không có đáp án, không có tín hiệu suy ra đáp án (RB-16) ----------

export type SingleChoiceForPlayer = QuestionForPlayer & {
  type?: 'SINGLE_CHOICE';
};

export interface MultipleChoiceForPlayer {
  index: number;
  type: 'MULTIPLE_CHOICE';
  text: string;
  options: Four;
}

export interface TrueFalseForPlayer {
  index: number;
  type: 'TRUE_FALSE';
  text: string;
}

export interface FillInForPlayer {
  index: number;
  type: 'FILL_IN';
  text: string;
  /** Gợi ý bàn phím số; không lộ đáp án. */
  numeric: boolean;
}

export interface OrderingForPlayer {
  index: number;
  type: 'ORDERING';
  text: string;
  /** Đã trộn theo displayOrder. */
  items: string[];
}

export interface MatchingForPlayer {
  index: number;
  type: 'MATCHING';
  text: string;
  left: string[];
  /** Đã trộn theo rightOrder. */
  right: string[];
}

export interface PollForPlayer {
  index: number;
  type: 'POLL';
  text: string;
  options: string[];
}

export interface OpenEndedForPlayer {
  index: number;
  type: 'OPEN_ENDED';
  text: string;
  maxLength: number;
}

export type AnyQuestionForPlayer = (
  | SingleChoiceForPlayer
  | MultipleChoiceForPlayer
  | TrueFalseForPlayer
  | FillInForPlayer
  | OrderingForPlayer
  | MatchingForPlayer
  | PollForPlayer
  | OpenEndedForPlayer
) &
  QuestionMediaView;

// ---------- Câu trả lời ----------

/**
 * Câu trả lời của một câu, theo dạng:
 * - SINGLE_CHOICE, TRUE_FALSE (0 Đúng, 1 Sai), POLL: `{ choice }`.
 * - MULTIPLE_CHOICE: `{ choices }`, chỉ số lựa chọn, không trùng.
 * - FILL_IN, OPEN_ENDED: `{ text }`.
 * - ORDERING: `{ order }`, order[k] là vị trí trên màn hình của mục người làm đặt ở chỗ thứ k.
 * - MATCHING: `{ matches }`, matches[i] là vị trí trên màn hình của vế phải ghép với vế trái i; null là chưa ghép.
 * null hoặc thiếu là chưa trả lời.
 */
export type AnswerValue =
  | { choice: number }
  | { choices: number[] }
  | { text: string }
  | { order: number[] }
  | { matches: (number | null)[] };

/** CORRECT, WRONG, BLANK chỉ cho dạng chấm; POLL và OPEN_ENDED luôn UNGRADED (RB-17a). */
export type AnswerGrade = 'CORRECT' | 'WRONG' | 'BLANK' | 'UNGRADED';

/** Chuẩn hoá chữ trước khi so đáp án điền (RB-02d). Dùng chung cho web và API để chấm giống nhau. */
export function normalizeFillIn(
  value: string,
  matching: Pick<
    FillInMatching,
    'caseSensitive' | 'ignoreDiacritics' | 'ignoreWhitespace'
  >,
): string {
  let text = value.normalize('NFC').trim();
  text = matching.ignoreWhitespace
    ? text.replace(/\s+/g, '')
    : text.replace(/\s+/g, ' ');
  if (!matching.caseSensitive) text = text.toLocaleLowerCase('vi');
  if (matching.ignoreDiacritics)
    text = text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .normalize('NFC');
  return text;
}

/** Đọc số kiểu Việt Nam hoặc quốc tế: "0,5", "0.5", "-12", "1e3". Không phải số thì null. */
export function parseNumericAnswer(value: string): number | null {
  const text = value.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

const isIndex = (value: unknown, length: number): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) < length;

const isIndexList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => Number.isInteger(item));

/**
 * Đọc một giá trị bất kỳ (body request, cột Json đã lưu) thành AnswerValue. Chỉ nhận đối tượng có đúng một khoá
 * với kiểu cơ bản đúng (choice số nguyên, choices và order mảng số nguyên, text chuỗi, matches mảng số nguyên hoặc
 * null); còn lại trả null. Không kiểm chỉ số theo câu hỏi: việc đó của validateAnswerValue.
 */
export function readAnswerValue(value: unknown): AnswerValue | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1) return null;
  const answer = value as Record<string, unknown>;
  switch (keys[0]) {
    case 'choice':
      return Number.isInteger(answer.choice)
        ? { choice: answer.choice as number }
        : null;
    case 'choices':
      return isIndexList(answer.choices) ? { choices: answer.choices } : null;
    case 'text':
      return typeof answer.text === 'string' ? { text: answer.text } : null;
    case 'order':
      return isIndexList(answer.order) ? { order: answer.order } : null;
    case 'matches':
      return Array.isArray(answer.matches) &&
        answer.matches.every((m) => m === null || Number.isInteger(m))
        ? { matches: answer.matches as (number | null)[] }
        : null;
    default:
      return null;
  }
}

/**
 * Chấm một câu (RB-17, RB-17a, RB-02b đến RB-02f). Câu trả lời sai định dạng (sai dạng, sai kiểu, chỉ số ngoài
 * khoảng, kể cả dữ liệu cũ lưu hỏng) tính là WRONG, không ném lỗi: kiểm tra định dạng là việc của API trước khi lưu.
 */
export function gradeAnswer(
  question: AnyQuestionSnapshot,
  stored: AnswerValue | null | undefined,
): AnswerGrade {
  const type = questionTypeOf(question);
  if (!isGradedType(type)) return 'UNGRADED';
  if (stored === null || stored === undefined) return 'BLANK';
  const answer = readAnswerValue(stored);
  if (answer === null) return 'WRONG';

  switch (question.type) {
    case undefined:
    case 'SINGLE_CHOICE': {
      if (!('choice' in answer)) return 'WRONG';
      return answer.choice === question.correctIndex ? 'CORRECT' : 'WRONG';
    }
    case 'TRUE_FALSE': {
      if (!('choice' in answer)) return 'WRONG';
      return answer.choice === (question.correct ? 0 : 1) ? 'CORRECT' : 'WRONG';
    }
    case 'MULTIPLE_CHOICE': {
      if (!('choices' in answer)) return 'WRONG';
      if (answer.choices.length === 0) return 'BLANK';
      const chosen = new Set(answer.choices);
      const expected = new Set(question.correctIndexes);
      if (chosen.size !== answer.choices.length) return 'WRONG';
      return chosen.size === expected.size &&
        [...chosen].every((c) => expected.has(c))
        ? 'CORRECT'
        : 'WRONG';
    }
    case 'FILL_IN': {
      if (!('text' in answer)) return 'WRONG';
      if (!answer.text.trim()) return 'BLANK';
      if (question.numeric) {
        const given = parseNumericAnswer(answer.text);
        if (given === null) return 'WRONG';
        return question.acceptedAnswers.some((accepted) => {
          const n = parseNumericAnswer(accepted);
          return (
            n !== null && Math.abs(n - given) <= 1e-9 * Math.max(1, Math.abs(n))
          );
        })
          ? 'CORRECT'
          : 'WRONG';
      }
      const given = normalizeFillIn(answer.text, question);
      return question.acceptedAnswers.some(
        (accepted) => normalizeFillIn(accepted, question) === given,
      )
        ? 'CORRECT'
        : 'WRONG';
    }
    case 'ORDERING': {
      if (!('order' in answer)) return 'WRONG';
      const n = question.items.length;
      if (answer.order.length === 0) return 'BLANK';
      if (answer.order.length !== n) return 'WRONG';
      return answer.order.every(
        (shown, k) => isIndex(shown, n) && question.displayOrder[shown] === k,
      )
        ? 'CORRECT'
        : 'WRONG';
    }
    case 'MATCHING': {
      if (!('matches' in answer)) return 'WRONG';
      const n = question.pairs.length;
      if (answer.matches.every((m) => m === null)) return 'BLANK';
      if (answer.matches.length !== n) return 'WRONG';
      return answer.matches.every(
        (shown, i) => isIndex(shown, n) && question.rightOrder[shown] === i,
      )
        ? 'CORRECT'
        : 'WRONG';
    }
    default:
      return 'UNGRADED';
  }
}

/** Đáp án đúng của một câu để hiện sau khi công bố (RB-16). null với dạng không chấm. */
export type CorrectAnswer =
  | { choice: number }
  | { choices: number[] }
  | { acceptedAnswers: string[] }
  | { order: number[] }
  | { matches: number[] };

/** Đáp án đúng viết theo vị trí trên màn hình người làm (cùng hệ chỉ số với AnswerValue). */
export function correctAnswerOf(
  question: AnyQuestionSnapshot,
): CorrectAnswer | null {
  switch (question.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return { choice: question.correctIndex };
    case 'TRUE_FALSE':
      return { choice: question.correct ? 0 : 1 };
    case 'MULTIPLE_CHOICE':
      return { choices: [...question.correctIndexes] };
    case 'FILL_IN':
      return { acceptedAnswers: [...question.acceptedAnswers] };
    case 'ORDERING': {
      const order = question.items.map((_, k) =>
        question.displayOrder.indexOf(k),
      );
      return { order };
    }
    case 'MATCHING': {
      const matches = question.pairs.map((_, i) =>
        question.rightOrder.indexOf(i),
      );
      return { matches };
    }
    default:
      return null;
  }
}

/**
 * Kiểm tra cấu trúc câu trả lời trước khi ghi; không tiết lộ đáp án đúng.
 * `partial`: câu trả lời đang làm dở của bài tự làm (lưu từng thay đổi, RB-13), nhận choices rỗng, text rỗng,
 * matches còn null hoặc ghép trùng, order rỗng; vẫn chặn sai dạng, sai kiểu, chỉ số ngoài khoảng, sai độ dài.
 * Không partial (live): câu trả lời phải đầy đủ.
 */
export function validateAnswerValue(
  question: AnyQuestionSnapshot,
  value: unknown,
  options: { partial?: boolean } = {},
): string[] {
  const invalid = ['Câu trả lời không đúng định dạng của câu hỏi.'];
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return invalid;
  const answer = value as Record<string, unknown>;
  const partial = options.partial === true;
  const indexes = (input: unknown, length: number, complete = false) =>
    Array.isArray(input) &&
    input.every((item) => isIndex(item, length)) &&
    new Set(input).size === input.length &&
    (!complete || input.length === length);
  switch (question.type) {
    case undefined:
    case 'SINGLE_CHOICE':
    case 'POLL':
      return Object.keys(answer).length === 1 &&
        isIndex(answer.choice, question.options.length)
        ? []
        : invalid;
    case 'TRUE_FALSE':
      return Object.keys(answer).length === 1 && isIndex(answer.choice, 2)
        ? []
        : invalid;
    case 'MULTIPLE_CHOICE':
      return Object.keys(answer).length === 1 &&
        indexes(answer.choices, question.options.length) &&
        (partial || (answer.choices as unknown[]).length > 0)
        ? []
        : invalid;
    case 'FILL_IN':
    case 'OPEN_ENDED':
      return Object.keys(answer).length === 1 &&
        typeof answer.text === 'string' &&
        (partial || answer.text.trim().length > 0) &&
        answer.text.length <=
          (question.type === 'OPEN_ENDED' ? question.maxLength : 1000)
        ? []
        : invalid;
    case 'ORDERING':
      return Object.keys(answer).length === 1 &&
        (indexes(answer.order, question.items.length, true) ||
          (partial && Array.isArray(answer.order) && answer.order.length === 0))
        ? []
        : invalid;
    case 'MATCHING': {
      if (Object.keys(answer).length !== 1) return invalid;
      if (!partial)
        return indexes(answer.matches, question.pairs.length, true)
          ? []
          : invalid;
      const n = question.pairs.length;
      return Array.isArray(answer.matches) &&
        answer.matches.length === n &&
        answer.matches.every((m) => m === null || isIndex(m, n))
        ? []
        : invalid;
    }
  }
}
