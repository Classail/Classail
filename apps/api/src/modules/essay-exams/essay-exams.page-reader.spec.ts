import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';
import {
  essayLayout,
  essaySheetGeometry,
  essaySheetQrPayload,
} from '@classail/contracts';
import { SharpEssayPageReader } from './essay-exams.page-reader';
import { PdfLibEssaySheetRenderer } from './essay-exams.pdf';

// Ảnh trang tổng hợp: vẽ theo essaySheetGeometry (mốc góc, QR, lưới MSSV) và "chữ viết" trong khung trả lời, rồi
// xoay nghiêng, đặt trên nền bàn như ảnh chụp điện thoại. Bộ ảnh chụp thật là việc của F31.

const EXAM = '0f000000-0000-4000-8000-000000000002';
const PX = 6;
const LINES = [8, 8, 6]; // 3 câu, 2 trang

async function renderPage(opts: {
  page: number;
  qrStudentId?: string;
  bubbles?: string;
  inkQuestion?: number;
  examId?: string;
  rotate?: number;
}): Promise<Buffer> {
  const g = essaySheetGeometry();
  const W = g.page.width * PX;
  const H = g.page.height * PX;
  const parts: string[] = [];
  for (const f of g.fiducials) {
    const s = g.fiducialSize * PX;
    parts.push(
      `<rect x="${f.x * PX - s / 2}" y="${f.y * PX - s / 2}" width="${s}" height="${s}" fill="black"/>`,
    );
  }
  g.studentId.forEach((column, c) =>
    column.forEach((p, d) => {
      const filled = opts.bubbles?.[c] === String(d);
      parts.push(
        `<circle cx="${p.x * PX}" cy="${p.y * PX}" r="${2.5 * PX}" fill="${filled ? '#222' : 'none'}" stroke="#ccc"/>`,
      );
    }),
  );
  const layout = essayLayout(LINES);
  for (const r of layout.regions.filter((x) => x.page === opts.page)) {
    parts.push(
      `<rect x="${r.box.x * PX}" y="${r.box.y * PX}" width="${r.box.width * PX}" height="${r.box.height * PX}" fill="none" stroke="#999"/>`,
    );
    if (r.questionIndex === opts.inkQuestion)
      parts.push(
        `<rect x="${(r.answer.x + 10) * PX}" y="${(r.answer.y + 4) * PX}" width="${60 * PX}" height="${6 * PX}" fill="#1a1a1a"/>`,
      );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="white"/>${parts.join('')}</svg>`;
  const qr = await QRCode.toBuffer(
    essaySheetQrPayload(opts.examId ?? EXAM, opts.page, opts.qrStudentId),
    { type: 'png', margin: 0, width: g.qr.width * PX },
  );
  const flat = await sharp(Buffer.from(svg))
    .composite([{ input: qr, left: g.qr.x * PX, top: g.qr.y * PX }])
    .png()
    .toBuffer();
  return sharp(flat)
    .rotate(opts.rotate ?? 4, { background: '#8a7b66' })
    .extend({ top: 80, bottom: 80, left: 60, right: 60, background: '#8a7b66' })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function darkness(jpeg: Buffer): Promise<number> {
  const { data } = await sharp(jpeg)
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let dark = 0;
  for (const v of data) if (v < 100) dark++;
  return dark / data.length;
}

describe('SharpEssayPageReader', () => {
  const reader = new SharpEssayPageReader();
  const regions = essayLayout(LINES).regions;

  it('đọc QR có MSSV in sẵn, biết trang và cắt vùng trả lời các câu trên trang đó', async () => {
    const image = await renderPage({
      page: 2,
      qrStudentId: '20120001',
      inkQuestion: 1,
    });
    const out = await reader.read(image, EXAM, regions);
    expect(out.issues).toEqual([]);
    expect(out.reading).toMatchObject({
      page: 2,
      studentId: '20120001',
      examId: EXAM,
      questionIndexes: [1, 2],
    });
    expect(
      out.crops.map((c: { questionIndex: number }) => c.questionIndex),
    ).toEqual([1, 2]);
    const [withInk, blank] = out.crops;
    expect(withInk.width).toBe(Math.round(regions[1].answer.width * 8));
    expect(await darkness(withInk.image)).toBeGreaterThan(0.01);
    expect(await darkness(blank.image)).toBeLessThan(0.005);
  }, 30_000);

  it('phiếu trống: đọc MSSV từ lưới tô', async () => {
    const image = await renderPage({
      page: 1,
      bubbles: '20120002',
      inkQuestion: 0,
      rotate: -3,
    });
    const out = await reader.read(image, EXAM, regions);
    expect(out.reading.studentId).toBe('20120002');
    expect(out.reading.questionIndexes).toEqual([0]);
  }, 30_000);

  it('trang của bài khác: không cắt vùng, chờ xem lại (RB-77)', async () => {
    const image = await renderPage({
      page: 1,
      qrStudentId: '20120001',
      examId: '0f000000-0000-4000-8000-000000000009',
    });
    const out = await reader.read(image, EXAM, regions);
    expect(out.issues).toContain('WRONG_EXAM');
    expect(out.crops).toEqual([]);
  }, 30_000);

  it('không thấy mốc góc thì ESSAY_PAGE_UNREADABLE', async () => {
    const blank = await sharp({
      create: { width: 800, height: 1100, channels: 3, background: 'white' },
    })
      .jpeg()
      .toBuffer();
    await expect(reader.read(blank, EXAM, regions)).rejects.toMatchObject({
      code: 'ESSAY_PAGE_UNREADABLE',
    });
  });
});

describe('PdfLibEssaySheetRenderer', () => {
  const renderer = new PdfLibEssaySheetRenderer();
  const input = {
    examId: EXAM,
    title: 'Kiểm tra giữa kỳ CSC10004 · tự luận',
    className: 'CSC10004 · Nhóm 2',
    questions: LINES.map((answerLines) => ({ maxPoints: 10 / 3, answerLines })),
  };

  it('phiếu trống: một bộ 2 trang A4, chữ tiếng Việt nhúng font', async () => {
    const pdf = await PDFDocument.load(
      await renderer.render({ ...input, students: [] }),
    );
    expect(pdf.getPageCount()).toBe(2);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
  }, 30_000);

  it('in sẵn tên cả lớp: mỗi sinh viên một bộ', async () => {
    const pdf = await PDFDocument.load(
      await renderer.render({
        ...input,
        students: [
          { name: 'Trần Minh', studentId: '20120001' },
          { name: 'Lê Thu Trang', studentId: '20120002' },
        ],
      }),
    );
    expect(pdf.getPageCount()).toBe(4);
  }, 30_000);
});
