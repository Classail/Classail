import type {
  AntiCheatSettings,
  ParticipantResultRow,
} from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { dViolations } from '../../lib/i18n/messages/d-violations';
import {
  autoSubmittedForViolations,
  columnCount,
  countedViolations,
  showCounted,
  typeCount,
  violationColumns,
  violationReportCsv,
  type ViolationSource,
} from './violations';

const allOn: AntiCheatSettings = {
  detectLeavePage: true,
  requireFullscreen: true,
  blockCopy: true,
  blurOnLeave: false,
  watermark: false,
  maxViolations: 5,
};

const submitted = (extra: Partial<ViolationSource> = {}): ViolationSource => ({
  status: 'SUBMITTED',
  closeReason: null,
  ...extra,
});

describe('violations: số vi phạm chống gian lận ở theo dõi, báo cáo (RB-107, RB-108)', () => {
  it('bài không bật chống gian lận: không có cột nào', () => {
    expect(violationColumns(null)).toEqual([]);
    expect(violationColumns(undefined)).toEqual([]);
  });

  it('chỉ hiện cột của biện pháp đã bật lúc giao', () => {
    expect(violationColumns(allOn)).toEqual([
      'leavePage',
      'fullscreenExit',
      'copyPaste',
    ]);
    expect(
      violationColumns({
        ...allOn,
        requireFullscreen: false,
        blockCopy: false,
      }),
    ).toEqual(['leavePage']);
  });

  it('cột Sao chép, dán gộp COPY, PASTE, CONTEXT_MENU; loại vắng tính 0', () => {
    const r = submitted({
      violations: { COPY: 2, PASTE: 1, CONTEXT_MENU: 3, LEAVE_PAGE: 4 },
    });
    expect(columnCount(r, 'copyPaste')).toBe(6);
    expect(columnCount(r, 'leavePage')).toBe(4);
    expect(columnCount(r, 'fullscreenExit')).toBe(0);
    expect(typeCount(r, 'SCREENSHOT_KEY')).toBe(0);
  });

  it('API chưa trả violations hoặc người chưa bắt đầu: null (hiện "—"), không đoán 0', () => {
    expect(columnCount(submitted(), 'leavePage')).toBeNull();
    expect(typeCount(submitted(), 'COPY')).toBeNull();
    expect(countedViolations(submitted())).toBeNull();
    const notStarted: ViolationSource = {
      status: 'NOT_STARTED',
      violationCount: 0,
      violations: {},
    };
    expect(columnCount(notStarted, 'leavePage')).toBeNull();
    expect(countedViolations(notStarted)).toBeNull();
    expect(showCounted(notStarted, allOn)).toBe('—');
  });

  it('tổng tính giới hạn ưu tiên violationCount của máy chủ; thiếu thì cộng các loại tính giới hạn', () => {
    expect(
      countedViolations(
        submitted({ violationCount: 2, violations: { LEAVE_PAGE: 5 } }),
      ),
    ).toBe(2);
    expect(
      countedViolations(
        submitted({
          violations: {
            LEAVE_PAGE: 1,
            FULLSCREEN_EXIT: 2,
            SCREENSHOT_KEY: 1,
            COPY: 9,
            PASTE: 9,
          },
        }),
      ),
    ).toBe(4);
  });

  it('ô Vi phạm tính: "n/giới hạn" khi có giới hạn, "n" khi chỉ ghi nhận', () => {
    const r = submitted({ violationCount: 3 });
    expect(showCounted(r, allOn)).toBe('3/5');
    expect(showCounted(r, { ...allOn, maxViolations: null })).toBe('3');
  });

  it('tự nộp do vi phạm khi closeReason VIOLATIONS', () => {
    expect(
      autoSubmittedForViolations({
        status: 'AUTO_CLOSED',
        closeReason: 'VIOLATIONS',
      }),
    ).toBe(true);
    expect(
      autoSubmittedForViolations({
        status: 'AUTO_CLOSED',
        closeReason: 'ASSIGNMENT_CLOSED',
      }),
    ).toBe(false);
  });

  it('CSV: cột như report.csv rồi thêm từng loại vi phạm, tổng, giới hạn, cờ tự nộp; ghép theo accountId', () => {
    const participant = (
      id: string,
      name: string,
      score: number,
    ): ParticipantResultRow => ({
      id,
      rank: null,
      name,
      status: 'SUBMITTED',
      correctCount: score / 100,
      wrongCount: 1,
      blankCount: 0,
      score,
      accuracy: 50,
    });
    const rows = violationReportCsv(
      [
        participant('hcmus-huy', 'Phạm Quốc Huy', 200),
        participant('hcmus-ngoc', '=Trần Bảo Ngọc', 100),
        participant('hcmus-an', 'Nguyễn Văn An', 100),
      ],
      [
        {
          accountId: 'hcmus-huy',
          status: 'SUBMITTED',
          violationCount: 1,
          violations: { LEAVE_PAGE: 1, COPY: 2 },
        },
        {
          accountId: 'hcmus-ngoc',
          status: 'AUTO_CLOSED',
          closeReason: 'VIOLATIONS',
          violationCount: 6,
          violations: { LEAVE_PAGE: 4, FULLSCREEN_EXIT: 2 },
        },
        // API chưa trả số vi phạm: ô để trống.
        { accountId: 'hcmus-an', status: 'SUBMITTED' },
      ],
      allOn,
    );

    expect(rows[0]).toEqual([
      tr(dViolations, 'csv.participant'),
      tr(dViolations, 'csv.score'),
      tr(dViolations, 'csv.correct'),
      tr(dViolations, 'csv.wrong'),
      tr(dViolations, 'csv.blank'),
      tr(dViolations, 'csv.accuracy'),
      tr(dViolations, 'csv.type.LEAVE_PAGE'),
      tr(dViolations, 'csv.type.FULLSCREEN_EXIT'),
      tr(dViolations, 'csv.type.SCREENSHOT_KEY'),
      tr(dViolations, 'csv.type.COPY'),
      tr(dViolations, 'csv.type.PASTE'),
      tr(dViolations, 'csv.type.CONTEXT_MENU'),
      tr(dViolations, 'csv.counted'),
      tr(dViolations, 'csv.limit'),
      tr(dViolations, 'csv.autoSubmitted'),
    ]);
    expect(rows[1]).toEqual([
      'Phạm Quốc Huy',
      200,
      2,
      1,
      0,
      50,
      1,
      0,
      0,
      2,
      0,
      0,
      1,
      5,
      '',
    ]);
    // Tên bắt đầu bằng "=" được chặn công thức Excel như toCsv của API.
    expect(rows[2][0]).toBe("'=Trần Bảo Ngọc");
    expect(rows[2].slice(6)).toEqual([
      4,
      2,
      0,
      0,
      0,
      0,
      6,
      5,
      tr(dViolations, 'csv.yes'),
    ]);
    expect(rows[3].slice(6)).toEqual(['', '', '', '', '', '', '', 5, '']);
  });
});
