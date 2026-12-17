import { randomInt } from 'node:crypto';
import {
  QUESTION_LIMITS,
  normalizeFillIn,
  parseNumericAnswer,
  questionTypeOf,
  type AnyQuestionForPlayer,
  type AnyQuestionInput,
  type AnyQuestionSnapshot,
  type FillInMatching,
  type MatchingPair,
  type QuestionType,
} from '@classail/contracts';
import { AppError } from './errors/app-error';
import type { Prisma, Question } from '../generated/prisma/client';

type FillInQuestionSnapshot = Extract<AnyQuestionSnapshot, { type: 'FILL_IN' }>;

// Đổi qua lại giữa bảng questions, nội dung soạn (AnyQuestionInput), bản chụp (AnyQuestionSnapshot) và câu gửi
// cho người làm (AnyQuestionForPlayer). Một chỗ duy nhất biết cột details chứa gì cho từng dạng
// (docs/backend/question-types.md mục 2). quizzes, live, assignments, paper-exams đều gọi các hàm ở đây.

/**
 * Hàng của bảng questions mà các hàm dưới cần.
 * `explanation` là tuỳ chọn để các bản chụp JSON cũ không có trường này vẫn đọc được.
 */
export type QuestionRow = Pick<
  Question,
  'type' | 'text' | 'options' | 'correctIndex' | 'details'
> &
  Partial<Pick<Question, 'explanation'>>;

/**
 * Dữ liệu ghi xuống bảng questions (thiếu quizId, position: repository tự thêm).
 */
export interface QuestionData {
  type: QuestionType;
  text: string;
  options: string[];
  correctIndex: number | null;
  details: Prisma.InputJsonValue | null;
  explanation?: string | null;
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

const normalizedExplanation = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
};

const hasExplanation = (value: object) =>
  Object.prototype.hasOwnProperty.call(value, 'explanation');

const explanationOf = (row: QuestionRow): string | null | undefined =>
  hasExplanation(row) ? (row.explanation ?? null) : undefined;

/**
 * Nội dung soạn → dữ liệu ghi bảng questions. Không kiểm tra hợp lệ: việc của validateQuestion (F18).
 */
