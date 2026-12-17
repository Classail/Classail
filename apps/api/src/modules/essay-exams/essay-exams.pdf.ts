import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { Injectable } from '@nestjs/common';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  ESSAY_PAGE,
  essayLayout,
  essaySheetGeometry,
  essaySheetQrPayload,
} from '@classail/contracts';

/** Một sinh viên khi in phiếu có sẵn tên (RB-76). */
export interface EssaySheetStudent {
  name: string;
  studentId: string | null;
}

export interface EssaySheetPdfInput {
  examId: string;
  title: string;
  className: string;
  questions: { maxPoints: number; answerLines: number }[];
  /** Rỗng: một bộ phiếu trống. Có: mỗi sinh viên một bộ, QR chứa MSSV. */
  students: EssaySheetStudent[];
}

export const ESSAY_SHEET_PDF = Symbol('ESSAY_SHEET_PDF');

export interface EssaySheetPdfRenderer {
  render(input: EssaySheetPdfInput): Promise<Buffer>;
}

const MM = 72 / 25.4;
const INK = rgb(0, 0, 0);
const GRAY = rgb(0.55, 0.55, 0.55);
const LIGHT = rgb(0.8, 0.8, 0.8);
const FONT_FILE = 'Baloo2-Variable.ttf';

/** Font có dấu tiếng Việt (OFL), chép vào dist/assets khi build; khi chạy test đọc từ src/assets. */
function loadFont(): Buffer {
  const candidates = [
    join(__dirname, 'assets', 'fonts', FONT_FILE),
    join(__dirname, '..', '..', 'assets', 'fonts', FONT_FILE),
  ];
  const path = candidates.find((p) => existsSync(p));
  if (!path) throw new Error(`Thiếu font ${FONT_FILE} trong assets/fonts`);
  return readFileSync(path);
}

const formatPoints = (p: number) =>
  p.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/**
 * Phiếu tự luận A4 theo essaySheetGeometry và essayLayout (RB-76): bốn mốc góc đen đặc, QR mỗi trang (mã bài, số
 * trang, MSSV in sẵn), lưới tô MSSV, khung trả lời từng câu có dòng kẻ. Viền ô và chữ in xám để bộ đọc ảnh chỉ thấy
 * mốc góc và mực của sinh viên.
 */
@Injectable()
export class PdfLibEssaySheetRenderer implements EssaySheetPdfRenderer {
  private fontBytes: Buffer | null = null;

  async render(input: EssaySheetPdfInput): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    this.fontBytes ??= loadFont();
    // Không cắt font: fontkit cắt font biến thiên (variable) làm mất nét nhiều chữ; nhúng nguyên một lần mỗi tệp.
    const font = await doc.embedFont(this.fontBytes, { subset: false });
    const layout = essayLayout(input.questions.map((q) => q.answerLines));
    const sets: (EssaySheetStudent | null)[] = input.students.length
      ? input.students
      : [null];
    for (const student of sets) {
      for (let page = 1; page <= layout.pageCount; page++) {
        await this.drawPage(doc, font, input, layout, page, student);
      }
    }
    doc.setTitle(input.title);
    return Buffer.from(await doc.save());
  }

  private async drawPage(
    doc: PDFDocument,
    font: PDFFont,
    input: EssaySheetPdfInput,
    layout: ReturnType<typeof essayLayout>,
    pageNo: number,
    student: EssaySheetStudent | null,
  ): Promise<void> {
    const g = essaySheetGeometry();
    const page = doc.addPage([g.page.width * MM, g.page.height * MM]);
    const H = g.page.height;
    const rect = (x: number, y: number, w: number, h: number) => ({
      x: x * MM,
      y: (H - y - h) * MM,
      width: w * MM,
      height: h * MM,
    });
    const text = (s: string, x: number, y: number, size: number, color = INK) =>
      page.drawText(s, { x: x * MM, y: (H - y) * MM, size, font, color });

    // Mốc góc: ô vuông đen đặc, tâm tại toạ độ trong bố cục.
    for (const f of g.fiducials) {
      const s = g.fiducialSize;
      page.drawRectangle({
        ...rect(f.x - s / 2, f.y - s / 2, s, s),
        color: INK,
      });
    }

    // QR: mã bài, số trang, MSSV in sẵn.
    const qr = await QRCode.toBuffer(
      essaySheetQrPayload(
        input.examId,
        pageNo,
        student?.studentId ?? undefined,
      ),
      { type: 'png', margin: 0, errorCorrectionLevel: 'M', width: 360 },
    );
    const qrImage = await doc.embedPng(qr);
    page.drawImage(qrImage, rect(g.qr.x, g.qr.y, g.qr.width, g.qr.height));

    // Tiêu đề.
    text(input.title, g.header.x, g.header.y + 6, 12);
    text(`Lớp: ${input.className}`, g.header.x, g.header.y + 13, 9, GRAY);
    text(
      student
        ? `Họ tên: ${student.name}`
        : 'Họ tên: ..................................................',
      g.header.x,
      g.header.y + 21,
      10,
    );
    text(
      `Trang ${pageNo}/${layout.pageCount}`,
      g.header.x,
      g.header.y + 28,
      9,
      GRAY,
    );

    this.drawStudentIdGrid(page, font, g, H);

    text('Viết câu trả lời trong khung của từng câu.', 92, 70, 9, GRAY);
    text('Không viết lên bốn ô vuông đen và mã QR.', 92, 76, 9, GRAY);
    text('Tô kín ô MSSV bằng bút mực đậm hoặc bút chì 2B.', 92, 82, 9, GRAY);

    for (const region of layout.regions.filter((r) => r.page === pageNo)) {
      const q = input.questions[region.questionIndex];
      const b = region.box;
      page.drawRectangle({
        ...rect(b.x, b.y, b.width, b.height),
        borderColor: GRAY,
        borderWidth: 0.6,
      });
      text(
        `Câu ${region.questionIndex + 1} (${formatPoints(q.maxPoints)} điểm)`,
        b.x + 2,
        b.y + ESSAY_PAGE.labelHeight - 2.5,
        9,
        GRAY,
      );
      for (let i = 1; i <= q.answerLines; i++) {
        const y = b.y + ESSAY_PAGE.labelHeight + i * ESSAY_PAGE.linePitch;
        page.drawLine({
          start: { x: (b.x + 2) * MM, y: (H - y) * MM },
          end: { x: (b.x + b.width - 2) * MM, y: (H - y) * MM },
          thickness: 0.3,
          color: LIGHT,
        });
      }
    }
  }

  /** Lưới tô MSSV 8 cột × 10 chữ số, viền và số in xám (như phiếu trắc nghiệm). */
  private drawStudentIdGrid(
    page: PDFPage,
    font: PDFFont,
    g: ReturnType<typeof essaySheetGeometry>,
    H: number,
  ): void {
    const first = g.studentId[0][0];
    page.drawText('MSSV', {
      x: (first.x - 3) * MM,
      y: (H - first.y + 7) * MM,
      size: 9,
      font,
      color: GRAY,
    });
    for (const column of g.studentId) {
      column.forEach((c, digit) => {
        page.drawCircle({
          x: c.x * MM,
          y: (H - c.y) * MM,
          size: 2.5 * MM,
          borderColor: LIGHT,
          borderWidth: 0.5,
        });
        page.drawText(String(digit), {
          x: (c.x - 0.9) * MM,
          y: (H - c.y - 1.1) * MM,
          size: 6,
          font,
          color: LIGHT,
        });
      });
    }
  }
}
