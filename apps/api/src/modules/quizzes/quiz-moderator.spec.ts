import {
  moderationText,
  normalizeModeration,
  QuizModeratorError,
} from './quiz-moderator';

describe('quiz-moderator (F53, RB-99)', () => {
  it('normalizeModeration: an toàn thì bỏ nhóm', () => {
    expect(
      normalizeModeration({
        verdict: 'SAFE',
        categories: ['HATE'],
        reason: '',
      }),
    ).toEqual({ verdict: 'SAFE', categories: [], reason: '' });
  });

  it('normalizeModeration: nghi ngờ bỏ nhóm lạ, không có nhóm thì OTHER', () => {
    expect(
      normalizeModeration({
        verdict: 'SUSPICIOUS',
        categories: ['HATE', 'LẠ', 'HATE'],
        reason: 'Câu 2',
      }),
    ).toEqual({ verdict: 'SUSPICIOUS', categories: ['HATE'], reason: 'Câu 2' });
    expect(
      normalizeModeration({ verdict: 'SUSPICIOUS', categories: [] }).categories,
    ).toEqual(['OTHER']);
  });

  it('normalizeModeration: sai định dạng thì INVALID_OUTPUT', () => {
    expect(() => normalizeModeration({ verdict: 'MAYBE' })).toThrow(
      QuizModeratorError,
    );
    expect(() => normalizeModeration(null)).toThrow(QuizModeratorError);
  });

  it('moderationText: chỉ nội dung quiz, đánh chữ cái lựa chọn', () => {
    const text = moderationText({
      title: 'Cây AVL',
      description: '',
      questions: [{ text: 'Độ cao?', options: ['1', '2'] }],
    });
    expect(text).toBe(
      'Tên quiz: Cây AVL\nMô tả: (không có)\nCâu 1: Độ cao?\n  A. 1\n  B. 2',
    );
  });

  it('moderationText: cắt bớt khi quá dài', () => {
    const text = moderationText({
      title: 'x',
      description: 'a'.repeat(40_000),
      questions: [],
    });
    expect(text.endsWith('(đã cắt bớt phần cuối)')).toBe(true);
    expect(text.length).toBeLessThan(31_000);
  });
});
