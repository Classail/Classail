import type { QuestionSnapshot } from '@aquora/contracts';
import { defaultScorer } from './scoring';

const QUESTIONS: QuestionSnapshot[] = [0, 1, 2, 3, 0].map((correctIndex) => ({
  text: 'CSC10004: chọn đáp án đúng',
  options: ['A', 'B', 'C', 'D'],
  correctIndex,
}));

describe('Scorer dùng chung (RB-17, RB-18)', () => {
  it('AC-07: 5 câu, 3 đúng / 1 sai / 1 trống → 300 điểm, 60%', () => {
    expect(defaultScorer.pointsPerCorrect).toBe(100);
    expect(defaultScorer.score(QUESTIONS, [0, 1, 2, 0, null])).toEqual({
      total: 5,
      correct: 3,
      wrong: 1,
      blank: 1,
      points: 300,
      accuracy: 60,
    });
  });

  it('live kết thúc sau 2 câu đúng vẫn chia tổng 5 câu (RB-18)', () => {
    expect(defaultScorer.score(QUESTIONS, [0, 1])).toEqual({
      total: 5,
      correct: 2,
      wrong: 0,
      blank: 3,
      points: 200,
      accuracy: 40,
    });
  });

  it('làm tròn 2/3 câu đúng thành 66.67%', () => {
    expect(defaultScorer.score(QUESTIONS.slice(0, 3), [0, 1, 0]).accuracy).toBe(
      66.67,
    );
  });

  it.each([
    {
      choices: [1, 2, 3, 0, 1],
      correct: 0,
      wrong: 5,
      blank: 0,
      points: 0,
      accuracy: 0,
    },
    {
      choices: [null, undefined],
      correct: 0,
      wrong: 0,
      blank: 5,
      points: 0,
      accuracy: 0,
    },
    {
      choices: [0, 1, 2, 3, 0],
      correct: 5,
      wrong: 0,
      blank: 0,
      points: 500,
      accuracy: 100,
    },
  ])(
    'phân loại đúng/sai/trống: $correct/$wrong/$blank',
    ({ choices, ...expected }) => {
      const result = defaultScorer.score(QUESTIONS, choices);
      expect(result).toEqual({ total: 5, ...expected });
      expect(result.correct + result.wrong + result.blank).toBe(result.total);
    },
  );

  it('snapshot rỗng trả toàn bộ số liệu 0 kể cả có đáp án thừa', () => {
    expect(defaultScorer.score([], [0])).toEqual({
      total: 0,
      correct: 0,
      wrong: 0,
      blank: 0,
      points: 0,
      accuracy: 0,
    });
  });

  it('bỏ qua đáp án thừa và không sửa snapshot hay lựa chọn đầu vào', () => {
    const questions = Object.freeze(
      QUESTIONS.map((q) => Object.freeze({ ...q })),
    );
    const choices = Object.freeze([0, 1, 2, 0, null, 0]);
    const before = JSON.stringify({ questions, choices });
    expect(defaultScorer.score(questions, choices)).toEqual({
      total: 5,
      correct: 3,
      wrong: 1,
      blank: 1,
      points: 300,
      accuracy: 60,
    });
    expect(JSON.stringify({ questions, choices })).toBe(before);
  });
});
