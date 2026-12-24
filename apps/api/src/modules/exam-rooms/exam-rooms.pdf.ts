import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { Injectable } from '@nestjs/common';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  INCIDENT_ACTION_LABELS,
  type ExamSeatingDetail,
} from '@classail/contracts';

export const EXAM_SEATING_PDF = Symbol('EXAM_SEATING_PDF');

export type SeatingPdfKind = 'seat-list' | 'sign-sheet' | 'minutes';

/** Xuất PDF của buổi thi (BRD v1.0 RB-90, RB-91): danh sách theo chỗ, danh sách ký tên, biên bản phòng thi. */
export interface ExamSeatingPdfRenderer {
  render(
    kind: SeatingPdfKind,
    seating: ExamSeatingDetail,
    printedAt: Date,
  ): Promise<Buffer>;
}

const INK = rgb(0, 0, 0);
const GRAY = rgb(0.45, 0.45, 0.45);
const LINE = rgb(0.75, 0.75, 0.75);
const FONT_FILE = 'Baloo2-Variable.ttf';
const A4 = { w: 595.28, h: 841.89 };
const M = 40;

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

/** Giờ Việt Nam dạng "08:30 28/12/2026". */
const vnTime = (d: Date | string) =>
  new Date(d).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

/** Ghế "A10" xếp sau "A9": so theo chữ hàng rồi số. */
function bySeat(a: string | null, b: string | null): number {
  if (!a) return b ? 1 : 0;
  if (!b) return -1;
  const pa = /^([A-Z]+)(\d+)$/.exec(a);
  const pb = /^([A-Z]+)(\d+)$/.exec(b);
  if (pa && pb)
    return pa[1].localeCompare(pb[1]) || Number(pa[2]) - Number(pb[2]);
  return a.localeCompare(b, 'vi');
}

@Injectable()
export class PdfLibExamSeatingRenderer implements ExamSeatingPdfRenderer {
  private readonly fontBytes = loadFont();

  async render(
    kind: SeatingPdfKind,
    s: ExamSeatingDetail,
    printedAt: Date,
  ): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(this.fontBytes, { subset: false });
    const w = new Writer(doc, font);
    const title =
      kind === 'seat-list'
        ? 'DANH SÁCH THEO CHỖ NGỒI'
        : kind === 'sign-sheet'
          ? 'DANH SÁCH KÝ TÊN DỰ THI'
          : 'BIÊN BẢN PHÒNG THI';
    w.header(title, s, printedAt);

    const people = [...s.participants].sort(
      (a, b) =>
        bySeat(a.seatLabel, b.seatLabel) || a.name.localeCompare(b.name, 'vi'),
    );
    const hasVersion = s.versionCodes.length > 0;

    if (kind === 'seat-list') {
      const cols = hasVersion
        ? [
            { label: 'Ghế', w: 60 },
            { label: 'MSSV', w: 90 },
            { label: 'Họ tên', w: 280 },
            { label: 'Mã đề', w: 85 },
          ]
        : [
            { label: 'Ghế', w: 60 },
            { label: 'MSSV', w: 100 },
            { label: 'Họ tên', w: 355 },
          ];
      w.table(
        cols,
        people.map((p) => [
          p.seatLabel ?? '—',
          p.studentId ?? '',
          p.name,
          ...(hasVersion ? [p.versionCode ?? ''] : []),
        ]),
      );
    } else if (kind === 'sign-sheet') {
      w.table(
        [
          { label: 'STT', w: 32 },
          { label: 'Ghế', w: 45 },
          { label: 'MSSV', w: 80 },
          { label: 'Họ tên', w: 190 },
          ...(hasVersion ? [{ label: 'Mã đề', w: 48 }] : []),
          { label: 'Ký tên', w: hasVersion ? 120 : 168 },
        ],
        people.map((p, i) => [
          String(i + 1),
          p.seatLabel ?? '—',
          p.studentId ?? '',
          p.name,
          ...(hasVersion ? [p.versionCode ?? ''] : []),
          p.attendance === 'ABSENT' ? 'Vắng' : '',
        ]),
        22,
      );
    } else {
      const count = (st: string) =>
        s.participants.filter((p) => p.attendance === st).length;
      w.line(`Số sinh viên dự thi: ${s.participants.length}`);
      w.line(
        `Có mặt: ${count('PRESENT') + count('LATE')} (đến muộn ${count('LATE')}) · Vắng: ${count('ABSENT')} · Chưa điểm danh: ${s.participants.filter((p) => !p.attendance).length}`,
      );
      w.gap(8);
      const absent = people.filter((p) => p.attendance === 'ABSENT');
      if (absent.length) {
        w.line('Sinh viên vắng:', 12);
        w.table(
          [
            { label: 'MSSV', w: 100 },
            { label: 'Họ tên', w: 300 },
            { label: 'Ghế', w: 115 },
          ],
          absent.map((p) => [p.studentId ?? '', p.name, p.seatLabel ?? '—']),
        );
      }
      const late = people.filter((p) => p.attendance === 'LATE');
      if (late.length) {
        w.line('Sinh viên đến muộn:', 12);
        w.table(
          [
            { label: 'MSSV', w: 100 },
            { label: 'Họ tên', w: 300 },
            { label: 'Giờ đến', w: 115 },
          ],
          late.map((p) => [
            p.studentId ?? '',
            p.name,
            p.arrivedAt ? vnTime(p.arrivedAt) : '',
          ]),
        );
      }
      w.line(`Vi phạm (${s.incidents.length}):`, 12);
      if (s.incidents.length)
        w.table(
          [
            { label: 'Giờ', w: 95 },
            { label: 'Sinh viên', w: 130 },
            { label: 'Hành vi', w: 190 },
            { label: 'Xử lý', w: 100 },
          ],
          s.incidents.map((i) => [
            vnTime(i.at),
            i.studentName ?? '—',
            i.note ? `${i.behavior} (${i.note})` : i.behavior,
            INCIDENT_ACTION_LABELS[i.action],
          ]),
        );
      else w.line('Không có.');
      w.gap(8);
      w.line('Ghi chú của phòng thi:', 12);
      w.paragraph(s.note || 'Không có.');
      w.gap(24);
      w.signatures(['Giám thị 1', 'Giám thị 2']);
    }
    w.footer(
      s.status === 'FINISHED'
        ? `Buổi thi kết thúc lúc ${vnTime(s.finishedAt as string)}.`
        : 'Buổi thi chưa kết thúc; số liệu có thể còn thay đổi.',
    );
    return Buffer.from(await doc.save());
  }
}

