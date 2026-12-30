import {
  paperSheetGeometry,
  type PaperSheetLayout,
  type SheetPoint,
} from '@classail/contracts';

/**
 * Tìm tờ phiếu trong khung hình camera để biết lúc nào nên chụp (RB-71). Chỉ là gợi ý cho người cầm máy: đọc MSSV, mã đề,
 * ô tô và chấm điểm vẫn do API làm (paper-exams.recognizer.ts). Chạy nhiều lần mỗi giây nên làm trên ảnh nhỏ và bỏ qua
 * mọi thứ ngoài bốn ô vuông đen ở góc phiếu.
 */

/** Ảnh xám 8 bit, mỗi điểm một byte, theo hàng. */
export interface Gray {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Pt {
  x: number;
  y: number;
}

/** Tâm bốn mốc, theo chiều kim đồng hồ; cạnh 0–1 là cạnh ngắn (đầu hoặc cuối phiếu). */
export type Quad = readonly [Pt, Pt, Pt, Pt];

/** Cạnh dài của ảnh dùng để tìm mốc: đủ để mốc 8 mm còn 5 điểm ảnh trở lên khi phiếu chiếm nửa khung. */
export const DETECT_SIDE = 480;

const geometry = paperSheetGeometry('Q20');
const [TL, TR, , BL] = geometry.fiducials;
/** Khoảng cách tâm mốc theo chiều ngang và dọc của phiếu (mm). Mọi bố cục dùng chung. */
export const SPAN = { w: TR.x - TL.x, h: BL.y - TL.y };
const MARK = geometry.fiducialSize;

export function toGray(image: {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}): Gray {
  const { width, height, data } = image;
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4)
    out[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  return { width, height, data: out };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

interface Mark extends Pt {
  area: number;
}

/** Các khối gần vuông, đặc mực, tối hơn vùng xung quanh. */
function darkSquares(img: Gray): Mark[] {
  const { width: w, height: h, data } = img;
  const side = Math.max(w, h);
  // Ảnh tích phân: trung bình một vùng bất kỳ chỉ tốn bốn phép tra, nên so được với độ sáng quanh từng điểm.
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const r = Math.round(side / 22);
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const total =
        sum[y1 * (w + 1) + x1] -
        sum[y0 * (w + 1) + x1] -
        sum[y1 * (w + 1) + x0] +
        sum[y0 * (w + 1) + x0];
      const mean = total / ((y1 - y0) * (x1 - x0));
      if (data[y * w + x] < mean * 0.72) dark[y * w + x] = 1;
    }
  }
  const marks: Mark[] = [];
  const minArea = (0.007 * side) ** 2;
  const maxSide = 0.09 * side;
  const stack: number[] = [];
  for (let start = 0; start < dark.length; start++) {
    if (!dark[start]) continue;
    dark[start] = 0;
    stack.push(start);
    let area = 0;
    let sx = 0;
    let sy = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    while (stack.length) {
      const i = stack.pop() as number;
      const x = i % w;
      const y = (i - x) / w;
      area++;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x > 0 && dark[i - 1]) stack.push(((dark[i - 1] = 0), i - 1));
      if (x < w - 1 && dark[i + 1]) stack.push(((dark[i + 1] = 0), i + 1));
      if (y > 0 && dark[i - w]) stack.push(((dark[i - w] = 0), i - w));
      if (y < h - 1 && dark[i + w]) stack.push(((dark[i + w] = 0), i + w));
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (
      area >= minArea &&
      bw <= maxSide &&
      bh <= maxSide &&
      bw / bh > 0.5 &&
      bw / bh < 2 &&
      // Vuông xoay 45° chiếm nửa khung bao; chữ và nét kẻ thì thưa hơn.
      area / (bw * bh) >= 0.5
    )
      marks.push({ area, x: sx / area, y: sy / area });
  }
  return marks.sort((a, b) => b.area - a.area).slice(0, 14);
}

