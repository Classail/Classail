import { paperSheetGeometry } from '@classail/contracts';
import {
  blurMm,
  findSheet,
  isBlurred,
  markedCells,
  project,
  pxPerMm,
  sameSheet,
  sheetCrop,
  type Gray,
  type Quad,
} from './detect';

// Ảnh thử dựng từ đúng toạ độ in của phiếu (paperSheetGeometry), đặt lên mặt bàn tối theo phép chiếu cho trước.
const g = paperSheetGeometry('Q40');

interface Scene {
  width: number;
  height: number;
  quad: Quad;
  /** Ô tô: [cột MSSV, chữ số] và [câu, lựa chọn]. */
  id?: string;
  answers?: number[];
  /** Mốc bị che. */
  hide?: number;
  desk?: number;
}

function draw(s: Scene): Gray {
  const { width, height, quad } = s;
  const sum = new Float64Array(width * height);
  const hits = new Uint16Array(width * height);
  const toPx = project(quad);
  const step = 0.2;
  const marked = [
    ...[...(s.id ?? '')].map((d, c) => g.studentId[c][Number(d)]),
    ...(s.answers ?? []).map((j, p) => g.answers[p][j]),
  ];
  const bubbles = [...g.studentId.flat(), ...g.answers.flat()];
  const size = Math.ceil(210 / step);
  const page = new Uint8Array(size * Math.ceil(297 / step)).fill(240);
  const paint = (
    cx: number,
    cy: number,
    r: number,
    v: number,
    test: (dx: number, dy: number) => boolean,
  ) => {
    for (let y = Math.floor((cy - r) / step); y <= (cy + r) / step; y++)
      for (let x = Math.floor((cx - r) / step); x <= (cx + r) / step; x++)
        if (test(x * step - cx, y * step - cy)) page[y * size + x] = v;
  };
  for (const c of bubbles)
    paint(c.x, c.y, 2.7, 150, (dx, dy) => {
      const d = Math.hypot(dx, dy);
      return d > 2.35 && d < 2.65;
    });
  for (const c of marked)
    paint(c.x, c.y, 2.3, 60, (dx, dy) => Math.hypot(dx, dy) < 2.2);
  g.fiducials.forEach((c, i) => {
    if (i !== s.hide)
      paint(
        c.x,
        c.y,
        4,
        25,
        (dx, dy) => Math.abs(dx) <= 4 && Math.abs(dy) <= 4,
      );
  });
  // Tiêu đề và mã QR giả: có nhiều khối tối để thử nhận nhầm.
  for (let i = 0; i < 40; i++)
    paint(
      g.qr.x + 3 + (i % 8) * 3.4,
      g.qr.y + 3 + Math.floor(i / 8) * 5,
      1.2,
      30,
      () => true,
    );
  for (let y = 0; y < 297 / step; y++)
    for (let x = 0; x < size; x++) {
      const p = toPx({ x: x * step, y: y * step });
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      sum[py * width + px] += page[y * size + x];
      hits[py * width + px]++;
    }
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++)
    data[i] = hits[i] ? sum[i] / hits[i] : (s.desk ?? 110);
  return { width, height, data };
}

function smooth(img: Gray, r: number): Gray {
  let src = img.data;
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
  ]) {
    const out = new Uint8Array(src.length);
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k * dx;
          const yy = y + k * dy;
          if (xx < 0 || yy < 0 || xx >= img.width || yy >= img.height) continue;
          s += src[yy * img.width + xx];
          n++;
        }
        out[y * img.width + x] = s / n;
      }
    src = out;
  }
  return { ...img, data: src };
}

const near = (found: Quad | null, want: Quad, px: number) => {
  expect(found).not.toBeNull();
  // Phiếu lộn ngược cho cùng bốn điểm nhưng bắt đầu từ góc đối diện.
  const off = (k: number) =>
    Math.max(
      ...want.map((p, i) => {
        const q = (found as Quad)[(i + k) % 4];
        return Math.hypot(p.x - q.x, p.y - q.y);
      }),
    );
  expect(Math.min(off(0), off(2))).toBeLessThan(px);
};

const upright: Quad = [
  { x: 60, y: 50 },
  { x: 298, y: 52 },
  { x: 300, y: 404 },
  { x: 58, y: 402 },
];
const tilted: Quad = [
  { x: 88, y: 60 },
  { x: 290, y: 78 },
  { x: 306, y: 400 },
  { x: 40, y: 372 },
];
const sideways: Quad = [
  { x: 420, y: 60 },
  { x: 425, y: 290 },
  { x: 82, y: 296 },
  { x: 80, y: 62 },
];

