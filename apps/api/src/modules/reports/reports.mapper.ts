import {
  ATTEMPT_VIOLATION_TYPES,
  COUNTED_VIOLATION_TYPES,
  gradeAnswer,
  normalizeFillIn,
  questionTypeOf,
} from '@aquora/contracts';
import type {
  ActivityView,
  AntiCheatSettings,
  AttemptCloseReason,
  AttemptViolationType,
  AvatarInput,
  CompletionStatus,
  HistoryItem,
  LeaderboardRow,
  ParticipantResultRow,
  AnyQuestionSnapshot,
  QuestionStat,
  AnswerValue,
  ViolationCounts,
} from '@aquora/contracts';
import type { LiveParticipant } from '../../generated/prisma/client';
import type {
  AssignmentActivityRecord,
  HistoryAttemptRecord,
  HistoryLiveRecord,
  LiveActivityRecord,
} from './reports.repository';
import type { ScoreResult, StoredAnswer } from '../../common/scoring';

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
 * hideAvatars là quyết định ẩn cho người xem hiện tại do service truyền vào (RB-42).
 * Trả null khi cần ẩn hoặc thiếu avatar; score = points, correctCount = correct. Không có email.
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
 * Báo cáo chỉ dành cho chủ hoạt động sau khi công bố nên được trả giải thích; CSV báo cáo không cần cột giải thích.
 */
