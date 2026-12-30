import type { Quad } from './detect';
import { initialScan, minScale, stepScan, type ScanState } from './autoCapture';

const W = 1080;
const H = 1920;
/** Phiếu dựng thẳng, `k` điểm ảnh mỗi milimét, dời `dx`. */
const sheet = (k: number, dx = 0): Quad => [
  { x: 80 + dx, y: 200 },
  { x: 80 + dx + 182 * k, y: 200 },
  { x: 80 + dx + 182 * k, y: 200 + 269 * k },
  { x: 80 + dx, y: 200 + 269 * k },
];

function run(
  frames: { quad: Quad | null; blur?: number }[],
  from: ScanState = initialScan,
) {
  let state = from;
  let now = 0;
  const hints: string[] = [];
  const captures: { at: number; blurred: boolean }[] = [];
  frames.forEach((f, i) => {
    const r = stepScan(state, {
      quad: f.quad,
      width: W,
      height: H,
      blur: () => f.blur ?? 0.4,
      now: (now += 130),
    });
    state = r.state;
    hints.push(r.hint);
    if (r.capture) captures.push({ at: i, blurred: r.blurred });
  });
  return { state, hints, captures };
}
const times = <T>(n: number, v: T) => Array.from({ length: n }, () => v);

describe('stepScan', () => {
  it('đứng yên đủ lâu thì chụp đúng một lần, rồi chờ đổi tờ', () => {
    const r = run(times(20, { quad: sheet(4.5) }));
    expect(r.captures).toEqual([{ at: 2, blurred: false }]);
    expect(r.hints.at(-1)).toBe('NEXT');
  });

  it('đang di chuyển thì không chụp', () => {
    const r = run(
      Array.from({ length: 12 }, (_, i) => ({ quad: sheet(4.5, i * 40) })),
    );
    expect(r.captures).toEqual([]);
    expect(new Set(r.hints)).toEqual(new Set(['HOLD']));
  });

  it('phiếu ở xa thì nhắc lại gần', () => {
    const r = run(times(6, { quad: sheet(2) }));
    expect(r.captures).toEqual([]);
    expect(r.hints.at(-1)).toBe('CLOSER');
  });

  it('nhấc tờ cũ ra rồi đặt tờ mới thì chụp tiếp', () => {
    const r = run([
      ...times(5, { quad: sheet(4.5) }),
      ...times(3, { quad: null }),
      ...times(5, { quad: sheet(4.5) }),
    ]);
    expect(r.captures).toHaveLength(2);
  });

  it('mất dấu đúng một khung (loé sáng) không tính là đã đổi tờ', () => {
    const r = run([
      ...times(5, { quad: sheet(4.5) }),
      { quad: null },
      ...times(8, { quad: sheet(4.5) }),
    ]);
    expect(r.captures).toHaveLength(1);
  });

  it('chưa nét thì chờ, nét lại thì chụp', () => {
    const r = run([
      ...times(8, { quad: sheet(4.5), blur: 3 }),
      { quad: sheet(4.5), blur: 0.4 },
    ]);
    expect(r.hints[5]).toBe('FOCUSING');
    expect(r.captures).toEqual([{ at: 8, blurred: false }]);
  });

  it('không lấy nét được thì vẫn chụp và báo ảnh mờ để hỏi lại', () => {
    const r = run(times(40, { quad: sheet(4.5), blur: 3 }));
    expect(r.captures).toHaveLength(1);
    expect(r.captures[0].blurred).toBe(true);
  });
});

describe('minScale', () => {
  it('camera ít điểm ảnh không bị đòi mức không đạt được', () => {
    expect(minScale(1080, 1920)).toBe(3);
    // Webcam 640×480, phiếu dựng dọc: tối đa 1,6 điểm mỗi milimét.
    expect(minScale(640, 480)).toBeLessThan(480 / 297);
  });
});
