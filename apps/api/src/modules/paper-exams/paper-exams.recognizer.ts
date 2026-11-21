import { Injectable, NotImplementedException } from '@nestjs/common';
import {
  PAPER_RECOGNITION,
  paperSheetGeometry,
  type PaperRecognition,
  type PaperSheetLayout,
} from '@aquora/contracts';

export const SHEET_RECOGNIZER = Symbol('SHEET_RECOGNIZER');

/**
 * Đọc một ảnh phiếu theo bố cục ở @aquora/contracts (paperSheetGeometry). Không biết gì về đáp án hay lớp:
 * chỉ trả ô đã tô, MSSV, mã đề, QR và độ chắc chắn. Chấm điểm, khớp sinh viên làm ở PaperSheetsService.
 * Đổi thư viện xử lý ảnh chỉ đổi cài đặt ở paper-exams.module.ts.
 */
export interface SheetRecognizer {
  /** Ảnh không thấy đủ bốn mốc góc hoặc không đọc được thì ném PAPER_SHEET_UNREADABLE. */
  recognize(image: Buffer, layout: PaperSheetLayout): Promise<PaperRecognition>;
}

/**
 * Cài đặt nhận dạng ở API (F22, BRD v0.7 RB-50; quy trình ở docs/backend/paper-exams.md mục 4).
 * 2 ngày đầu của F22 chọn thư viện (ví dụ OpenCV bản WebAssembly hoặc sharp kèm xử lý tự viết) và ghi ADR.
 */
@Injectable()
export class OpenCvSheetRecognizer implements SheetRecognizer {
  /**
   * Quy tắc:
   * - Chuẩn hoá: đọc ảnh, xoay theo EXIF, đổi xám, cân bằng sáng (CLAHE hoặc tương đương).
   * - Tìm bốn mốc góc (ô vuông đen đặc fiducialSize mm); thiếu mốc thì PAPER_SHEET_UNREADABLE.
   * - Biến đổi phối cảnh về hệ toạ độ milimét của paperSheetGeometry(layout); đọc QR trong vùng qr.
   * - Với mỗi ô: tỷ lệ điểm tối trong hình tròn bubbleDiameter → fill. fill ≥ PAPER_RECOGNITION.markedFill là
   *   đã tô; trong khoảng ambiguousFill..markedFill là mờ → LOW_CONFIDENCE.
   * - MSSV, mã đề: mỗi cột đúng một ô tô; cột trống hoặc nhiều ô → STUDENT_ID_UNREADABLE, VERSION_UNREADABLE.
   * - Câu tô nhiều ô không bỏ đi ở đây: trả hết trong marks; MULTIPLE_MARKS do service quyết theo dạng câu.
   * - confidence = mức chắc chắn thấp nhất trên phiếu (ô gần ngưỡng nhất).
   */
  async recognize(
    image: Buffer,
    layout: PaperSheetLayout,
  ): Promise<PaperRecognition> {
    const geometry = paperSheetGeometry(layout);
    throw new NotImplementedException(
      `TODO(SCRUM-157): đọc ảnh ${image.length} byte theo bố cục ${layout} (${geometry.answers.length} câu, ngưỡng tô ${PAPER_RECOGNITION.markedFill})`,
    );
  }
}
