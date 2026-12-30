import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_LIMITS,
  type AnyQuestionInput,
  type QuestionMediaInput,
} from '@classail/contracts';
import { importRow, toCsv } from './importFormat';
import { questionIssues } from './validate';

/**
 * Xuất câu hỏi của một quiz ra tệp CSV, Excel đúng mẫu nhập (QUESTION_IMPORT_COLUMNS), để nhập lại được qua
 * POST /quizzes/import/preview. Tệp tạo ở trình duyệt từ QuizDetail, không qua API. Cách ghi từng ô dùng lại
 * `importRow` của trang mẫu định dạng (importFormat.ts) nên xuất và mẫu nhập không lệch nhau.
 */

export const QUESTION_EXPORT_FORMATS = ['csv', 'xlsx'] as const;
export type QuestionExportFormat = (typeof QUESTION_EXPORT_FORMATS)[number];

/**
 * Điều mẫu nhập không giữ được, báo trước khi tải:
 * - `incomplete`: câu nháp còn thiếu nội dung, nhập lại sẽ báo lỗi ở dòng đó;
 * - `fillInMatching`: FILL_IN có cách so đáp án khác mặc định, nhập lại về mặc định;
 * - `openEndedMaxLength`: OPEN_ENDED có giới hạn ký tự khác mặc định, nhập lại về mặc định;
 * - `images`: câu có ảnh, tệp chỉ giữ phần chữ;
 * - `separator`: đáp án FILL_IN hoặc vế ghép MATCHING chứa "|", ký tự mẫu dùng để tách.
 */
export type ExportWarningKind =
  | 'incomplete'
  | 'fillInMatching'
  | 'openEndedMaxLength'
  | 'images'
  | 'separator';

export interface ExportWarning {
  kind: ExportWarningKind;
  /** Số thứ tự câu trong quiz, từ 1. */
  question: number;
  /** Dòng của câu trong tệp, tính cả dòng tiêu đề (câu 1 ở dòng 2), giống cách hộp nhập báo lỗi. */
  row: number;
}

const OPEN_ENDED_DEFAULT = QUESTION_LIMITS.openEndedMaxLength.default;

/** Cảnh báo theo thứ tự câu; rỗng khi tệp nhập lại cho đúng các câu như trong quiz. */
export function exportWarnings(
  questions: (AnyQuestionInput & QuestionMediaInput)[],
): ExportWarning[] {
  const out: ExportWarning[] = [];
  questions.forEach((q, i) => {
    const add = (kind: ExportWarningKind) =>
      out.push({ kind, question: i + 1, row: i + 2 });
    // Tệp không có ảnh: lựa chọn chỉ có ảnh thành ô trống, xét như câu không có ảnh.
    if (questionIssues({ ...q, image: null, optionImages: null }).length)
      add('incomplete');
    if (q.image || q.optionImages?.some(Boolean)) add('images');
    switch (q.type) {
      case 'FILL_IN':
        if (
          q.caseSensitive ||
          q.ignoreDiacritics ||
          q.ignoreWhitespace ||
          q.numeric
        )
          add('fillInMatching');
        if (q.acceptedAnswers.some((a) => a.includes('|'))) add('separator');
        break;
      case 'MATCHING':
        if (q.pairs.some((p) => p.left.includes('|') || p.right.includes('|')))
          add('separator');
        break;
      case 'OPEN_ENDED':
        if (q.maxLength !== OPEN_ENDED_DEFAULT) add('openEndedMaxLength');
        break;
    }
  });
  return out;
}

/** Các dòng của tệp xuất: dòng tiêu đề rồi mỗi câu một dòng, theo thứ tự trong quiz. */
export const exportRows = (questions: AnyQuestionInput[]): string[][] => [
  [...QUESTION_IMPORT_COLUMNS],
  ...questions.map(importRow),
];

/** CSV UTF-8 có BOM để Excel mở đúng tiếng Việt; bộ đọc của API bỏ BOM khi nhập. */
export const exportCsv = (questions: AnyQuestionInput[]): string =>
  '﻿' + toCsv(exportRows(questions));

/**
 * Tệp Excel một trang tính, mọi ô là chữ (không có công thức). `exceljs` tải động khi bấm xuất nên không nằm trong
 * gói JavaScript của trình soạn quiz.
 */
export async function exportXlsx(
  questions: AnyQuestionInput[],
  sheetName: string,
): Promise<Uint8Array> {
  const mod = await import('exceljs');
  // Bản cho trình duyệt của exceljs là gói UMD: tuỳ bundler, lớp Workbook nằm ở export có tên hoặc ở `default`.
  const { Workbook } =
    'Workbook' in mod
      ? mod
      : (mod as unknown as { default: typeof mod }).default;
  const wb = new Workbook();
  const sheet = wb.addWorksheet(
    sheetName.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31),
    {
      views: [{ state: 'frozen', ySplit: 1 }],
    },
  );
  exportRows(questions).forEach((row) => sheet.addRow(row));
  sheet.getRow(1).font = { bold: true };
  QUESTION_IMPORT_COLUMNS.forEach((column, i) => {
    sheet.getColumn(i + 1).width =
      column === 'text' ? 48 : column === 'type' ? 18 : 22;
  });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Kiểu MIME của tệp xuất. */
export const EXPORT_MIME: Record<QuestionExportFormat, string> = {
  csv: 'text/csv;charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/**
 * Tên tệp theo tên quiz: bỏ ký tự hệ điều hành không cho phép trong tên tệp và ký tự điều khiển, gộp khoảng trắng,
 * tối đa 80 ký tự. Tên rỗng sau khi lọc thì dùng `fallback`.
 */
export function exportFileName(
  title: string,
  format: QuestionExportFormat,
  fallback: string,
): string {
  const base = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/^[\s.]+|[\s.]+$/g, '');
  return `${base || fallback}.${format}`;
}

/** Tải tệp đã tạo ở trình duyệt. */
export function saveFile(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
