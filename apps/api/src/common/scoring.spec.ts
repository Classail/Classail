import type {
  AnyQuestionSnapshot,
  QuestionSnapshot,
} from '@classail/contracts';
import { defaultScorer } from './scoring';

const QUESTIONS: QuestionSnapshot[] = [0, 1, 2, 3, 0].map((correctIndex) => ({
  text: 'CSC10004: chọn đáp án đúng',
  options: ['A', 'B', 'C', 'D'],
  correctIndex,
}));

describe('Scorer dùng chung (RB-17, RB-18)', () => {
  it('chấm đủ các dạng và loại POLL/OPEN_ENDED khỏi mẫu số (RB-17a)', () => {
    const questions: AnyQuestionSnapshot[] = [
      { text: 'CSC10001', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
      {
        type: 'MULTIPLE_CHOICE',
        text: 'CSC10002',
        options: ['A', 'B', 'C', 'D'],
        correctIndexes: [0, 2],
      },
      { type: 'TRUE_FALSE', text: 'CSC10003', correct: true },
      {
        type: 'FILL_IN',
        text: 'CSC10004',
        acceptedAnswers: ['Hà Nội'],
        caseSensitive: false,
        ignoreDiacritics: true,
        ignoreWhitespace: false,
        numeric: false,
      },
      {
        type: 'ORDERING',
        text: 'CSC10005',
        items: ['A', 'B', 'C'],
        displayOrder: [1, 0, 2],
      },
      {
        type: 'MATCHING',
        text: 'CSC10006',
        pairs: [
          { left: 'A', right: '1' },
          { left: 'B', right: '2' },
          { left: 'C', right: '3' },
        ],
        rightOrder: [2, 0, 1],
      },
      { type: 'POLL', text: 'CSC10007', options: ['Có', 'Không'] },
      { type: 'OPEN_ENDED', text: 'CSC10008', maxLength: 500 },
    ];
    expect(
      defaultScorer.score(questions, [
        { choice: 1 },
        { choices: [2, 0] },
        { choice: 0 },
        { text: 'ha noi' },
        { order: [1, 0, 2] },
        { matches: [1, 2, 0] },
        { choice: 0 },
        { text: 'Cảm nhận' },
      ]),
    ).toEqual({
      total: 6,
      correct: 6,
      wrong: 0,
      blank: 0,
      points: 600,
      accuracy: 100,
    });
  });

  it('xử lý câu nhiều đáp án trùng, câu điền sai và câu chưa làm', () => {
    const questions: AnyQuestionSnapshot[] = [
      {
        type: 'MULTIPLE_CHOICE',
        text: 'CSC10009',
        options: ['A', 'B', 'C', 'D'],
        correctIndexes: [0, 1],
      },
      {
        type: 'FILL_IN',
        text: 'CSC10010',
        acceptedAnswers: ['42'],
        caseSensitive: false,
        ignoreDiacritics: false,
        ignoreWhitespace: true,
        numeric: true,
      },
      { type: 'OPEN_ENDED', text: 'CSC10011', maxLength: 500 },
    ];
    expect(
      defaultScorer.score(questions, [
        { choices: [0, 0] },
        { text: '41' },
        null,
      ]),
    ).toEqual({
      total: 2,
      correct: 0,
      wrong: 2,
      blank: 0,
      points: 0,
      accuracy: 0,
    });
  });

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

it('khảo sát và câu mở không tham gia mẫu số điểm và độ chính xác', () => {
  expect(
    defaultScorer.score(
      [
        { type: 'TRUE_FALSE', text: 'Đúng sai', correct: true },
        { type: 'POLL', text: 'Khảo sát', options: ['A', 'B'] },
        { type: 'OPEN_ENDED', text: 'Ý kiến', maxLength: 200 },
      ],
      [{ choice: 0 }, { choice: 1 }, { text: 'Ví dụ' }],
    ),
  ).toEqual({
    total: 1,
    correct: 1,
    wrong: 0,
    blank: 0,
    points: 100,
    accuracy: 100,
  });
});
