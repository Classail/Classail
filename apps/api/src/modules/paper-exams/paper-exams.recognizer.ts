import { Injectable } from '@nestjs/common';
import jsQR from 'jsqr';
import sharp from 'sharp';
import {
  PAPER_RECOGNITION,
  PAPER_SHEET_SPEC_VERSION,
  paperSheetGeometry,
  type PaperRecognition,
  type PaperSheetGeometry,
  type PaperSheetIssue,
  type PaperSheetLayout,
  type SheetPoint,
} from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import {
  adaptiveThreshold,
  applyHomography,
  connectedBlobs,
  homographyFrom,
  localScale,
  polygonArea,
  quantile,
  sample,
  type Blob,
  type GrayImage,
  type Homography,
  type Point,
} from './paper-exams.vision';

export const SHEET_RECOGNIZER = Symbol('SHEET_RECOGNIZER');

/** Phần bố cục đủ để tìm tờ phiếu trong ảnh: mốc góc và vùng QR. Phiếu tự luận dùng chung (essaySheetGeometry). */
export type SheetFrame = Pick<
  PaperSheetGeometry,
  'page' | 'fiducials' | 'fiducialSize' | 'qr'
>;

/**
 * Đọc một ảnh phiếu theo bố cục ở @classail/contracts (paperSheetGeometry). Không biết gì về đáp án hay lớp:
 * trả MSSV, mã đề, QR và độ đậm từng ô. Chấm điểm, khớp sinh viên, quyết định ô tô theo dạng câu làm ở
 * PaperSheetsService. Đổi cách xử lý ảnh chỉ đổi cài đặt ở paper-exams.module.ts.
 */
export interface SheetRecognizer {
  /**
   * `questionCount`: số câu in trên phiếu (các mã đề cùng số câu); chỉ đọc chừng ấy hàng.
   * Ảnh không thấy đủ bốn mốc góc thì ném PAPER_SHEET_UNREADABLE.
   */
  recognize(
    image: Buffer,
    layout: PaperSheetLayout,
    questionCount: number,
  ): Promise<PaperRecognition>;
}

/** Cạnh dài nhất của ảnh sau khi thu nhỏ: đủ để mỗi ô 5 mm còn khoảng 25 điểm ảnh, xử lý dưới nửa giây. */
const MAX_SIDE = 1600;
/** Bán kính vùng đo trong ô (mm): bỏ viền ô in ở 2,5 mm. */
const INNER_RADIUS = 1.5;
/** Vành đo độ trắng của giấy quanh ô (mm): ngoài viền ô, chưa tới ô bên cạnh. */
const RING = { from: 3.0, to: 3.4 };
/** Điểm tối hơn tỷ lệ này của độ trắng giấy xung quanh là mực. */
const INK_RATIO = 0.62;

/** Mức chắc chắn 0 đến 1 của một ô theo độ đậm: dưới 0,5 là ô mờ (giữa hai ngưỡng). */
export function bubbleCertainty(fill: number): number {
  const { markedFill: hi, ambiguousFill: lo } = PAPER_RECOGNITION;
  if (fill >= hi) return 0.5 + 0.5 * Math.min(1, (fill - hi) / (1 - hi));
  if (fill < lo) return 0.5 + 0.5 * Math.min(1, (lo - fill) / lo);
  // Ô mờ: 0,4 ở sát một ngưỡng, giảm về 0 ở giữa hai ngưỡng.
  const half = (hi - lo) / 2;
  return 0.4 * (Math.abs(fill - (lo + half)) / half);
}

export const isAmbiguous = (fill: number) =>
  fill >= PAPER_RECOGNITION.ambiguousFill &&
  fill < PAPER_RECOGNITION.markedFill;
export const isMarked = (fill: number) => fill >= PAPER_RECOGNITION.markedFill;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Cài đặt nhận dạng ở API bằng sharp (đọc ảnh) và thuật toán tự viết (paper-exams.vision.ts). ADR-0005 ghi lý do
 * chọn; quy trình ở docs/backend/paper-exams.md mục 4.
 */
