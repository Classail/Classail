import type { PaperSheetView } from '@classail/contracts';
import {
  essayPageSummary,
  formatGrade,
  missingCount,
  sheetSummary,
} from './labels';

const base: PaperSheetView = {
  id: 's1',
  examId: 'e1',
  status: 'CONFIRMED',
  source: 'CAMERA',
  studentId: '20120001',
  accountId: 'sv-1',
  studentName: 'Trần Minh',
  versionCode: '101',
  result: {
    questionCount: 20,
    correctCount: 17,
    wrongCount: 2,
    blankCount: 1,
    score: 1700,
    accuracy: 85,
    grade10: 8.5,
  },
  issues: [],
  scannedAt: '2026-11-21T08:00:00.000Z',
  reviewedAt: null,
};

describe('nhãn phiếu', () => {
  it('tóm tắt MSSV, tên, mã đề, điểm thang 10 kiểu Việt Nam', () => {
    expect(sheetSummary(base)).toBe('20120001 · Trần Minh · mã 101 · 8,5 điểm');
    expect(formatGrade(7.25)).toBe('7,25');
  });

  it('phiếu chưa đọc được MSSV vẫn có tóm tắt', () => {
    expect(
      sheetSummary({
        ...base,
        studentId: null,
        studentName: null,
        versionCode: null,
        result: null,
      }),
    ).toBe('Chưa rõ MSSV');
  });

  it('đếm sinh viên chưa có phiếu: bỏ phiếu bị loại, phiếu chưa khớp ai, phiếu trùng người (RB-74)', () => {
    const sheets = [
      { accountId: 'sv-1', status: 'CONFIRMED' as const },
      { accountId: 'sv-1', status: 'NEEDS_REVIEW' as const },
      { accountId: 'sv-2', status: 'REJECTED' as const },
      { accountId: null, status: 'NEEDS_REVIEW' as const },
    ];
    expect(missingCount(30, sheets)).toBe(29);
  });
});

describe('essayPageSummary', () => {
  it('trang đã gom và trang chờ xử lý', () => {
    expect(
      essayPageSummary({
        pageId: 'p1',
        scriptId: 's1',
        studentId: '22120001',
        page: 2,
        status: 'MATCHED',
      }),
    ).toBe('Đã nhận: 22120001 · trang 2');
    expect(
      essayPageSummary({
        pageId: 'p2',
        scriptId: null,
        studentId: null,
        page: null,
        status: 'NEEDS_REVIEW',
      }),
    ).toContain('Gán MSSV');
  });
});
