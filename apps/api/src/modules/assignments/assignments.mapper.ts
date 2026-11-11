import {
  POINTS_PER_CORRECT,
  type AssignmentDetail,
  type AssignmentSummary,
  type AttemptResult,
  type AttemptView,
  type MyAssignmentView,
  type QuestionForPlayer,
  type QuestionSnapshot,
  type RecipientProgress,
  type SaveAnswerResponse,
} from '@aquora/contracts';
import type {
  Assignment,
  AssignmentRecipient,
  AttemptAnswer,
} from '../../generated/prisma/client';
import type {
  AssignmentListItem,
  AssignmentWithProgress,
  AttemptWithAnswers,
  AttemptWithAssignment,
  MyAssignmentItem,
  SavedAnswer,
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
): QuestionSnapshot[] {
  return questions as unknown as QuestionSnapshot[];
}

/** Mẫu đã làm: câu hỏi cho người làm bài, bỏ correctIndex (RB-16). */
export function toQuestionsForPlayer(
  snapshot: QuestionSnapshot[],
): QuestionForPlayer[] {
  return snapshot.map((q, index) => ({
    index,
    text: q.text,
    options: q.options,
  }));
}

/** answers[i] là lựa chọn của câu i; câu chưa có dòng AttemptAnswer hoặc đã bỏ chọn là null. Độ dài = số câu. */
export function toAnswerArray(
  questionCount: number,
  answers: AttemptAnswer[],
): (number | null)[] {
  const result = Array<number | null>(questionCount).fill(null);
  for (const answer of answers) {
    if (answer.questionIndex >= 0 && answer.questionIndex < questionCount)
      result[answer.questionIndex] = answer.choice;
  }
  return result;
}

/** Chấm theo bản chụp: đúng khi choice = correctIndex; độ chính xác chia cho tổng số câu, kể cả câu bỏ trống (RB-18). */
export function scoreAnswers(
  snapshot: QuestionSnapshot[],
  answers: (number | null)[],
): Score {
  const correctCount = snapshot.reduce(
    (count, question, index) =>
      count + (answers[index] === question.correctIndex ? 1 : 0),
    0,
  );
  const questionCount = snapshot.length;
  return {
    correctCount,
    questionCount,
    score: correctCount * POINTS_PER_CORRECT,
    accuracy: questionCount
      ? Math.round((correctCount / questionCount) * 10000) / 100
      : 0,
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
  };
}

/**
 * Một người trong danh sách được giao (T-08). Không có lượt thì NOT_STARTED, answeredCount 0, không có điểm 0
 * (RB-15, RB-30); có lượt thì status = attempt.status, answeredCount đếm câu có choice khác null.
 */
export function toRecipientProgress(
  recipient: AssignmentRecipient,
  attempt: AttemptWithAnswers | undefined,
): RecipientProgress {
  if (!attempt)
    return {
      accountId: recipient.accountId,
      name: recipient.name,
      status: 'NOT_STARTED',
      answeredCount: 0,
      submittedAt: null,
    };

  return {
    accountId: recipient.accountId,
    name: recipient.name,
    status: attempt.status,
    answeredCount: attempt.answers.filter((answer) => answer.choice !== null)
      .length,
    submittedAt:
      attempt.submittedAt?.toISOString() ??
      attempt.closedAt?.toISOString() ??
      null,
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
      ),
    ),
  };
}

/**
 * Thẻ bài S-01 của người học. attemptId, attemptStatus null khi chưa bắt đầu; correctCount chỉ có khi bài
 * đã CLOSED và có lượt, còn lại null (RB-16).
 */
export function toMyAssignmentView(item: MyAssignmentItem): MyAssignmentView {
  const attempt = item.attempts[0];
  const snapshot = readSnapshot(item.questions);
  const answers = attempt
    ? toAnswerArray(snapshot.length, attempt.answers)
    : [];
  const score =
    item.status === 'CLOSED' && attempt
      ? scoreAnswers(snapshot, answers)
      : null;
  return {
    id: item.id,
    title: item.title,
    className: item.classroom?.name ?? null,
    status: item.status,
    questionCount: snapshot.length,
    attemptId: attempt?.id ?? null,
    attemptStatus: attempt?.status ?? null,
    answeredCount: attempt
      ? attempt.answers.filter((answer) => answer.choice !== null).length
      : 0,
    correctCount: score?.correctCount ?? null,
    openedAt: item.openedAt.toISOString(),
  };
}

/** Màn làm bài S-04: câu hỏi qua toQuestionsForPlayer (không có đáp án, RB-16), answers qua toAnswerArray. */
export function toAttemptView(attempt: AttemptWithAssignment): AttemptView {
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
  };
}

/** Mẫu đã làm. */
export function toSaveAnswerResponse(saved: SavedAnswer): SaveAnswerResponse {
  return { version: saved.version, savedAt: saved.savedAt.toISOString() };
}

/**
 * Kết quả S-06, S-07, chỉ gọi sau công bố (bài CLOSED, RB-16). Có đáp án đúng từng câu;
 * score, accuracy theo scoreAnswers (RB-17, RB-18); status phân biệt SUBMITTED với AUTO_CLOSED (RB-15).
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
    questionCount: score.questionCount,
    score: score.score,
    accuracy: score.accuracy,
    items: snapshot.map((question, index) => ({
      index,
      text: question.text,
      options: question.options,
      choice: answers[index],
      correctIndex: question.correctIndex,
    })),
  };
}
