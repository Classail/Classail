import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { Injectable } from '@nestjs/common';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  paperSheetGeometry,
  paperSheetQrPayload,
  questionTypeOf,
  type AnyQuestionSnapshot,
  type PaperExamVersionView,
  type PaperSheetLayout,
} from '@classail/contracts';
import type { RosterStudent } from './paper-exams.repository';

export const PAPER_EXAM_PDF = Symbol('PAPER_EXAM_PDF');

export interface PaperExamPdfInput {
  examId: string;
  title: string;
  className: string;
  layout: PaperSheetLayout;
  questions: AnyQuestionSnapshot[];
}

/** Xuất PDF đề thi và phiếu trả lời (F21, RB-48). In thử trên A4 bằng máy in thường. */
export interface PaperExamPdfRenderer {
  /** Đề của một mã đề: câu và lựa chọn theo thứ tự đã trộn, mã đề in ở đầu trang; không in đáp án. */
  renderExam(
    input: PaperExamPdfInput,
    version: PaperExamVersionView,
  ): Promise<Buffer>;
  /**
   * Phiếu trả lời theo paperSheetGeometry(layout): bốn mốc góc, QR paperSheetQrPayload, vùng tô MSSV 8 cột,
   * vùng tô mã đề 3 cột, các câu A đến E. students có giá trị thì in mỗi sinh viên một trang, sẵn họ tên, MSSV
   * và QR có MSSV; null thì in một trang trống.
   */
  renderSheets(
    input: PaperExamPdfInput,
    students: RosterStudent[] | null,
  ): Promise<Buffer>;
}

const MM = 72 / 25.4;
const INK = rgb(0, 0, 0);
const GRAY = rgb(0.55, 0.55, 0.55);
const BUBBLE_COLOR = rgb(0.73, 0.73, 0.73);
const FONT_FILE = 'Baloo2-Variable.ttf';

function loadFont(): Buffer {
  const candidates = [
    join(__dirname, 'assets', 'fonts', FONT_FILE),
    join(__dirname, '..', '..', 'assets', 'fonts', FONT_FILE),
  ];
  const path = candidates.find((p) => existsSync(p));
  if (!path) throw new Error(`Thiếu font ${FONT_FILE} trong assets/fonts`);
  return readFileSync(path);
}

/** Cài đặt PDF (F21). Chọn thư viện (ví dụ pdf-lib hoặc pdfkit), vẽ đúng toạ độ milimét của paperSheetGeometry. */
@Injectable()
export class DefaultPaperExamPdfRenderer implements PaperExamPdfRenderer {
  private fontBytes: Buffer | null = null;

  async renderExam(
    input: PaperExamPdfInput,
    version: PaperExamVersionView,
  ): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    this.fontBytes ??= loadFont();
    const font = await doc.embedFont(this.fontBytes, { subset: false });

    const PAGE_WIDTH = 210 * MM;
    const PAGE_HEIGHT = 297 * MM;
    const MARGIN_LEFT = 20 * MM;
    const MARGIN_RIGHT = 20 * MM;
    const MARGIN_TOP = 20 * MM;
    const MARGIN_BOTTOM = 25 * MM;
    const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

    const wrapLines = (
      str: string,
      size: number,
      maxWidth: number,
    ): string[] => {
      const words = str.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let currentLine = '';
      for (const word of words) {
        const candidate = currentLine ? `${currentLine} ${word}` : word;
        const width = font.widthOfTextAtSize(candidate, size);
        if (width <= maxWidth) {
          currentLine = candidate;
        } else {
          if (currentLine) lines.push(currentLine);
          currentLine = word;
        }
      }
      if (currentLine) lines.push(currentLine);
      return lines.length > 0 ? lines : [''];
    };

    let currentPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const pages: PDFPage[] = [currentPage];
    let cursorY = PAGE_HEIGHT - MARGIN_TOP;

    const checkPageBreak = (neededHeight: number) => {
      if (cursorY - neededHeight < MARGIN_BOTTOM) {
        currentPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        pages.push(currentPage);
        cursorY = PAGE_HEIGHT - MARGIN_TOP;
      }
    };

    // Tiêu đề trang đầu
    currentPage.drawText('TRƯỜNG ĐẠI HỌC KHOA HỌC TỰ NHIÊN - ĐHQG-HCM', {
      x: MARGIN_LEFT,
      y: cursorY - 10,
      size: 9.5,
      font,
      color: INK,
    });
    currentPage.drawText(`Lớp: ${input.className}`, {
      x: MARGIN_LEFT,
      y: cursorY - 24,
      size: 9,
      font,
      color: GRAY,
    });
    currentPage.drawText(input.title, {
      x: MARGIN_LEFT,
      y: cursorY - 38,
      size: 12,
      font,
      color: INK,
    });

