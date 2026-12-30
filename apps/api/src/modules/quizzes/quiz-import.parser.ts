import { Injectable } from '@nestjs/common';
import { Workbook } from 'exceljs';
import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_IMPORT_LIMITS,
  type AnyQuestionInput,
  type QuestionImportFormat,
  type QuestionImportPreview,
  type QuestionImportIssue,
} from '@classail/contracts';
import { validateQuestionInput } from './quizzes.mapper';

/** Đọc file, không ghi DB; mọi dòng dùng chung quy tắc xuất bản (RB-61, RB-02a..h). */
@Injectable()
export class QuestionImportParser {
  detectFormat(
    filename: string,
    mimetype: string,
  ): QuestionImportFormat | null {
    void mimetype; // Phần mở rộng là nguồn xác định dạng; MIME do trình duyệt gửi có thể trống.
    const ext = filename.toLowerCase().split('.').pop();
    return ext === 'json' || ext === 'csv' || ext === 'xlsx' ? ext : null;
  }

  async parse(
    file: Buffer,
    format: QuestionImportFormat,
  ): Promise<QuestionImportPreview> {
    const questions: AnyQuestionInput[] = [];
    const issues: QuestionImportIssue[] = [];
    const result = () => ({ format, questions, issues });
    if (file.length > QUESTION_IMPORT_LIMITS.maxBytes)
      return {
        format,
        questions: [],
        issues: [{ row: 1, message: 'File tối đa 2 MB.' }],
      };
    try {
      let records: { value: unknown; row: number }[];
      if (format === 'json') {
        const parsed: unknown = JSON.parse(
          file.toString('utf8').replace(/^\uFEFF/, ''),
        );
        if (!Array.isArray(parsed))
          throw new ImportFormatError('JSON phải là mảng câu hỏi.');
        records = parsed.map((value, i) => ({ value, row: i + 1 }));
      } else {
        let rows: { cells: string[]; row: number }[];
        if (format === 'csv')
          rows = csvRows(
            new TextDecoder('utf-8', { fatal: true }).decode(file),
          );
        else {
          const wb = new Workbook();
          await wb.xlsx.load(
            file as unknown as Parameters<typeof wb.xlsx.load>[0],
          );
          const sheet = wb.worksheets[0];
          if (!sheet)
            throw new ImportFormatError('File Excel chưa có trang tính.');
          // Dừng ngay khi quá 100 câu (dòng tiêu đề + maxQuestions dòng câu) thay vì duyệt hết trang tính
          // rồi mới đếm: file lớn không làm máy chủ bận lâu.
          const maxRows = QUESTION_IMPORT_LIMITS.maxQuestions + 1;
          const tooManyRows = () =>
            new ImportFormatError(
              `File có hơn ${QUESTION_IMPORT_LIMITS.maxQuestions} câu; một quiz tối đa ${QUESTION_IMPORT_LIMITS.maxQuestions} câu. Bỏ bớt câu hoặc tách thành nhiều file.`,
            );
          if (sheet.actualRowCount > maxRows) throw tooManyRows();
          rows = [];
          sheet.eachRow((row, number) => {
            if (rows.length >= maxRows) throw tooManyRows();
            const cells: string[] = [];
            for (let i = 1; i <= QUESTION_IMPORT_COLUMNS.length; i++) {
              const cell = row.getCell(i);
              if (cell.type === 6)
                throw new ImportFormatError(
                  `Dòng ${number}: không dùng công thức trong file nhập.`,
                );
              cells.push(cell.text);
            }
            // Không đọc hết cột thừa: gặp ô thừa đầu tiên có nội dung thì thêm một ô để báo lỗi số cột.
            for (
              let i = QUESTION_IMPORT_COLUMNS.length + 1;
              i <= row.cellCount;
              i++
            ) {
              const text = row.getCell(i).text;
              if (text.trim()) {
                cells.push(text);
                break;
              }
            }
            rows.push({ cells, row: number });
          });
        }
        if (
          !rows.length ||
          rows[0].cells.length !== QUESTION_IMPORT_COLUMNS.length ||
          !QUESTION_IMPORT_COLUMNS.every(
            (c, i) => rows[0].cells[i].trim() === c,
          )
        )
          throw new ImportFormatError(
            `Dòng tiêu đề phải là ${QUESTION_IMPORT_COLUMNS.join(', ')}.`,
          );
        records = rows.slice(1).map(({ cells, row }) => {
          if (cells.length !== QUESTION_IMPORT_COLUMNS.length) {
            issues.push({ row, message: 'Số cột không khớp dòng tiêu đề.' });
            return { value: null, row };
          }
          try {
            return { value: fromColumns(cells), row };
          } catch (e) {
            issues.push({ row, message: (e as Error).message });
            return { value: null, row };
          }
        });
      }
      if (records.length > QUESTION_IMPORT_LIMITS.maxQuestions)
        return {
          format,
          questions: [],
          // Mỗi lần nhập chỉ ghi vào một quiz: báo ngay ở bước xem trước thay vì để lúc nhập mới bị chặn.
          issues: [
            {
              row: 1,
              message: `File có ${records.length} câu; một quiz tối đa ${QUESTION_IMPORT_LIMITS.maxQuestions} câu. Bỏ bớt câu hoặc tách thành nhiều file.`,
            },
          ],
        };
      if (!records.length)
        issues.push({ row: 1, message: 'File chưa có câu hỏi.' });
      for (const record of records) {
        if (record.value === null && issues.some((i) => i.row === record.row))
          continue;
        const value = normalizeDefaults(record.value);
        const errors = validateQuestionInput(value, 0);
        issues.push(
          ...errors.map(({ field, message }) => ({
            row: record.row,
            field,
            message,
          })),
        );
        if (!errors.length) questions.push(value as AnyQuestionInput);
      }
      return result();
    } catch (error) {
      return {
        format,
        questions: [],
        issues: [
          {
            row: 1,
            message:
              error instanceof ImportFormatError
                ? error.message
                : format === 'json'
                  ? 'Không đọc được JSON. Kiểm tra cú pháp file.'
                  : format === 'csv'
                    ? 'Không đọc được CSV UTF-8. Kiểm tra định dạng file.'
                    : 'Không đọc được file Excel. Kiểm tra định dạng và thử lại.',
          },
        ],
      };
    }
  }

