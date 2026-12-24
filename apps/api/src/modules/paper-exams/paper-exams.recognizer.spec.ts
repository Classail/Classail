import { deflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';
import {
  PAPER_LIMITS,
  paperSheetGeometry,
  paperSheetQrPayload,
  type PaperSheetLayout,
} from '@classail/contracts';
import { isAmbiguous, SharpSheetRecognizer } from './paper-exams.recognizer';
import { extractScannedPages } from './paper-exams.scan-pdf';
import {
  homographyFrom,
  type GrayImage,
  type Point,
} from './paper-exams.vision';

// Bộ ảnh thử tổng hợp cho F22: vẽ phiếu theo paperSheetGeometry (giống bản in của F21: mốc góc đen, viền ô và chữ
// in xám nhạt), tô ô bằng "bút chì", rồi giả lập ảnh chụp điện thoại: nghiêng, phối cảnh, nền bàn, ánh sáng không
// đều, nhiễu, mờ, nén JPEG. Đây là bộ thử tự động; bộ ảnh chụp thật bằng điện thoại là việc của F31.

const EXAM_ID = '0c000000-0000-4000-8000-000000000005';
const PX = 6; // điểm ảnh mỗi mm khi vẽ phiếu phẳng

/** Số ngẫu nhiên có hạt giống (mulberry32) để bộ thử lần nào cũng như nhau. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

interface SheetTruth {
  layout: PaperSheetLayout;
  questionCount: number;
  studentId: string;
  versionCode: string;
  /** marks[p]: ô đã tô đậm ở câu p. */
  marks: number[][];
  /** Ô tô mờ (cố ý): phải bị đánh dấu xem lại, không tính vào độ chính xác. */
  faint: [number, number][];
}

function blankSheet(): GrayImage {
  const width = 210 * PX;
  const height = 297 * PX;
  return { width, height, data: new Uint8Array(width * height).fill(245) };
}

function fillRect(
  img: GrayImage,
  x: number,
  y: number,
  w: number,
  h: number,
  v: number,
) {
  for (let py = Math.round(y * PX); py < Math.round((y + h) * PX); py++)
    for (let px = Math.round(x * PX); px < Math.round((x + w) * PX); px++)
      if (px >= 0 && py >= 0 && px < img.width && py < img.height)
        img.data[py * img.width + px] = v;
}

/** Vẽ hình tròn (đặc hoặc viền) tâm (cx, cy) mm; `keep` lọc điểm theo góc để vẽ nửa ô (tô mờ, tô dở). */
function circle(
  img: GrayImage,
  cx: number,
  cy: number,
  r: number,
  v: number,
  opts: {
    stroke?: number;
    keep?: (angle: number) => boolean;
    jitter?: () => number;
  } = {},
) {
  const R = (r + 0.5) * PX;
  for (let py = Math.floor(cy * PX - R); py <= Math.ceil(cy * PX + R); py++)
    for (let px = Math.floor(cx * PX - R); px <= Math.ceil(cx * PX + R); px++) {
      const dx = px / PX - cx;
      const dy = py / PX - cy;
      const d = Math.hypot(dx, dy);
      const inside = opts.stroke
        ? Math.abs(d - r) <= opts.stroke / 2
        : d <= r + (opts.jitter?.() ?? 0);
      if (!inside || (opts.keep && !opts.keep(Math.atan2(dy, dx)))) continue;
      if (px >= 0 && py >= 0 && px < img.width && py < img.height)
        img.data[py * img.width + px] = Math.min(
          img.data[py * img.width + px],
          v,
        );
    }
}

