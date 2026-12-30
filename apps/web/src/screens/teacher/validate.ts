import {
  QUESTION_LIMITS,
  QUESTION_TYPES,
  parseNumericAnswer,
} from '@classail/contracts';
import type {
  AnyQuestionInput,
  QuestionMediaInput,
  QuestionType,
  QuizIssue,
} from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

export const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** Tên dạng câu hỏi theo ngôn ngữ đang chọn (dịch lúc gọi). */
export const questionLabel = (type: QuestionType): string =>
  tr(dTeacherShared, `questionType.${type}`);

/** Giữ dạng Record cũ cho nơi đang dùng; mỗi lần đọc khoá dịch theo ngôn ngữ hiện tại. */
export const QUESTION_LABELS: Record<QuestionType, string> =
  Object.defineProperties(
    {} as Record<QuestionType, string>,
    Object.fromEntries(
      QUESTION_TYPES.map((type) => [
        type,
        { enumerable: true, get: () => questionLabel(type) },
      ]),
    ),
  );

export function createQuestion(type: QuestionType): AnyQuestionInput {
  const base = { text: '' };
  switch (type) {
    case 'SINGLE_CHOICE':
      return { ...base, type, options: ['', '', '', ''], correctIndex: null };
    case 'MULTIPLE_CHOICE':
      return { ...base, type, options: ['', '', '', ''], correctIndexes: [] };
    case 'TRUE_FALSE':
      return { ...base, type, correct: null };
    case 'FILL_IN':
      return {
        ...base,
        type,
        acceptedAnswers: [''],
        caseSensitive: false,
        ignoreDiacritics: false,
        ignoreWhitespace: false,
        numeric: false,
      };
    case 'ORDERING':
      return { ...base, type, items: ['', '', ''] };
    case 'MATCHING':
      return {
        ...base,
        type,
        pairs: Array.from({ length: 3 }, () => ({ left: '', right: '' })),
      };
    case 'POLL':
      return { ...base, type, options: ['', ''] };
    case 'OPEN_ENDED':
      return {
        ...base,
        type,
        maxLength: QUESTION_LIMITS.openEndedMaxLength.default,
      };
  }
}

const issue = (key: keyof (typeof dTeacherShared.vi)['issue']) =>
  tr(dTeacherShared, `issue.${key}`);

/**
 * Gợi ý tức thì trong T-02 khi đang gõ (RB-01, RB-02). Chỉ để hiện cảnh báo sớm: điều kiện xuất bản
 * chính thức do API kiểm tra (GET /quizzes/{id}/validation, POST .../publish trả QUIZ_INVALID).
 */
export function questionIssues(
  q: AnyQuestionInput & QuestionMediaInput,
): string[] {
  const out: string[] = [];
  if (!q.text.trim()) out.push(issue('missingText'));
  const nonempty = (values: string[]) =>
    values.every((v) => v.trim().length > 0);
  /** Lựa chọn có ảnh thì được để trống chữ (RB-155). */
  const optionsFilled = (options: string[]) =>
    options.every((v, i) => v.trim().length > 0 || !!q.optionImages?.[i]);
  switch (q.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      if (q.options.length !== 4 || !optionsFilled(q.options))
        out.push(issue('fourOptions'));
      if (q.correctIndex === null) out.push(issue('noCorrect'));
      break;
    case 'MULTIPLE_CHOICE':
      if (q.options.length !== 4 || !optionsFilled(q.options))
        out.push(issue('fourOptions'));
      if (
        !q.correctIndexes.length ||
        new Set(q.correctIndexes).size !== q.correctIndexes.length
      )
        out.push(issue('atLeastOneCorrect'));
      break;
    case 'TRUE_FALSE':
      if (q.correct === null) out.push(issue('trueFalse'));
      break;
    case 'FILL_IN':
      if (
        !q.acceptedAnswers.length ||
        q.acceptedAnswers.length > 10 ||
        !nonempty(q.acceptedAnswers)
      )
        out.push(issue('fillInCount'));
      if (
        q.numeric &&
        q.acceptedAnswers.some((a) => parseNumericAnswer(a) === null)
      )
        out.push(issue('numeric'));
      break;
    case 'ORDERING':
      if (q.items.length < 3 || q.items.length > 6 || !nonempty(q.items))
        out.push(issue('orderingCount'));
      break;
    case 'MATCHING':
      if (
        q.pairs.length < 3 ||
        q.pairs.length > 6 ||
        !nonempty(q.pairs.flatMap((p) => [p.left, p.right]))
      )
        out.push(issue('matchingCount'));
      break;
    case 'POLL':
      if (q.options.length < 2 || q.options.length > 6 || !nonempty(q.options))
        out.push(issue('pollCount'));
      break;
    case 'OPEN_ENDED':
      if (
        !Number.isInteger(q.maxLength) ||
        q.maxLength < 1 ||
        q.maxLength > 2000
      )
        out.push(issue('maxLength'));
      break;
  }
  return out;
}

export function isBlankQuestion(
  q: AnyQuestionInput & QuestionMediaInput,
): boolean {
  if (q.image || q.optionImages?.some(Boolean)) return false;
  if (q.text.trim()) return false;
  switch (q.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return q.options.every((o) => !o.trim()) && q.correctIndex === null;
    case 'MULTIPLE_CHOICE':
      return q.options.every((o) => !o.trim()) && q.correctIndexes.length === 0;
    case 'TRUE_FALSE':
      return q.correct === null;
    case 'FILL_IN':
      return q.acceptedAnswers.every((a) => !a.trim());
    case 'ORDERING':
      return q.items.every((a) => !a.trim());
    case 'MATCHING':
      return q.pairs.every((p) => !p.left.trim() && !p.right.trim());
    case 'POLL':
      return q.options.every((a) => !a.trim());
    case 'OPEN_ENDED':
      return q.maxLength === QUESTION_LIMITS.openEndedMaxLength.default;
  }
}

/** Tách kết quả kiểm tra của API: lỗi chung của quiz và lỗi theo từng câu. */
export function splitIssues(issues: QuizIssue[]) {
  return {
    global: issues.filter((it) => it.questionIndex === null),
    perQuestion: issues.filter(
      (it): it is QuizIssue & { questionIndex: number } =>
        it.questionIndex !== null,
    ),
  };
}

/**
 * Lỗi theo trường của API (VALIDATION_FAILED khi lưu, QUIZ_INVALID khi xuất bản) có dạng
 * `questions[2].options` hoặc `questions[2].options[3]`; gom theo chỉ số câu để hiện trong editor.
 */
export function issuesByQuestion(
  errors: Record<string, string>,
): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  for (const [field, message] of Object.entries(errors)) {
    const m = /^questions\[(\d+)\]/.exec(field);
    if (!m) continue;
    const i = Number(m[1]);
    (out[i] ??= []).push(message);
  }
  return out;
}

export const questionTitle = (qn: Pick<AnyQuestionInput, 'text'>, i: number) =>
  tr(dTeacherShared, 'questionTitle', {
    n: i + 1,
    text: qn.text.trim() || tr(dTeacherShared, 'noContent'),
  });
