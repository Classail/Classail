import type { AnyQuestionInput } from '@classail/contracts';
import { toQuestionInput } from './quizApi';

describe('toQuestionInput', () => {
  const single: AnyQuestionInput = {
    type: 'SINGLE_CHOICE',
    text: 'Độ phức tạp tìm kiếm trên cây AVL?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
  };

  it('giữ giải thích đáp án của mọi dạng câu khi lưu nháp (RB-103)', () => {
    expect(
      toQuestionInput({ ...single, explanation: 'Cây AVL luôn cân bằng.' }),
    ).toEqual({ ...single, explanation: 'Cây AVL luôn cân bằng.' });
    expect(
      toQuestionInput({
        type: 'TRUE_FALSE',
        text: 'Cây AVL là cây nhị phân tìm kiếm?',
        correct: true,
        explanation: 'Đúng theo định nghĩa.',
      }),
    ).toEqual({
      type: 'TRUE_FALSE',
      text: 'Cây AVL là cây nhị phân tìm kiếm?',
      correct: true,
      explanation: 'Đúng theo định nghĩa.',
    });
  });

  it('bỏ giải thích rỗng, null hoặc chỉ khoảng trắng để API lưu null', () => {
    expect(toQuestionInput({ ...single, explanation: '' })).toEqual(single);
    expect(toQuestionInput({ ...single, explanation: '   ' })).toEqual(single);
    expect(toQuestionInput({ ...single, explanation: null })).toEqual(single);
    expect(toQuestionInput(single)).toEqual(single);
  });

  it('loại id và trường của dạng trước, chỉ giữ trường của dạng đang soạn', () => {
    const q = {
      ...single,
      id: 'q-1',
      correctIndexes: [0, 1],
      explanation: 'Giữ lại',
    } as AnyQuestionInput;
    expect(toQuestionInput(q)).toEqual({ ...single, explanation: 'Giữ lại' });
  });
});