    // Mã đề bên phải
    const verText = `MÃ ĐỀ: ${version.code}`;
    const verWidth = font.widthOfTextAtSize(verText, 14);
    currentPage.drawText(verText, {
      x: PAGE_WIDTH - MARGIN_RIGHT - verWidth,
      y: cursorY - 18,
      size: 14,
      font,
      color: INK,
    });

    const countText = `Số câu hỏi: ${version.questionOrder.length} câu`;
    const countWidth = font.widthOfTextAtSize(countText, 9.5);
    currentPage.drawText(countText, {
      x: PAGE_WIDTH - MARGIN_RIGHT - countWidth,
      y: cursorY - 32,
      size: 9.5,
      font,
      color: GRAY,
    });

    cursorY -= 48;

    currentPage.drawText(
      '(Thí sinh không được sử dụng tài liệu. Hãy tô đúng mã đề và MSSV vào phiếu trả lời)',
      {
        x: MARGIN_LEFT,
        y: cursorY,
        size: 8.5,
        font,
        color: GRAY,
      },
    );
    cursorY -= 8;

    currentPage.drawLine({
      start: { x: MARGIN_LEFT, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN_RIGHT, y: cursorY },
      thickness: 0.6,
      color: GRAY,
    });
    cursorY -= 16;

    for (let p = 0; p < version.questionOrder.length; p++) {
      const qIdx = version.questionOrder[p];
      const q = input.questions[qIdx];
      const type = questionTypeOf(q);

      const qTitle = `Câu ${p + 1}: ${q.text}`;
      const qLines = wrapLines(qTitle, 9.5, CONTENT_WIDTH);
      const qHeight = qLines.length * 13 + 6;

      let optionsList: { letter: string; text: string }[] = [];
      if (type === 'TRUE_FALSE') {
        optionsList = [
          { letter: 'A', text: 'Đúng' },
          { letter: 'B', text: 'Sai' },
        ];
      } else {
        const optOrder = version.optionOrders[p] ?? [0, 1, 2, 3];
        const rawOptions =
          'options' in q && Array.isArray(q.options) ? q.options : [];
        optionsList = optOrder.map((origIdx, j) => ({
          letter: String.fromCharCode(65 + j),
          text: rawOptions[origIdx] ?? '',
        }));
      }

      const optionLineBlocks = optionsList.map((opt) =>
        wrapLines(`${opt.letter}. ${opt.text}`, 9, CONTENT_WIDTH - 15 * MM),
      );
      const totalOptionLines = optionLineBlocks.reduce(
        (acc, b) => acc + b.length,
        0,
      );
      const totalBlockHeight = qHeight + totalOptionLines * 12 + 10;

      checkPageBreak(totalBlockHeight);

      for (const line of qLines) {
        currentPage.drawText(line, {
          x: MARGIN_LEFT,
          y: cursorY,
          size: 9.5,
          font,
          color: INK,
        });
        cursorY -= 13;
      }
      cursorY -= 3;

      for (const block of optionLineBlocks) {
        for (const line of block) {
          currentPage.drawText(line, {
            x: MARGIN_LEFT + 8 * MM,
            y: cursorY,
            size: 9,
            font,
            color: INK,
          });
          cursorY -= 12;
        }
      }
      cursorY -= 8;
    }

    const totalPages = pages.length;
    pages.forEach((page, idx) => {
      const footerText = `Trang ${idx + 1}/${totalPages} — Mã đề ${version.code}`;
      const footerWidth = font.widthOfTextAtSize(footerText, 8.5);
      page.drawText(footerText, {
        x: (PAGE_WIDTH - footerWidth) / 2,
        y: 12 * MM,
        size: 8.5,
        font,
        color: GRAY,
      });
    });