export function toQuestionData(input: AnyQuestionInput): QuestionData {
  const base = {
    text: input.text,
    correctIndex: null,
    details: null,
    ...(hasExplanation(input)
      ? { explanation: normalizedExplanation(input.explanation) }
      : {}),
  };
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
 */
export function toQuestionInput(row: QuestionRow): AnyQuestionInput {
  const explanation = explanationOf(row);
  const withExplanation = <T extends object>(
    input: T,
  ): T & {
    explanation?: string | null;
  } => (explanation === undefined ? input : { ...input, explanation });
  switch (row.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return withExplanation({
        type: 'SINGLE_CHOICE',
        text: row.text,
        options: four(row.options),
        correctIndex: row.correctIndex,
      });
    case 'MULTIPLE_CHOICE':
      return withExplanation({
        type: row.type,
        text: row.text,
        options: four(row.options),
        correctIndexes:
          detailsOf<{ correctIndexes?: number[] }>(row).correctIndexes ?? [],
      });
    case 'TRUE_FALSE':
      return withExplanation({
        type: row.type,
        text: row.text,
        correct: detailsOf<{ correct?: boolean | null }>(row).correct ?? null,
      });
    case 'FILL_IN': {
      const d =
        detailsOf<Partial<{ acceptedAnswers: string[] } & FillInMatching>>(row);
      return withExplanation({
        type: row.type,
        text: row.text,
        ...FILL_IN_DEFAULTS,
        ...d,
        acceptedAnswers: d.acceptedAnswers ?? [],
      });
    }
    case 'ORDERING':
      return withExplanation({
        type: row.type,
        text: row.text,
        items: [...row.options],
      });
    case 'MATCHING': {
      const rights = detailsOf<{ rights?: string[] }>(row).rights ?? [];
      const pairs: MatchingPair[] = row.options.map((left, i) => ({
        left,
        right: rights[i] ?? '',
      }));
      return withExplanation({ type: row.type, text: row.text, pairs });
    }
    case 'POLL':
      return withExplanation({
        type: row.type,
        text: row.text,
        options: [...row.options],
      });
    case 'OPEN_ENDED':
      return withExplanation({
        type: row.type,
        text: row.text,
        maxLength:
          detailsOf<{ maxLength?: number }>(row).maxLength ??
          QUESTION_LIMITS.openEndedMaxLength.default,
      });
  }
}

/**
 * Hàng bảng questions (đã hợp lệ, quiz đã xuất bản) → bản chụp lưu vào hoạt động (RB-04). ORDERING và MATCHING
 * trộn thứ tự hiện một lần ở đây; mọi người làm cùng hoạt động thấy cùng thứ tự. SINGLE_CHOICE giữ đúng dạng
 * QuestionSnapshot cũ (không thêm type) để code đang đọc bản chụp không đổi.
 * `explanation` được chép khi khác null để bản chụp câu không có giải thích giữ nguyên dạng cũ.
 * toQuestionForPlayer không bao giờ chép trường này (RB-16).
 */
export function toQuestionSnapshot(
  row: QuestionRow,
  random = randomInt,
): AnyQuestionSnapshot {
  const input = toQuestionInput(row);
  const withExplanation = <T extends object>(snapshot: T): T =>
    input.explanation
      ? { ...snapshot, explanation: input.explanation }
      : snapshot;
  switch (input.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return withExplanation({
        text: input.text,
        options: input.options,
        correctIndex: input.correctIndex ?? 0,
      });
    case 'TRUE_FALSE':
      return withExplanation({
        type: input.type,
        text: input.text,
        correct: input.correct ?? true,
      });
    case 'ORDERING':
      return withExplanation({
        ...input,
        displayOrder: shuffledIndexes(input.items.length, random),
      });
    case 'MATCHING':
      return withExplanation({
        ...input,
        rightOrder: shuffledIndexes(input.pairs.length, random),
      });
    default:
      return withExplanation(input);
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

/**
 * Nối một đáp án chấp nhận mới vào câu FILL_IN trong bản chụp câu hỏi (BR-25, RB-104).
 * Chỉ thêm (không sửa, không xoá đáp án cũ), trả bản chụp mới không làm thay đổi mảng/đối tượng đầu vào.
 * Dùng chung cho bài tự làm và phiên live để áp dụng cùng quy tắc so chữ, số và giới hạn.
 */
export function appendFillInAcceptedAnswer(
  questions: readonly AnyQuestionSnapshot[],
  index: number,
  rawAnswer: string,
): {
  previous: FillInQuestionSnapshot;
  updated: FillInQuestionSnapshot;
  nextQuestions: AnyQuestionSnapshot[];
} {
  if (!Number.isInteger(index) || index < 0 || index >= questions.length)
    throw new AppError(
      'VALIDATION_FAILED',
      'Chỉ số câu hỏi phải nằm trong phạm vi của bài.',
    );

  const target = questions[index];
  if (questionTypeOf(target) !== 'FILL_IN' || target.type !== 'FILL_IN')
    throw new AppError(
      'QUESTION_NOT_FILL_IN',
      'Chỉ thêm được đáp án cho câu điền.',
    );

  const trimmed = rawAnswer.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > QUESTION_LIMITS.fillInAnswers.maxLength
  )
    throw new AppError(
      'VALIDATION_FAILED',
      `Đáp án phải từ 1 đến ${QUESTION_LIMITS.fillInAnswers.maxLength} ký tự.`,
    );

  if (target.numeric) {
    const parsed = parseNumericAnswer(trimmed);
    if (parsed === null)
      throw new AppError(
        'VALIDATION_FAILED',
        'Đáp án của câu điền số phải là số hợp lệ.',
      );
    const exists = target.acceptedAnswers.some((existing) => {
      const n = parseNumericAnswer(existing);
      return (
        n !== null && Math.abs(n - parsed) <= 1e-9 * Math.max(1, Math.abs(n))
      );
    });
    if (exists)
      throw new AppError(
        'ACCEPTED_ANSWER_EXISTS',
        'Đáp án này đã được chấp nhận.',
      );
  } else {
    const normalized = normalizeFillIn(trimmed, target);
    const exists = target.acceptedAnswers.some(
      (existing) => normalizeFillIn(existing, target) === normalized,
    );
    if (exists)
      throw new AppError(
        'ACCEPTED_ANSWER_EXISTS',
        'Đáp án này đã được chấp nhận.',
      );
  }

  if (target.acceptedAnswers.length >= QUESTION_LIMITS.fillInAnswers.max)
    throw new AppError(
      'VALIDATION_FAILED',
      `Mỗi câu điền tối đa ${QUESTION_LIMITS.fillInAnswers.max} đáp án chấp nhận.`,
    );

  const updated: FillInQuestionSnapshot = {
    ...target,
    acceptedAnswers: [...target.acceptedAnswers, trimmed],
  };
  const nextQuestions = questions.map((question, position) =>
    position === index ? updated : question,
  );
  return { previous: target, updated, nextQuestions };
}