export function toQuestionStat(
  index: number,
  question: AnyQuestionSnapshot,
  choices: readonly StoredAnswer[],
  denominator: number,
): QuestionStat {
  const choiceCounts: [number, number, number, number] = [0, 0, 0, 0];
  let answeredCount = 0;
  let correctCount = 0;

  const answerDistribution: {
    label: string;
    count: number;
    percentage: number;
  }[] = [];
  const openEndedAnswers: string[] = [];
  const fillInCounts = new Map<string, { label: string; count: number }>();
  for (const stored of choices) {
    const answer: AnswerValue | null | undefined =
      typeof stored === 'number' ? { choice: stored } : stored;
    if (answer !== null && answer !== undefined) {
      answeredCount++;
      if ('choice' in answer && answer.choice >= 0 && answer.choice <= 3) {
        choiceCounts[answer.choice]++;
      }
      if ('choices' in answer) {
        for (const choice of answer.choices) {
          if (choice >= 0 && choice <= 3) choiceCounts[choice]++;
        }
      }
      if (gradeAnswer(question, answer) === 'CORRECT') {
        correctCount++;
      }
      if (questionTypeOf(question) === 'OPEN_ENDED' && 'text' in answer)
        openEndedAnswers.push(answer.text);
      if (questionTypeOf(question) === 'FILL_IN' && 'text' in answer) {
        const trimmed = answer.text.trim();
        if (trimmed) {
          // Gom theo cách so của câu: hai câu trả lời câu coi là một thì chỉ hiện một dòng (RB-104).
          const key =
            question.type === 'FILL_IN'
              ? normalizeFillIn(trimmed, question)
              : trimmed;
          const existing = fillInCounts.get(key);
          if (existing) existing.count++;
          else fillInCounts.set(key, { label: trimmed, count: 1 });
        }
      }
    }
  }

  const accuracy =
    denominator > 0
      ? Math.round((correctCount / denominator) * 10000) / 100
      : 0;

  const labels =
    'options' in question
      ? (question.options as readonly string[])
      : questionTypeOf(question) === 'TRUE_FALSE'
        ? ['Đúng', 'Sai']
        : [];
  if (labels.length > 0) {
    labels.forEach((label, i) => {
      answerDistribution.push({
        label,
        count: choiceCounts[i] ?? 0,
        percentage:
          answeredCount > 0
            ? Math.round(((choiceCounts[i] ?? 0) / answeredCount) * 10000) / 100
            : 0,
      });
    });
  } else if (questionTypeOf(question) === 'FILL_IN') {
    [...fillInCounts.values()]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .forEach(({ label, count }) => {
        answerDistribution.push({
          label,
          count,
          percentage:
            answeredCount > 0
              ? Math.round((count / answeredCount) * 10000) / 100
              : 0,
        });
      });
  }

  const result: QuestionStat = {
    index,
    text: question.text,
    ...(questionTypeOf(question) === 'SINGLE_CHOICE'
      ? {
          correctIndex:
            'correctIndex' in question ? question.correctIndex : undefined,
        }
      : { type: questionTypeOf(question) }),
    choiceCounts,
    answeredCount,
    correctCount,
    accuracy,
    explanation: question.explanation ?? null,
  };
  if (questionTypeOf(question) !== 'SINGLE_CHOICE') {
    result.answerDistribution = answerDistribution;
    if (questionTypeOf(question) === 'OPEN_ENDED')
      result.openEndedAnswers = openEndedAnswers;
  }
  return result;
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
    ? (record.assignment.questions as unknown as AnyQuestionSnapshot[])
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
    ? (record.session.questions as unknown as AnyQuestionSnapshot[])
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

/** Cột vi phạm nối sau REPORT_CSV_HEADER khi bài giao bật chống gian lận (RB-108), khớp violationReportCsv ở web. */
export const VIOLATION_CSV_HEADER = [
  'Rời trang',
  'Thoát toàn màn hình',
  'Phím chụp màn hình',
  'Sao chép, cắt',
  'Dán',
  'Chuột phải',
  'Vi phạm tính giới hạn',
  'Giới hạn',
  'Tự nộp do vi phạm',
] as const;

const COUNTED_VIOLATION_SET = new Set<AttemptViolationType>(
  COUNTED_VIOLATION_TYPES,
);

/** Một dòng kết quả `attemptViolation.groupBy({ by: ['attemptId', 'type', 'counted'], _count: { _all: true } })`. */
export interface ReportViolationGroupRow {
  attemptId: string;
  type: AttemptViolationType;
  counted: boolean;
  _count: { _all: number };
}

/**
 * Gom số vi phạm theo từng lượt và từng loại cho báo cáo CSV (RB-108, AC-47):
 * loại tính giới hạn chỉ đếm dòng `counted = true`, loại chỉ ghi nhận đếm tất cả dòng.
 */
export function aggregateReportViolations(
  rows: readonly ReportViolationGroupRow[],
): Map<string, ViolationCounts> {
  const byAttempt = new Map<string, ViolationCounts>();
  for (const row of rows) {
    if (COUNTED_VIOLATION_SET.has(row.type) && !row.counted) continue;
    const counts = byAttempt.get(row.attemptId) ?? {};
    counts[row.type] = (counts[row.type] ?? 0) + row._count._all;
    byAttempt.set(row.attemptId, counts);
  }
  return byAttempt;
}

/** Ô vi phạm một dòng CSV theo thứ tự VIOLATION_CSV_HEADER (RB-108). */
export function toViolationCsvCells(
  attempt: {
    violationCount: number;
    closeReason: AttemptCloseReason | null;
    violations?: ViolationCounts;
  },
  antiCheat: AntiCheatSettings,
): (string | number)[] {
  return [
    ...ATTEMPT_VIOLATION_TYPES.map((type) => attempt.violations?.[type] ?? 0),
    attempt.violationCount,
    antiCheat.maxViolations ?? '',
    attempt.closeReason === 'VIOLATIONS' ? 'Có' : '',
  ];
}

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
 * Ô chữ bắt đầu bằng = + - @ hoặc tab, CR thì thêm `'` phía trước để Excel không chạy công thức (tên do khách tự đặt;
 * tab và CR đứng đầu là cách lách bộ lọc ký tự đầu của bảng tính).
 */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  const escapeCell = (v: string | number): string => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + rows.map((r) => r.map(escapeCell).join(',')).join('\n');
}
