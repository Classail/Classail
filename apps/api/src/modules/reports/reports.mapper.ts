import { NotImplementedException } from '@nestjs/common';
import type {
  ActivityView,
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
import type { ScoreResult } from './reports.service';

// Đổi read model sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Không bao giờ đưa email vào response hay CSV (RB-29). Điểm đã chấm sẵn bằng Scorer ở service, mapper không tự tính điểm.

/** Một dòng T-10 kiểu live: title = tên quiz, status = trạng thái phiên, advanceMode của phiên (BR-TEA-08), participantCount = _count.participants. */
export function toLiveActivityView(item: LiveActivityRecord): ActivityView {
  throw new NotImplementedException(
    `TODO(SCRUM-95): đổi phiên live ${item.id} (${item.quiz.title}) sang ActivityView`,
  );
}

/** Một dòng T-10 kiểu bài giao: advanceMode null, participantCount = số lượt đã chốt, createdAt = openedAt, endedAt = closedAt. */
export function toAssignmentActivityView(
  item: AssignmentActivityRecord,
): ActivityView {
  throw new NotImplementedException(
    `TODO(SCRUM-95): đổi bài giao ${item.id} (${item.title}) sang ActivityView`,
  );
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
  throw new NotImplementedException(
    `TODO(SCRUM-95): dòng hạng ${rank} cho ${participant.id} (${score.points} điểm, ẩn nhân vật: ${hideAvatars})`,
  );
}

/** Một dòng từng người ở T-09: live có status null; bài giao có status của lượt (SUBMITTED, AUTO_CLOSED). */
export function toParticipantResultRow(
  participant: { id: string; name: string; status: CompletionStatus | null },
  score: ScoreResult,
): ParticipantResultRow {
  throw new NotImplementedException(
    `TODO(SCRUM-95): dòng kết quả của ${participant.id} (${participant.status ?? 'live'}, ${score.points} điểm)`,
  );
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
  throw new NotImplementedException(
    `TODO(SCRUM-95): thống kê câu ${index + 1} "${question.text}" từ ${choices.length} lựa chọn, mẫu số ${denominator}`,
  );
}

/**
 * Một dòng lịch sử bài giao (S-09). `score` null khi kết quả chưa công bố (RB-16) thì score và correctCount null.
 * finishedAt = submittedAt ?? closedAt; attemptId = id lượt làm để mở trang kết quả.
 */
export function toAttemptHistoryItem(
  record: HistoryAttemptRecord,
  score: ScoreResult | null,
): HistoryItem {
  throw new NotImplementedException(
    `TODO(SCRUM-95): dòng lịch sử lượt ${record.id} của bài ${record.assignment.title} (${score ? `${score.points} điểm` : 'chưa công bố'})`,
  );
}

/** Một dòng lịch sử live (S-09): phiên đã ENDED nên luôn có điểm; finishedAt = finishedAt ?? session.endedAt; attemptId null. */
export function toLiveHistoryItem(
  record: HistoryLiveRecord,
  score: ScoreResult,
): HistoryItem {
  throw new NotImplementedException(
    `TODO(SCRUM-95): dòng lịch sử live ${record.session.id} (${record.session.quiz.title}, ${score.points} điểm)`,
  );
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
  throw new NotImplementedException(
    `TODO(SCRUM-95): dòng CSV của ${name} (${score.points} điểm)`,
  );
}

/**
 * Ghép bảng thành chuỗi CSV, giống downloadCsv ở apps/web/src/screens/teacher/format.ts:
 * BOM UTF-8 ở đầu (Excel đọc đúng tiếng Việt), mỗi ô trong ngoặc kép, dấu `"` nhân đôi, phân cách dấu phẩy, xuống dòng `\n`.
 * Ô chữ bắt đầu bằng = + - @ thì thêm `'` phía trước để Excel không chạy công thức (tên do khách tự đặt).
 */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  throw new NotImplementedException(
    `TODO(SCRUM-95): ghép ${rows.length} dòng thành CSV`,
  );
}