@Injectable()
export class SharpSheetRecognizer implements SheetRecognizer {
  async recognize(
    image: Buffer,
    layout: PaperSheetLayout,
    questionCount: number,
  ): Promise<PaperRecognition> {
    const gray = await this.decode(image);
    const geometry = paperSheetGeometry(layout);
    const h = this.locateSheet(gray, geometry);
    if (!h)
      throw new AppError(
        'PAPER_SHEET_UNREADABLE',
        'Không thấy đủ bốn ô vuông đen ở bốn góc phiếu. Chụp lại cho cả tờ phiếu nằm trong khung, đủ sáng.',
      );

    const issues = new Set<PaperSheetIssue>();
    const certainties: number[] = [];
    const readDigits = (
      columns: SheetPoint[][],
      unreadable: PaperSheetIssue,
    ) => {
      let digits = '';
      for (const column of columns) {
        const fills = column.map((c) => this.fillAt(gray, h, c));
        fills.forEach((f) => certainties.push(bubbleCertainty(f)));
        const marked = fills.flatMap((f, d) => (isMarked(f) ? [d] : []));
        if (fills.some(isAmbiguous)) issues.add('LOW_CONFIDENCE');
        if (marked.length !== 1) {
          issues.add(unreadable);
          return null;
        }
        digits += String(marked[0]);
      }
      return digits;
    };
    const studentId = readDigits(geometry.studentId, 'STUDENT_ID_UNREADABLE');
    const versionCode = readDigits(geometry.versionCode, 'VERSION_UNREADABLE');

    const rows = geometry.answers.slice(
      0,
      Math.min(questionCount, geometry.answers.length),
    );
    const fill = rows.map((row) =>
      row.map((c) => round2(this.fillAt(gray, h, c))),
    );
    const marks = fill.map((row) =>
      row.flatMap((f, j) => (isMarked(f) ? [j] : [])),
    );
    fill.flat().forEach((f) => certainties.push(bubbleCertainty(f)));

    return {
      spec: PAPER_SHEET_SPEC_VERSION,
      studentId,
      versionCode,
      qrPayload: this.readQr(gray, h, geometry),
      marks,
      fill,
      confidence: round2(certainties.length ? Math.min(...certainties) : 1),
      issues: [...issues],
    };
  }