function renderSheet(t: SheetTruth, rand: () => number): GrayImage {
  const g = paperSheetGeometry(t.layout);
  const img = blankSheet();
  for (const f of g.fiducials) fillRect(img, f.x - 4, f.y - 4, 8, 8, 20);
  // QR có lề 4 ô như thư viện mặc định.
  const qr = QRCode.create(paperSheetQrPayload(EXAM_ID, t.studentId), {
    errorCorrectionLevel: 'M',
  });
  const n = qr.modules.size;
  const cell = g.qr.width / (n + 8);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.modules.get(y, x))
        fillRect(
          img,
          g.qr.x + (x + 4) * cell,
          g.qr.y + (y + 4) * cell,
          cell,
          cell,
          20,
        );
  // Chữ ở đầu phiếu và số thứ tự câu: vạch đậm như chữ in.
  for (let i = 0; i < 4; i++)
    fillRect(img, g.header.x, g.header.y + 3 + i * 7, 60 + i * 12, 2.2, 50);
  const bubble = (x: number, y: number) => {
    circle(img, x, y, 2.5, 185, { stroke: 0.3 });
    fillRect(img, x - 0.6, y - 0.9, 1.2, 1.8, 200); // chữ A–E hoặc số in xám nhạt trong ô
  };
  g.studentId.flat().forEach((p) => bubble(p.x, p.y));
  g.versionCode.flat().forEach((p) => bubble(p.x, p.y));
  g.answers.forEach((row, p) => {
    fillRect(img, row[0].x - 7.5, row[0].y - 1.2, 3.5, 2.4, 60);
    if (p < t.questionCount) row.forEach((c) => bubble(c.x, c.y));
  });
  const pencil = () => 60 + Math.round(rand() * 40);
  const tick = () => (rand() - 0.5) * 0.4;
  const mark = (c: { x: number; y: number }) =>
    circle(img, c.x, c.y, 2.1 + rand() * 0.3, pencil(), { jitter: tick });
  [...t.studentId].forEach((d, col) => mark(g.studentId[col][Number(d)]));
  [...t.versionCode].forEach((d, col) => mark(g.versionCode[col][Number(d)]));
  t.marks.forEach((row, p) => row.forEach((j) => mark(g.answers[p][j])));
  // Tô mờ: một nửa ô, nét nhạt.
  for (const [p, j] of t.faint) {
    const c = g.answers[p][j];
    circle(img, c.x, c.y, 2.1, 120, {
      keep: (a) => a > -Math.PI / 2 && a < Math.PI / 2,
    });
  }
  return img;
}

interface Shot {
  rotation: number; // độ
  upsideDown: boolean;
  scale: number; // phần khung hình phiếu chiếm
  perspective: number; // độ lệch góc (phần cạnh)
  light: number; // độ tối nhất của gradient ánh sáng
  noise: number;
  blur: number;
  quality: number;
}