    doc.setTitle(`Đề thi ${input.title} - Mã đề ${version.code}`);
    return Buffer.from(await doc.save());
  }

  async renderSheets(
    input: PaperExamPdfInput,
    students: RosterStudent[] | null,
  ): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    this.fontBytes ??= loadFont();
    const font = await doc.embedFont(this.fontBytes, { subset: false });
    const geometry = paperSheetGeometry(input.layout);

    const list: (RosterStudent | null)[] =
      students && students.length > 0 ? students : [null];

    for (const student of list) {
      await this.drawSheetPage(doc, font, input, geometry, student);
    }

    doc.setTitle(`Phiếu trả lời - ${input.title}`);
    return Buffer.from(await doc.save());
  }

  private async drawSheetPage(
    doc: PDFDocument,
    font: PDFFont,
    input: PaperExamPdfInput,
    g: ReturnType<typeof paperSheetGeometry>,
    student: RosterStudent | null,
  ): Promise<void> {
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

    // 1. Mốc góc (Fiducials): 4 ô vuông đen đặc cạnh 8 mm
    for (const f of g.fiducials) {
      const s = g.fiducialSize;
      page.drawRectangle({
        ...rect(f.x - s / 2, f.y - s / 2, s, s),
        color: INK,
      });
    }

    // 2. QR: tại g.qr (x: 160, y: 24, w: 30, h: 30)
    const qrPayload = paperSheetQrPayload(
      input.examId,
      student?.studentId ?? undefined,
    );
    const qrPng = await QRCode.toBuffer(qrPayload, {
      type: 'png',
      margin: 0,
      errorCorrectionLevel: 'M',
      width: 360,
    });
    const qrImage = await doc.embedPng(qrPng);
    page.drawImage(qrImage, rect(g.qr.x, g.qr.y, g.qr.width, g.qr.height));

    // 3. Tiêu đề và đầu phiếu
    text(input.title, g.header.x, g.header.y + 6, 12, INK);
    text('PHIẾU TRẢ LỜI TRẮC NGHIỆM', g.header.x, g.header.y + 11.5, 10, INK);
    text(`Lớp: ${input.className}`, g.header.x, g.header.y + 16.5, 9, GRAY);
    text(
      student
        ? `Họ tên: ${student.name}`
        : 'Họ tên: ...........................................................',
      g.header.x,
      g.header.y + 22,
      10,
      INK,
    );
    text(
      student?.studentId
        ? `MSSV: ${student.studentId}`
        : 'MSSV: ...........................................................',
      g.header.x,
      g.header.y + 27,
      9,
      GRAY,
    );
    // Phòng, ghế, mã đề theo buổi thi (F46): giám thị phát phiếu theo chỗ; đặt cạnh dòng tên phiếu vì dòng này ngắn
    const place = [
      student?.room ? `Phòng ${student.room}` : null,
      student?.seat ? `Ghế ${student.seat}` : null,
      student?.versionCode ? `Mã đề ${student.versionCode}` : null,
    ].filter(Boolean);
    if (place.length > 0)
      text(place.join(' · '), g.header.x + 68, g.header.y + 11.5, 10, INK);

    // Ghi chú
    text(
      'Tô kín ô bằng bút chì 2B hoặc bút đậm. Không vẽ lên 4 mốc góc và mã QR.',
      20,
      56,
      8,
      GRAY,
    );

    // 4. Lưới MSSV (8 cột x 10 chữ số)
    const firstSid = g.studentId[0][0];
    page.drawText('MSSV', {
      x: (firstSid.x - 3) * MM,
      y: (H - firstSid.y + 7) * MM,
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
          borderColor: BUBBLE_COLOR,
          borderWidth: 0.35,
        });
        page.drawText(String(digit), {
          x: (c.x - 0.9) * MM,
          y: (H - c.y - 1.1) * MM,
          size: 6,
          font,
          color: BUBBLE_COLOR,
        });
      });
    }

    // 5. Lưới Mã đề (3 cột x 10 chữ số)
    const firstVer = g.versionCode[0][0];
    page.drawText('Mã đề', {
      x: (firstVer.x - 3) * MM,
      y: (H - firstVer.y + 7) * MM,
      size: 9,
      font,
      color: GRAY,
    });
    for (const column of g.versionCode) {
      column.forEach((c, digit) => {
        page.drawCircle({
          x: c.x * MM,
          y: (H - c.y) * MM,
          size: 2.5 * MM,
          borderColor: BUBBLE_COLOR,
          borderWidth: 0.35,
        });
        page.drawText(String(digit), {
          x: (c.x - 0.9) * MM,
          y: (H - c.y - 1.1) * MM,
          size: 6,
          font,
          color: BUBBLE_COLOR,
        });
      });
    }

    // 6. Ô tô đáp án (Answers)
    const letters = ['A', 'B', 'C', 'D', 'E'];
    g.answers.forEach((row, p) => {
      page.drawText(String(p + 1), {
        x: (row[0].x - 7.5) * MM,
        y: (H - row[0].y - 1.2) * MM,
        size: 7.5,
        font,
        color: INK,
      });

      row.forEach((c, j) => {
        page.drawCircle({
          x: c.x * MM,
          y: (H - c.y) * MM,
          size: 2.5 * MM,
          borderColor: BUBBLE_COLOR,
          borderWidth: 0.35,
        });
        page.drawText(letters[j], {
          x: (c.x - 1.1) * MM,
          y: (H - c.y - 1.1) * MM,
          size: 6,
          font,
          color: BUBBLE_COLOR,
        });
      });
    });
  }
}
