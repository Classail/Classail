import type {
  EssayPageReceipt,
  EssayScriptStatus,
  PaperSheetIssue,
  PaperSheetStatus,
  PaperSheetView,
} from '@classail/contracts';

export const ISSUE_LABEL: Record<PaperSheetIssue, string> = {
  STUDENT_ID_UNREADABLE: 'Không đọc được MSSV',
  VERSION_UNREADABLE: 'Không đọc được mã đề',
  NOT_IN_ROSTER: 'MSSV không có trong danh sách lớp',
  DUPLICATE_STUDENT: 'Trùng MSSV với phiếu khác',
  LOW_CONFIDENCE: 'Có ô tô mờ',
  MULTIPLE_MARKS: 'Câu một đáp án tô nhiều ô',
  WRONG_EXAM: 'Phiếu của bài khác',
};

export const SHEET_STATUS_LABEL: Record<PaperSheetStatus, string> = {
  NEEDS_REVIEW: 'Chờ xem lại',
  CONFIRMED: 'Đã xác nhận',
  REJECTED: 'Đã loại',
};

/** Một dòng tóm tắt phiếu vừa chấm: "20120001 · Trần Minh · mã 101 · 8,5 điểm". */
export function sheetSummary(sheet: PaperSheetView): string {
  const parts = [
    sheet.studentId ?? 'Chưa rõ MSSV',
    sheet.studentName,
    sheet.versionCode ? `mã ${sheet.versionCode}` : null,
    sheet.result ? `${formatGrade(sheet.result.grade10)} điểm` : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

export function formatGrade(grade10: number): string {
  return grade10.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

/**
 * Số sinh viên trong danh sách lớp chưa có phiếu (RB-74): phiếu chưa bị loại và đã gắn với sinh viên. Phiếu chưa khớp
 * ai (MSSV ngoài danh sách) không tính.
 */
export function missingCount(
  memberCount: number,
  sheets: Pick<PaperSheetView, 'accountId' | 'status'>[],
): number {
  const linked = new Set(
    sheets
      .filter((s) => s.status !== 'REJECTED' && s.accountId)
      .map((s) => s.accountId),
  );
  return Math.max(0, memberCount - linked.size);
}

export const ESSAY_SCRIPT_STATUS_LABEL: Record<EssayScriptStatus, string> = {
  INCOMPLETE: 'Thiếu trang',
  AI_PENDING: 'AI đang gợi ý',
  NEEDS_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
};

/** Một dòng về trang tự luận vừa gửi: "22120001 · trang 2" hoặc lý do chờ xử lý (RB-77). */
export function essayPageSummary(page: EssayPageReceipt): string {
  if (page.status === 'MATCHED')
    return `Đã nhận: ${page.studentId ?? 'chưa rõ MSSV'}${page.page ? ` · trang ${page.page}` : ''}`;
  return page.studentId
    ? `Trang của ${page.studentId} chờ xử lý (MSSV ngoài lớp, ô MSSV mờ, thiếu số trang hoặc bài đã duyệt). Xem ở danh sách trang chờ.`
    : 'Trang chờ xử lý: không đọc được mã QR hay MSSV. Gán MSSV ở danh sách trang chờ.';
}
