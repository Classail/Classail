import type {
  ActivityView,
  AvatarInput,
  CompletionStatus,
  HistoryItem,
  LeaderboardRow,
  ParticipantResultRow,
  QuestionSnapshot,
  QuestionStat,
} from '@aquora/contracts';
import type { LiveParticipant } from '../../generated/prisma/client';
import type {
  AssignmentActivityRecord,
  HistoryAttemptRecord,
  HistoryLiveRecord,
  LiveActivityRecord,
} from './reports.repository';
import type { ScoreResult } from '../../common/scoring';

// Đổi read model sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Không bao giờ đưa email vào response hay CSV (RB-29). Điểm đã chấm sẵn bằng Scorer ở service, mapper không tự tính điểm.

/** Một dòng T-10 kiểu live: title = tên quiz chụp lúc tạo phiên (RB-04), status = trạng thái phiên, advanceMode của phiên (BR-TEA-08), participantCount = _count.participants. */
export function toLiveActivityView(item: LiveActivityRecord): ActivityView {
  return {
    id: item.id,
    type: 'LIVE',
    title: item.title,
    className: item.classroom?.name ?? null,
    status: item.status,
    advanceMode: item.advanceMode,
    participantCount: item._count.participants,
    recipientCount: null,
    createdAt: item.createdAt.toISOString(),
    endedAt: item.endedAt ? item.endedAt.toISOString() : null,
  };
}

/** Một dòng T-10 kiểu bài giao: advanceMode null, participantCount = số lượt đã chốt, createdAt = openedAt, endedAt = closedAt. */
export function toAssignmentActivityView(
  item: AssignmentActivityRecord,
): ActivityView {
  return {
    id: item.id,
    type: 'ASSIGNMENT',
    title: item.title,
    className: item.classroom?.name ?? null,
    status: item.status,
    advanceMode: null,
    participantCount: item._count.attempts,
    recipientCount:
      (item._count as { attempts: number; recipients?: number }).recipients ??
      null,
    createdAt: item.openedAt.toISOString(),
    endedAt: item.closedAt ? item.closedAt.toISOString() : null,
  };
}

/**
 * Một dòng bảng xếp hạng (RB-28, RB-29): tên đã có hậu tố (2), (3) lưu sẵn; avatar ép từ Json sang AvatarInput,
 * trả null khi phiên bật hideAvatars; score = points, correctCount = correct. Không có email.
 */
export function toLeaderboardRow(
  participant: Pick<LiveParticipant, 'id' | 'name' | 'avatar'>,
  score: ScoreResult,
  rank: number,
  hideAvatars: boolean,
): LeaderboardRow {
  return {
    rank,
    participantId: participant.id,
    name: participant.name,
    avatar: hideAvatars
      ? null
      : ((participant.avatar as AvatarInput | null) ?? null),
    score: score.points,
    correctCount: score.correct,
  };
}

/** Một dòng từng người ở T-09: live có status null; bài giao có status của lượt (SUBMITTED, AUTO_CLOSED). */
export function toParticipantResultRow(
  participant: { id: string; name: string; status: CompletionStatus | null },
  score: ScoreResult,
): ParticipantResultRow {
  return {
    id: participant.id,
    rank: null,
    name: participant.name,
    status: participant.status,
    correctCount: score.correct,
    wrongCount: score.wrong,
    blankCount: score.blank,
    score: score.points,
    accuracy: score.accuracy,
  };
}

/**
 * Thống kê một câu ở T-09. `choices` là lựa chọn của từng người được tính ở câu này (null/undefined là trống).
 * choiceCounts đếm A..D; answeredCount = số lựa chọn khác trống; accuracy = correctCount / denominator × 100,
 * làm tròn 2 chữ số, denominator 0 thì 0 (RB-17, RB-30).
 */
