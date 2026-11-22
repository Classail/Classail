// Đồng hồ phòng thi trình chiếu (BRD v1.0 BR-TEA-22, RB-93). Chạy theo đồng hồ máy trình chiếu, không gọi máy chủ,
// không dùng làm căn cứ hạn nộp. Thuần hàm để test được.

export const EXAM_CLOCK_LIMITS = {
  titleMaxLength: 120,
  roomMaxLength: 60,
  /** Thời lượng thi (phút), như buổi thi (RB-88). */
  duration: { min: 5, max: 300 },
  /** Cộng thêm giờ một lần (phút). */
  extra: { min: 1, max: 60 },
  /** Các mốc nhắc (phút còn lại). */
  alerts: { max: 5 },
} as const;

/** Mốc nhắc mặc định: còn 15 và 5 phút (RB-93). */
export const EXAM_CLOCK_DEFAULT_ALERTS: readonly number[] = [15, 5];

/** Lời nhắc hiện chữ lớn trong bao lâu sau khi qua mốc. */
export const EXAM_CLOCK_ALERT_MS = 60_000;

export interface ExamClockConfig {
  title: string;
  room: string;
  /** Giờ bắt đầu, mili giây từ epoch. */
  startAt: number;
  durationMin: number;
  /** Tổng số phút đã cộng thêm. */
  extraMin: number;
  /** Phút còn lại cần nhắc, ví dụ [15, 5]. */
  alerts: number[];
}

export type ExamClockPhase = 'BEFORE' | 'RUNNING' | 'ENDED';

export interface ExamClockState {
  phase: ExamClockPhase;
  /** Giờ thu bài (đã gồm giờ cộng thêm), mili giây từ epoch. */
  endAt: number;
  /** Trước giờ thi: còn bao lâu tới giờ bắt đầu; đang thi: còn bao lâu tới giờ thu bài; hết giờ: 0. */
  remainingMs: number;
  /** Phần đã trôi qua của tổng thời gian thi, 0 đến 1. */
  progress: number;
  /** Mốc nhắc đang hiện (phút), hoặc null. */
  alert: number | null;
}

const MIN = 60_000;

/** Trạng thái đồng hồ tại thời điểm `now` (mili giây từ epoch). */
export function examClock(now: number, cfg: ExamClockConfig): ExamClockState {
  const total = (cfg.durationMin + cfg.extraMin) * MIN;
  const endAt = cfg.startAt + total;
  if (now < cfg.startAt)
    return {
      phase: 'BEFORE',
      endAt,
      remainingMs: cfg.startAt - now,
      progress: 0,
      alert: null,
    };
  if (now >= endAt)
    return { phase: 'ENDED', endAt, remainingMs: 0, progress: 1, alert: null };
  const remainingMs = endAt - now;
  // Mốc vừa qua trong vòng EXAM_CLOCK_ALERT_MS; nhiều mốc cùng lúc thì lấy mốc nhỏ nhất.
  const alert =
    [...cfg.alerts]
      .sort((a, b) => a - b)
      .find((m) => {
        const passedFor = m * MIN - remainingMs;
        return passedFor >= 0 && passedFor < EXAM_CLOCK_ALERT_MS;
      }) ?? null;
  return {
    phase: 'RUNNING',
    endAt,
    remainingMs,
    progress: (now - cfg.startAt) / total,
    alert,
  };
}

/** Thời lượng dạng "1:05:09" hoặc "45:09" (làm tròn lên tới giây để không hiện 0:00 khi còn vài phần giây). */
export function formatClockDuration(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Kiểm tra cấu hình trước khi chiếu; trả lỗi tiếng Việt theo trường, rỗng khi hợp lệ. */
export function validateExamClock(
  cfg: Pick<ExamClockConfig, 'title' | 'room' | 'durationMin' | 'alerts'>,
): Partial<Record<'title' | 'room' | 'durationMin' | 'alerts', string>> {
  const errors: Partial<
    Record<'title' | 'room' | 'durationMin' | 'alerts', string>
  > = {};
  const L = EXAM_CLOCK_LIMITS;
  if (cfg.title.trim().length > L.titleMaxLength)
    errors.title = `Tên bài tối đa ${L.titleMaxLength} ký tự.`;
  if (cfg.room.trim().length > L.roomMaxLength)
    errors.room = `Tên phòng tối đa ${L.roomMaxLength} ký tự.`;
  if (
    !Number.isInteger(cfg.durationMin) ||
    cfg.durationMin < L.duration.min ||
    cfg.durationMin > L.duration.max
  )
    errors.durationMin = `Thời lượng từ ${L.duration.min} đến ${L.duration.max} phút.`;
  if (
    cfg.alerts.length > L.alerts.max ||
    cfg.alerts.some(
      (m) => !Number.isInteger(m) || m < 1 || m >= cfg.durationMin,
    )
  )
    errors.alerts = `Tối đa ${L.alerts.max} mốc, mỗi mốc là số phút còn lại, nhỏ hơn thời lượng.`;
  return errors;
}