  async template(format: QuestionImportFormat): Promise<Buffer> {
    const samples: AnyQuestionInput[] = [
      {
        type: 'SINGLE_CHOICE',
        text: 'CSC10004: cấu trúc FIFO?',
        options: ['Hàng đợi', 'Ngăn xếp', 'Cây', 'Đồ thị'],
        correctIndex: 0,
      },
      {
        type: 'MULTIPLE_CHOICE',
        text: 'CSC10004: chọn cấu trúc tuyến tính',
        options: ['Mảng', 'Cây', 'Hàng đợi', 'Đồ thị'],
        correctIndexes: [0, 2],
      },
      {
        type: 'TRUE_FALSE',
        text: 'Ngăn xếp hoạt động theo LIFO?',
        correct: true,
      },
      {
        type: 'FILL_IN',
        text: 'Mã môn Cấu trúc dữ liệu HCMUS?',
        acceptedAnswers: ['CSC10004'],
        numeric: false,
        caseSensitive: false,
        ignoreDiacritics: false,
        ignoreWhitespace: false,
      },
      {
        type: 'ORDERING',
        text: 'Thứ tự xử lý chương trình CSC10002?',
        items: ['Đọc dữ liệu', 'Xử lý', 'Xuất kết quả'],
      },
      {
        type: 'MATCHING',
        text: 'Ghép cấu trúc với đặc điểm',
        pairs: [
          { left: 'Hàng đợi', right: 'FIFO' },
          { left: 'Ngăn xếp', right: 'LIFO' },
          { left: 'Mảng', right: 'Chỉ số' },
        ],
      },
      {
        type: 'POLL',
        text: 'Bạn thích môn nào ở HCMUS?',
        options: ['CSC10004', 'CSC10002'],
      },
      { type: 'OPEN_ENDED', text: 'Góp ý về môn CSC10004?', maxLength: 500 },
    ];
    if (format === 'json')
      return Buffer.from(JSON.stringify(samples, null, 2), 'utf8');
    const rows = [
      Array.from(QUESTION_IMPORT_COLUMNS),
      ...samples.map(toColumns),
    ];
    if (format === 'csv')
      return Buffer.from(
        '\uFEFF' +
          rows
            .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
            .join('\r\n'),
        'utf8',
      );
    const wb = new Workbook();
    const sheet = wb.addWorksheet('Câu hỏi HCMUS');
    rows.forEach((r) => sheet.addRow(r));
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((c) => {
      c.width = 24;
    });
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}

function normalizeDefaults(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const q = { ...(value as Record<string, unknown>) };
  // Tệp nhập không kèm ảnh (RB-155): imageId trong tệp có thể là ảnh của quiz người khác.
  delete q.image;
  delete q.optionImages;
  return {
    ...(q.type === 'FILL_IN'
      ? {
          numeric: false,
          caseSensitive: false,
          ignoreDiacritics: false,
          ignoreWhitespace: false,
        }
      : q.type === 'OPEN_ENDED'
        ? { maxLength: 500 }
        : {}),
    ...q,
  };
}

/** CSV RFC 4180: dấu phẩy, nháy kép, BOM và xuống dòng trong trường được giữ nguyên. */
function csvRows(text: string): { cells: string[]; row: number }[] {
  text = text.replace(/^\uFEFF/, '');
  const rows: { cells: string[]; row: number }[] = [];
  let cells: string[] = [],
    value = '',
    quoted = false,
    closed = false,
    line = 1,
    start = 1;
  const cell = () => {
    cells.push(value);
    value = '';
    closed = false;
  };
  const row = () => {
    cell();
    if (cells.some((c) => c.trim())) rows.push({ cells, row: start });
    cells = [];
    start = line + 1;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        value += c;
        if (c === '\n') line++;
      }
    } else if (c === ',') cell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row();
      line++;
    } else if (c === '"' && value === '' && !closed) quoted = true;
    else if (closed || c === '"')
      throw new ImportFormatError(`Dòng ${line}: dấu nháy kép không hợp lệ.`);
    else value += c;
  }
  if (quoted)
    throw new ImportFormatError(`Dòng ${start}: chưa đóng dấu nháy kép.`);
  if (value || cells.length || closed) row();
  return rows;
}

