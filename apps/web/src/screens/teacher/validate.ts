import type { QuestionInput, QuizIssue } from '@aquora/contracts';

export const LETTERS = ['A', 'B', 'C', 'D'] as const;

/**
 * Gợi ý tức thì trong T-02 khi đang gõ (RB-01, RB-02). Chỉ để hiện cảnh báo sớm: điều kiện xuất bản
 * chính thức do API kiểm tra (GET /quizzes/{id}/validation, POST .../publish trả QUIZ_INVALID).
 */
export function questionIssues(qn: QuestionInput): string[] {
  const out: string[] = [];
  if (!qn.text.trim()) out.push('Thiếu nội dung câu hỏi.');
  qn.options.forEach((o, i) => {
    if (!o.trim()) out.push(`Lựa chọn ${LETTERS[i]} đang trống.`);
  });
  if (qn.correctIndex === null || qn.correctIndex === undefined)
    out.push('Chưa chọn đáp án đúng.');
  return out;
}

export const isBlankQuestion = (qn: QuestionInput) =>
  !qn.text.trim() &&
  qn.options.every((o) => !o.trim()) &&
  qn.correctIndex === null;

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

export const questionTitle = (qn: Pick<QuestionInput, 'text'>, i: number) =>
  `Câu ${i + 1} · ${qn.text.trim() || 'Chưa có nội dung'}`;
