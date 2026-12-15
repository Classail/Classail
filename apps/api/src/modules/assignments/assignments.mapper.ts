import {
  type AssignmentDetail,
  type AssignmentSummary,
  type AttemptResult,
  type AttemptView,
  type AttemptViolationType,
  type MyAssignmentView,
  type AnyQuestionForPlayer,
  type AnyQuestionSnapshot,
  type AntiCheatSettings,
  COUNTED_VIOLATION_TYPES,
  correctAnswerOf,
  gradeAnswer,
  questionTypeOf,
  readAnswerValue,
  type AnswerValue,
  type RecipientProgress,
  type SaveAnswerResponse,
  type ViolationCounts,
} from '@aquora/contracts';
import { defaultScorer, type StoredAnswer } from '../../common/scoring';
import { toQuestionForPlayer } from '../../common/questions';
import type {
  Assignment,
  AssignmentRecipient,
} from '../../generated/prisma/client';
import type {
  AssignmentListItem,
  AssignmentRecipientProgress,
  AssignmentWithProgress,
  AttemptProgress,
  AttemptWithAssignment,
  MyAssignmentItem,
  SavedAnswer,
  StoredAttemptAnswer,
} from './assignments.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Mọi response gửi người học dùng toQuestionsForPlayer: không bao giờ có correctIndex trước công bố (RB-16).

/** Kết quả chấm một lượt (RB-17, RB-18). Giống scoreAnswers ở apps/web/src/mock/scoring.ts. */
export interface Score {
  correctCount: number;
  questionCount: number;
  /** POINTS_PER_CORRECT x số câu đúng; sai và chưa trả lời đều 0 điểm. */
  score: number;
  /** Đúng / tổng số câu x 100, làm tròn 2 chữ số; 0 khi không có câu. */
  accuracy: number;
}

/** Mẫu đã làm: đọc cột Json questions thành bản chụp câu hỏi lúc giao (RB-04). */
export function readSnapshot(
  questions: Assignment['questions'],
): AnyQuestionSnapshot[] {
  return questions as unknown as AnyQuestionSnapshot[];
}

/** Mẫu đã làm: câu hỏi cho người làm bài, bỏ correctIndex (RB-16). */
export function toQuestionsForPlayer(
  snapshot: AnyQuestionSnapshot[],
): AnyQuestionForPlayer[] {
  return snapshot.map((q, index) => toQuestionForPlayer(q, index));
}

/**
 * answers[i] là lựa chọn của câu i; câu chưa có dòng AttemptAnswer hoặc đã bỏ chọn (choice null, response NULL)
 * là null. Độ dài = số câu. response sai hình (dữ liệu cũ lưu trước khi API kiểm hình) coi như không có, dùng
 * choice (SCRUM-282). Cùng tiêu chí "đã trả lời" với ANSWERED_ANSWER ở prisma-repository (đếm ở database nên
 * không kiểm hình: dòng cũ sai hình vẫn được đếm là đã trả lời).
 */
export function toAnswerArray(
  questionCount: number,
  answers: StoredAttemptAnswer[],
): (AnswerValue | number | null)[] {
  const result = Array<AnswerValue | number | null>(questionCount).fill(null);
  for (const answer of answers) {
    if (answer.questionIndex >= 0 && answer.questionIndex < questionCount)
      result[answer.questionIndex] =
        readAnswerValue(answer.response) ?? answer.choice;
  }
  return result;
}

/** Chấm theo bản chụp: đúng khi choice = correctIndex; độ chính xác chia cho tổng số câu, kể cả câu bỏ trống (RB-18). */
export function scoreAnswers(
  snapshot: AnyQuestionSnapshot[],
  answers: StoredAnswer[],
): Score {
  const result = defaultScorer.score(snapshot, answers);
  return {
    correctCount: result.correct,
    questionCount: result.total,
    score: result.points,
    accuracy: result.accuracy,
  };
}

/** Dòng T-10. submittedCount là số lượt đã chốt (`_count.attempts`); className null khi giao bằng link. */
export function toAssignmentSummary(
  item: AssignmentListItem,
): AssignmentSummary {
  return {
    id: item.id,
    title: item.title,
    classId: item.classId,
    className: item.classroom?.name ?? null,
    status: item.status,
    recipientCount: item._count.recipients,
    submittedCount: item._count.attempts,
    openedAt: item.openedAt.toISOString(),
    closedAt: item.closedAt?.toISOString() ?? null,
    timeLimitMinutes: item.timeLimitMinutes,
    antiCheat: item.antiCheat as unknown as AntiCheatSettings | null,
  };
}

