import type { Id, IsoDate } from './http';

// Sơ đồ phòng thi, xếp chỗ, mã đề theo chỗ, coi thi (BRD v1.0 BR-19, BR-TEA-19 đến BR-TEA-21, RB-87 đến RB-92).
// Thuần hàm dùng chung web (vẽ sơ đồ, báo lỗi) và API (kiểm tra, xếp chỗ ở máy chủ theo RB-89).

export const ROOM_CELL_TYPES = ['SEAT', 'AISLE', 'EMPTY', 'DISABLED'] as const;
/** Ghế, lối đi, ô trống, ghế không dùng (hỏng, chỗ giám thị) (RB-87). */
export type RoomCellType = (typeof ROOM_CELL_TYPES)[number];

export const ROOM_CELL_LABELS: Record<RoomCellType, string> = {
  SEAT: 'Ghế',
  AISLE: 'Lối đi',
  EMPTY: 'Ô trống',
  DISABLED: 'Ghế không dùng',
};

export const ROOM_LIMITS = {
  nameMaxLength: 60,
  rows: { min: 1, max: 30 },
  cols: { min: 1, max: 30 },
  labelMaxLength: 8,
  titleMaxLength: 120,
  /** Thời lượng buổi thi (phút, RB-88). */
  duration: { min: 5, max: 300 },
  noteMaxLength: 2000,
  incidentMaxLength: 500,
  /** Số vi phạm tối đa của một buổi thi: biên bản in được hết và xuất PDF không giữ máy chủ lâu. */
  maxIncidents: 200,
  /** Mở lại buổi thi đã kết thúc trong bao lâu (RB-91). */
  reopenHours: 24,
} as const;

/** Sơ đồ phòng dạng lưới, ô theo hàng từ trên xuống, trái qua phải. */
export interface RoomLayout {
  rows: number;
  cols: number;
  cells: RoomCellType[];
  /** Nhãn ghế giảng viên đặt (null: dùng nhãn tự động); cùng độ dài với cells. */
  labels: (string | null)[];
  /** Bảng ở phía trên hay dưới sơ đồ; ghế đánh số từ phía bảng. */
  board: 'TOP' | 'BOTTOM';
}

/** Sơ đồ mới: toàn ghế. */
export function blankRoomLayout(rows = 6, cols = 8): RoomLayout {
  return {
    rows,
    cols,
    cells: Array.from({ length: rows * cols }, () => 'SEAT'),
    labels: Array.from({ length: rows * cols }, () => null),
    board: 'TOP',
  };
}

/** Đổi kích thước lưới, giữ ô cũ trong phần còn lại; ô mới là ghế. */
export function resizeRoomLayout(
  layout: RoomLayout,
  rows: number,
  cols: number,
): RoomLayout {
  const cells: RoomCellType[] = [];
  const labels: (string | null)[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const old = r < layout.rows && c < layout.cols ? r * layout.cols + c : -1;
      cells.push(old >= 0 ? layout.cells[old] : 'SEAT');
      labels.push(old >= 0 ? layout.labels[old] : null);
    }
  return { ...layout, rows, cols, cells, labels };
}

/** Hàng thứ i tính từ phía bảng (0 là hàng gần bảng nhất). */
const rowFromBoard = (layout: RoomLayout, r: number) =>
  layout.board === 'TOP' ? r : layout.rows - 1 - r;

const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const rowName = (i: number) =>
  i < 26
    ? ROW_LETTERS[i]
    : `${ROW_LETTERS[Math.floor(i / 26) - 1]}${ROW_LETTERS[i % 26]}`;

/**
 * Nhãn của mọi ô (null với ô không phải ghế, RB-87): nhãn giảng viên đặt, không thì tự động theo hàng từ phía bảng
 * (A, B…) và số thứ tự ghế từ trái qua phải trong hàng (A1, A2…). Ghế không dùng vẫn có nhãn để in sơ đồ.
 */
export function seatLabels(layout: RoomLayout): (string | null)[] {
  const out: (string | null)[] = Array.from(
    { length: layout.cells.length },
    () => null,
  );
  for (let r = 0; r < layout.rows; r++) {
    let n = 0;
    for (let c = 0; c < layout.cols; c++) {
      const i = r * layout.cols + c;
      const t = layout.cells[i];
      if (t !== 'SEAT' && t !== 'DISABLED') continue;
      n++;
      out[i] =
        layout.labels[i]?.trim() || `${rowName(rowFromBoard(layout, r))}${n}`;
    }
  }
  return out;
}