describe('findSheet', () => {
  it.each([
    ['thẳng', { width: 360, height: 480, quad: upright }],
    ['nghiêng, phối cảnh', { width: 360, height: 480, quad: tilted }],
    ['xoay ngang', { width: 480, height: 360, quad: sideways }],
    ['mặt bàn trắng', { width: 360, height: 480, quad: upright, desk: 225 }],
    ['mặt bàn đen', { width: 360, height: 480, quad: tilted, desk: 20 }],
  ])('thấy phiếu: %s', (_, scene) => {
    near(findSheet(draw({ ...scene, id: '22120001' })), scene.quad, 3);
  });

  it('phiếu nhỏ trong khung vẫn thấy để nhắc lại gần', () => {
    const quad: Quad = [
      { x: 120, y: 150 },
      { x: 235, y: 150 },
      { x: 235, y: 320 },
      { x: 120, y: 320 },
    ];
    near(findSheet(draw({ width: 360, height: 480, quad })), quad, 3);
  });

  it('khuất một mốc thì không nhận, dù phiếu có nhiều ô tô đậm', () => {
    for (const hide of [0, 1, 2, 3])
      expect(
        findSheet(
          draw({
            width: 360,
            height: 480,
            quad: upright,
            hide,
            id: '22120001',
            answers: Array.from({ length: 40 }, (_, i) => i % 4),
          }),
        ),
      ).toBeNull();
  });

  it('khung hình không có phiếu', () => {
    expect(
      findSheet({
        width: 360,
        height: 480,
        data: new Uint8Array(360 * 480).fill(120),
      }),
    ).toBeNull();
  });
});

describe('độ nét', () => {
  const big = {
    width: 720,
    height: 960,
    quad: tilted.map((p) => ({ x: p.x * 2, y: p.y * 2 })) as unknown as Quad,
  };
  it('ảnh sắc thì đạt, ảnh nhoè thì không', () => {
    const img = draw(big);
    const scale = pxPerMm(big.quad);
    expect(isBlurred(blurMm(img, big.quad), scale)).toBe(false);
    expect(isBlurred(blurMm(smooth(img, 4), big.quad), scale)).toBe(true);
  });
});

describe('nhận lại tờ vừa chụp', () => {
  const quadA = upright.map((p) => ({
    x: p.x * 2,
    y: p.y * 2,
  })) as unknown as Quad;
  const quadB = tilted.map((p) => ({
    x: p.x * 2,
    y: p.y * 2,
  })) as unknown as Quad;
  const cells = (quad: Quad, id: string, answers: number[]) =>
    markedCells(
      draw({ width: 720, height: 960, quad, id, answers }),
      quad,
      'Q40',
    );
  const answers = [0, 1, 2, 3, 0, 1];

  it('cùng tờ, khác góc chụp', () => {
    expect(
      sameSheet(
        cells(quadA, '22120001', answers),
        cells(quadB, '22120001', answers),
      ),
    ).toBe(true);
  });
  it('hai sinh viên MSSV khác một chữ số, bài làm giống nhau', () => {
    expect(
      sameSheet(
        cells(quadA, '22120001', answers),
        cells(quadA, '22120002', answers),
      ),
    ).toBe(false);
  });
  it('phiếu in sẵn tên không tô MSSV: bài làm giống nhau vẫn có thể là hai sinh viên', () => {
    const a = cells(quadA, '', answers);
    expect(a).toContain('1');
    expect(sameSheet(a, a)).toBe(false);
  });
  it('phiếu trắng không đủ căn cứ để coi là trùng', () => {
    expect(sameSheet('0000', '0000')).toBe(false);
    expect(sameSheet(null, '0100')).toBe(false);
  });
});

describe('sheetCrop', () => {
  it('giữ trọn tờ giấy và không vượt khung', () => {
    const c = sheetCrop(upright, { width: 360, height: 480 });
    const toPx = project(upright);
    const tl = toPx({ x: 0, y: 0 });
    const br = toPx({ x: 210, y: 297 });
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x).toBeLessThanOrEqual(tl.x);
    expect(c.y).toBeLessThanOrEqual(tl.y);
    expect(c.x + c.width).toBeGreaterThanOrEqual(br.x);
    expect(c.y + c.height).toBeGreaterThanOrEqual(br.y);
    expect(c.x + c.width).toBeLessThanOrEqual(360);
    expect(c.y + c.height).toBeLessThanOrEqual(480);
  });
});
