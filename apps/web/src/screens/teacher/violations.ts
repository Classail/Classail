import {
  ATTEMPT_VIOLATION_TYPES,
  COUNTED_VIOLATION_TYPES,
  type AntiCheatSettings,
  type AttemptViolationType,
  type ParticipantResultRow,
  type RecipientProgress,
} from '@classail/contracts';
import { tr } from '@classail/web-core/i18n';
import { dViolations } from '../../lib/i18n/messages/d-violations';

/**
 * Số vi phạm chống gian lận của từng người ở trang theo dõi (T-08), báo cáo (T-09) và CSV báo cáo (RB-107, RB-108).
 * Máy chủ là nguồn đếm: web chỉ gộp và hiện `RecipientProgress.violationCount`, `violations`. API có thể chưa trả hai
 * trường này (TODO(SCRUM-276) ở hợp đồng), nên mọi hàm ở đây chịu được thiếu trường: thiếu là "—", không đoán 0.
 */

/** Cột vi phạm trên bảng; `copyPaste` gộp sao chép, cắt, dán và chuột phải (cùng biện pháp (c) blockCopy). */
export type ViolationColumn = 'leavePage' | 'fullscreenExit' | 'copyPaste';

const GROUPS: Record<ViolationColumn, readonly AttemptViolationType[]> = {
  leavePage: ['LEAVE_PAGE'],
  fullscreenExit: ['FULLSCREEN_EXIT'],
  copyPaste: ['COPY', 'PASTE', 'CONTEXT_MENU'],
};

/** Dữ liệu vi phạm một dòng cần; dòng báo cáo lấy từ RecipientProgress cùng accountId. */
export type ViolationSource = Pick<
  RecipientProgress,
  'status' | 'closeReason' | 'violationCount' | 'violations'
>;

/** Bài có bật chống gian lận không (antiCheat null hoặc thiếu: không bật, không hiện cột vi phạm). */
export const antiCheatOn = (
  antiCheat: AntiCheatSettings | null | undefined,
): antiCheat is AntiCheatSettings => antiCheat != null;

/**
 * Cột hiện trên bảng theo biện pháp đã bật lúc giao: biện pháp tắt thì trình duyệt không gửi loại đó (Attempt.tsx),
 * cột luôn 0 nên bỏ cho gọn. Cột "Vi phạm tính" luôn hiện khi bài bật chống gian lận.
 */
export function violationColumns(
  antiCheat: AntiCheatSettings | null | undefined,
): ViolationColumn[] {
  if (!antiCheatOn(antiCheat)) return [];
  const columns: ViolationColumn[] = [];
  if (antiCheat.detectLeavePage) columns.push('leavePage');
  if (antiCheat.requireFullscreen) columns.push('fullscreenExit');
  if (antiCheat.blockCopy) columns.push('copyPaste');
  return columns;
}

/** Người chưa bắt đầu không có lượt nên không có sự kiện: hiện "—" thay vì 0. */
const noAttempt = (r: ViolationSource) => r.status === 'NOT_STARTED';

/** Số theo một loại; null khi chưa có lượt hoặc API chưa trả `violations`. Loại vắng trong `violations` là 0. */
export function typeCount(
  r: ViolationSource,
  type: AttemptViolationType,
): number | null {
  if (noAttempt(r) || !r.violations) return null;
  return r.violations[type] ?? 0;
}

/** Số của một cột trên bảng (cộng các loại trong nhóm); null như typeCount. */
export function columnCount(
  r: ViolationSource,
  column: ViolationColumn,
): number | null {
  if (noAttempt(r) || !r.violations) return null;
  return GROUPS[column].reduce(
    (sum, type) => sum + (r.violations?.[type] ?? 0),
    0,
  );
}

/**
 * Tổng vi phạm tính giới hạn: lấy `violationCount` của máy chủ (đã bỏ sự kiện trùng trong 2 giây). Thiếu thì cộng các
 * loại tính giới hạn trong `violations`; thiếu cả hai thì null.
 */
export function countedViolations(r: ViolationSource): number | null {
  if (noAttempt(r)) return null;
  if (typeof r.violationCount === 'number') return r.violationCount;
  if (!r.violations) return null;
  return COUNTED_VIOLATION_TYPES.reduce(
    (sum, type) => sum + (r.violations?.[type] ?? 0),
    0,
  );
}

/** Lượt bị máy chủ chốt vì vượt maxViolations (closeReason VIOLATIONS, RB-108). */
export const autoSubmittedForViolations = (r: ViolationSource) =>
  r.closeReason === 'VIOLATIONS';

/** Ô số trên bảng: null là "—". */
export const showCount = (n: number | null) => (n === null ? '—' : String(n));

/** Ô "Vi phạm tính": "3/5" khi có giới hạn, "3" khi chỉ ghi nhận, "—" khi chưa có số. */
export function showCounted(
  r: ViolationSource,
  antiCheat: AntiCheatSettings,
): string {
  const n = countedViolations(r);
  if (n === null) return '—';
  return antiCheat.maxViolations === null
    ? String(n)
    : `${n}/${antiCheat.maxViolations}`;
}

/** Chặn công thức Excel ở ô chữ do người dùng nhập (tên), như toCsv của API. */
const safeText = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

/**
 * Bảng CSV theo người của báo cáo bài giao bật chống gian lận: cột như report.csv của máy chủ (tên, điểm, đúng, sai,
 * trống, độ chính xác; không có email, RB-29) rồi thêm số từng loại vi phạm, tổng tính giới hạn, giới hạn và cờ tự nộp.
 * Ô thiếu số để trống. `recipients` tra theo accountId (ParticipantResultRow.id của bài giao là accountId).
 */
export function violationReportCsv(
  participants: readonly ParticipantResultRow[],
  recipients: readonly (ViolationSource & { accountId: string })[],
  antiCheat: AntiCheatSettings,
): (string | number)[][] {
  const byAccount = new Map(recipients.map((r) => [r.accountId, r]));
  const cell = (n: number | null) => (n === null ? '' : n);
  const header = [
    tr(dViolations, 'csv.participant'),
    tr(dViolations, 'csv.score'),
    tr(dViolations, 'csv.correct'),
    tr(dViolations, 'csv.wrong'),
    tr(dViolations, 'csv.blank'),
    tr(dViolations, 'csv.accuracy'),
    ...ATTEMPT_VIOLATION_TYPES.map((type) =>
      tr(dViolations, `csv.type.${type}`),
    ),
    tr(dViolations, 'csv.counted'),
    tr(dViolations, 'csv.limit'),
    tr(dViolations, 'csv.autoSubmitted'),
  ];
  const rows = participants.map((p) => {
    const r = byAccount.get(p.id);
    return [
      safeText(p.name),
      p.score,
      p.correctCount,
      p.wrongCount,
      p.blankCount,
      p.accuracy,
      ...ATTEMPT_VIOLATION_TYPES.map((type) =>
        cell(r ? typeCount(r, type) : null),
      ),
      cell(r ? countedViolations(r) : null),
      antiCheat.maxViolations ?? '',
      r && autoSubmittedForViolations(r) ? tr(dViolations, 'csv.yes') : '',
    ];
  });
  return [header, ...rows];
}
