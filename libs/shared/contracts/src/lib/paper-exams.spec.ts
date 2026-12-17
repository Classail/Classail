import {
  PAPER_SHEET_LAYOUTS,
  gradePaperSheet,
  paperSheetGeometry,
  paperSheetQrPayload,
  parsePaperSheetQr,
  toOriginalAnswers,
  type SheetPoint,
} from './paper-exams';
import type { AnyQuestionSnapshot } from './question-types';

const EXAM_ID = '0c000000-0000-4000-8000-000000000005';

describe('paper sheet geometry', () => {
  it.each(PAPER_SHEET_LAYOUTS)('%s: đủ số câu, mỗi câu 5 ô', (layout) => {
    const g = paperSheetGeometry(layout);
    expect(g.answers).toHaveLength(Number(layout.slice(1)));
    g.answers.forEach((row) => expect(row).toHaveLength(5));
    expect(g.studentId).toHaveLength(8);
    expect(g.versionCode).toHaveLength(3);
  });

  it.each(PAPER_SHEET_LAYOUTS)(
    '%s: ô không chồng nhau, nằm trong tờ, tránh mốc góc',
    (layout) => {
      const g = paperSheetGeometry(layout);
      const r = g.bubbleDiameter / 2;
      const bubbles: SheetPoint[] = [
        ...g.studentId.flat(),
        ...g.versionCode.flat(),
        ...g.answers.flat(),
      ];
      for (const b of bubbles) {
        expect(b.x - r).toBeGreaterThanOrEqual(10);
        expect(b.x + r).toBeLessThanOrEqual(200);
        expect(b.y - r).toBeGreaterThanOrEqual(10);
        expect(b.y + r).toBeLessThanOrEqual(287);
        for (const f of g.fiducials) {
          const half = g.fiducialSize / 2;
          const outside =
            b.x + r < f.x - half ||
            b.x - r > f.x + half ||
            b.y + r < f.y - half ||
            b.y - r > f.y + half;
          expect(outside).toBe(true);
        }
      }
      for (let i = 0; i < bubbles.length; i++)
        for (let k = i + 1; k < bubbles.length; k++) {
          const d = Math.hypot(
            bubbles[i].x - bubbles[k].x,
            bubbles[i].y - bubbles[k].y,
          );
          expect(d).toBeGreaterThanOrEqual(g.bubbleDiameter);
        }
    },
  );
});

describe('paper sheet QR', () => {
  it('đọc lại được nội dung đã in', () => {
    expect(parsePaperSheetQr(paperSheetQrPayload(EXAM_ID))).toEqual({
      spec: 1,
      examId: EXAM_ID,
      studentId: null,
    });
    expect(
      parsePaperSheetQr(paperSheetQrPayload(EXAM_ID, '20120001'))?.studentId,
    ).toBe('20120001');
    expect(parsePaperSheetQr('https://example.com')).toBeNull();
    // Phiếu in trước khi đổi tên (tiền tố aquora:) vẫn đọc được.
    expect(parsePaperSheetQr(`aquora:paper:1:${EXAM_ID}:20120001`)).toEqual({
      spec: 1,
      examId: EXAM_ID,
      studentId: '20120001',
    });
  });
});

describe('chấm phiếu theo mã đề', () => {
  const questions: AnyQuestionSnapshot[] = [
    { text: 'Câu 1', options: ['A', 'B', 'C', 'D'], correctIndex: 2 },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Câu 2',
      options: ['A', 'B', 'C', 'D'],
      correctIndexes: [0, 3],
    },
    { type: 'TRUE_FALSE', text: 'Câu 3', correct: false },
  ];

  it('đổi ô tô theo vị trí in về câu và lựa chọn gốc', () => {
    // Mã đề in câu 3, câu 1, câu 2; câu 1 đảo lựa chọn D C B A.
    const version = {
      questionOrder: [2, 0, 1],
      optionOrders: [
        [0, 1],
        [3, 2, 1, 0],
        [0, 1, 2, 3],
      ],
    };
    const answers = toOriginalAnswers(version, [[1], [1], [3, 0]]);
    expect(answers).toEqual([[2], [0, 3], [1]]);
    expect(gradePaperSheet(questions, answers)).toEqual({
      questionCount: 3,
      correctCount: 3,
      wrongCount: 0,
      blankCount: 0,
      score: 300,
      accuracy: 100,
      grade10: 10,
    });
  });

  it('câu một đáp án tô hai ô là sai, ô trống là bỏ trống (RB-50)', () => {
    const result = gradePaperSheet(questions, [[1, 2], [], [1]]);
    expect(result).toMatchObject({
      correctCount: 1,
      wrongCount: 1,
      blankCount: 1,
      grade10: 3.33,
    });
  });
});