export function toQuestionStat(
  index: number,
  question: QuestionSnapshot,
  choices: readonly (number | null | undefined)[],
  denominator: number,
): QuestionStat {
  const choiceCounts: [number, number, number, number] = [0, 0, 0, 0];
  let answeredCount = 0;
  let correctCount = 0;

  for (const choice of choices) {
    if (choice !== null && choice !== undefined) {
      answeredCount++;
      if (choice >= 0 && choice <= 3) {
        choiceCounts[choice]++;
      }
      if (choice === question.correctIndex) {
        correctCount++;
      }
    }
  }

  const accuracy =
    denominator > 0
      ? Math.round((correctCount / denominator) * 10000) / 100
      : 0;

  return {
    index,
    text: question.text,
    correctIndex: question.correctIndex,
    choiceCounts,
    answeredCount,
    correctCount,
    accuracy,
  };
}

/**
 * Một dòng lịch sử bài giao (S-09). `score` null khi kết quả chưa công bố (RB-16) thì score và correctCount null.
 * finishedAt = submittedAt ?? closedAt; attemptId = id lượt làm để mở trang kết quả.
 */
export function toAttemptHistoryItem(
  record: HistoryAttemptRecord,
  score: ScoreResult | null,
): HistoryItem {
  const questions = Array.isArray(record.assignment.questions)
    ? (record.assignment.questions as unknown as QuestionSnapshot[])
    : [];
  const finishedDate = record.submittedAt ?? record.closedAt;

  return {
    type: 'ASSIGNMENT',
    activityId: record.assignment.id,
    title: record.assignment.title,
    className: record.assignment.classroom?.name ?? null,
    score: score ? score.points : null,
    correctCount: score ? score.correct : null,
    questionCount: questions.length,
    rank: null,
    participantTotal: null,
    finishedAt: finishedDate ? finishedDate.toISOString() : null,
    attemptId: record.id,
  };
}

/** Một dòng lịch sử live (S-09): tên theo bản chụp lúc tạo phiên (RB-04); phiên đã ENDED nên luôn có điểm; finishedAt = finishedAt ?? session.endedAt; attemptId null. */
export function toLiveHistoryItem(
  record: HistoryLiveRecord,
  score: ScoreResult,
): HistoryItem {
  const questions = Array.isArray(record.session.questions)
    ? (record.session.questions as unknown as QuestionSnapshot[])
    : [];
  const finishedDate = record.finishedAt ?? record.session.endedAt;

  return {
    type: 'LIVE',
    activityId: record.session.id,
    title: record.session.title,
    className: record.session.classroom?.name ?? null,
    score: score.points,
    correctCount: score.correct,
    questionCount: questions.length,
    rank: null,
    participantTotal: null,
    finishedAt: finishedDate ? finishedDate.toISOString() : null,
    attemptId: null,
  };
}

/** Cột CSV báo cáo, giống nút Xuất CSV ở apps/web/src/screens/teacher/ActivityReport.tsx. Không có email (RB-29). */
export const REPORT_CSV_HEADER = [
  'Người tham gia',
  'Điểm',
  'Đúng',
  'Sai',
  'Trống',
  'Độ chính xác (%)',
] as const;

/** Một dòng CSV theo thứ tự REPORT_CSV_HEADER: tên, điểm, đúng, sai, trống, độ chính xác (RB-18: sai và trống tách riêng). */
export function toReportCsvRow(
  name: string,
  score: ScoreResult,
): (string | number)[] {
  return [
    name,
    score.points,
    score.correct,
    score.wrong,
    score.blank,
    score.accuracy,
  ];
}

/**
 * Ghép bảng thành chuỗi CSV, giống downloadCsv ở apps/web/src/screens/teacher/format.ts:
 * BOM UTF-8 ở đầu (Excel đọc đúng tiếng Việt), mỗi ô trong ngoặc kép, dấu `"` nhân đôi, phân cách dấu phẩy, xuống dòng `\n`.
 * Ô chữ bắt đầu bằng = + - @ thì thêm `'` phía trước để Excel không chạy công thức (tên do khách tự đặt).
 */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  const escapeCell = (v: string | number): string => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + rows.map((r) => r.map(escapeCell).join(',')).join('\n');
}
