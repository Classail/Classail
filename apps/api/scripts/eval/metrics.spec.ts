import {
  characterErrorRate,
  compareBubbles,
  deviationStats,
  groupBy,
  levenshtein,
  normalizeText,
} from './metrics';

describe('metrics (F31)', () => {
  it('levenshtein và CER theo ký tự tiếng Việt, sau chuẩn hoá', () => {
    expect(levenshtein('bảng băm', 'bảng bam')).toBe(1);
    expect(normalizeText('  Bảng\n  băm ')).toBe('bảng băm');
    // Tổ hợp dấu rời (NFD) và dựng sẵn (NFC) coi là một.
    expect(characterErrorRate('băm', 'băm')).toBe(0);
    expect(characterErrorRate('dò tuyến tính', 'dò tuyến tinh')).toBeCloseTo(
      1 / 13,
    );
    expect(characterErrorRate('', '')).toBe(0);
    expect(characterErrorRate('', 'x')).toBe(1);
  });

  it('compareBubbles: đúng, bỏ sót, tô thừa, ô mờ, lỗi im lặng', () => {
    const c = compareBubbles(
      [[0], [2], []],
      {
        marks: [[0], [1], []],
        ambiguous: [
          [false, false, false, false],
          [],
          [false, false, false, true],
        ],
      },
      4,
      false,
    );
    expect(c).toEqual({
      total: 12,
      correct: 9,
      missed: 1,
      falseMarks: 1,
      ambiguous: 1,
      silentErrors: 2,
    });
    expect(
      compareBubbles([[2]], { marks: [[1]], ambiguous: [] }, 4, true)
        .silentErrors,
    ).toBe(0);
  });

  it('deviationStats: MAE, độ lệch có dấu, tỷ lệ trong 0,25 và 0,5', () => {
    const s = deviationStats([
      { truth: 2, guess: 2 },
      { truth: 2, guess: 2.25 },
      { truth: 3, guess: 2.5 },
      { truth: 1, guess: 2 },
    ]);
    expect(s.mae).toBeCloseTo(0.4375);
    expect(s.bias).toBeCloseTo(0.1875);
    expect(s.maxAbs).toBe(1);
    expect(s.within025).toBe(0.5);
    expect(s.within05).toBe(0.75);
    expect(deviationStats([]).n).toBe(0);
  });

  it('groupBy giữ thứ tự gặp', () => {
    const g = groupBy(['a1', 'b1', 'a2'], (s) => s[0]);
    expect([...g.keys()]).toEqual(['a', 'b']);
    expect(g.get('a')).toEqual(['a1', 'a2']);
  });
});