  /** Xoay theo EXIF, đổi xám, thu nhỏ cạnh dài về MAX_SIDE (không phóng to). Ảnh hỏng thì PAPER_SHEET_IMAGE_INVALID. */
  async decode(image: Buffer): Promise<GrayImage> {
    try {
      const { data, info } = await sharp(image, { failOn: 'error' })
        .rotate()
        .grayscale()
        .resize({
          width: MAX_SIDE,
          height: MAX_SIDE,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .raw()
        .toBuffer({ resolveWithObject: true });
      return {
        width: info.width,
        height: info.height,
        data: new Uint8Array(data.buffer, data.byteOffset, data.length),
      };
    } catch {
      throw new AppError(
        'PAPER_SHEET_IMAGE_INVALID',
        'Không đọc được ảnh. Gửi ảnh JPEG hoặc PNG.',
      );
    }
  }

  /**
   * Tìm bốn mốc góc và trả phép biến đổi từ milimét trên phiếu sang điểm ảnh. Thử các bộ bốn khối vuông đặc lớn
   * nhất, chấm theo độ khớp kích thước mốc (8 mm) và độ méo; chiều trên dưới chọn theo vùng QR (ô đặc nhất).
   */
  locateSheet(img: GrayImage, g: SheetFrame): Homography | null {
    const maxSide = Math.max(img.width, img.height);
    const window = Math.round(maxSide / 12) | 1;
    const mask = adaptiveThreshold(img, window, 0.25);
    const minSide = 0.008 * maxSide;
    const maxSideFid = 0.09 * maxSide;
    const candidates = connectedBlobs(
      mask,
      img.width,
      img.height,
      Math.round(minSide * minSide),
    )
      .filter((b) => {
        const bw = b.maxX - b.minX + 1;
        const bh = b.maxY - b.minY + 1;
        const ratio = bw / bh;
        return (
          bw <= maxSideFid &&
          bh <= maxSideFid &&
          ratio > 0.5 &&
          ratio < 2 &&
          b.area / (bw * bh) >= 0.5
        );
      })
      .sort((a, b) => b.area - a.area)
      .slice(0, 12);
    if (candidates.length < 4) return null;

    let best: {
      score: number;
      h: Homography;
      rot: number;
      pts: Point[];
    } | null = null;
    const n = candidates.length;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++) {
            const quad = this.orderClockwise([
              candidates[a],
              candidates[b],
              candidates[c],
              candidates[d],
            ]);
            if (!quad) continue;
            for (let rot = 0; rot < 4; rot++) {
              const pts = [0, 1, 2, 3].map((i) => quad[(i + rot) % 4]);
              const h = homographyFrom(
                g.fiducials,
                pts.map((p) => ({ x: p.cx, y: p.cy })),
              );
              if (!h) continue;
              const score = this.scoreFit(h, g, pts);
              if (score !== null && (!best || score < best.score))
                best = {
                  score,
                  h,
                  rot,
                  pts: pts.map((p) => ({ x: p.cx, y: p.cy })),
                };
            }
          }
    if (!best || best.score > 2.5) return null;
    const chosen = best;
    // Mốc góc thật là ô vuông 8 mm đặc mực: kiểm tra cả ô, loại trường hợp ghép nhầm ô tô tròn (khi phiếu bị cắt
    // mất góc ở mép ảnh). Không đạt thì coi như không thấy phiếu để giảng viên chụp lại.
    if (
      !g.fiducials.every((f) =>
        this.isSolidSquare(img, chosen.h, f, g.fiducialSize),
      )
    )
      return null;

    // Phép quay 180° khớp hình học như nhau: chọn chiều có vùng QR (nhiều mực nhất) ở góc trên phải.
    const flipped = [2, 3, 0, 1].map((i) => chosen.pts[i]);
    const hFlip = homographyFrom(g.fiducials, flipped);
    if (
      hFlip &&
      this.inkDensity(img, hFlip, g.qr) > this.inkDensity(img, chosen.h, g.qr)
    )
      return hFlip;
    return chosen.h;
  }

  /** Sắp bốn khối theo chiều kim đồng hồ quanh trọng tâm; trả null nếu tứ giác lõm hoặc quá nhỏ. */
  private orderClockwise(blobs: Blob[]): Blob[] | null {
    const cx = blobs.reduce((s, b) => s + b.cx, 0) / 4;
    const cy = blobs.reduce((s, b) => s + b.cy, 0) / 4;
    const sorted = [...blobs].sort(
      (p, q) =>
        Math.atan2(p.cy - cy, p.cx - cx) - Math.atan2(q.cy - cy, q.cx - cx),
    );
    const area = polygonArea(sorted.map((b) => ({ x: b.cx, y: b.cy })));
    if (area <= 0) return null;
    // Tứ giác lồi: mọi tích có hướng cùng dấu.
    for (let i = 0; i < 4; i++) {
      const p = sorted[i];
      const q = sorted[(i + 1) % 4];
      const r = sorted[(i + 2) % 4];
      if ((q.cx - p.cx) * (r.cy - q.cy) - (q.cy - p.cy) * (r.cx - q.cx) <= 0)
        return null;
    }
    return sorted;
  }

  /** Điểm khớp (càng nhỏ càng tốt): kích thước từng mốc so với 8 mm và độ chênh tỷ lệ hai trục; null nếu vô lý. */
  private scoreFit(h: Homography, g: SheetFrame, pts: Blob[]): number | null {
    let score = 0;
    for (let i = 0; i < 4; i++) {
      const scale = localScale(h, g.fiducials[i]);
      if (!Number.isFinite(scale) || scale <= 0) return null;
      const expected = (g.fiducialSize * scale) ** 2;
      score += Math.abs(Math.log(pts[i].area / expected));
    }
    const center = { x: g.page.width / 2, y: g.page.height / 2 };
    const o = applyHomography(h, center);
    const ex = applyHomography(h, { x: center.x + 10, y: center.y });
    const ey = applyHomography(h, { x: center.x, y: center.y + 10 });
    const sx = Math.hypot(ex.x - o.x, ex.y - o.y);
    const sy = Math.hypot(ey.x - o.x, ey.y - o.y);
    if (!sx || !sy) return null;
    return score + 2 * Math.abs(Math.log(sx / sy));
  }

  /** Ô vuông cạnh `size` mm tâm `c` có đặc mực không: ít nhất 85% điểm lấy mẫu tối so với giấy quanh ô. */
  private isSolidSquare(
    img: GrayImage,
    h: Homography,
    c: SheetPoint,
    size: number,
  ): boolean {
    const around: number[] = [];
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * 2 * Math.PI;
      const p = applyHomography(h, {
        x: c.x + size * 0.85 * Math.cos(a),
        y: c.y + size * 0.85 * Math.sin(a),
      });
      around.push(sample(img, p.x, p.y));
    }
    const limit = quantile(around, 0.9) * INK_RATIO;
    let ink = 0;
    let total = 0;
    const half = size * 0.4;
    for (let dy = -half; dy <= half + 1e-9; dy += half / 3)
      for (let dx = -half; dx <= half + 1e-9; dx += half / 3) {
        const p = applyHomography(h, { x: c.x + dx, y: c.y + dy });
        total++;
        if (sample(img, p.x, p.y) < limit) ink++;
      }
    return ink / total >= 0.85;
  }

