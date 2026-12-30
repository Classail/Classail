import { SPAN, isBlurred, pxPerMm, type Pt, type Quad } from './detect';

/**
 * Quyết định lúc nào tự chụp và nhắc gì trên màn quét (RB-71). Hàm thuần: mỗi khung hình đưa vào một lần, không đụng tới
 * camera hay đồng hồ, nên test được từng tình huống cầm máy.
 */
export type ScanHint =
  /** Chưa thấy đủ bốn mốc. */
  | 'SEARCHING'
  /** Phiếu còn nhỏ trong khung. */
  | 'CLOSER'
  /** Thấy phiếu, chờ máy đứng yên. */
  | 'HOLD'
  /** Đứng yên nhưng chưa đủ nét. */
  | 'FOCUSING'
  /** Vừa chụp xong, chờ đổi tờ khác. */
  | 'NEXT';

export interface ScanFrame {
  /** Toạ độ mốc theo khung hình gốc của camera. */
  quad: Quad | null;
  width: number;
  height: number;
  /** Đo vệt nhoè (mm); chỉ gọi khi máy đã đứng yên vì tốn công hơn tìm mốc. */
  blur: () => number;
  now: number;
}

export interface ScanState {
  last: Quad | null;
  steady: number;
  steadySince: number;
  /** Đang chờ người dùng đổi tờ (đã chụp tờ này). */
  waiting: boolean;
  /** Số khung liên tiếp không thấy phiếu. */
  missing: number;
}

export const initialScan: ScanState = {
  last: null,
  steady: 0,
  steadySince: 0,
  waiting: false,
  missing: 0,
};

/** Số khung đứng yên liên tiếp trước khi chụp (khoảng 0,4 giây). */
const STEADY_FRAMES = 3;
/** Mốc dời ít hơn tỷ lệ này của cạnh dài khung hình thì coi là đứng yên. */
const STEADY_SHIFT = 0.012;
/** Chờ lấy nét tối đa: quá hạn thì vẫn chụp và hỏi người dùng giữ hay chụp lại. */
const FOCUS_WAIT_MS = 3500;
/** Vắng phiếu chừng này khung là đã nhấc tờ cũ ra. */
const GONE_FRAMES = 2;
/** Điểm ảnh mỗi milimét đủ để API đọc chắc ô 5 mm. */
const WANT_PX_PER_MM = 3;

const shift = (a: Quad, b: Quad) =>
  Math.max(...a.map((p: Pt, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));

/** Camera ít điểm ảnh thì chỉ cần phiếu gần đầy khung, không đòi mức không bao giờ đạt được. */
export function minScale(width: number, height: number): number {
  const w = SPAN.w + 28;
  const h = SPAN.h + 28;
  const full = Math.max(
    Math.min(width / w, height / h),
    Math.min(width / h, height / w),
  );
  return Math.min(WANT_PX_PER_MM, full * 0.72);
}

export function stepScan(
  state: ScanState,
  frame: ScanFrame,
): { state: ScanState; hint: ScanHint; capture: boolean; blurred: boolean } {
  const { quad, now } = frame;
  const out = (
    s: ScanState,
    hint: ScanHint,
    capture = false,
    blurred = false,
  ) => ({
    state: s,
    hint,
    capture,
    blurred,
  });

  if (!quad) {
    const missing = state.missing + 1;
    const waiting = state.waiting && missing < GONE_FRAMES;
    return out(
      { ...initialScan, missing, waiting },
      waiting ? 'NEXT' : 'SEARCHING',
    );
  }
  if (state.waiting) return out({ ...state, last: quad, missing: 0 }, 'NEXT');

  const scale = pxPerMm(quad);
  if (scale < minScale(frame.width, frame.height))
    return out({ ...initialScan, last: quad }, 'CLOSER');

  const limit = STEADY_SHIFT * Math.max(frame.width, frame.height);
  const still = !!state.last && shift(state.last, quad) <= limit;
  const steady = still ? state.steady + 1 : 1;
  const steadySince = still ? state.steadySince : now;
  const next: ScanState = {
    last: quad,
    steady,
    steadySince,
    waiting: false,
    missing: 0,
  };
  if (steady < STEADY_FRAMES) return out(next, 'HOLD');

  const blurred = isBlurred(frame.blur(), scale);
  if (blurred && now - steadySince < FOCUS_WAIT_MS)
    return out(next, 'FOCUSING');
  return out({ ...next, waiting: true }, 'NEXT', true, blurred);
}
