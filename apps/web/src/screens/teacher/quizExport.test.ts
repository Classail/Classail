/**
 * @jest-environment node
 */
import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_TYPES,
  type AnyQuestionInput,
  type QuestionImportFormat,
  type QuestionImportPreview,
} from '@classail/contracts';
import {
  exportCsv,
  exportFileName,
  exportRows,
  exportWarnings,
  exportXlsx,
} from './quizExport';
import { importRow } from './importFormat';

/**
 * Bộ đọc tệp nhập thật của API (POST /quizzes/import/preview), để test vòng tròn đọc lại đúng như máy chủ sẽ đọc.
 * Nạp bằng đường dẫn chuỗi qua `jest.requireActual` để TypeScript của web không biên dịch mã NestJS; kiểu khai báo
 * tay ở dưới chỉ gồm hàm test cần.
 */
const PARSER_PATH = '../../../../api/src/modules/quizzes/quiz-import.parser';
const { QuestionImportParser } = jest.requireActual<{
  QuestionImportParser: new () => {
    parse(
      file: Buffer,
      format: QuestionImportFormat,
    ): Promise<QuestionImportPreview>;
  };
}>(PARSER_PATH);
const parser = new QuestionImportParser();

/** Quiz đủ 8 dạng câu, có dấu phẩy, nháy kép, xuống dòng, khoảng trắng đầu dòng và chuỗi giống công thức. */
const QUIZ: AnyQuestionInput[] = [
  {
    type: 'SINGLE_CHOICE',
    text: 'CSC10004: độ phức tạp tìm kiếm trên cây AVL, trường hợp xấu nhất?', // i18n-ignore
    options: ['O(1)', 'O(log n)', 'O(n), "tuyến tính"', '=SUM(A1:A2)'], // i18n-ignore
    correctIndex: 3,
  },
  {
    type: 'MULTIPLE_CHOICE',
    text: 'CSC10004: cấu trúc nào là tuyến tính?\nChọn mọi đáp án đúng.', // i18n-ignore
    options: ['Mảng', 'Cây', 'Danh sách liên kết', 'Đồ thị'], // i18n-ignore
    correctIndexes: [0, 2],
  },
  {
    type: 'TRUE_FALSE',
    text: 'Hàng đợi hoạt động theo nguyên tắc LIFO.', // i18n-ignore
    correct: false,
  },
  {
    type: 'FILL_IN',
    text: 'Mã môn Cấu trúc dữ liệu và giải thuật ở HCMUS là gì?', // i18n-ignore
    acceptedAnswers: ['CSC10004', 'CSC 10004'],
    caseSensitive: false,
    ignoreDiacritics: false,
    ignoreWhitespace: false,
    numeric: false,
  },
  {
    type: 'ORDERING',
    text: 'CSC10002: sắp xếp các bước của chương trình theo thứ tự.', // i18n-ignore
    items: ['Đọc dữ liệu', 'Xử lý', 'Xuất kết quả', ' Dọn dẹp'], // i18n-ignore
  },
  {
    type: 'MATCHING',
    text: 'CSC10004: ghép cấu trúc dữ liệu với đặc điểm.', // i18n-ignore
    pairs: [
      { left: 'Hàng đợi', right: 'FIFO' }, // i18n-ignore
      { left: 'Ngăn xếp', right: 'LIFO' }, // i18n-ignore
      { left: 'Mảng', right: 'Truy cập theo chỉ số, O(1)' }, // i18n-ignore
    ],
  },
  {
    type: 'POLL',
    text: 'Bạn muốn ôn lại chủ đề nào của CSC10004?', // i18n-ignore
    options: ['Cây', 'Đồ thị', 'Bảng băm', 'Quy hoạch động', 'Chia để trị'], // i18n-ignore
  },
  {
    type: 'OPEN_ENDED',
    text: 'Góp ý của bạn về môn CSC10004?', // i18n-ignore
    maxLength: 500,
  },
];

/** QuizDetail trả câu kèm id; tệp xuất không chứa id. */
const DETAIL_QUESTIONS = QUIZ.map((q, i) => ({ ...q, id: `q${i + 1}` }));

const reimport = async (
  format: 'csv' | 'xlsx',
  questions: AnyQuestionInput[],
) =>
  parser.parse(
    format === 'csv'
      ? Buffer.from(exportCsv(questions), 'utf8')
      : Buffer.from(await exportXlsx(questions, 'Câu hỏi')), // i18n-ignore
    format,
  );