/** Độ lệch của bốn khối so với bốn mốc phiếu (0 là khớp hẳn); null khi không thể là phiếu. */
function fit(marks: Mark[]): { score: number; quad: Quad } | null {
  const cx = marks.reduce((s, m) => s + m.x, 0) / 4;
  const cy = marks.reduce((s, m) => s + m.y, 0) / 4;
  let p = [...marks].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [p[i], p[(i + 1) % 4], p[(i + 2) % 4]];
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return null;
  }
  const side = (i: number) => dist(p[i], p[(i + 1) % 4]);
  if (side(0) + side(2) > side(1) + side(3)) p = [p[1], p[2], p[3], p[0]];
  const [s0, s1, s2, s3] = [side(0), side(1), side(2), side(3)];
  const skew = Math.abs(Math.log(s0 / s2)) + Math.abs(Math.log(s1 / s3));
  const ratio = Math.abs(
    Math.log((s1 + s3) / (s0 + s2)) - Math.log(SPAN.h / SPAN.w),
  );
  if (skew > 0.5 || ratio > 0.35) return null;
  // Cỡ từng mốc so với hai cạnh kề nó: loại chữ, ô tô, mã QR ở trong phiếu.
  let size = 0;
  for (let i = 0; i < 4; i++) {
    const short = i < 2 ? s0 : s2;
    const long = i === 1 || i === 2 ? s1 : s3;
    const expected = MARK * ((short / SPAN.w + long / SPAN.h) / 2);
    const off = Math.abs(Math.log(Math.sqrt(p[i].area) / expected));
    if (off > 0.5) return null;
    size += off;
  }
  return {
    score: skew + 2 * ratio + size,
    quad: p.map(({ x, y }) => ({ x, y })) as unknown as Quad,
  };
}

/** Cả ô 8 mm quanh từng mốc phải kín mực: loại trường hợp ghép nhầm ô tô tròn khi một góc phiếu bị che hay ra ngoài khung. */
function solidMarks(img: Gray, q: Quad): boolean {
  const toPx = project(q);
  return geometry.fiducials.every((c) => {
    let paper = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 2 * Math.PI;
      const p = toPx({
        x: c.x + MARK * 0.95 * Math.cos(a),
        y: c.y + MARK * 0.95 * Math.sin(a),
      });
      paper = Math.max(paper, pixel(img, p.x, p.y));
    }
    let ink = 0;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const p = toPx({ x: c.x + i * 1.4, y: c.y + j * 1.4 });
        if (pixel(img, p.x, p.y) < paper * 0.65) ink++;
      }
    return ink >= 21;
  });
}

/** Bốn mốc của phiếu trong ảnh; null khi không thấy đủ. Toạ độ theo ảnh đưa vào. */
export function findSheet(img: Gray): Quad | null {
  const marks = darkSquares(img);
  let best: { score: number; quad: Quad } | null = null;
  const n = marks.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++) {
          const hit = fit([marks[a], marks[b], marks[c], marks[d]]);
          if (
            hit &&
            (!best || hit.score < best.score) &&
            solidMarks(img, hit.quad)
          )
            best = hit;
        }
  return best?.quad ?? null;
}

export const scaleQuad = (q: Quad, k: number): Quad =>
  q.map((p) => ({ x: p.x * k, y: p.y * k })) as unknown as Quad;

/** Số điểm ảnh trên mỗi milimét phiếu, lấy trung bình hai chiều. */
export const pxPerMm = (q: Quad) =>
  ((dist(q[0], q[1]) + dist(q[2], q[3])) / (2 * SPAN.w) +
    (dist(q[1], q[2]) + dist(q[3], q[0])) / (2 * SPAN.h)) /
  2;

/** Phép chiếu từ milimét trên phiếu sang điểm ảnh, theo bốn mốc. */
export function project(q: Quad): (mm: SheetPoint) => Pt {
  // Hình vuông đơn vị sang tứ giác (Heckbert 1989), rồi đổi milimét sang hình vuông đơn vị.
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  return (mm) => {
    const u = (mm.x - TL.x) / SPAN.w;
    const v = (mm.y - TL.y) / SPAN.h;
    const w = g * u + h * v + 1;
    return {
      x: (a * u + b * v + p0.x) / w,
      y: (d * u + e * v + p0.y) / w,
    };
  };
}

function pixel(img: Gray, x: number, y: number): number {
  if (x < 0 || y < 0 || x > img.width - 1 || y > img.height - 1) return 255;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, img.width - 1);
  const y1 = Math.min(y0 + 1, img.height - 1);
  const fx = x - x0;
  const fy = y - y0;
  const { data, width } = img;
  return (
    (data[y0 * width + x0] * (1 - fx) + data[y0 * width + x1] * fx) * (1 - fy) +
    (data[y1 * width + x0] * (1 - fx) + data[y1 * width + x1] * fx) * fy
  );
}

/**
 * Bề rộng vệt nhoè ở mép bốn mốc, tính bằng milimét trên phiếu. Mép in là đường sắc nên vệt nhoè đo được là do lấy nét
 * hay rung tay, không phụ thuộc nội dung phiếu hay loại máy. `q` theo toạ độ của `img`.
 */
