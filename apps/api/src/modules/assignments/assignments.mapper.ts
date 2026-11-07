import { NotImplementedException } from '@nestjs/common';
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
  throw new NotImplementedException(
    `TODO(SCRUM-93): dựng mảng ${questionCount} phần tử từ ${answers.length} dòng AttemptAnswer theo questionIndex`,
  );
}

/** Chấm theo bản chụp: đúng khi choice = correctIndex; độ chính xác chia cho tổng số câu, kể cả câu bỏ trống (RB-18). */
export function scoreAnswers(
  snapshot: QuestionSnapshot[],
  answers: (number | null)[],
): Score {
  throw new NotImplementedException(
    `TODO(SCRUM-93): đếm câu đúng của ${answers.length} câu trả lời trên ${snapshot.length} câu, ${POINTS_PER_CORRECT} điểm mỗi câu đúng, accuracy = Math.round(đúng / tổng x 10000) / 100`,
  );
}

/** Dòng T-10. submittedCount là số lượt đã chốt (`_count.attempts`); className null khi giao bằng link. */
export function toAssignmentSummary(
  item: AssignmentListItem,
): AssignmentSummary {
  throw new NotImplementedException(
    `TODO(SCRUM-93): đổi bài ${item.id} sang AssignmentSummary (recipientCount = ${item._count.recipients}, submittedCount = ${item._count.attempts})`,
  );
}

/**
 * Một người trong danh sách được giao (T-08). Không có lượt thì NOT_STARTED, answeredCount 0, không có điểm 0
 * (RB-15, RB-30); có lượt thì status = attempt.status, answeredCount đếm câu có choice khác null.
 */
export function toRecipientProgress(
  recipient: AssignmentRecipient,
  attempt: AttemptWithAnswers | undefined,
): RecipientProgress {
  throw new NotImplementedException(
    `TODO(SCRUM-93): tiến độ của ${recipient.accountId} (${recipient.name}), lượt ${attempt?.id ?? 'chưa bắt đầu'}`,
  );
}

/**
 * Màn theo dõi T-08 cho chủ sở hữu. questionCount theo bản chụp; submittedCount đếm lượt SUBMITTED hoặc AUTO_CLOSED;
 * completionRate = lượt chốt / số người được giao x 100, làm tròn 2 chữ số, 0 khi danh sách rỗng (RB-30, AC-12).
 */
export function toAssignmentDetail(
  assignment: AssignmentWithProgress,
): AssignmentDetail {
  throw new NotImplementedException(
    `TODO(SCRUM-93): đổi bài ${assignment.id} sang AssignmentDetail (${assignment.recipients.length} người được giao, ${assignment.attempts.length} lượt), dùng toRecipientProgress`,
  );
}

/**
 * Thẻ bài S-01 của người học. attemptId, attemptStatus null khi chưa bắt đầu; correctCount chỉ có khi bài
 * đã CLOSED và có lượt, còn lại null (RB-16).
 */
export function toMyAssignmentView(item: MyAssignmentItem): MyAssignmentView {
  throw new NotImplementedException(
    `TODO(SCRUM-93): đổi bài ${item.id} (${item.status}) sang MyAssignmentView với ${item.attempts.length} lượt của tôi`,
  );
}

/** Màn làm bài S-04: câu hỏi qua toQuestionsForPlayer (không có đáp án, RB-16), answers qua toAnswerArray. */
export function toAttemptView(attempt: AttemptWithAssignment): AttemptView {
  throw new NotImplementedException(
    `TODO(SCRUM-93): đổi lượt ${attempt.id} (${attempt.status}, version ${attempt.version}) của bài ${attempt.assignment.id} sang AttemptView`,
  );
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
  throw new NotImplementedException(
    `TODO(SCRUM-93): đổi lượt ${attempt.id} của bài ${attempt.assignment.id} sang AttemptResult, items theo bản chụp kèm correctIndex`,
  );
}
