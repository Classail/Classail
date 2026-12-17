import type { AttemptResult } from '@classail/contracts';
import { resultAnswerText } from './resultAnswer';

type Item = AttemptResult['items'][number];
const labels = { true: 'Đúng', false: 'Sai' };
const item = (over: Partial<Item> & { answer?: unknown }): Item =>
  ({ index: 0, text: 'Câu hỏi', ...over }) as Item;

describe('chữ câu trả lời ở màn kết quả bài tự làm', () => {
  it('câu Đúng/Sai trả số trần không làm vỡ màn hình (lỗi "Cannot use \'in\' operator")', () => {
    expect(
      resultAnswerText(item({ type: 'TRUE_FALSE', answer: 0 }), labels),
    ).toBe('Đúng');
    expect(
      resultAnswerText(item({ type: 'TRUE_FALSE', answer: 1 }), labels),
    ).toBe('Sai');
  });

  it('câu khảo sát trả số trần thì hiện chữ cái', () => {
    expect(resultAnswerText(item({ type: 'POLL', answer: 2 }), labels)).toBe(
      'C',
    );
  });

  it('câu chọn một kiểu cũ chỉ có choice', () => {
    expect(
      resultAnswerText(item({ choice: 1, answer: undefined }), labels),
    ).toBe('B');
    expect(resultAnswerText(item({ choice: null }), labels)).toBe('—');
  });

  it('các dạng câu trả về object', () => {
    expect(
      resultAnswerText(item({ answer: { choices: [0, 1] } }), labels),
    ).toBe('A, B');
    expect(resultAnswerText(item({ answer: { text: 'log n' } }), labels)).toBe(
      'log n',
    );
    expect(
      resultAnswerText(item({ answer: { order: [3, 0, 1, 2] } }), labels),
    ).toBe('4 → 1 → 2 → 3');
    expect(
      resultAnswerText(item({ answer: { matches: [1, null, 0] } }), labels),
    ).toBe('2, —, 1');
    expect(resultAnswerText(item({ answer: { choice: 3 } }), labels)).toBe('D');
  });
});
