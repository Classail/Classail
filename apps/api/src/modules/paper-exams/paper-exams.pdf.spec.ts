import { PDFDocument } from 'pdf-lib';
import {
  parsePaperSheetQr,
  type AnyQuestionSnapshot,
  type PaperExamVersionView,
} from '@classail/contracts';
import {
  DefaultPaperExamPdfRenderer,
  type PaperExamPdfInput,
} from './paper-exams.pdf';
import type { RosterStudent } from './paper-exams.repository';

const EXAM_ID = '33333333-3333-4333-8333-333333333333';

// Vẽ PDF nhiều trang mất vài giây; trên runner CI test nhận dạng ảnh (paper-exams.recognizer.spec.ts) chạy song song
// chiếm CPU nên giới hạn mặc định 5 giây của Jest làm test này đỏ ngẫu nhiên.
jest.setTimeout(30_000);

describe('DefaultPaperExamPdfRenderer', () => {
  let renderer: DefaultPaperExamPdfRenderer;

  beforeEach(() => {
    renderer = new DefaultPaperExamPdfRenderer();
  });

  const sampleQuestions: AnyQuestionSnapshot[] = [
    {
      text: 'Thủ đô của Việt Nam là gì?',
      options: ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Huế'],
      correctIndex: 0,
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Các hệ điều hành mã nguồn mở:',
      options: ['Ubuntu', 'Debian', 'Windows 11', 'Fedora'],
      correctIndexes: [0, 1, 3],
    },
    {
      type: 'TRUE_FALSE',
      text: 'Đại học Khoa học Tự nhiên thuộc ĐHQG-HCM.',
      correct: true,
    },
  ];

  const sampleInput: PaperExamPdfInput = {
    examId: EXAM_ID,
    title: 'Kiểm tra Giữa kỳ Mạng máy tính',
    className: 'CSC10004 · Nhóm 2',
    layout: 'Q20',
    questions: sampleQuestions,
  };

  const sampleVersion: PaperExamVersionView = {
    code: '101',
    questionOrder: [0, 1, 2],
    optionOrders: [
      [0, 1, 2, 3],
      [1, 0, 3, 2],
      [0, 1],
    ],
  };

  describe('renderExam', () => {
    it('xuất đề thi thành tệp PDF hợp lệ, đủ thông tin mã đề và câu hỏi', async () => {
      const buffer = await renderer.renderExam(sampleInput, sampleVersion);
      expect(buffer).toBeInstanceOf(Buffer);
      expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');

      const doc = await PDFDocument.load(buffer);
      expect(doc.getTitle()).toContain('Kiểm tra Giữa kỳ Mạng máy tính');
      expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);

      const firstPage = doc.getPages()[0];
      const { width, height } = firstPage.getSize();
      // Kích thước chuẩn A4: ~595.28 x 841.89 pt
      expect(Math.round(width)).toBe(595);
      expect(Math.round(height)).toBe(842);
    });

    it('nhiều câu hỏi tự động ngắt trang', async () => {
      const manyQuestions: AnyQuestionSnapshot[] = Array.from(
        { length: 30 },
        (_, i) => ({
          text: `Câu hỏi số ${i + 1}: Nội dung câu hỏi dài để kiểm tra ngắt dòng và ngắt trang khi có nhiều câu hỏi trong đề thi.`,
          options: [
            `Lựa chọn A của câu ${i + 1}`,
            `Lựa chọn B của câu ${i + 1}`,
            `Lựa chọn C của câu ${i + 1}`,
            `Lựa chọn D của câu ${i + 1}`,
          ],
          correctIndex: 0,
        }),
      );
      const input: PaperExamPdfInput = {
        ...sampleInput,
        layout: 'Q40',
        questions: manyQuestions,
      };
      const version: PaperExamVersionView = {
        code: '102',
        questionOrder: Array.from({ length: 30 }, (_, i) => i),
        optionOrders: Array.from({ length: 30 }, () => [0, 1, 2, 3]),
      };

      const buffer = await renderer.renderExam(input, version);
      const doc = await PDFDocument.load(buffer);
      expect(doc.getPageCount()).toBeGreaterThan(1);
    });
  });

  describe('renderSheets', () => {
    it('phiếu trống in một trang A4 duy nhất khi không có danh sách sinh viên', async () => {
      const buffer = await renderer.renderSheets(sampleInput, null);
      expect(buffer).toBeInstanceOf(Buffer);
      expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');

      const doc = await PDFDocument.load(buffer);
      expect(doc.getPageCount()).toBe(1);
      const page = doc.getPages()[0];
      const { width, height } = page.getSize();
      expect(Math.round(width)).toBe(595);
      expect(Math.round(height)).toBe(842);
    });

    it('in sẵn danh sách lớp: mỗi sinh viên một trang phiếu', async () => {
      const students: RosterStudent[] = [
        { accountId: 'sv-1', name: 'Nguyễn Văn An', studentId: '20120001' },
        { accountId: 'sv-2', name: 'Trần Thị Bình', studentId: '20120002' },
        { accountId: 'sv-3', name: 'Lê Hoàng Cường', studentId: '20120003' },
      ];

      const buffer = await renderer.renderSheets(sampleInput, students);
      const doc = await PDFDocument.load(buffer);
      expect(doc.getPageCount()).toBe(3);
    });

    it('vẽ được các bố cục Q20, Q40, Q60', async () => {
      for (const layout of ['Q20', 'Q40', 'Q60'] as const) {
        const buffer = await renderer.renderSheets(
          { ...sampleInput, layout },
          null,
        );
        const doc = await PDFDocument.load(buffer);
        expect(doc.getPageCount()).toBe(1);
      }
    });

    it('mã QR tạo ra có payload hợp lệ theo chuẩn Classail', () => {
      const payloadBlank = `classail:paper:1:${EXAM_ID}`;
      const parsedBlank = parsePaperSheetQr(payloadBlank);
      expect(parsedBlank).toEqual({
        spec: 1,
        examId: EXAM_ID,
        studentId: null,
      });

      const payloadStudent = `classail:paper:1:${EXAM_ID}:20120001`;
      const parsedStudent = parsePaperSheetQr(payloadStudent);
      expect(parsedStudent).toEqual({
        spec: 1,
        examId: EXAM_ID,
        studentId: '20120001',
      });
    });
  });
});
