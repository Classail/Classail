import {
  MIN_GAP_MS,
  motionSpread,
  nextAutoState,
  type MotionSample,
} from './steady';

const still = (from: number, n: number, z = 1): MotionSample[] =>
  Array.from({ length: n }, (_, i) => ({
    x: 0,
    y: 0,
    z: z + (i % 2 ? 0.001 : -0.001),
    t: from + i * 50,
  }));
const shaky = (from: number, n: number): MotionSample[] =>
  Array.from({ length: n }, (_, i) => ({
    x: 0,
    y: 0,
    z: i % 2 ? 1.3 : 0.7,
    t: from + i * 50,
  }));

describe('motionSpread', () => {
  it('chưa đủ mẫu phủ cửa sổ thì chưa kết luận', () => {
    expect(motionSpread(still(0, 3))).toBeNull();
  });

  it('máy đứng yên cho độ lệch rất nhỏ, máy rung cho độ lệch lớn', () => {
    expect(motionSpread(still(0, 20)) as number).toBeLessThan(0.01);
    expect(motionSpread(shaky(0, 20)) as number).toBeGreaterThan(0.01);
  });
});

describe('nextAutoState', () => {
  it('đứng yên và đủ khoảng cách với lần chụp trước thì chụp, rồi chờ máy di chuyển', () => {
    expect(nextAutoState('armed', 0.005, 10_000, 0)).toEqual({
      state: 'waitMove',
      shoot: true,
    });
  });

  it('vừa chụp xong thì không chụp lặp dù vẫn đứng yên', () => {
    expect(nextAutoState('waitMove', 0.005, 10_000, 9_000)).toEqual({
      state: 'waitMove',
      shoot: false,
    });
    expect(
      nextAutoState('armed', 0.005, 10_000, 10_000 - MIN_GAP_MS + 1).shoot,
    ).toBe(false);
  });

  it('thấy máy di chuyển sang phiếu khác thì sẵn sàng chụp tiếp', () => {
    expect(nextAutoState('waitMove', 0.2, 20_000, 10_000)).toEqual({
      state: 'armed',
      shoot: false,
    });
  });
});