/** Viết từ trên xuống, tự sang trang. */
class Writer {
  private page: PDFPage;
  private y = A4.h - M;

  constructor(
    private readonly doc: PDFDocument,
    private readonly font: PDFFont,
  ) {
    this.page = doc.addPage([A4.w, A4.h]);
  }

  private ensure(h: number) {
    if (this.y - h < M) {
      this.page = this.doc.addPage([A4.w, A4.h]);
      this.y = A4.h - M;
    }
  }

  private text(s: string, x: number, size: number, color = INK, maxW?: number) {
    const t = maxW ? this.fit(s, size, maxW) : s;
    this.page.drawText(t, { x, y: this.y, size, font: this.font, color });
  }

  /**
   * Cắt chuỗi cho vừa bề rộng, bỏ phần dư và thêm dấu "…". Mỗi lần đo phải dựng lại cả đoạn chữ, nên dò từ đoạn ngắn,
   * nhân đôi tới khi tràn rồi tìm nhị phân: thời gian theo bề rộng cột, không theo độ dài nội dung.
   */
  private fit(s: string, size: number, maxW: number): string {
    const fits = (n: number) =>
      this.font.widthOfTextAtSize(s.slice(0, n), size) <= maxW;
    let ok = 1;
    let over = Math.min(16, s.length);
    while (over > ok && fits(over)) {
      ok = over;
      over = Math.min(over * 2, s.length);
    }
    if (ok >= s.length) return s;
    while (over - ok > 1) {
      const mid = (ok + over) >> 1;
      if (fits(mid)) ok = mid;
      else over = mid;
    }
    return ok > 1 ? `${s.slice(0, ok - 1)}…` : s.slice(0, 1);
  }

  header(title: string, s: ExamSeatingDetail, printedAt: Date) {
    this.text(title, M, 16);
    this.y -= 22;
    this.text(`${s.title} · ${s.className}`, M, 11);
    this.y -= 16;
    const when = s.startsAt
      ? `Bắt đầu ${vnTime(s.startsAt)}${s.durationMin ? ` · ${s.durationMin} phút` : ''}`
      : 'Chưa đặt giờ thi';
    this.text(
      `Phòng ${s.roomName} · ${when}${s.paperExamTitle ? ` · Bài: ${s.paperExamTitle}` : ''}`,
      M,
      10,
      GRAY,
      A4.w - 2 * M,
    );
    this.y -= 14;
    this.text(`In lúc ${vnTime(printedAt)}`, M, 9, GRAY);
    this.y -= 18;
  }

  line(s: string, size = 11) {
    this.ensure(18);
    this.text(s, M, size, INK, A4.w - 2 * M);
    this.y -= size + 7;
  }

  paragraph(s: string) {
    const words = s.split(/\s+/);
    let cur = '';
    for (const word of words) {
      const next = cur ? `${cur} ${word}` : word;
      if (this.font.widthOfTextAtSize(next, 10) > A4.w - 2 * M) {
        this.line(cur, 10);
        cur = word;
      } else cur = next;
    }
    if (cur) this.line(cur, 10);
  }

  gap(h: number) {
    this.y -= h;
  }

  table(cols: { label: string; w: number }[], rows: string[][], rowH = 18) {
    const drawHead = () => {
      this.ensure(rowH + 4);
      let x = M;
      for (const c of cols) {
        this.text(c.label, x + 3, 9, GRAY);
        x += c.w;
      }
      this.y -= 6;
      this.page.drawLine({
        start: { x: M, y: this.y },
        end: { x: M + cols.reduce((s, c) => s + c.w, 0), y: this.y },
        thickness: 0.8,
        color: INK,
      });
      this.y -= rowH - 6;
    };
    drawHead();
    for (const r of rows) {
      if (this.y - rowH < M) {
        this.page = this.doc.addPage([A4.w, A4.h]);
        this.y = A4.h - M;
        drawHead();
      }
      let x = M;
      r.forEach((cell, k) => {
        this.text(cell, x + 3, 10, INK, cols[k].w - 6);
        x += cols[k].w;
      });
      this.page.drawLine({
        start: { x: M, y: this.y - (rowH - 12) },
        end: {
          x: M + cols.reduce((s, c) => s + c.w, 0),
          y: this.y - (rowH - 12),
        },
        thickness: 0.4,
        color: LINE,
      });
      this.y -= rowH;
    }
    this.y -= 6;
  }

  signatures(roles: string[]) {
    this.ensure(80);
    const colW = (A4.w - 2 * M) / roles.length;
    roles.forEach((r, i) => {
      this.text(r, M + i * colW + 20, 11);
    });
    this.y -= 14;
    roles.forEach((_, i) => {
      this.text('(Ký, ghi rõ họ tên)', M + i * colW + 20, 9, GRAY);
    });
    this.y -= 60;
  }

  footer(s: string) {
    this.ensure(20);
    this.text(s, M, 9, GRAY);
  }
}
