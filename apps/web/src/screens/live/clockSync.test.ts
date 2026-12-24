import { betterClock, clockSample } from './clockSync';

describe('độ lệch đồng hồ cho thanh thời gian Phòng Live (SCRUM-406)', () => {
  // Máy chủ đi trước performance.now() đúng 1 000 000 ms; câu hết hạn ở mốc 1 030 000 theo giờ máy chủ.
  const truth = 1_000_000;
  const deadline = 1_030_000;
  const remaining = (offset: number, now: number) => deadline - now - offset;

  it('tính độ lệch theo điểm giữa lượt gửi và lượt nhận', () => {
    expect(clockSample(truth + 150, 100, 200)).toEqual({
      offset: truth,
      rtt: 100,
    });
  });

  it('một lần tải chậm, lệch về một phía không làm thanh thời gian lùi lại', () => {
    const fast = clockSample(truth + 1_050, 1_000, 1_100);
    // Lượt đi nhanh, lượt về chậm 3 giây: mẫu này lệch 1,5 giây.
    const slow = clockSample(truth + 5_010, 5_000, 8_000);
    const kept = betterClock(fast, slow);
    expect(kept).toBe(fast);
    // Ở mốc 8 000 ms, thời gian còn lại phải nhỏ hơn ở mốc 5 000 ms.
    expect(remaining(kept.offset, 8_000)).toBeLessThan(
      remaining(fast.offset, 5_000),
    );
  });

  it('mẫu có khứ hồi ngắn hơn thay mẫu cũ vì sai số nhỏ hơn', () => {
    const first = clockSample(truth + 1_400, 500, 2_500);
    const better = clockSample(truth + 3_040, 3_000, 3_080);
    expect(betterClock(first, better)).toBe(better);
    expect(Math.abs(better.offset - truth)).toBeLessThan(
      Math.abs(first.offset - truth),
    );
  });

  it('chưa có mẫu nào thì nhận mẫu đầu tiên', () => {
    const only = clockSample(truth + 60, 0, 120);
    expect(betterClock(null, only)).toBe(only);
  });
});
