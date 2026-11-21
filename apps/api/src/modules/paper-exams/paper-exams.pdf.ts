import { Injectable, NotImplementedException } from '@nestjs/common';
import {
  paperSheetGeometry,
  paperSheetQrPayload,
  type AnyQuestionSnapshot,
  type PaperExamVersionView,
  type PaperSheetLayout,
} from '@aquora/contracts';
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

/** Cài đặt PDF (F21). Chọn thư viện (ví dụ pdf-lib hoặc pdfkit), vẽ đúng toạ độ milimét của paperSheetGeometry. */
@Injectable()
export class DefaultPaperExamPdfRenderer implements PaperExamPdfRenderer {
  async renderExam(
    input: PaperExamPdfInput,
    version: PaperExamVersionView,
  ): Promise<Buffer> {
    throw new NotImplementedException(
      `TODO(SCRUM-156): PDF đề "${input.title}" mã ${version.code}, ${version.questionOrder.length} câu`,
    );
  }

  async renderSheets(
    input: PaperExamPdfInput,
    students: RosterStudent[] | null,
  ): Promise<Buffer> {
    const geometry = paperSheetGeometry(input.layout);
    throw new NotImplementedException(
      `TODO(SCRUM-156): PDF phiếu ${input.layout} (${geometry.answers.length} câu), ${students ? `${students.length} trang in sẵn tên` : 'một trang trống'}, QR ${paperSheetQrPayload(input.examId)}`,
    );
  }
}
