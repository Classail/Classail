import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import {
  ESSAY_SHEET_SPEC_VERSION,
  essaySheetGeometry,
  parseEssaySheetQr,
  type EssayPageIssue,
  type EssayPageReading,
  type EssayRegion,
  type SheetRect,
} from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import {
  isAmbiguous,
  isMarked,
  SharpSheetRecognizer,
} from '../paper-exams/paper-exams.recognizer';
import {
  applyHomography,
  sample,
  type GrayImage,
  type Homography,
} from '../paper-exams/paper-exams.vision';

export type { EssayPageIssue };

export interface EssayAnswerCrop {
  questionIndex: number;
  /** JPEG vùng trả lời đã nắn thẳng, không có tiêu đề trang, họ tên hay MSSV (RB-80). */
  image: Buffer;
  width: number;
  height: number;
}

export interface EssayPageRead {
  reading: EssayPageReading;
  issues: EssayPageIssue[];
  crops: EssayAnswerCrop[];
}

export const ESSAY_PAGE_READER = Symbol('ESSAY_PAGE_READER');

export interface EssayPageReader {
  /**
   * Đọc một ảnh trang của bài `examId` có bố cục `regions` (essayLayout). Không thấy bốn mốc góc thì ném
   * ESSAY_PAGE_UNREADABLE. Đọc được QR thì biết trang và cắt vùng trả lời các câu trên trang đó. `page` có giá trị
   * (giảng viên gán trang chờ, RB-77) thì cắt theo trang đó, không cần QR.
   */
  read(
    image: Buffer,
    examId: string,
    regions: EssayRegion[],
    page?: number,
  ): Promise<EssayPageRead>;
}

/** Độ phân giải ảnh cắt: 8 điểm ảnh mỗi mm, đủ rõ chữ viết tay cho mô hình chép chữ. */
const CROP_PX_PER_MM = 8;

/**
 * Dùng chung bộ tìm tờ phiếu, đọc QR và đo ô tô của F22 (SharpSheetRecognizer) vì phiếu tự luận cùng mốc góc, vùng
 * QR và lưới MSSV với phiếu trắc nghiệm (essaySheetGeometry).
 */
@Injectable()
export class SharpEssayPageReader implements EssayPageReader {
  private readonly sheet = new SharpSheetRecognizer();

  async read(
    image: Buffer,
    examId: string,
    regions: EssayRegion[],
    pageOverride?: number,
  ): Promise<EssayPageRead> {
    const g = essaySheetGeometry();
    const gray = await this.sheet.decode(image);
    const h = this.sheet.locateSheet(gray, g);
    if (!h)
      throw new AppError(
        'ESSAY_PAGE_UNREADABLE',
        'Không thấy đủ bốn ô vuông đen ở bốn góc trang. Chụp lại cho cả trang nằm trong khung, đủ sáng.',
      );

    const issues = new Set<EssayPageIssue>();
    const qrPayload = this.sheet.readQr(gray, h, g);
    const qr = qrPayload ? parseEssaySheetQr(qrPayload) : null;
    if (!qr) issues.add('QR_UNREADABLE');
    else if (qr.examId.toLowerCase() !== examId.toLowerCase())
      issues.add('WRONG_EXAM');

    let studentId = qr?.studentId ?? null;
    if (!studentId) {
      studentId = this.readStudentId(gray, h, g.studentId, issues);
      if (!studentId) issues.add('STUDENT_ID_UNREADABLE');
    }

    const page =
      pageOverride ?? (qr && !issues.has('WRONG_EXAM') ? qr.page : null);
    const onPage = page === null ? [] : regions.filter((r) => r.page === page);
    const crops: EssayAnswerCrop[] = [];
    for (const r of onPage)
      crops.push(await this.crop(gray, h, r.questionIndex, r.answer));

    return {
      reading: {
        spec: ESSAY_SHEET_SPEC_VERSION,
        qrPayload,
        examId: qr?.examId ?? null,
        page,
        studentId,
        questionIndexes: onPage.map((r) => r.questionIndex),
      },
      issues: [...issues],
      crops,
    };
  }

  private readStudentId(
    gray: GrayImage,
    h: Homography,
    columns: { x: number; y: number }[][],
    issues: Set<EssayPageIssue>,
  ): string | null {
    let digits = '';
    for (const column of columns) {
      const fills = column.map((c) => this.sheet.fillAt(gray, h, c));
      if (fills.some(isAmbiguous)) issues.add('LOW_CONFIDENCE');
      const marked = fills.flatMap((f, d) => (isMarked(f) ? [d] : []));
      if (marked.length !== 1) return null;
      digits += String(marked[0]);
    }
    return digits;
  }

  /** Lấy mẫu vùng trả lời theo phép biến đổi phối cảnh rồi nén JPEG (ảnh đã nắn thẳng). */
  private async crop(
    gray: GrayImage,
    h: Homography,
    questionIndex: number,
    rect: SheetRect,
  ): Promise<EssayAnswerCrop> {
    const width = Math.round(rect.width * CROP_PX_PER_MM);
    const height = Math.round(rect.height * CROP_PX_PER_MM);
    const raw = Buffer.alloc(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const p = applyHomography(h, {
          x: rect.x + (x + 0.5) / CROP_PX_PER_MM,
          y: rect.y + (y + 0.5) / CROP_PX_PER_MM,
        });
        raw[y * width + x] = sample(gray, p.x, p.y);
      }
    const image = await sharp(raw, { raw: { width, height, channels: 1 } })
      .jpeg({ quality: 85 })
      .toBuffer();
    return { questionIndex, image, width, height };
  }
}
