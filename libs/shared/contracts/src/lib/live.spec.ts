import { speedPoints } from './live';

describe('speedPoints (RB-110)', () => {
  it('ví dụ của BRD: câu 30 giây, đúng ở giây 6 được 90, ở giây 30 được 50', () => {
    expect(speedPoints(6_000, 30)).toBe(90);
    expect(speedPoints(30_000, 30)).toBe(50);
  });

  it('trả lời ngay được trọn điểm', () => {
    expect(speedPoints(0, 30)).toBe(100);
  });

  it('kẹp t trong [0, T]: lệch giờ âm hay quá hạn không ra ngoài 50 đến 100', () => {
    expect(speedPoints(-500, 30)).toBe(100);
    expect(speedPoints(45_000, 30)).toBe(50);
  });

  it('làm tròn tới số nguyên gần nhất', () => {
    // 100 × (1 − 0,5 × 10/30) = 83,33…
    expect(speedPoints(10_000, 30)).toBe(83);
  });

  it('thời lượng không hợp lệ thì giữ điểm gốc', () => {
    expect(speedPoints(5_000, 0)).toBe(100);
  });
});
