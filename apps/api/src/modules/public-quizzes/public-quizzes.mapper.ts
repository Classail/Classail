import { createHash } from 'node:crypto';
import {
  displayRatingAverage,
  type AnyQuestionForPlayer,
  type AnyQuestionSnapshot,
  type PublicQuizDetail,
  type PublicQuizSummary,
} from '@classail/contracts';
import {
  toPlayerMedia,
  toQuestionForPlayer as toPlayerQuestion,
  toQuestionSnapshot,
  type QuestionImageMap,
} from '../../common/questions';
import type { Question } from '../../generated/prisma/client';
import type {
  PublicQuizListItem,
  PublicQuizWithQuestions,
} from './public-quizzes.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.
// Không bao giờ thêm đáp án đúng hay email tác giả vào đây (RB-16, RB-45).

/**
 * Dãy số giả ngẫu nhiên cố định theo `seed`, cùng chữ ký randomInt(max) để truyền cho toQuestionSnapshot.
 * Lấy từ SHA-256 của seed và bộ đếm; lệch phân bố do phép chia dư không đáng kể với n ≤ 6.
 */
function seededRandom(seed: string): (max: number) => number {
  let counter = 0;
  return (max) =>
    createHash('sha256')
      .update(`${seed}:${counter++}`)
      .digest()
      .readUInt32BE(0) % max;
}

/**
 * Bản chụp của một câu quiz công khai (có đáp án, chỉ dùng ở máy chủ). Tự chơi không lưu bản chụp nên thứ tự trộn
 * của Sắp xếp, Ghép cặp phải dựng lại giống hệt ở GET /public-quizzes/{id} và lúc chấm: trộn theo id câu (người chơi
 * không nhận id câu). Sửa quiz tạo câu mới thì thứ tự trộn đổi theo.
 */
export function toPracticeSnapshot(question: Question): AnyQuestionSnapshot {
  return toQuestionSnapshot(question, seededRandom(question.id));
}

/**
 * Câu gửi cho người chơi: dùng chung toQuestionForPlayer của bài giao, live (bỏ đáp án, Sắp xếp và Ghép cặp đã
 * trộn, RB-16), kèm ảnh không có imageId (RB-157). `index` là vị trí trong mảng câu đã sắp theo position, khớp PracticeAnswerRequest.questionIndex.
 */
export function toQuestionForPlayer(
  question: Question,
  index: number,
  images: QuestionImageMap,
): AnyQuestionForPlayer {
  return {
    ...toPlayerQuestion(toPracticeSnapshot(question), index),
    ...toPlayerMedia(question, images),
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
    slug: item.slug,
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
 * đang xem, null với khách hoặc khi chưa chấm (RB-102). `images` là ảnh của mọi câu, service lấy trước một lượt.
 */
export function toPublicQuizDetail(
  quiz: PublicQuizWithQuestions,
  images: QuestionImageMap,
  extras: PublicQuizExtras & { myRating?: number | null } = {},
): PublicQuizDetail {
  return {
    id: quiz.id,
    slug: quiz.slug,
    title: quiz.title,
    description: quiz.description,
    authorName: quiz.owner.name,
    questionCount: quiz.questions.length,
    plays: quiz.plays,
    updatedAt: quiz.updatedAt.toISOString(),
    ...extrasOf(extras),
    questions: quiz.questions.map((q, i) => toQuestionForPlayer(q, i, images)),
    myRating: extras.myRating ?? null,
  };
}
