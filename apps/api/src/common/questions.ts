import { randomInt } from 'node:crypto';
import {
  QUESTION_LIMITS,
  type AnyQuestionForPlayer,
  type AnyQuestionInput,
  type AnyQuestionSnapshot,
  type FillInMatching,
  type MatchingPair,
  type QuestionType,
} from '@aquora/contracts';
import type { Prisma, Question } from '../generated/prisma/client';

// Đổi qua lại giữa bảng questions, nội dung soạn (AnyQuestionInput), bản chụp (AnyQuestionSnapshot) và câu gửi
// cho người làm (AnyQuestionForPlayer). Một chỗ duy nhất biết cột details chứa gì cho từng dạng
// (docs/backend/question-types.md mục 2). quizzes, live, assignments, paper-exams đều gọi các hàm ở đây.

/**
 * Hàng của bảng questions mà các hàm dưới cần.
 * TODO(SCRUM-248): thêm 'explanation' (cột questions.explanation, RB-103) vào Pick; sửa các fixture test dựng QuestionRow.
 */
export type QuestionRow = Pick<
  Question,
  'type' | 'text' | 'options' | 'correctIndex' | 'details'
>;

/**
 * Dữ liệu ghi xuống bảng questions (thiếu quizId, position: repository tự thêm).
 * TODO(SCRUM-248): thêm `explanation: string | null` (RB-103) và để createDraft, saveDraft, applyRevision ở
 *   quizzes.prisma-repository ghi cột này (nhân bản, bản sửa, xuất bản bản sửa giữ giải thích).
 */
export interface QuestionData {
  type: QuestionType;
  text: string;
  options: string[];
  correctIndex: number | null;
  details: Prisma.InputJsonValue | null;
}

/** Nội dung cột details theo dạng. SINGLE_CHOICE và POLL không dùng details (null). */
export type QuestionDetails =
  | { correctIndexes: number[] } // MULTIPLE_CHOICE
  | { correct: boolean | null } // TRUE_FALSE
  | ({ acceptedAnswers: string[] } & FillInMatching) // FILL_IN
  | Record<string, never> // ORDERING: thứ tự đúng là options
  | { rights: string[] } // MATCHING: options là vế trái
  | { maxLength: number }; // OPEN_ENDED

