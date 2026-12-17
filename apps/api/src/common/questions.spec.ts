import { gradeAnswer, type AnyQuestionInput } from '@classail/contracts';
import {
  shuffledIndexes,
  toQuestionData,
  toQuestionForPlayer,
  toQuestionInput,
  toQuestionSnapshot,
  type QuestionRow,
} from './questions';

/** Lưu xuống rồi đọc lên như repository: QuestionData → QuestionRow. */
const roundTrip = (input: AnyQuestionInput): QuestionRow => {
  const data = toQuestionData(input);
  return { ...data, details: data.details as QuestionRow['details'] };
};

// "Ngẫu nhiên" cố định: luôn chọn 0 → hoán vị xoay vòng, đủ để kiểm tra thứ tự hiện khác thứ tự đúng.
const fixedRandom = () => 0;

describe('common/questions', () => {
  it('trộn lại nếu lần đầu vẫn giữ nguyên thứ tự gốc', () => {
    const random = jest
      .fn(() => 0)
      .mockReturnValueOnce(2)
      .mockReturnValueOnce(1);
    const order = shuffledIndexes(3, random);
    expect(order).not.toEqual([0, 1, 2]);
    expect([...order].sort()).toEqual([0, 1, 2]);
    expect(random).toHaveBeenCalledTimes(4);
  });
  it.each([0, 1])('không trộn lại vô hạn với %i phần tử', (size) => {
    const random = jest.fn(() => 0);
    expect(shuffledIndexes(size, random)).toEqual(
      Array.from({ length: size }, (_, index) => index),
    );
    expect(random).not.toHaveBeenCalled();
  });
  const inputs: AnyQuestionInput[] = [
    {
      type: 'SINGLE_CHOICE',
      text: 'Câu một đáp án',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 2,
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Nhiều đáp án',
      options: ['A', 'B', 'C', 'D'],
      correctIndexes: [3, 0],
    },
    { type: 'TRUE_FALSE', text: 'Đúng hay sai', correct: false },
    {
      type: 'FILL_IN',
      text: 'Điền',
      acceptedAnswers: ['Hà Nội', 'HN'],
      caseSensitive: false,
      ignoreDiacritics: true,
      ignoreWhitespace: false,
      numeric: false,
    },
    { type: 'ORDERING', text: 'Sắp xếp', items: ['Một', 'Hai', 'Ba'] },
    {
      type: 'MATCHING',
      text: 'Ghép',
      pairs: [
        { left: 'CSC10001', right: 'Nhập môn lập trình' },
        { left: 'CSC10004', right: 'Cấu trúc dữ liệu' },
        { left: 'CSC10006', right: 'Cơ sở dữ liệu' },
      ],
    },
    { type: 'POLL', text: 'Khảo sát', options: ['Có', 'Không'] },
    { type: 'OPEN_ENDED', text: 'Cảm nhận', maxLength: 300 },
  ];

  it.each(inputs.map((i) => [i.type, i] as const))(
    '%s: lưu rồi đọc lại ra đúng nội dung soạn',
    (_type, input) => {
      const back = toQuestionInput(roundTrip(input));
      if (input.type === 'MULTIPLE_CHOICE')
        expect(back).toEqual({ ...input, correctIndexes: [0, 3] });
      else expect(back).toEqual(input);
    },
  );

  it('câu cũ (SINGLE_CHOICE, details null) chụp ra đúng dạng QuestionSnapshot cũ, không thêm type', () => {
    const row: QuestionRow = {
      type: 'SINGLE_CHOICE',
      text: 'Chiều cao cây AVL?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
      details: null,
    };
    expect(toQuestionSnapshot(row)).toEqual({
      text: 'Chiều cao cây AVL?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
    });
  });

  it('lưu, chụp và trả giải thích; không gửi giải thích cho người làm', () => {
    const input: AnyQuestionInput = {
      type: 'SINGLE_CHOICE',
      text: 'Câu hỏi có giải thích',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 1,
      explanation: '  Vì đáp án B đúng.  ',
    };
    const row = roundTrip(input);
    const snapshot = toQuestionSnapshot(row, fixedRandom);
    const player = toQuestionForPlayer(snapshot, 0);

    expect(row.explanation).toBe('Vì đáp án B đúng.');
    expect(snapshot.explanation).toBe('Vì đáp án B đúng.');
    expect(player).not.toHaveProperty('explanation');
  });

  it('câu gửi người làm không có đáp án ở mọi dạng (RB-16)', () => {
    for (const input of inputs) {
      const player = toQuestionForPlayer(
        toQuestionSnapshot(roundTrip(input), fixedRandom),
        0,
      );
      const json = JSON.stringify(player);
      expect(json).not.toMatch(
        /correct|accepted|displayOrder|rightOrder|rights/i,
      );
    }
  });

  it('sắp xếp: người làm thấy thứ tự đã trộn, trả lời đúng theo vị trí trên màn hình thì CORRECT', () => {
    const snapshot = toQuestionSnapshot(roundTrip(inputs[4]), fixedRandom);
    const player = toQuestionForPlayer(snapshot, 4);
    if (player.type !== 'ORDERING') throw new Error('sai dạng');
    expect(player.items).not.toEqual(['Một', 'Hai', 'Ba']);
    const order = ['Một', 'Hai', 'Ba'].map((item) =>
      player.items.indexOf(item),
    );
    expect(gradeAnswer(snapshot, { order })).toBe('CORRECT');
  });

  it('ghép cặp: vế phải đã trộn, ghép đúng theo vị trí trên màn hình thì CORRECT', () => {
    const snapshot = toQuestionSnapshot(roundTrip(inputs[5]), fixedRandom);
    const player = toQuestionForPlayer(snapshot, 5);
    if (player.type !== 'MATCHING') throw new Error('sai dạng');
    const matches = [
      'Nhập môn lập trình',
      'Cấu trúc dữ liệu',
      'Cơ sở dữ liệu',
    ].map((right) => player.right.indexOf(right));
    expect(gradeAnswer(snapshot, { matches })).toBe('CORRECT');
  });

  it('shuffledIndexes trả một hoán vị đủ phần tử', () => {
    const order = shuffledIndexes(6);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