/** Giả lập ảnh chụp: nắn phiếu phẳng vào khung 1200×1600 qua phép phối cảnh ngẫu nhiên, thêm nền, sáng, nhiễu. */
async function photograph(
  sheet: GrayImage,
  s: Shot,
  rand: () => number,
  keepInFrame = true,
): Promise<Buffer> {
  const W = 1200;
  const H = 1600;
  const pageW = 210;
  const pageH = 297;
  const fit = Math.min(W / pageW, H / pageH) * s.scale;
  const theta = ((s.rotation + (s.upsideDown ? 180 : 0)) * Math.PI) / 180;
  const corners: Point[] = [
    { x: 0, y: 0 },
    { x: pageW, y: 0 },
    { x: pageW, y: pageH },
    { x: 0, y: pageH },
  ];
  const place = (fitScale: number) =>
    corners.map((c) => {
      const x = (c.x - pageW / 2) * fit;
      const y = (c.y - pageH / 2) * fit;
      const jx = (rand() - 0.5) * 2 * s.perspective * pageW * fit;
      const jy = (rand() - 0.5) * 2 * s.perspective * pageH * fit;
      return {
        x: W / 2 + (x * Math.cos(theta) - y * Math.sin(theta) + jx) * fitScale,
        y: H / 2 + (x * Math.sin(theta) + y * Math.cos(theta) + jy) * fitScale,
      };
    });
  // Ảnh trong bộ thử luôn chụp đủ cả tờ (có lề 2%); ảnh cắt mất góc có test riêng.
  let out = place(1);
  for (
    let k = 0.97;
    keepInFrame &&
    out.some(
      (p) =>
        p.x < 0.02 * W || p.x > 0.98 * W || p.y < 0.02 * H || p.y > 0.98 * H,
    );
    k *= 0.97
  )
    out = place(k);
  const back = homographyFrom(out, corners);
  if (!back) throw new Error('phép biến đổi suy biến');
  const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = back;
  const sw = sheet.width;
  const sh = sheet.height;
  const sd = sheet.data;
  const data = new Uint8Array(W * H);
  const gx = rand() > 0.5;
  // Nhiễu lấy từ bảng dựng sẵn (xấp xỉ phân phối chuẩn) để vòng lặp từng điểm ảnh chạy nhanh.
  const table = Float32Array.from(
    { length: 4096 },
    () => (rand() + rand() + rand() - 1.5) * s.noise,
  );
  let seed = Math.floor(rand() * 4096);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const w = a6 * x + a7 * y + a8;
      const mx = ((a0 * x + a1 * y + a2) / w) * PX;
      const my = ((a3 * x + a4 * y + a5) / w) * PX;
      let v: number;
      if (mx < 0 || my < 0 || mx >= sw - 1 || my >= sh - 1)
        v = 110 + ((x + y) % 64);
      else {
        const x0 = mx | 0;
        const y0 = my | 0;
        const fx = mx - x0;
        const fy = my - y0;
        const i0 = y0 * sw + x0;
        v =
          (sd[i0] * (1 - fx) + sd[i0 + 1] * fx) * (1 - fy) +
          (sd[i0 + sw] * (1 - fx) + sd[i0 + sw + 1] * fx) * fy;
      }
      const t = gx ? x / W : y / H;
      seed = (seed * 1103 + 4093) & 4095;
      const noise = table[seed];
      data[y * W + x] = Math.max(
        0,
        Math.min(255, Math.round(v * (s.light + (1 - s.light) * t) + noise)),
      );
    }
  let pipeline = sharp(Buffer.from(data), {
    raw: { width: W, height: H, channels: 1 },
  });
  if (s.blur > 0) pipeline = pipeline.blur(s.blur);
  return pipeline.jpeg({ quality: s.quality }).toBuffer();
}

function makeTruth(i: number, rand: () => number): SheetTruth {
  const layout: PaperSheetLayout =
    i % 3 === 0 ? 'Q60' : i % 3 === 1 ? 'Q40' : 'Q20';
  const questionCount = Number(layout.slice(1)) - (i % 5);
  const digits = (k: number) =>
    Array.from({ length: k }, () => Math.floor(rand() * 10)).join('');
  const marks = Array.from({ length: questionCount }, () => {
    const r = rand();
    if (r < 0.06) return []; // bỏ trống
    if (r < 0.12) return [0, 1, 2, 3, 4].filter(() => rand() < 0.4).slice(0, 3); // nhiều ô
    return [Math.floor(rand() * 4)];
  });
  const faint: [number, number][] = [];
  if (i % 4 === 3) {
    const p = Math.floor(rand() * questionCount);
    const free = [0, 1, 2, 3, 4].filter((j) => !marks[p].includes(j));
    faint.push([p, free[0]]);
  }
  return {
    layout,
    questionCount,
    studentId: digits(8),
    versionCode: `10${1 + (i % 4)}`,
    marks,
    faint,
  };
}

function makeShot(i: number, rand: () => number): Shot {
  return {
    rotation: (rand() - 0.5) * 24,
    upsideDown: i % 10 === 7,
    scale: 0.72 + rand() * 0.24,
    perspective: rand() * 0.05,
    light: 0.6 + rand() * 0.35,
    noise: 4 + rand() * 10,
    blur: i % 3 === 0 ? 0.6 + rand() * 0.8 : 0,
    quality: 60 + Math.floor(rand() * 30),
  };
}