/** Số ghế dùng được (loại SEAT). */
export const usableSeatCount = (layout: RoomLayout) =>
  layout.cells.filter((c) => c === 'SEAT').length;

export interface RoomIssue {
  path: string;
  message: string;
}

/** Kiểm tra sơ đồ phòng theo RB-87; rỗng là hợp lệ. */
export function validateRoom(name: string, layout: RoomLayout): RoomIssue[] {
  const L = ROOM_LIMITS;
  const issues: RoomIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const n = name.trim();
  if (!n || n.length > L.nameMaxLength)
    add('name', `Tên phòng từ 1 đến ${L.nameMaxLength} ký tự.`);
  const okSize = (v: number, lim: { min: number; max: number }) =>
    Number.isInteger(v) && v >= lim.min && v <= lim.max;
  if (!okSize(layout.rows, L.rows) || !okSize(layout.cols, L.cols)) {
    add('size', `Lưới từ 1×1 đến ${L.rows.max}×${L.cols.max} ô.`);
    return issues;
  }
  const total = layout.rows * layout.cols;
  if (layout.cells.length !== total || layout.labels.length !== total) {
    add('cells', 'Số ô không khớp kích thước lưới.');
    return issues;
  }
  if (layout.cells.some((c) => !ROOM_CELL_TYPES.includes(c)))
    add('cells', 'Loại ô không hợp lệ.');
  if (!layout.cells.some((c) => c === 'SEAT'))
    add('cells', 'Sơ đồ cần ít nhất một ghế.');
  const seen = new Map<string, number>();
  seatLabels(layout).forEach((label, i) => {
    if (!label) return;
    if (label.length > L.labelMaxLength)
      add(`labels.${i}`, `Nhãn ghế tối đa ${L.labelMaxLength} ký tự.`);
    const key = label.toUpperCase();
    if (seen.has(key))
      add(`labels.${i}`, `Nhãn "${label}" trùng với ghế khác.`);
    seen.set(key, i);
  });
  return issues;
}

// ---------- Xếp chỗ (RB-89) ----------

/** Nguồn ngẫu nhiên trả số trong [0, 1). */
type Rng = () => number;

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Tên tiếng Việt xếp theo tên rồi họ đệm ("Trần Minh Khoa" theo "Khoa Trần Minh"). */
const nameKey = (name: string) => {
  const parts = name.trim().split(/\s+/);
  const given = parts.pop() ?? '';
  return `${given} ${parts.join(' ')}`.trim();
};

export const SEATING_ORDERS = ['RANDOM', 'STUDENT_ID', 'NAME'] as const;
/** Ngẫu nhiên, theo MSSV tăng dần, theo tên tiếng Việt (tên rồi họ đệm). */
export type SeatingOrder = (typeof SEATING_ORDERS)[number];
export const SEATING_ORDER_LABELS: Record<SeatingOrder, string> = {
  RANDOM: 'Ngẫu nhiên',
  STUDENT_ID: 'Theo MSSV',
  NAME: 'Theo tên',
};

export const SEATING_SPACINGS = ['EVERY', 'ALTERNATE', 'SKIP_ROW'] as const;
/** Mọi ghế, cách một ghế (so le như bàn cờ), cách một hàng. */
export type SeatingSpacing = (typeof SEATING_SPACINGS)[number];
export const SEATING_SPACING_LABELS: Record<SeatingSpacing, string> = {
  EVERY: 'Mọi ghế',
  ALTERNATE: 'Cách một ghế (so le)',
  SKIP_ROW: 'Cách một hàng',
};

/** Thứ tự điền ghế cho một cách giãn cách: theo hàng từ phía bảng, trái qua phải; chỉ ghế dùng được. */
export function seatFillOrder(
  layout: RoomLayout,
  spacing: SeatingSpacing,
): number[] {
  const order: number[] = [];
  for (let k = 0; k < layout.rows; k++) {
    const r = layout.board === 'TOP' ? k : layout.rows - 1 - k;
    if (spacing === 'SKIP_ROW' && k % 2 === 1) continue;
    for (let c = 0; c < layout.cols; c++) {
      const i = r * layout.cols + c;
      if (layout.cells[i] !== 'SEAT') continue;
      if (spacing === 'ALTERNATE' && (k + c) % 2 === 1) continue;
      order.push(i);
    }
  }
  return order;
}

export interface SeatingStudent {
  accountId: Id;
  name: string;
  studentId: string | null;
}

