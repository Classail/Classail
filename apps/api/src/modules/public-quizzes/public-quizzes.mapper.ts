import type {
  PublicQuizDetail,
  PublicQuizSummary,
  QuestionForPlayer,
} from '@aquora/contracts';
import type { Question } from '../../generated/prisma/client';
import type {
  PublicQuizListItem,
  PublicQuizWithQuestions,
} from './public-quizzes.repository';

// Đổi bản ghi database sang response ở @aquora/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Làm sẵn vì chỉ chép trường. Không bao giờ thêm correctIndex hay email tác giả vào đây (RB-16, RB-45).

/** `index` là vị trí trong mảng câu đã sắp theo position, khớp PracticeAnswerRequest.questionIndex. */
export function toQuestionForPlayer(
  question: Question,
  index: number,
): QuestionForPlayer {
  return {
    index,
    text: question.text,
    options: question.options as QuestionForPlayer['options'],
  };
}

export function toPublicQuizSummary(
  item: PublicQuizListItem,
): PublicQuizSummary {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    authorName: item.owner.name,
    questionCount: item._count.questions,
    plays: item.plays,
    updatedAt: item.updatedAt.toISOString(),
  };
}

/** Câu hỏi không có đáp án; máy chủ chấm từng câu qua practice-answers (RB-45). */
export function toPublicQuizDetail(
  quiz: PublicQuizWithQuestions,
): PublicQuizDetail {
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    authorName: quiz.owner.name,
    questionCount: quiz.questions.length,
    plays: quiz.plays,
    updatedAt: quiz.updatedAt.toISOString(),
    questions: quiz.questions.map(toQuestionForPlayer),
  };
}
