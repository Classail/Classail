import type { Question, Quiz } from '../../mock/types';

export const LETTERS = ['A', 'B', 'C', 'D'] as const;

export type QuestionIssue = { index: number; message: string };

/** T-03: mọi câu cần nội dung, đủ 4 lựa chọn và đúng một đáp án (RB-01..03, AC-01). */
export function questionIssues(qn: Question): string[] {
  const out: string[] = [];
  if (!qn.text.trim()) out.push('Thiếu nội dung câu hỏi.');
  qn.options.forEach((o, i) => {
    if (!o.trim()) out.push(`Lựa chọn ${LETTERS[i]} đang trống.`);
  });
  if (qn.correct === null || qn.correct === undefined)
    out.push('Chưa chọn đáp án đúng.');
  return out;
}

export const isBlankQuestion = (qn: Question) =>
  !qn.text.trim() && qn.options.every((o) => !o.trim()) && qn.correct === null;

export function validateQuiz(quiz: Quiz): {
  issues: QuestionIssue[];
  global: string[];
} {
  const issues: QuestionIssue[] = [];
  quiz.questions.forEach((qn, index) =>
    questionIssues(qn).forEach((message) => issues.push({ index, message })),
  );
  const global: string[] = [];
  if (!quiz.title.trim()) global.push('Quiz chưa có tên.');
  if (quiz.questions.length === 0) global.push('Quiz chưa có câu hỏi nào.');
  return { issues, global };
}

export const questionTitle = (qn: Question, i: number) =>
  `Câu ${i + 1} · ${qn.text.trim() || 'Chưa có nội dung'}`;