/** Thứ tự sinh viên theo cách xếp. MSSV trống xếp cuối khi theo MSSV. */
export function orderStudents<T extends SeatingStudent>(
  students: readonly T[],
  order: SeatingOrder,
  rng: Rng = Math.random,
): T[] {
  if (order === 'RANDOM') return shuffle(students, rng);
  const byName = (a: T, b: T) =>
    nameKey(a.name).localeCompare(nameKey(b.name), 'vi');
  if (order === 'NAME') return [...students].sort(byName);
  return [...students].sort((a, b) => {
    if (a.studentId && b.studentId)
      return a.studentId.localeCompare(b.studentId) || byName(a, b);
    if (a.studentId) return -1;
    if (b.studentId) return 1;
    return byName(a, b);
  });
}

/**
 * Xếp chỗ (RB-89): trả ghế của từng sinh viên, hoặc số ghế còn thiếu khi không đủ (không xếp).
 */
export function arrangeSeats<T extends SeatingStudent>(
  students: readonly T[],
  layout: RoomLayout,
  order: SeatingOrder,
  spacing: SeatingSpacing,
  rng: Rng = Math.random,
): { seats: Map<Id, number> } | { shortage: number } {
  const fill = seatFillOrder(layout, spacing);
  if (fill.length < students.length)
    return { shortage: students.length - fill.length };
  const seats = new Map<Id, number>();
  orderStudents(students, order, rng).forEach((s, k) =>
    seats.set(s.accountId, fill[k]),
  );
  return { seats };
}

// ---------- Mã đề theo chỗ (RB-90) ----------

/** Ô kề trực tiếp (trên, dưới, trái, phải) trong lưới. */
export function neighborCells(layout: RoomLayout, i: number): number[] {
  const r = Math.floor(i / layout.cols);
  const c = i % layout.cols;
  const out: number[] = [];
  if (r > 0) out.push(i - layout.cols);
  if (r < layout.rows - 1) out.push(i + layout.cols);
  if (c > 0) out.push(i - 1);
  if (c < layout.cols - 1) out.push(i + 1);
  return out;
}

/**
 * Gán mã đề (chỉ số 0..versions-1) cho các ghế có người sao cho hai ghế có người kề nhau không cùng mã (RB-90).
 * Lối đi hay ô trống giữa hai ghế làm chúng không kề. Tô tham lam theo thứ tự ô, chọn mã chưa bị ghế kề dùng và ít
 * người nhận nhất (để các mã được dùng gần đều, kể cả khi giãn cách làm không ai kề ai). Hai mã mà tham lam còn để lại
 * cặp trùng thì dùng tô kiểu bàn cờ (luôn không trùng). Trả số cặp kề còn trùng mã.
 */
export function assignVersions(
  layout: RoomLayout,
  occupied: readonly number[],
  versions: number,
): { versionBySeat: Map<number, number>; conflicts: number } {
  if (versions < 1) return { versionBySeat: new Map(), conflicts: 0 };
  const taken = new Set(occupied);
  const countConflicts = (m: Map<number, number>) => {
    let n = 0;
    for (const i of occupied)
      for (const j of neighborCells(layout, i))
        if (j > i && taken.has(j) && m.get(j) === m.get(i)) n++;
    return n;
  };

  const greedy = new Map<number, number>();
  const used = Array.from({ length: versions }, () => 0);
  for (const i of [...occupied].sort((a, b) => a - b)) {
    const blocked = new Set(
      neighborCells(layout, i)
        .filter((n) => greedy.has(n))
        .map((n) => greedy.get(n) as number),
    );
    const all = Array.from({ length: versions }, (_, v) => v);
    const free = all.filter((v) => !blocked.has(v));
    const pool = free.length ? free : all;
    const v = pool.reduce((best, x) => (used[x] < used[best] ? x : best));
    greedy.set(i, v);
    used[v]++;
  }
  const greedyConflicts = countConflicts(greedy);
  if (versions !== 2 || greedyConflicts === 0)
    return { versionBySeat: greedy, conflicts: greedyConflicts };

  const parity = new Map<number, number>();
  for (const i of occupied)
    parity.set(i, (Math.floor(i / layout.cols) + (i % layout.cols)) % 2);
  return { versionBySeat: parity, conflicts: countConflicts(parity) };
}

// ---------- Coi thi và đối chiếu (RB-91, RB-92) ----------

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
  LATE: 'Đến muộn',
};