describe('SharpSheetRecognizer', () => {
  const recognizer = new SharpSheetRecognizer();

  it('phiếu phẳng, rõ: đọc đúng MSSV, mã đề, QR và mọi ô', async () => {
    const rand = rng(1);
    const truth: SheetTruth = {
      layout: 'Q20',
      questionCount: 20,
      studentId: '20120001',
      versionCode: '101',
      marks: Array.from({ length: 20 }, (_, p) => [p % 4]),
      faint: [],
    };
    const png = await sharp(Buffer.from(renderSheet(truth, rand).data), {
      raw: { width: 210 * PX, height: 297 * PX, channels: 1 },
    })
      .png()
      .toBuffer();
    const r = await recognizer.recognize(png, 'Q20', 20);
    expect(r.studentId).toBe('20120001');
    expect(r.versionCode).toBe('101');
    expect(r.qrPayload).toBe(paperSheetQrPayload(EXAM_ID, '20120001'));
    expect(r.marks).toEqual(truth.marks);
    expect(r.issues).toEqual([]);
    expect(r.confidence).toBeGreaterThan(0.6);
  });

  it('ảnh không có phiếu thì PAPER_SHEET_UNREADABLE; tệp không phải ảnh thì PAPER_SHEET_IMAGE_INVALID', async () => {
    const empty = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#9a8b7c' },
    })
      .jpeg()
      .toBuffer();
    await expect(recognizer.recognize(empty, 'Q20', 20)).rejects.toMatchObject({
      code: 'PAPER_SHEET_UNREADABLE',
    });
    await expect(
      recognizer.recognize(Buffer.from('không phải ảnh'), 'Q20', 20),
    ).rejects.toMatchObject({
      code: 'PAPER_SHEET_IMAGE_INVALID',
    });
  });

  it('ảnh cắt mất góc phiếu thì PAPER_SHEET_UNREADABLE, không đoán bừa', async () => {
    const rand = rng(36);
    const truth = makeTruth(0, rand);
    const shot = {
      ...makeShot(0, rand),
      rotation: 14,
      scale: 1.08,
      upsideDown: false,
    };
    const jpeg = await photograph(renderSheet(truth, rand), shot, rand, false);
    await expect(
      recognizer.recognize(jpeg, truth.layout, truth.questionCount),
    ).rejects.toMatchObject({
      code: 'PAPER_SHEET_UNREADABLE',
    });
  }, 60_000);

  it('bộ 40 ảnh chụp giả lập: đọc đúng ít nhất 98% ô; mọi phiếu đọc sai hoặc có ô mờ đều bị đánh dấu xem lại', async () => {
    let correct = 0;
    let total = 0;
    let qrRead = 0;
    const missed: string[] = [];
    const perSheet: string[] = [];
    let genMs = 0;
    let recMs = 0;
    for (let i = 0; i < 40; i++) {
      const rand = rng(1000 + i);
      const truth = makeTruth(i, rand);
      let t0 = Date.now();
      const jpeg = await photograph(
        renderSheet(truth, rand),
        makeShot(i, rand),
        rand,
      );
      genMs += Date.now() - t0;
      t0 = Date.now();
      let wrongOnSheet = 0;
      let flagged = false;
      try {
        const r = await recognizer.recognize(
          jpeg,
          truth.layout,
          truth.questionCount,
        );
        recMs += Date.now() - t0;
        if (r.qrPayload === paperSheetQrPayload(EXAM_ID, truth.studentId))
          qrRead++;
        const faint = new Set(truth.faint.map(([p, j]) => `${p}:${j}`));
        flagged =
          r.issues.length > 0 || r.fill.some((row) => row.some(isAmbiguous));
        // MSSV và mã đề: mỗi chữ số đọc sai tính 10 ô sai (cả cột).
        for (const [read, want] of [
          [r.studentId, truth.studentId],
          [r.versionCode, truth.versionCode],
        ] as const) {
          for (let k = 0; k < want.length; k++) {
            total += 10;
            if (read?.[k] === want[k]) correct += 10;
            else wrongOnSheet++;
          }
        }
        for (let p = 0; p < truth.questionCount; p++)
          for (let j = 0; j < 5; j++) {
            if (faint.has(`${p}:${j}`)) continue;
            total++;
            const want = truth.marks[p].includes(j);
            if (r.marks[p].includes(j) === want) correct++;
            else wrongOnSheet++;
          }
        if (truth.faint.length && !flagged)
          missed.push(`ảnh ${i}: ô mờ không bị đánh dấu`);
      } catch (e) {
        // Không đọc được: tính sai toàn bộ, nhưng phiếu cũng không được nhận nên coi như đã đánh dấu.
        total += 110 + truth.questionCount * 5;
        wrongOnSheet = 1;
        flagged = true;
        missed.push(`ảnh ${i}: ${(e as Error).message}`);
      }
      if (wrongOnSheet > 0)
        perSheet.push(`${i}:${wrongOnSheet}${flagged ? '' : '!'}`);
      if (wrongOnSheet > 0 && !flagged)
        missed.push(`ảnh ${i}: đọc sai ${wrongOnSheet} ô mà không bị đánh dấu`);
    }
    const accuracy = correct / total;
    // In ra để ghi số đo vào docs/backend/paper-exams.md khi chỉnh ngưỡng.
    console.log(
      `Bộ 40 ảnh: đúng ${(accuracy * 100).toFixed(2)}% ô, đọc được QR ${qrRead}/40. Ảnh có ô sai (số ô): ${perSheet.join(', ') || 'không'}. Sinh ảnh ${genMs} ms, nhận dạng ${recMs} ms. ${missed.join('; ')}`,
    );
    expect(accuracy).toBeGreaterThanOrEqual(0.98);
    expect(missed.filter((m) => m.includes('không bị đánh dấu'))).toEqual([]);
  }, 300_000);
});