function fromColumns(cells: string[]): unknown {
  const type = cells[0].trim() || 'SINGLE_CHOICE',
    text = cells[1];
  const options = cells.slice(2, 8);
  while (options.length && !options.at(-1)?.trim()) options.pop();
  const answer = cells[8].trim();
  const index = (s: string) =>
    /^[A-D]$/i.test(s.trim())
      ? s.trim().toUpperCase().charCodeAt(0) - 65
      : /^[1-4]$/.test(s.trim())
        ? Number(s.trim()) - 1
        : NaN;
  const base = { type, text };
  switch (type) {
    case 'SINGLE_CHOICE':
      return { ...base, options, correctIndex: index(answer) };
    case 'MULTIPLE_CHOICE':
      return {
        ...base,
        options,
        correctIndexes: answer ? answer.split(',').map(index) : [],
      };
    case 'TRUE_FALSE': {
      const a = answer.toLocaleLowerCase('vi');
      if (!['đúng', 'sai', 'true', 'false'].includes(a))
        throw new ImportFormatError(
          'Đáp án Đúng/Sai phải là Đúng, Sai, true hoặc false.',
        );
      return { ...base, correct: a === 'đúng' || a === 'true' };
    }
    case 'FILL_IN':
      return {
        ...base,
        acceptedAnswers: answer ? answer.split('|').map((s) => s.trim()) : [],
      };
    case 'ORDERING':
      return { ...base, items: options };
    case 'MATCHING':
      return {
        ...base,
        pairs: options.map((s) => {
          const parts = s.split('|');
          if (parts.length !== 2)
            throw new ImportFormatError('Mỗi cặp có dạng vế trái | vế phải.');
          return { left: parts[0].trim(), right: parts[1].trim() };
        }),
      };
    case 'POLL':
      return { ...base, options };
    case 'OPEN_ENDED':
      return { ...base, maxLength: 500 };
    default:
      return base;
  }
}

function toColumns(q: AnyQuestionInput): string[] {
  const options =
    'options' in q
      ? q.options
      : 'items' in q
        ? q.items
        : 'pairs' in q
          ? q.pairs.map((p) => `${p.left} | ${p.right}`)
          : [];
  const answer =
    'correctIndex' in q
      ? String.fromCharCode(65 + (q.correctIndex ?? 0))
      : 'correctIndexes' in q
        ? q.correctIndexes.map((i) => String.fromCharCode(65 + i)).join(',')
        : 'correct' in q
          ? q.correct
            ? 'Đúng'
            : 'Sai'
          : 'acceptedAnswers' in q
            ? q.acceptedAnswers.join('|')
            : '';
  return [
    q.type ?? 'SINGLE_CHOICE',
    q.text,
    ...Array.from({ length: 6 }, (_, i) => options[i] ?? ''),
    answer,
  ];
}

/** Lỗi định dạng đã có thông báo tiếng Việt; lỗi thư viện dùng thông báo dự phòng. */
class ImportFormatError extends Error {}
