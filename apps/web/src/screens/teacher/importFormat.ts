import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_TYPES,
  type AnyQuestionInput,
  type QuestionType,
} from '@classail/contracts';

/**
 * Ví dụ cho trang mẫu định dạng tệp nhập câu hỏi (ImportFormatGuide.tsx): mỗi dạng câu một câu, đọc lại được qua
 * POST /quizzes/import/preview không có lỗi. Cách chuyển câu thành dòng CSV, Excel khớp `QuestionImportParser` ở API
 * (docs/backend/question-types.md mục 6). Nội dung là dữ liệu mẫu gửi lên máy chủ nên giữ tiếng Việt, môn HCMUS.
 */
export const IMPORT_SAMPLES: Record<QuestionType, AnyQuestionInput> = {
  SINGLE_CHOICE: {
    type: 'SINGLE_CHOICE',
    text: 'CSC10004: độ phức tạp tìm kiếm trên cây AVL?', // i18n-ignore
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
  },
  MULTIPLE_CHOICE: {
    type: 'MULTIPLE_CHOICE',
    text: 'CSC10004: cấu trúc nào là tuyến tính?', // i18n-ignore
    options: ['Mảng', 'Cây', 'Danh sách liên kết', 'Đồ thị'], // i18n-ignore
    correctIndexes: [0, 2],
  },
  TRUE_FALSE: {
    type: 'TRUE_FALSE',
    text: 'Ngăn xếp hoạt động theo nguyên tắc LIFO.', // i18n-ignore
    correct: true,
  },
  FILL_IN: {
    type: 'FILL_IN',
    text: 'Mã môn Cấu trúc dữ liệu và giải thuật ở HCMUS là gì?', // i18n-ignore
    acceptedAnswers: ['CSC10004', 'CSC 10004'],
    caseSensitive: false,
    ignoreDiacritics: false,
    ignoreWhitespace: false,
    numeric: false,
  },
  ORDERING: {
    type: 'ORDERING',
    text: 'CSC10002: sắp xếp các bước của chương trình theo thứ tự.', // i18n-ignore
    items: ['Đọc dữ liệu', 'Xử lý', 'Xuất kết quả'], // i18n-ignore
  },
  MATCHING: {
    type: 'MATCHING',
    text: 'CSC10004: ghép cấu trúc dữ liệu với đặc điểm.', // i18n-ignore
    pairs: [
      { left: 'Hàng đợi', right: 'FIFO' }, // i18n-ignore
      { left: 'Ngăn xếp', right: 'LIFO' }, // i18n-ignore
      { left: 'Mảng', right: 'Truy cập theo chỉ số' }, // i18n-ignore
    ],
  },
  POLL: {
    type: 'POLL',
    text: 'Bạn muốn ôn lại chủ đề nào của CSC10004?', // i18n-ignore
    options: ['Cây', 'Đồ thị', 'Bảng băm'], // i18n-ignore
  },
  OPEN_ENDED: {
    type: 'OPEN_ENDED',
    text: 'Góp ý của bạn về môn CSC10004?', // i18n-ignore
    maxLength: 500,
  },
};

/** Câu ví dụ theo thứ tự dạng câu của contracts. */
export const importSamples = (): AnyQuestionInput[] =>
  QUESTION_TYPES.map((type) => IMPORT_SAMPLES[type]);

const letter = (index: number | null) =>
  index === null ? '' : String.fromCharCode(65 + index);

/** Giá trị ô `answer` của một câu, đúng cách API đọc (SINGLE_CHOICE "B", MULTIPLE_CHOICE "A,C"…). */
export function answerCell(q: AnyQuestionInput): string {
  if ('correctIndex' in q) return letter(q.correctIndex);
  if ('correctIndexes' in q) return q.correctIndexes.map(letter).join(',');
  // Câu nháp chưa chọn Đúng/Sai để trống, không tự ghi thành "Đúng".
  if ('correct' in q)
    return q.correct === null ? '' : q.correct ? 'Đúng' : 'Sai'; // i18n-ignore
  if ('acceptedAnswers' in q) return q.acceptedAnswers.join('|');
  return '';
}

/** Nội dung các ô `option1` … `option6`: lựa chọn, mục theo thứ tự đúng, hoặc "vế trái | vế phải". */
export function optionCells(q: AnyQuestionInput): string[] {
  if ('options' in q) return [...q.options];
  if ('items' in q) return [...q.items];
  if ('pairs' in q) return q.pairs.map((p) => `${p.left} | ${p.right}`);
  return [];
}

/** Một dòng CSV, Excel theo đúng thứ tự cột `QUESTION_IMPORT_COLUMNS`. */
export function importRow(q: AnyQuestionInput): string[] {
  const options = optionCells(q);
  return QUESTION_IMPORT_COLUMNS.map((column) => {
    if (column === 'type') return q.type ?? 'SINGLE_CHOICE';
    if (column === 'text') return q.text;
    if (column === 'answer') return answerCell(q);
    return options[Number(column.replace('option', '')) - 1] ?? '';
  });
}

/** Các dòng của tệp ví dụ, kể cả dòng tiêu đề. */
export const importRows = (): string[][] => [
  [...QUESTION_IMPORT_COLUMNS],
  ...importSamples().map(importRow),
];

/** Ô CSV (RFC 4180): bọc nháy kép khi có dấu phẩy, nháy kép, xuống dòng hoặc khoảng trắng ở đầu, cuối. */
const csvCell = (value: string) =>
  /[",\r\n]|^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/** Ghép các dòng thành nội dung CSV (UTF-8, mỗi dòng kết thúc bằng xuống dòng). */
export const toCsv = (rows: string[][]): string =>
  rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';

/** Nội dung tệp CSV ví dụ (UTF-8, dòng đầu là tiêu đề). */
export const importCsv = (): string => toCsv(importRows());

/** Bảng ví dụ cách nhau bằng tab, dán thẳng vào Excel thành từng ô. */
export const importTsv = (): string =>
  importRows()
    .map((row) => row.join('\t'))
    .join('\n') + '\n';

/** Nội dung tệp JSON ví dụ: mảng câu hỏi, giống body của PUT /quizzes/{id}. */
export const importJson = (): string =>
  JSON.stringify(importSamples(), null, 2) + '\n';

/** Trường JSON của một dạng câu, ngoài `type` và `text`. */
export const jsonFields = (type: QuestionType): string[] =>
  Object.keys(IMPORT_SAMPLES[type]).filter(
    (key) => key !== 'type' && key !== 'text',
  );
