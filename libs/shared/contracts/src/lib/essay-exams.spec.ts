import {
  ESSAY_LIMITS,
  ESSAY_PAGE,
  ESSAY_PAGE_ISSUES,
  essayBoxHeight,
  essayLayout,
  essaySheetGeometry,
  essaySheetQrPayload,
  incompleteScoreRows,
  manualLabel,
  parseEssaySheetQr,
  scoreEventSummary,
} from './essay-exams';
import { paperSheetGeometry } from './paper-exams';

const EXAM = '0f000000-0000-4000-8000-000000000001';

describe('ESSAY_PAGE_ISSUES', () => {
  it('liệt kê đủ sáu lý do trang chờ xử lý (RB-77) để web và app lập bảng nhãn', () => {
    expect([...ESSAY_PAGE_ISSUES]).toEqual([
      'QR_UNREADABLE',
      'WRONG_EXAM',
      'STUDENT_ID_UNREADABLE',
      'LOW_CONFIDENCE',
      'NOT_IN_ROSTER',
      'SCRIPT_APPROVED',
    ]);
  });
});

describe('essayLayout', () => {
  it('xếp các câu trên một trang khi đủ chỗ', () => {
    const { pageCount, regions } = essayLayout([4, 4]);
    expect(pageCount).toBe(1);
    expect(regions.map((r) => r.page)).toEqual([1, 1]);
    expect(regions[1].box.y).toBe(
      ESSAY_PAGE.answerTop + essayBoxHeight(4) + ESSAY_PAGE.gap,
    );
  });

  it('câu không đủ chỗ thì sang trang sau, không tách khung qua hai trang (3 câu, 2 trang)', () => {
    const { pageCount, regions } = essayLayout([8, 8, 6]);
    expect(pageCount).toBe(2);
    expect(regions.map((r) => r.page)).toEqual([1, 2, 2]);
    for (const r of regions) {
      expect(r.box.y).toBeGreaterThanOrEqual(ESSAY_PAGE.answerTop);
      expect(r.box.y + r.box.height).toBeLessThanOrEqual(
        ESSAY_PAGE.answerBottom,
      );
    }
  });

  it('câu dài nhất vẫn vừa một trang', () => {
    const h = essayBoxHeight(ESSAY_LIMITS.answerLines.max);
    expect(ESSAY_PAGE.answerTop + h).toBeLessThanOrEqual(
      ESSAY_PAGE.answerBottom,
    );
  });

  it('vùng trả lời nằm trong khung, bỏ dòng tiêu đề', () => {
    const [r] = essayLayout([5]).regions;
    expect(r.answer.y).toBe(r.box.y + ESSAY_PAGE.labelHeight);
    expect(r.answer.x + r.answer.width).toBeLessThan(r.box.x + r.box.width);
  });
});

describe('phiếu tự luận', () => {
  it('mốc góc, QR, lưới MSSV trùng phiếu trắc nghiệm để dùng chung bộ đọc ảnh', () => {
    const essay = essaySheetGeometry();
    const paper = paperSheetGeometry('Q20');
    expect(essay.fiducials).toEqual(paper.fiducials);
    expect(essay.qr).toEqual(paper.qr);
    expect(essay.studentId).toEqual(paper.studentId);
    const bottomOfGrid = Math.max(...essay.studentId.flat().map((p) => p.y));
    expect(bottomOfGrid).toBeLessThan(ESSAY_PAGE.answerTop);
  });

  it('QR chứa mã bài, số trang và MSSV in sẵn; đọc lại đúng', () => {
    expect(parseEssaySheetQr(essaySheetQrPayload(EXAM, 2, '20120001'))).toEqual(
      {
        spec: 1,
        examId: EXAM,
        page: 2,
        studentId: '20120001',
      },
    );
    expect(
      parseEssaySheetQr(essaySheetQrPayload(EXAM, 1))?.studentId,
    ).toBeNull();
    expect(parseEssaySheetQr(`classail:paper:1:${EXAM}`)).toBeNull();
    // Phiếu in trước khi đổi tên (tiền tố aquora:) vẫn đọc được.
    expect(parseEssaySheetQr(`aquora:essay:1:${EXAM}:2`)?.page).toBe(2);
  });
});

describe('incompleteScoreRows (SCRUM-181)', () => {
  it('chỉ báo câu đã sửa mà còn ô trống', () => {
    expect(
      incompleteScoreRows([
        { dirty: true, scores: ['1', ''] },
        { dirty: false, scores: ['', ''] },
        { dirty: true, scores: ['1', '0.5'] },
        { dirty: true, scores: [' ', '1'] },
      ]),
    ).toEqual([0, 3]);
  });
});

describe('lịch sử điểm và lý do chấm tay (SCRUM-182)', () => {
  const base = {
    scores: null,
    comment: null,
    confidence: null,
    reason: null,
    actorName: null,
    at: '2026-11-21T08:00:00.000Z',
  };
  it('tóm tắt từng loại sự kiện', () => {
    expect(
      scoreEventSummary({
        ...base,
        kind: 'AI_SUGGESTED',
        scores: [
          { criterion: 0, points: 2 },
          { criterion: 1, points: 0.5 },
        ],
        confidence: 0.62,
        reason: 'LOW_CONFIDENCE',
      }),
    ).toBe('AI gợi ý · 2,5 điểm · tin cậy 62% · AI không chắc');
    expect(
      scoreEventSummary({
        ...base,
        kind: 'LECTURER_SCORED',
        scores: [{ criterion: 0, points: 3 }],
        actorName: 'Nguyễn Thu Hà',
      }),
    ).toBe('Giảng viên chấm · Nguyễn Thu Hà · 3 điểm');
    expect(
      scoreEventSummary({ ...base, kind: 'MANUAL_REQUIRED', reason: 'BUDGET' }),
    ).toBe('Chuyển chấm tay · Hết hạn mức AI');
  });
  it('nhãn chấm tay kèm lý do nếu có', () => {
    expect(manualLabel('BUDGET')).toBe('Cần chấm tay · Hết hạn mức AI');
    expect(manualLabel(null)).toBe('Cần chấm tay');
  });
});
