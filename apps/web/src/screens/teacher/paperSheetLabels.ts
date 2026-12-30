import type { PaperSheetStatus, PaperSheetView } from '@classail/contracts';
import { localeTag, tr } from '@classail/web-core/i18n';
import { fPaperScan } from '@/lib/i18n/messages/f-paper-scan';

export const SHEET_TONE: Record<
  PaperSheetStatus,
  'success' | 'warning' | 'neutral'
> = {
  NEEDS_REVIEW: 'warning',
  CONFIRMED: 'success',
  REJECTED: 'neutral',
};

export const formatGrade = (grade10: number) =>
  grade10.toLocaleString(localeTag(), { maximumFractionDigits: 2 });

/** Một dòng tóm tắt phiếu vừa đọc: "22120001 · Trần Minh · mã đề 101 · 8,5 điểm". */
export const sheetSummary = (s: PaperSheetView) =>
  [
    s.studentId ?? tr(fPaperScan, 'sheet.noStudentId'),
    s.studentName,
    s.versionCode && tr(fPaperScan, 'sheet.version', { code: s.versionCode }),
    s.result &&
      tr(fPaperScan, 'sheet.grade', { grade: formatGrade(s.result.grade10) }),
  ]
    .filter(Boolean)
    .join(' · ');

export const issueText = (s: Pick<PaperSheetView, 'issues'>) =>
  s.issues.map((i) => tr(fPaperScan, `issue.${i}`)).join(' · ');