describe('extractScannedPages', () => {
  it('lấy đúng ảnh JPEG của từng trang; trang không có ảnh JPEG trả null', async () => {
    const jpeg = await sharp({
      create: { width: 60, height: 80, channels: 3, background: '#ffffff' },
    })
      .jpeg()
      .toBuffer();
    const doc = await PDFDocument.create();
    const img = await doc.embedJpg(jpeg);
    doc
      .addPage([595, 842])
      .drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
    doc
      .addPage([595, 842])
      .drawRectangle({ x: 50, y: 50, width: 100, height: 40 });
    const pages = await extractScannedPages(Buffer.from(await doc.save()));
    expect(pages).toHaveLength(2);
    expect(pages[0]?.equals(jpeg)).toBe(true);
    expect(pages[1]).toBeNull();
  });

  /** PDF mà mọi trang cùng trỏ tới một ảnh JPEG nặng `bytes` byte. */
  async function sharedImagePdf(pageCount: number, bytes: number) {
    const jpeg = await sharp({
      create: { width: 60, height: 80, channels: 3, background: '#ffffff' },
    })
      .jpeg()
      .toBuffer();
    const doc = await PDFDocument.create();
    const img = await doc.embedJpg(
      Buffer.concat([jpeg, Buffer.alloc(bytes - jpeg.length)]),
    );
    for (let i = 0; i < pageCount; i++)
      doc
        .addPage([595, 842])
        .drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
    return Buffer.from(await doc.save());
  }

  it('nhiều trang dùng chung một ảnh thì không chép ảnh cho từng trang (SCRUM-399)', async () => {
    const pages = await extractScannedPages(
      await sharedImagePdf(PAPER_LIMITS.maxPdfPages, 1024 * 1024),
    );
    expect(pages).toHaveLength(PAPER_LIMITS.maxPdfPages);
    expect(new Set(pages.map((p) => p?.buffer)).size).toBe(1);
  });

  it('ảnh trong PDF vượt dung lượng một ảnh thì từ chối cả tệp, báo số trang (SCRUM-399)', async () => {
    await expect(
      extractScannedPages(
        await sharedImagePdf(1, PAPER_LIMITS.maxImageBytes + 1),
      ),
    ).rejects.toMatchObject({
      code: 'PAPER_SHEET_IMAGE_INVALID',
      message: expect.stringContaining('trang 1'),
    });
  });

  /** PDF tối thiểu từ các đối tượng viết tay, dùng cho tệp cố ý sai. */
  const rawPdf = (...objects: (string | Buffer)[]) =>
    Buffer.concat([
      Buffer.from(
        '%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      ),
      ...objects.map((o) => Buffer.from(o as string)),
      Buffer.from('\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'),
    ]);
  const stream = (dict: string, data: Buffer) =>
    Buffer.concat([
      Buffer.from(`9 0 obj\n<< ${dict} >>\nstream\n`),
      data,
      Buffer.from('\nendstream\nendobj\n'),
    ]);

  it.each([
    [
      'cây trang phân nhánh',
      () =>
        rawPdf(
          ...Array.from(
            { length: 50 },
            (_, i) =>
              `${i + 2} 0 obj\n<< /Type /Pages /Count 1 /Kids [${i + 3} 0 R ${i + 3} 0 R] >>\nendobj\n`,
          ),
          '52 0 obj\n<< /Type /Page >>\nendobj\n',
        ),
    ],
    [
      'khai số mục tham chiếu giả',
      () =>
        rawPdf(
          stream(
            '/Type /XRef /Size 999999999 /W [0 0 0] /Root 1 0 R /Length 1',
            Buffer.from(' '),
          ),
        ),
    ],
    [
      // Lùi đúng 43 byte về chữ endstream đứng trước đối tượng: pdf-lib đọc lại đối tượng này mãi.
      'độ dài âm',
      () =>
        rawPdf(
          'endstream\n9 0 obj\n<< /Length -43 >>\nstream\nendstream\nendobj\n',
        ),
    ],
    [
      'mục lục đối tượng bung ra quá lớn',
      () => {
        const packed = deflateSync(Buffer.alloc(200 * 1024 * 1024, 0x20));
        return rawPdf(
          stream(
            `/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${packed.length}`,
            packed,
          ),
        );
      },
    ],
  ])(
    'PDF hỏng (%s) bị từ chối, luồng chính vẫn chạy (SCRUM-399)',
    async (_name, build) => {
      let ticks = 0;
      const timer = setInterval(() => ticks++, 20);
      try {
        await expect(extractScannedPages(build(), 3_000)).rejects.toMatchObject(
          { code: 'PAPER_SHEET_IMAGE_INVALID' },
        );
        expect(ticks).toBeGreaterThan(0);
      } finally {
        clearInterval(timer);
      }
      // Tệp kế tiếp vẫn đọc được.
      expect(
        await extractScannedPages(await sharedImagePdf(1, 64 * 1024)),
      ).toHaveLength(1);
    },
    20_000,
  );

  it('quá nhiều tệp cùng chờ thì từ chối ngay, xong rồi nhận lại (SCRUM-399)', async () => {
    const pdf = await sharedImagePdf(1, 64 * 1024);
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => extractScannedPages(pdf)),
    );
    expect(results.map((r) => r.status)).toEqual([
      'fulfilled',
      'fulfilled',
      'fulfilled',
      'rejected',
      'rejected',
    ]);
    expect((results[4] as PromiseRejectedResult).reason).toMatchObject({
      code: 'RATE_LIMITED',
    });
    expect(await extractScannedPages(pdf)).toHaveLength(1);
  });

  it('tệp không phải PDF thì PAPER_SHEET_IMAGE_INVALID', async () => {
    await expect(
      extractScannedPages(Buffer.from('không phải pdf')),
    ).rejects.toMatchObject({
      code: 'PAPER_SHEET_IMAGE_INVALID',
    });
  });
});
