// Các phép xử lý ảnh thuần TypeScript cho phần nhận dạng phiếu (F22, ADR-0005). Làm việc trên ảnh xám 8 bit
// (Uint8Array, mỗi điểm một byte, theo hàng). Không phụ thuộc thư viện ảnh: sharp chỉ dùng để đọc và thu nhỏ ảnh.

export interface GrayImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Point {
  x: number;
  y: number;
}

/** Ma trận 3×3 theo hàng: [h0..h8], ảnh của (x, y) là ((h0x+h1y+h2)/w, (h3x+h4y+h5)/w), w = h6x+h7y+h8. */
export type Homography = number[];

/** Giải hệ tuyến tính n×n bằng khử Gauss có chọn trụ. Trả null khi suy biến. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++)
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Phép biến đổi phối cảnh đưa 4 điểm `from` tới 4 điểm `to` (thuật toán DLT, h8 = 1). */
export function homographyFrom(from: Point[], to: Point[]): Homography | null {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(a, b);
  return h ? [...h, 1] : null;
}

export function applyHomography(h: Homography, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return {
    x: (h[0] * p.x + h[1] * p.y + h[2]) / w,
    y: (h[3] * p.x + h[4] * p.y + h[5]) / w,
  };
}

/** Giá trị xám tại điểm thực (nội suy song tuyến); ngoài ảnh trả 255 (coi như giấy trắng). */
export function sample(img: GrayImage, x: number, y: number): number {
  if (x < 0 || y < 0 || x > img.width - 1 || y > img.height - 1) return 255;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, img.width - 1);
  const y1 = Math.min(y0 + 1, img.height - 1);
  const fx = x - x0;
  const fy = y - y0;
  const d = img.data;
  const w = img.width;
  const top = d[y0 * w + x0] * (1 - fx) + d[y0 * w + x1] * fx;
  const bottom = d[y1 * w + x0] * (1 - fx) + d[y1 * w + x1] * fx;
  return top * (1 - fy) + bottom * fy;
}

/**
 * Ngưỡng thích nghi theo trung bình vùng (ảnh tích phân): điểm tối hơn trung bình vùng `window` × (1 - k) là 1.
 * Chịu được ánh sáng không đều khi chụp bằng điện thoại.
 */
export function adaptiveThreshold(
  img: GrayImage,
  window: number,
  k = 0.2,
): Uint8Array {
  const { width: w, height: h, data } = img;
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      rowSum += data[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] =
        integral[y * (w + 1) + x + 1] + rowSum;
    }
  }
  const half = Math.max(1, Math.floor(window / 2));
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h - 1, y + half);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w - 1, x + half);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (w + 1) + x1 + 1] -
        integral[y0 * (w + 1) + x1 + 1] -
        integral[(y1 + 1) * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0];
      out[y * w + x] = data[y * w + x] < (sum / count) * (1 - k) ? 1 : 0;
    }
  }
  return out;
}

export interface Blob {
  area: number;
  /** Tâm khối. */
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Các vùng liên thông (4 lân cận) của điểm 1, bỏ vùng nhỏ hơn minArea. */
export function connectedBlobs(
  mask: Uint8Array,
  width: number,
  height: number,
  minArea: number,
): Blob[] {
  const labels = new Int32Array(width * height);
  const blobs: Blob[] = [];
  const stack: number[] = [];
  let next = 1;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    const label = next++;
    labels[start] = label;
    stack.push(start);
    let area = 0;
    let sx = 0;
    let sy = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    while (stack.length) {
      const i = stack.pop() as number;
      const x = i % width;
      const y = (i - x) / width;
      area++;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const neighbours = [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        y > 0 ? i - width : -1,
        y < height - 1 ? i + width : -1,
      ];
      for (const n of neighbours) {
        if (n >= 0 && mask[n] && !labels[n]) {
          labels[n] = label;
          stack.push(n);
        }
      }
    }
    if (area >= minArea)
      blobs.push({
        area,
        cx: sx / area,
        cy: sy / area,
        minX,
        minY,
        maxX,
        maxY,
      });
  }
  return blobs;
}

/** Diện tích tứ giác lồi theo thứ tự đỉnh (công thức shoelace, có dấu). */
export function polygonArea(p: Point[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Hệ số phóng của phép biến đổi tại điểm p: căn bậc hai của định thức Jacobi (px trên mm). */
export function localScale(h: Homography, p: Point): number {
  const e = 0.5;
  const a = applyHomography(h, { x: p.x - e, y: p.y });
  const b = applyHomography(h, { x: p.x + e, y: p.y });
  const c = applyHomography(h, { x: p.x, y: p.y - e });
  const d = applyHomography(h, { x: p.x, y: p.y + e });
  const jx = { x: (b.x - a.x) / (2 * e), y: (b.y - a.y) / (2 * e) };
  const jy = { x: (d.x - c.x) / (2 * e), y: (d.y - c.y) / (2 * e) };
  return Math.sqrt(Math.abs(jx.x * jy.y - jx.y * jy.x));
}

/** Phần tử thứ q (0 đến 1) của mảng số, không đổi mảng gốc. */
export function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(
      sorted.length - 1,
      Math.max(0, Math.round(q * (sorted.length - 1))),
    )
  ];
}