export const INCIDENT_ACTIONS = [
  'REMIND',
  'RECORD',
  'SUSPEND',
  'OTHER',
] as const;
export type IncidentAction = (typeof INCIDENT_ACTIONS)[number];
export const INCIDENT_ACTION_LABELS: Record<IncidentAction, string> = {
  REMIND: 'Nhắc nhở',
  RECORD: 'Lập biên bản',
  SUSPEND: 'Đình chỉ',
  OTHER: 'Khác',
};

export type SeatingStatus = 'OPEN' | 'FINISHED';

// ---------- REST ----------

export interface ExamRoomInput {
  name: string;
  layout: RoomLayout;
}

export interface ExamRoomView extends ExamRoomInput {
  id: Id;
  seatCount: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** POST /exam-seatings */
export interface CreateExamSeatingRequest {
  classId: Id;
  roomId: Id;
  title: string;
  paperExamId?: Id | null;
  startsAt?: IsoDate | null;
  durationMin?: number | null;
}

/** PATCH /exam-seatings/{id} */
export interface UpdateExamSeatingRequest {
  title?: string;
  startsAt?: IsoDate | null;
  durationMin?: number | null;
  note?: string;
  /** Thay danh sách dự thi (accountId của sinh viên trong lớp). Người bị bỏ mất ghế. */
  participantIds?: Id[];
}

/** POST /exam-seatings/{id}/arrange */
export interface ArrangeSeatsRequest {
  order: SeatingOrder;
  spacing: SeatingSpacing;
}

/** POST /exam-seatings/{id}/move: chuyển người sang ghế khác; ghế có người thì hai người đổi chỗ. */
export interface MoveSeatRequest {
  accountId: Id;
  seatIndex: number;
}

/** PUT /exam-seatings/{id}/attendance */
export interface AttendanceRequest {
  accountId: Id;
  status: AttendanceStatus | null;
}

/** POST /exam-seatings/{id}/incidents */
export interface CreateIncidentRequest {
  accountId?: Id | null;
  behavior: string;
  action: IncidentAction;
  note?: string;
}

export interface ExamParticipantView {
  accountId: Id;
  name: string;
  studentId: string | null;
  seatIndex: number | null;
  seatLabel: string | null;
  /** Mã đề được gán theo ghế (RB-90), ví dụ "101"; null khi buổi không gắn bài giấy hay chưa xếp. */
  versionCode: string | null;
  attendance: AttendanceStatus | null;
  /** Giờ đến khi đến muộn. */
  arrivedAt: IsoDate | null;
}

export interface ExamIncidentView {
  id: Id;
  accountId: Id | null;
  studentName: string | null;
  at: IsoDate;
  behavior: string;
  action: IncidentAction;
  note: string;
}

export interface ExamSeatingSummary {
  id: Id;
  classId: Id;
  className: string;
  title: string;
  roomName: string;
  paperExamId: Id | null;
  paperExamTitle: string | null;
  startsAt: IsoDate | null;
  durationMin: number | null;
  status: SeatingStatus;
  participantCount: number;
  seatedCount: number;
  createdAt: IsoDate;
}

export interface ExamSeatingDetail extends ExamSeatingSummary {
  layout: RoomLayout;
  order: SeatingOrder | null;
  spacing: SeatingSpacing | null;
  /** Mã đề của bài giấy gắn kèm, theo thứ tự. */
  versionCodes: string[];
  /** Số cặp ghế kề nhau cùng mã đề sau lần gán gần nhất (RB-90). */
  versionConflicts: number;
  note: string;
  finishedAt: IsoDate | null;
  /** Còn mở lại được tới lúc này (RB-91); null khi chưa kết thúc. */
  reopenUntil: IsoDate | null;
  participants: ExamParticipantView[];
  incidents: ExamIncidentView[];
  /** Sinh viên của lớp chưa ở trong danh sách dự thi (để thêm lại). */
  notParticipating: { accountId: Id; name: string; studentId: string | null }[];
}

/** GET /exam-seatings/{id}/reconcile (RB-92). */
export interface SeatingReconcileReport {
  /** Có mặt hay đến muộn mà chưa có phiếu đã xác nhận. */
  presentWithoutSheet: {
    accountId: Id;
    name: string;
    studentId: string | null;
  }[];
  /** Vắng mà có phiếu. */
  absentWithSheet: { accountId: Id; name: string; studentId: string | null }[];
  /** Phiếu có MSSV không thuộc buổi thi nào của bài. */
  sheetsOutsideSeatings: { sheetId: Id; studentId: string | null }[];
  /** Phiếu có mã đề khác mã đề được gán theo ghế. */
  wrongVersion: {
    accountId: Id;
    name: string;
    expected: string;
    actual: string | null;
  }[];
}