describe('xuất câu hỏi ra tệp đúng mẫu nhập', () => {
  it('quiz mẫu đủ 8 dạng câu', () => {
    expect(QUIZ.map((q) => q.type)).toEqual([...QUESTION_TYPES]);
  });

  it('dòng tiêu đề đúng QUESTION_IMPORT_COLUMNS, mỗi câu một dòng cùng cách ghi với trang mẫu', () => {
    const [header, ...rows] = exportRows(DETAIL_QUESTIONS);
    expect(header).toEqual([...QUESTION_IMPORT_COLUMNS]);
    expect(rows).toEqual(QUIZ.map(importRow));
    expect(rows.map((row) => row.at(-1))).toEqual([
      'D',
      'A,C',
      'Sai', // i18n-ignore
      'CSC10004|CSC 10004',
      '',
      '',
      '',
      '',
    ]);
  });

  it.each(['csv', 'xlsx'] as const)(
    'vòng tròn %s: bộ đọc của API đọc lại không lỗi, giống bản gốc',
    async (format) => {
      const preview = await reimport(format, DETAIL_QUESTIONS);
      expect(preview.issues).toEqual([]);
      expect(preview.format).toBe(format);
      expect(preview.questions).toEqual(QUIZ);
    },
  );

  it('CSV có BOM để Excel mở đúng tiếng Việt', () => {
    const csv = exportCsv(QUIZ);
    expect(csv.startsWith('﻿' + QUESTION_IMPORT_COLUMNS.join(','))).toBe(true);
  });

  it('quiz không cần cảnh báo thì danh sách cảnh báo rỗng', () => {
    expect(exportWarnings(QUIZ)).toEqual([]);
  });

  it('báo trước đúng những gì bộ đọc làm mất hoặc báo lỗi', async () => {
    const lossy: AnyQuestionInput[] = [
      {
        type: 'FILL_IN',
        text: 'Viết 0,5 dưới dạng số thập phân.', // i18n-ignore
        acceptedAnswers: ['0.5'],
        caseSensitive: false,
        ignoreDiacritics: false,
        ignoreWhitespace: false,
        numeric: true,
      },
      {
        type: 'OPEN_ENDED',
        text: 'Trình bày thuật toán Dijkstra.', // i18n-ignore
        maxLength: 1500,
      },
      {
        type: 'MATCHING',
        text: 'Ghép toán tử với ý nghĩa.', // i18n-ignore
        pairs: [
          { left: '||', right: 'hoặc' }, // i18n-ignore
          { left: '&&', right: 'và' }, // i18n-ignore
          { left: '!', right: 'phủ định' }, // i18n-ignore
        ],
      },
      { type: 'TRUE_FALSE', text: 'Câu nháp chưa chọn đáp án.', correct: null }, // i18n-ignore
    ];
    expect(exportWarnings(lossy)).toEqual([
      { kind: 'fillInMatching', question: 1, row: 2 },
      { kind: 'openEndedMaxLength', question: 2, row: 3 },
      { kind: 'separator', question: 3, row: 4 },
      { kind: 'incomplete', question: 4, row: 5 },
    ]);
    // Đối chiếu với bộ đọc: đúng các câu được cảnh báo không giữ nguyên khi nhập lại.
    const preview = await reimport('csv', lossy);
    expect(preview.issues.map((i) => i.row)).toEqual([4, 5]);
    expect(preview.questions).toEqual([
      { ...lossy[0], numeric: false },
      { ...lossy[1], maxLength: 500 },
    ]);
  });

  it('câu Đúng/Sai còn nháp để trống ô answer, không ghi thành Đúng', () => {
    const [, row] = exportRows([
      { type: 'TRUE_FALSE', text: 'Câu nháp', correct: null }, // i18n-ignore
    ]);
    expect(row.at(-1)).toBe('');
  });

  it('tên tệp theo tên quiz, bỏ ký tự không hợp lệ', () => {
    expect(
      exportFileName('CSC10004: Cấu trúc dữ liệu / Tuần 3?', 'csv', 'x'), // i18n-ignore
    ).toBe('CSC10004 Cấu trúc dữ liệu Tuần 3.csv'); // i18n-ignore
    expect(exportFileName(' ..*?.. ', 'xlsx', 'cau-hoi')).toBe('cau-hoi.xlsx');
    expect(exportFileName('a'.repeat(200), 'csv', 'x')).toBe(
      'a'.repeat(80) + '.csv',
    );
  });
});