  /** Tỷ lệ mực (0 đến 1) trong vòng tròn bán kính INNER_RADIUS quanh tâm ô, so với độ trắng giấy ở vành quanh ô. */
  fillAt(img: GrayImage, h: Homography, c: SheetPoint): number {
    const ring: number[] = [];
    for (let k = 0; k < 24; k++) {
      const angle = (k / 24) * 2 * Math.PI;
      for (const r of [RING.from, (RING.from + RING.to) / 2, RING.to]) {
        const p = applyHomography(h, {
          x: c.x + r * Math.cos(angle),
          y: c.y + r * Math.sin(angle),
        });
        ring.push(sample(img, p.x, p.y));
      }
    }
    const paper = quantile(ring, 0.9);
    const limit = paper * INK_RATIO;
    let ink = 0;
    let total = 0;
    const step = 0.25;
    for (let dy = -INNER_RADIUS; dy <= INNER_RADIUS + 1e-9; dy += step)
      for (let dx = -INNER_RADIUS; dx <= INNER_RADIUS + 1e-9; dx += step) {
        if (dx * dx + dy * dy > INNER_RADIUS * INNER_RADIUS) continue;
        const p = applyHomography(h, { x: c.x + dx, y: c.y + dy });
        total++;
        if (sample(img, p.x, p.y) < limit) ink++;
      }
    return total ? ink / total : 0;
  }

  /** Tỷ lệ điểm tối trong một vùng chữ nhật trên phiếu (dùng để chọn chiều phiếu theo vùng QR). */
  private inkDensity(
    img: GrayImage,
    h: Homography,
    rect: { x: number; y: number; width: number; height: number },
  ): number {
    const values: number[] = [];
    for (let y = rect.y + 1; y < rect.y + rect.height - 1; y += 1)
      for (let x = rect.x + 1; x < rect.x + rect.width - 1; x += 1) {
        const p = applyHomography(h, { x, y });
        values.push(sample(img, p.x, p.y));
      }
    const paper = quantile(values, 0.95);
    return (
      values.filter((v) => v < paper * INK_RATIO).length /
      Math.max(1, values.length)
    );
  }

  /** Nắn vùng QR (kèm lề) về ảnh vuông rồi đọc bằng jsQR; thử hai độ phân giải. Không đọc được thì null. */
  readQr(
    img: GrayImage,
    h: Homography,
    g: Pick<PaperSheetGeometry, 'qr'>,
  ): string | null {
    const margin = 3;
    const rect = {
      x: g.qr.x - margin,
      y: g.qr.y - margin,
      w: g.qr.width + 2 * margin,
      h: g.qr.height + 2 * margin,
    };
    for (const pxPerMm of [8, 12]) {
      const w = Math.round(rect.w * pxPerMm);
      const hh = Math.round(rect.h * pxPerMm);
      const rgba = new Uint8ClampedArray(w * hh * 4);
      for (let y = 0; y < hh; y++)
        for (let x = 0; x < w; x++) {
          const p = applyHomography(h, {
            x: rect.x + x / pxPerMm,
            y: rect.y + y / pxPerMm,
          });
          const v = sample(img, p.x, p.y);
          const i = (y * w + x) * 4;
          rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
          rgba[i + 3] = 255;
        }
      const code = jsQR(rgba, w, hh, { inversionAttempts: 'dontInvert' });
      if (code?.data) return code.data;
    }
    return null;
  }
}