export function blurMm(img: Gray, q: Quad): number {
  const toPx = project(q);
  const scale = pxPerMm(q);
  const step = 0.5 / scale;
  let total = 0;
  for (const c of geometry.fiducials) {
    let worst = 0;
    for (const vertical of [false, true]) {
      const line: number[] = [];
      for (let t = -MARK * 0.8; t <= MARK * 0.8; t += step) {
        const p = toPx(
          vertical ? { x: c.x, y: c.y + t } : { x: c.x + t, y: c.y },
        );
        line.push(pixel(img, p.x, p.y));
      }
      const sorted = [...line].sort((x, y) => x - y);
      const contrast =
        sorted[Math.floor(sorted.length * 0.95)] -
        sorted[Math.floor(sorted.length * 0.05)];
      let slope = 1;
      // Hai điểm lấy mẫu cách nhau 1 điểm ảnh.
      for (let i = 2; i < line.length; i++)
        slope = Math.max(slope, Math.abs(line[i] - line[i - 2]));
      worst = Math.max(worst, contrast / slope);
    }
    total += worst / scale;
  }
  return total / 4;
}

/** Vệt nhoè từ mức này trở lên thì ô tô 5 mm bắt đầu lẫn vào nhau; ảnh ít điểm thì không đòi sắc hơn 2,5 điểm ảnh. */
export const isBlurred = (blur: number, scale: number) =>
  blur > Math.max(1.1, 2.5 / scale);

/**
 * Các ô đang tô trên phiếu, để biết ảnh vừa chụp có phải đúng tờ trước không. Không dùng để chấm: chiều trên dưới và ô
 * mờ không quan trọng, chỉ cần cùng một tờ thì cho cùng kết quả.
 */
export function markedCells(
  img: Gray,
  q: Quad,
  layout: PaperSheetLayout,
): string {
  const g = paperSheetGeometry(layout);
  const toPx = project(q);
  let out = '';
  for (const c of [
    ...g.studentId.flat(),
    ...g.versionCode.flat(),
    ...g.answers.flat(),
  ]) {
    let paper = 0;
    let ink = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 2 * Math.PI;
      const ring = toPx({
        x: c.x + 3.2 * Math.cos(a),
        y: c.y + 3.2 * Math.sin(a),
      });
      const inner = toPx({
        x: c.x + 1.1 * Math.cos(a),
        y: c.y + 1.1 * Math.sin(a),
      });
      paper = Math.max(paper, pixel(img, ring.x, ring.y));
      ink += pixel(img, inner.x, inner.y) / 8;
    }
    out += ink < paper * 0.65 ? '1' : '0';
  }
  return out;
}

const DIGITS = 10;
const ID_CELLS = geometry.studentId.length * DIGITS;

/** Lưới MSSV (đứng đầu chuỗi của `markedCells`) tô đủ: mỗi cột đúng một chữ số. */
function idFilled(cells: string): boolean {
  for (let i = 0; i < ID_CELLS; i += DIGITS)
    if (cells.slice(i, i + DIGITS).split('1').length !== 2) return false;
  return true;
}

/**
 * Hai lần chụp có cùng một tờ phiếu không: lệch tối đa một ô (một ô mờ đọc lúc được lúc không). Phải tô đủ MSSV mới kết
 * luận được: phiếu in sẵn tên để MSSV ở mã QR, nên hai sinh viên làm bài giống nhau có các ô tô y hệt. Không chắc thì cứ
 * chụp, API báo trùng MSSV nếu đúng là một tờ.
 */
export function sameSheet(a: string | null, b: string | null): boolean {
  if (!a || !b || a.length !== b.length || !idFilled(a) || !idFilled(b))
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff <= 1;
}

/** Khung cắt quanh tờ phiếu (kèm lề) để ảnh gửi đi không có mặt bàn và phiếu chiếm trọn ảnh. */
export function sheetCrop(
  q: Quad,
  frame: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  const toPx = project(q);
  const m = 6;
  const corners = [
    toPx({ x: -m, y: -m }),
    toPx({ x: 210 + m, y: -m }),
    toPx({ x: 210 + m, y: 297 + m }),
    toPx({ x: -m, y: 297 + m }),
  ];
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))));
  const x1 = Math.min(
    frame.width,
    Math.ceil(Math.max(...corners.map((c) => c.x))),
  );
  const y1 = Math.min(
    frame.height,
    Math.ceil(Math.max(...corners.map((c) => c.y))),
  );
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
