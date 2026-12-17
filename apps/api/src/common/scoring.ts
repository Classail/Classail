import {
  POINTS_PER_CORRECT,
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  type AnswerValue,
  type AnyQuestionSnapshot,
} from '@classail/contracts';

export type StoredAnswer = AnswerValue | number | null | undefined;

/** Kết quả chấm một người trên một bản chụp câu hỏi (RB-17, RB-18). */
export interface ScoreResult {
  /** Số câu có chấm; POLL và OPEN_ENDED không nằm trong mẫu số (RB-17a). */
  total: number;
  correct: number;
  wrong: number;
  /** Câu chưa trả lời hoặc đã bỏ chọn; tách riêng với sai (RB-18). */
  blank: number;
  /** correct × pointsPerCorrect; không có điểm tốc độ (RB-17). */
  points: number;
  /** correct / total × 100, làm tròn 2 chữ số; total 0 thì 0 (RB-17). */
  accuracy: number;
}

/**
 * Cách chấm điểm. Leaderboard, báo cáo, CSV, lịch sử chỉ gọi Scorer, không tự cộng điểm, nên thêm cách chấm mới
 * chỉ cần một cài đặt Scorer khác. Đặc tả sống: scoreAnswers ở apps/web/src/mock/scoring.ts.
 */
export interface Scorer {
  readonly pointsPerCorrect: number;
  /**
   * Chấm một người. Dữ liệu cũ có thể truyền số choice; dữ liệu mới truyền AnswerValue.
   * @example 5 câu, 3 đúng, 1 sai, 1 trống → { total: 5, correct: 3, wrong: 1, blank: 1, points: 300, accuracy: 60 } (AC-07)
   */
  score(
    questions: readonly AnyQuestionSnapshot[],
    choices: readonly StoredAnswer[],
  ): ScoreResult;
}

/** Cách chấm mặc định: mỗi câu đúng 100 điểm, sai hoặc trống 0 điểm (RB-17, POINTS_PER_CORRECT). */
export const defaultScorer: Scorer = {
  pointsPerCorrect: POINTS_PER_CORRECT,
  score(questions, choices) {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    questions.forEach((question, index) => {
      if (!isGradedType(questionTypeOf(question))) return;
      const stored = choices[index];
      const answer: AnswerValue | null | undefined =
        typeof stored === 'number' ? { choice: stored } : stored;
      const grade = gradeAnswer(question, answer);
      if (grade === 'BLANK') blank++;
      else if (grade === 'CORRECT') correct++;
      else wrong++;
    });
    const total = questions.filter((q) =>
      isGradedType(questionTypeOf(q)),
    ).length;
    return {
      total,
      correct,
      wrong,
      blank,
      points: correct * POINTS_PER_CORRECT,
      accuracy: total > 0 ? Math.round((correct / total) * 10000) / 100 : 0,
    };
  },
};
