import {
  displayRatingAverage,
  type PublicQuizDetail,
  type PublicQuizSummary,
  type QuestionForPlayer,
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

/** URL ký có hạn của ảnh bìa và số liệu đánh giá, service truyền vào sau khi ký và đếm (RB-101, RB-102). */
export interface PublicQuizExtras {
  cover?: { url: string; expiresAt: Date } | null;
  /** Chưa làm tròn; bỏ trống là chưa có đánh giá. */
  rating?: { average: number | null; count: number };
}

function extrasOf(extras: PublicQuizExtras) {
  const rating = extras.rating ?? { average: null, count: 0 };
  return {
    coverImageUrl: extras.cover?.url ?? null,
    coverImageUrlExpiresAt: extras.cover?.expiresAt.toISOString() ?? null,
    ratingAverage: displayRatingAverage(rating.average, rating.count),
    ratingCount: rating.count,
  };
}

/** `extras` bỏ trống thì ảnh bìa null, ratingAverage null, ratingCount 0 (service chưa ký, chưa đếm). */
export function toPublicQuizSummary(
  item: PublicQuizListItem,
  extras: PublicQuizExtras = {},
): PublicQuizSummary {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    authorName: item.owner.name,
    questionCount: item._count.questions,
    plays: item.plays,
    updatedAt: item.updatedAt.toISOString(),
    ...extrasOf(extras),
  };
}

/**
 * Câu hỏi không có đáp án; máy chủ chấm từng câu qua practice-answers (RB-45). `myRating` là số sao của tài khoản
 * đang xem, null với khách hoặc khi chưa chấm (RB-102).
 */
export function toPublicQuizDetail(
  quiz: PublicQuizWithQuestions,
  extras: PublicQuizExtras & { myRating?: number | null } = {},
): PublicQuizDetail {
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    authorName: quiz.owner.name,
    questionCount: quiz.questions.length,
    plays: quiz.plays,
    updatedAt: quiz.updatedAt.toISOString(),
    ...extrasOf(extras),
    questions: quiz.questions.map(toQuestionForPlayer),
    myRating: extras.myRating ?? null,
  };
}
