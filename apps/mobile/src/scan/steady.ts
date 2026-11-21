// Tự chụp khi máy đứng yên (RB-72): đọc gia tốc kế, máy gần như không rung trong một khoảng ngắn thì chụp. Sau mỗi lần
// chụp phải thấy máy di chuyển (đổi sang phiếu khác) mới tự chụp tiếp, để không chụp lặp cùng một phiếu.

export interface MotionSample {
  /** Độ lớn gia tốc (đơn vị g). */
  x: number;
  y: number;
  z: number;
  /** ms */
  t: number;
}

export const STEADY_WINDOW_MS = 700;
/** Độ lệch chuẩn của độ lớn gia tốc dưới ngưỡng này (g) là đứng yên. */
export const STEADY_THRESHOLD = 0.02;
/** Trên ngưỡng này là đang di chuyển sang phiếu khác. */
export const MOVING_THRESHOLD = 0.08;
export const MIN_GAP_MS = 1500;

const magnitude = (s: MotionSample) =>
  Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z);

/** Độ lệch chuẩn của độ lớn gia tốc trong cửa sổ gần nhất; null khi chưa đủ mẫu phủ cửa sổ. */
export function motionSpread(
  samples: MotionSample[],
  windowMs = STEADY_WINDOW_MS,
): number | null {
  if (samples.length < 2) return null;
  const end = samples[samples.length - 1].t;
  const recent = samples.filter((s) => s.t >= end - windowMs);
  if (recent.length < 5 || end - recent[0].t < windowMs * 0.8) return null;
  const mags = recent.map(magnitude);
  const mean = mags.reduce((a, b) => a + b, 0) / mags.length;
  const variance = mags.reduce((a, b) => a + (b - mean) ** 2, 0) / mags.length;
  return Math.sqrt(variance);
}

export type AutoState = 'armed' | 'waitMove';

/**
 * Máy trạng thái tự chụp. armed: đứng yên đủ lâu thì chụp (shoot = true) và sang waitMove. waitMove: chờ thấy máy di
 * chuyển và đã qua MIN_GAP_MS kể từ lần chụp trước thì về armed.
 */
export function nextAutoState(
  state: AutoState,
  spread: number | null,
  now: number,
  lastShotAt: number,
): { state: AutoState; shoot: boolean } {
  if (state === 'armed') {
    if (
      spread !== null &&
      spread < STEADY_THRESHOLD &&
      now - lastShotAt >= MIN_GAP_MS
    )
      return { state: 'waitMove', shoot: true };
    return { state, shoot: false };
  }
  if (
    spread !== null &&
    spread > MOVING_THRESHOLD &&
    now - lastShotAt >= MIN_GAP_MS
  )
    return { state: 'armed', shoot: false };
  return { state, shoot: false };
}