/** Fisher-Yates; trộn lại nếu còn đúng thứ tự gốc khi có ít nhất hai phần tử. */
export function shuffledIndexes(n: number, random = randomInt): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  if (n < 2) return order;
  do {
    for (let i = n - 1; i > 0; i--) {
      const j = random(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (order.every((value, index) => value === index));
  return order;
}

const FILL_IN_DEFAULTS: FillInMatching = {
  caseSensitive: false,
  ignoreDiacritics: false,
  ignoreWhitespace: false,
  numeric: false,
};

const detailsOf = <T>(row: QuestionRow) => (row.details ?? {}) as T;
const four = (options: string[]) =>
  [0, 1, 2, 3].map((i) => options[i] ?? '') as [string, string, string, string];

/**
 * Nội dung soạn → dữ liệu ghi bảng questions. Không kiểm tra hợp lệ: việc của validateQuestion (F18).
 * TODO(SCRUM-248): ghi `explanation` (RB-103): trim, chuỗi rỗng hoặc thiếu thành null. DTO đã chặn quá
 *   QUESTION_EXPLANATION_MAX_LENGTH ký tự; hiện giải thích gửi lên bị bỏ qua, không lưu.
 */
export function toQuestionData(input: AnyQuestionInput): QuestionData {
  const base = { text: input.text, correctIndex: null, details: null };
  switch (input.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return {
        ...base,
        type: 'SINGLE_CHOICE',
        options: [...input.options],
        correctIndex: input.correctIndex,
      };
    case 'MULTIPLE_CHOICE':
      return {
        ...base,
        type: input.type,
        options: [...input.options],
        details: {
          correctIndexes: [...input.correctIndexes].sort((a, b) => a - b),
        },
      };
    case 'TRUE_FALSE':
      return {
        ...base,
        type: input.type,
        options: [],
        details: { correct: input.correct },
      };
    case 'FILL_IN':
      return {
        ...base,
        type: input.type,
        options: [],
        details: {
          acceptedAnswers: [...input.acceptedAnswers],
          caseSensitive: input.caseSensitive,
          ignoreDiacritics: input.ignoreDiacritics,
          ignoreWhitespace: input.ignoreWhitespace,
          numeric: input.numeric,
        },
      };
    case 'ORDERING':
      return {
        ...base,
        type: input.type,
        options: [...input.items],
        details: {},
      };
    case 'MATCHING':
      return {
        ...base,
        type: input.type,
        options: input.pairs.map((p) => p.left),
        details: { rights: input.pairs.map((p) => p.right) },
      };
    case 'POLL':
      return { ...base, type: input.type, options: [...input.options] };
    case 'OPEN_ENDED':
      return {
        ...base,
        type: input.type,
        options: [],
        details: { maxLength: input.maxLength },
      };
  }
}

/**
 * Hàng bảng questions → nội dung soạn cho chủ sở hữu (có đáp án). Câu cũ không có type trả SINGLE_CHOICE.
 * TODO(SCRUM-248): trả `explanation: row.explanation` (chủ quiz luôn thấy giải thích khi soạn, RB-103).
 */
export function toQuestionInput(row: QuestionRow): AnyQuestionInput {
  switch (row.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return {
        type: 'SINGLE_CHOICE',
        text: row.text,
        options: four(row.options),
        correctIndex: row.correctIndex,
      };
    case 'MULTIPLE_CHOICE':
      return {
        type: row.type,
        text: row.text,
        options: four(row.options),
        correctIndexes:
          detailsOf<{ correctIndexes?: number[] }>(row).correctIndexes ?? [],
      };
    case 'TRUE_FALSE':
      return {
        type: row.type,
        text: row.text,
        correct: detailsOf<{ correct?: boolean | null }>(row).correct ?? null,
      };
    case 'FILL_IN': {
      const d =
        detailsOf<Partial<{ acceptedAnswers: string[] } & FillInMatching>>(row);
      return {
        type: row.type,
        text: row.text,
        ...FILL_IN_DEFAULTS,
        ...d,
        acceptedAnswers: d.acceptedAnswers ?? [],
      };
    }
    case 'ORDERING':
      return { type: row.type, text: row.text, items: [...row.options] };
    case 'MATCHING': {
      const rights = detailsOf<{ rights?: string[] }>(row).rights ?? [];
      const pairs: MatchingPair[] = row.options.map((left, i) => ({
        left,
        right: rights[i] ?? '',
      }));
      return { type: row.type, text: row.text, pairs };
    }
    case 'POLL':
      return { type: row.type, text: row.text, options: [...row.options] };
    case 'OPEN_ENDED':
      return {
        type: row.type,
        text: row.text,
        maxLength:
          detailsOf<{ maxLength?: number }>(row).maxLength ??
          QUESTION_LIMITS.openEndedMaxLength.default,
      };
  }
}

/**
 * Hàng bảng questions (đã hợp lệ, quiz đã xuất bản) → bản chụp lưu vào hoạt động (RB-04). ORDERING và MATCHING
 * trộn thứ tự hiện một lần ở đây; mọi người làm cùng hoạt động thấy cùng thứ tự. SINGLE_CHOICE giữ đúng dạng
 * QuestionSnapshot cũ (không thêm type) để code đang đọc bản chụp không đổi.
 * TODO(SCRUM-248): chép `explanation` vào bản chụp cho mọi dạng khi khác null (RB-04, RB-103); null thì bỏ trường để
 *   bản chụp câu không có giải thích giống hệt hiện nay. toQuestionForPlayer không bao giờ chép trường này (RB-16).
 */
export function toQuestionSnapshot(
  row: QuestionRow,
  random = randomInt,
): AnyQuestionSnapshot {
  const input = toQuestionInput(row);
  switch (input.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return {
        text: input.text,
        options: input.options,
        correctIndex: input.correctIndex ?? 0,
      };
    case 'TRUE_FALSE':
      return {
        type: input.type,
        text: input.text,
        correct: input.correct ?? true,
      };
    case 'ORDERING':
      return {
        ...input,
        displayOrder: shuffledIndexes(input.items.length, random),
      };
    case 'MATCHING':
      return {
        ...input,
        rightOrder: shuffledIndexes(input.pairs.length, random),
      };
    default:
      return input;
  }
}

/** Bản chụp → câu gửi cho người làm: bỏ đáp án, đặt thứ tự hiện (RB-16). */
export function toQuestionForPlayer(
  snapshot: AnyQuestionSnapshot,
  index: number,
): AnyQuestionForPlayer {
  switch (snapshot.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return { index, text: snapshot.text, options: snapshot.options };
    case 'MULTIPLE_CHOICE':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        options: snapshot.options,
      };
    case 'TRUE_FALSE':
      return { index, type: snapshot.type, text: snapshot.text };
    case 'FILL_IN':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        numeric: snapshot.numeric,
      };
    case 'ORDERING':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        items: snapshot.displayOrder.map((k) => snapshot.items[k]),
      };
    case 'MATCHING':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        left: snapshot.pairs.map((p) => p.left),
        right: snapshot.rightOrder.map((k) => snapshot.pairs[k].right),
      };
    case 'POLL':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        options: [...snapshot.options],
      };
    case 'OPEN_ENDED':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        maxLength: snapshot.maxLength,
      };
  }
}
