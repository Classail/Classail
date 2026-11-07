import type { QuestionInput, QuizDetail, QuizSummary } from '@aquora/contracts';
import type { QuizListItem, QuizWithQuestions } from './quizzes.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.

/** Mẫu đã làm. */
export function toQuizSummary(item: QuizListItem): QuizSummary {
  return {
    id: item.id,
    title: item.title,
    status: item.status,
    visibility: item.visibility,
    questionCount: item._count.questions,
    runs: item._count.assignments + item._count.liveSessions,
    hasRevision: item.revision !== null,
    updatedAt: item.updatedAt.toISOString(),
  };
}

/** Mẫu đã làm. Chỉ dùng cho chủ sở hữu vì có đáp án đúng (RB-16). */
export function toQuizDetail(quiz: QuizWithQuestions): QuizDetail {
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    status: quiz.status,
    visibility: quiz.visibility,
    plays: quiz.plays,
    version: quiz.version,
    revisionOfId: quiz.revisionOfId,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      text: q.text,
      options: q.options as QuestionInput['options'],
      correctIndex: q.correctIndex,
    })),
    publishedAt: quiz.publishedAt?.toISOString() ?? null,
    updatedAt: quiz.updatedAt.toISOString(),
  };
}