const COUNTED_VIOLATION_SET = new Set<AttemptViolationType>(
  COUNTED_VIOLATION_TYPES,
);

/** Một dòng kết quả `attemptViolation.groupBy({ by: ['attemptId', 'type', 'counted'], _count: { _all: true } })`. */
export interface ViolationGroupRow {
  attemptId: string;
  type: AttemptViolationType;
  counted: boolean;
  _count: { _all: number };
}

/**
 * Gom số vi phạm theo từng lượt và từng loại (RB-108, AC-47):
 * - Loại tính vào giới hạn (LEAVE_PAGE, FULLSCREEN_EXIT, SCREENSHOT_KEY): chỉ đếm dòng `counted = true` để sự kiện
 *   trùng trong 2 giây (`counted = false`) không đội số và tổng khớp `Attempt.violationCount`.
 * - Loại chỉ ghi nhận (COPY, PASTE, CONTEXT_MENU): luôn lưu `counted = false`, đếm tất cả dòng.
 */
export function aggregateViolationGroups(
  rows: readonly ViolationGroupRow[],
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

/**
 * Một người trong danh sách được giao (T-08). Không có lượt thì NOT_STARTED, answeredCount 0, không có điểm 0
 * (RB-15, RB-30); có lượt thì status = attempt.status, answeredCount = số dòng còn giá trị (`_count.answers`,
 * đếm ở database, không tải câu trả lời). Khi bài bật chống gian lận (`hasAntiCheat`), trả thêm `violationCount`
 * và `violations` theo từng loại cho người đã có lượt (RB-108).
 */
export function toRecipientProgress(
  recipient: AssignmentRecipientProgress | AssignmentRecipient,
  attempt: AttemptProgress | undefined,
  orgId?: string,
  hasAntiCheat = false,
): RecipientProgress {
  const memberships =
    'account' in recipient ? recipient.account?.memberships : undefined;
  const activated =
    orgId && memberships
      ? memberships.some(
          (membership) =>
            membership.orgId === orgId &&
            (membership.status === 'PENDING' || membership.status === 'JOINED'),
        )
      : undefined;
  const activation = activated === undefined ? {} : { activated };
  if (!attempt)
    return {
      accountId: recipient.accountId,
      name: recipient.name,
      status: 'NOT_STARTED',
      ...activation,
      answeredCount: 0,
      submittedAt: null,
    };

  return {
    accountId: recipient.accountId,
    name: recipient.name,
    status: attempt.status,
    ...activation,
    answeredCount: attempt._count.answers,
    submittedAt:
      attempt.submittedAt?.toISOString() ??
      attempt.closedAt?.toISOString() ??
      null,
    ...(attempt.closeReason ? { closeReason: attempt.closeReason } : {}),
    ...(hasAntiCheat
      ? {
          violationCount: attempt.violationCount,
          violations: attempt.violations ?? {},
        }
      : {}),
  };
}

/**
 * Màn theo dõi T-08 cho chủ sở hữu. questionCount theo bản chụp; submittedCount đếm lượt SUBMITTED hoặc AUTO_CLOSED;
 * completionRate = lượt chốt / số người được giao x 100, làm tròn 2 chữ số, 0 khi danh sách rỗng (RB-30, AC-12).
 */
export function toAssignmentDetail(
  assignment: AssignmentWithProgress,
): AssignmentDetail {
  const finalized = assignment.attempts.filter(
    (attempt) =>
      attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_CLOSED',
  ).length;
  const recipientCount = assignment.recipients.length;
  const antiCheat =
    (assignment.antiCheat as unknown as AntiCheatSettings | null) ?? null;
  const hasAntiCheat = antiCheat !== null;
  return {
    id: assignment.id,
    title: assignment.title,
    classId: assignment.classId,
    className: assignment.classroom?.name ?? null,
    status: assignment.status,
    recipientCount,
    submittedCount: finalized,
    openedAt: assignment.openedAt.toISOString(),
    closedAt: assignment.closedAt?.toISOString() ?? null,
    timeLimitMinutes: assignment.timeLimitMinutes,
    antiCheat,
    quizId: assignment.quizId,
    questionCount: readSnapshot(assignment.questions).length,
    completionRate: recipientCount
      ? Math.round((finalized / recipientCount) * 10000) / 100
      : 0,
    recipients: assignment.recipients.map((recipient) =>
      toRecipientProgress(
        recipient,
        assignment.attempts.find(
          (attempt) => attempt.accountId === recipient.accountId,
        ),
        assignment.classroom?.orgId,
        hasAntiCheat,
      ),
    ),
  };
}

/**
 * Thẻ bài S-01 của người học. attemptId, attemptStatus null khi chưa bắt đầu; questionCount và answeredCount
 * đếm ở database; correctCount chỉ có khi bài đã CLOSED và có lượt (repo tải bản chụp và câu trả lời cho đúng
 * các bài này), còn lại null (RB-16).
 */
export function toMyAssignmentView(item: MyAssignmentItem): MyAssignmentView {
  const attempt = item.attempts[0];
  const score =
    item.status === 'CLOSED' &&
    attempt &&
    item.questions !== null &&
    attempt.answers !== null
      ? scoreAnswers(
          readSnapshot(item.questions),
          toAnswerArray(item.questionCount, attempt.answers),
        )
      : null;
  return {
    id: item.id,
    title: item.title,
    classId: item.classId,
    className: item.classroom?.name ?? null,
    status: item.status,
    questionCount: item.questionCount,
    attemptId: attempt?.id ?? null,
    attemptStatus: attempt?.status ?? null,
    answeredCount: attempt?.answeredCount ?? 0,
    correctCount: score?.correctCount ?? null,
    openedAt: item.openedAt.toISOString(),
    timeLimitMinutes: item.timeLimitMinutes,
    antiCheat: item.antiCheat as unknown as AntiCheatSettings | null,
  };
}

/** Màn làm bài S-04: câu hỏi qua toQuestionsForPlayer (không có đáp án, RB-16), answers qua toAnswerArray. */
export function toAttemptView(
  attempt: AttemptWithAssignment,
  serverTime?: Date,
): AttemptView {
  const snapshot = readSnapshot(attempt.assignment.questions);
  return {
    id: attempt.id,
    assignmentId: attempt.assignmentId,
    title: attempt.assignment.title,
    status: attempt.status,
    assignmentStatus: attempt.assignment.status,
    questions: toQuestionsForPlayer(snapshot),
    answers: toAnswerArray(snapshot.length, attempt.answers),
    currentIndex: attempt.currentIndex,
    version: attempt.version,
    startedAt: attempt.startedAt.toISOString(),
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    deadlineAt: attempt.deadlineAt?.toISOString() ?? null,
    serverTime: serverTime?.toISOString(),
    closeReason: attempt.closeReason,
    antiCheat: attempt.assignment
      .antiCheat as unknown as AntiCheatSettings | null,
    violationCount: attempt.violationCount,
  };
}

/** Mẫu đã làm. */
export function toSaveAnswerResponse(saved: SavedAnswer): SaveAnswerResponse {
  return { version: saved.version, savedAt: saved.savedAt.toISOString() };
}

/**
 * Kết quả S-06, S-07, chỉ gọi sau công bố (bài CLOSED, RB-16). Có đáp án đúng từng câu;
 * score, accuracy theo scoreAnswers (RB-17, RB-18); status phân biệt SUBMITTED với AUTO_CLOSED (RB-15).
 * Chỉ hàm này (sau công bố) được trả giải thích; toAttemptView, toQuestionsForPlayer không bao giờ trả.
 */
export function toAttemptResult(attempt: AttemptWithAssignment): AttemptResult {
  const snapshot = readSnapshot(attempt.assignment.questions);
  const answers = toAnswerArray(snapshot.length, attempt.answers);
  const score = scoreAnswers(snapshot, answers);
  return {
    attemptId: attempt.id,
    title: attempt.assignment.title,
    status: attempt.status,
    correctCount: score.correctCount,
    questionCount: snapshot.length,
    score: score.score,
    accuracy: score.accuracy,
    gradedQuestionCount: score.questionCount,
    items: snapshot.map((question, index) => {
      const answer = answers[index];
      const legacy = questionTypeOf(question) === 'SINGLE_CHOICE';
      if (legacy && 'options' in question && 'correctIndex' in question) {
        return {
          index,
          text: question.text,
          options: question.options,
          choice: typeof answer === 'number' ? answer : null,
          correctIndex: question.correctIndex,
          explanation: question.explanation ?? null,
        };
      }
      return {
        index,
        text: question.text,
        type: question.type,
        answer: (answer as AnswerValue | null | undefined) ?? null,
        grade: gradeAnswer(
          question,
          typeof answer === 'number' ? { choice: answer } : answer,
        ),
        correctAnswer: correctAnswerOf(question),
        explanation: question.explanation ?? null,
      };
    }),
  };
}
