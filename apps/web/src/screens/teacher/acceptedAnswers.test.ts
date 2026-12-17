import type { QuestionStat } from '@classail/contracts';
import {
  acceptedAnswersPath,
  canAddMore,
  checkNewAnswer,
  distinctAnswers,
  isFillInStat,
  unacceptedAnswers,
} from './acceptedAnswers';

const fillIn = (extra: Partial<QuestionStat> = {}): QuestionStat => ({
  index: 2,
  text: 'Thủ đô của Việt Nam? (CSC10001)',
  type: 'FILL_IN',
  choiceCounts: [0, 0, 0, 0],
  answeredCount: 6,
  correctCount: 3,
  accuracy: 50,
  ...extra,
});

describe('acceptedAnswersPath (RB-104)', () => {
  it('dựng đường dẫn theo loại hoạt động', () => {
    expect(acceptedAnswersPath('ASSIGNMENT', 'a1', 2)).toBe(
      '/assignments/a1/questions/2/accepted-answers',
    );
    expect(acceptedAnswersPath('LIVE', 's1', 0)).toBe(
      '/live-sessions/s1/questions/0/accepted-answers',
    );
  });
});

describe('isFillInStat', () => {
  it('chỉ câu điền', () => {
    expect(isFillInStat(fillIn())).toBe(true);
    expect(isFillInStat(fillIn({ type: 'POLL' }))).toBe(false);
    expect(isFillInStat(fillIn({ type: undefined }))).toBe(false);
  });
});

describe('distinctAnswers', () => {
  it('không có answerDistribution thì rỗng', () => {
    expect(distinctAnswers(fillIn())).toEqual([]);
    expect(distinctAnswers(fillIn({ answerDistribution: [] }))).toEqual([]);
  });

  it('bỏ nhãn rỗng, gộp nhãn chỉ khác khoảng trắng, sắp nhiều lượt trước', () => {
    const s = fillIn({
      answerDistribution: [
        { label: 'Hà Nội', count: 3, percentage: 50 },
        { label: '  ', count: 1, percentage: 0 },
        { label: 'Thủ đô  Hà Nội', count: 1, percentage: 16.67 },
        { label: 'Thủ đô Hà Nội ', count: 2, percentage: 33.33 },
      ],
    });
    expect(distinctAnswers(s)).toEqual([
      { label: 'Hà Nội', count: 3 },
      { label: 'Thủ đô  Hà Nội', count: 3 },
    ]);
  });

  it('giữ hai nhãn khác hoa thường vì UI không biết cách so của câu', () => {
    const s = fillIn({
      answerDistribution: [
        { label: 'ha noi', count: 1, percentage: 50 },
        { label: 'Hà Nội', count: 1, percentage: 50 },
      ],
    });
    expect(distinctAnswers(s)).toHaveLength(2);
  });
});

describe('unacceptedAnswers', () => {
  const answers = [
    { label: 'Hà Nội', count: 3 },
    { label: 'Thủ đô Hà Nội', count: 2 },
  ];

  it('chưa biết đáp án đang chấp nhận thì giữ tất cả', () => {
    expect(unacceptedAnswers(answers, undefined)).toEqual(answers);
  });

  it('bỏ câu trả lời đã nằm trong danh sách chấp nhận', () => {
    expect(unacceptedAnswers(answers, [' Hà  Nội'])).toEqual([
      { label: 'Thủ đô Hà Nội', count: 2 },
    ]);
  });
});

describe('canAddMore và checkNewAnswer (tối đa 10 đáp án)', () => {
  const ten = Array.from({ length: 10 }, (_, i) => `Đáp án ${i + 1}`);

  it('chưa biết số hiện có thì để máy chủ quyết', () => {
    expect(canAddMore(undefined)).toBe(true);
    expect(canAddMore(ten.slice(0, 9))).toBe(true);
    expect(canAddMore(ten)).toBe(false);
  });

  it('báo rỗng, quá dài, đủ số, trùng', () => {
    expect(checkNewAnswer('   ', undefined)).toBe('empty');
    expect(checkNewAnswer('a'.repeat(101), undefined)).toBe('tooLong');
    expect(checkNewAnswer('Thủ đô Hà Nội', ten)).toBe('limit');
    expect(checkNewAnswer(' Hà Nội ', ['Hà Nội'])).toBe('duplicate');
    expect(checkNewAnswer('ha noi', ['Hà Nội'])).toBeNull();
    expect(checkNewAnswer('Thủ đô Hà Nội', undefined)).toBeNull();
  });
});
