import { Injectable, NotImplementedException } from '@nestjs/common';
import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_IMPORT_LIMITS,
  type QuestionImportFormat,
  type QuestionImportPreview,
} from '@aquora/contracts';

/**
 * Đọc file câu hỏi thành AnyQuestionInput và lỗi theo dòng (F9, SCRUM-144; BRD v0.7 BR-TEA-14, RB-61).
 * Không ghi gì. Định dạng file: QUESTION_IMPORT_COLUMNS ở @aquora/contracts và docs/backend/question-types.md mục 6.
 */
@Injectable()
export class QuestionImportParser {
  /** Nhận dạng theo phần mở rộng và mimetype; khác .json, .csv, .xlsx thì null (IMPORT_FILE_INVALID ở service). */
  detectFormat(
    filename: string,
    mimetype: string,
  ): QuestionImportFormat | null {
    const ext = filename.toLowerCase().split('.').pop();
    if (ext === 'json' || mimetype === 'application/json') return 'json';
    if (ext === 'csv' || mimetype === 'text/csv') return 'csv';
    if (
      ext === 'xlsx' ||
      mimetype ===
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
      return 'xlsx';
    return null;
  }

  /**
   * Quy tắc:
   * - json: mảng AnyQuestionInput; csv: UTF-8 (bỏ BOM), dòng đầu là tiêu đề đúng QUESTION_IMPORT_COLUMNS;
   *   xlsx: trang tính đầu tiên, cùng cột (đọc bằng exceljs).
   * - Quá QUESTION_IMPORT_LIMITS.maxQuestions câu: một issue chung, không trả câu nào.
   * - Mỗi câu kiểm tra theo RB-02a đến RB-02h (dùng chung hàm kiểm tra của trang soạn quiz, F18); lỗi ghi issue
   *   { row, field, message } tiếng Việt, ví dụ "Dòng 12: thiếu đáp án đúng".
   */
  async parse(
    file: Buffer,
    format: QuestionImportFormat,
  ): Promise<QuestionImportPreview> {
    throw new NotImplementedException(
      `TODO(SCRUM-144): đọc ${file.length} byte dạng ${format} (tối đa ${QUESTION_IMPORT_LIMITS.maxQuestions} câu, cột ${QUESTION_IMPORT_COLUMNS.join(', ')})`,
    );
  }

  /** File mẫu tải về cho từng định dạng; có ví dụ mọi dạng câu, dữ liệu HCMUS. */
  async template(format: QuestionImportFormat): Promise<Buffer> {
    throw new NotImplementedException(`TODO(SCRUM-144): file mẫu ${format}`);
  }
}
