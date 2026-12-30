import type { QuizIssue } from '@classail/contracts';
import {
  QUESTION_TYPES,
  QUESTION_LIMITS,
  displayRatingAverage,
  parseNumericAnswer,
  type QuestionMediaInput,
  type QuestionType,
} from '@classail/contracts';
import type {
  QuizDetail,
  QuizModerationOwnerView,
  QuizSummary,
} from '@classail/contracts';
import {
  toOwnerMedia,
  toQuestionInput,
  type QuestionImageMap,
} from '../../common/questions';
import type { QuizModeration } from '../../generated/prisma/client';
import type { QuizModerationInput } from './quiz-moderator';
import type { QuizListItem, QuizWithQuestions } from './quizzes.repository';

// Đổi bản ghi database sang response ở @classail/contracts. Không trả thẳng bản ghi Prisma ra ngoài.

/** URL ký có hạn của ảnh bìa (QuizCoverImageStore.signedUrl, RB-101). */
export interface CoverUrl {
  url: string;
  expiresAt: Date;
}

/** Số liệu đánh giá chưa làm tròn (repo.ratingStats); null khi chưa có đánh giá nào. */
export interface RatingStats {
  average: number | null;
  count: number;
}

/**
 * Mẫu đã làm. `cover`, `rating` do service truyền sau khi ký URL và đếm đánh giá; bỏ trống thì trả null và 0
 * (service chưa ký, chưa đếm: TODO ở QuizzesService.list).
 */
export function toQuizSummary(
  item: QuizListItem,
  cover: CoverUrl | null = null,
  rating: RatingStats = { average: null, count: 0 },
): QuizSummary {
  return {
    id: item.id,
    title: item.title,
    status: item.status,
    visibility: item.visibility,
    questionCount: item._count.questions,
    runs: item._count.assignments + item._count.liveSessions,
    hasRevision: item.revision !== null,
    updatedAt: item.updatedAt.toISOString(),
    coverImageUrl: cover?.url ?? null,
    coverImageUrlExpiresAt: cover?.expiresAt.toISOString() ?? null,
    ratingAverage: displayRatingAverage(rating.average, rating.count),
    ratingCount: rating.count,
    rejectedReason: rejectedReason(item),
  };
}

/** Lý do bị từ chối công khai: chỉ khi quiz đang Riêng tư và lần kiểm gần nhất là REJECTED (giống QuizDetail). */
function rejectedReason(item: QuizListItem): string | null {
  const latest = item.moderations[0];
  return item.visibility === 'PRIVATE' && latest?.status === 'REJECTED'
    ? latest.decisionReason
    : null;
}

/**
 * Mẫu đã làm. Chỉ dùng cho chủ sở hữu vì có đáp án đúng và giải thích (RB-16, RB-103). `cover` bỏ trống thì URL ảnh
 * bìa null; `openActivityCount` bỏ trống thì 0 (QuizzesService.get đếm hoạt động đang mở, RB-45). `images` là kết quả
 * QuestionImagesService.resolve cho ảnh của mọi câu (RB-155).
 */
export function toQuizDetail(
  quiz: QuizWithQuestions,
  moderation: QuizModeration | null = null,
  cover: CoverUrl | null = null,
  openActivityCount = 0,
  images: QuestionImageMap = new Map(),
): QuizDetail {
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
      ...toQuestionInput(q),
      ...toOwnerMedia(q, images),
    })),
    publishedAt: quiz.publishedAt?.toISOString() ?? null,
    updatedAt: quiz.updatedAt.toISOString(),
    moderation: moderation ? toModerationOwnerView(moderation) : null,
    coverImageUrl: cover?.url ?? null,
    coverImageUrlExpiresAt: cover?.expiresAt.toISOString() ?? null,
    openActivityCount,
  };
}

/** Chủ quiz thấy trạng thái và lý do từ chối, không thấy lý do của AI (RB-99). */
export function toModerationOwnerView(
  m: QuizModeration,
): QuizModerationOwnerView {
  return {
    status: m.status,
    trigger: m.trigger,
    checkedAt: m.checkedAt.toISOString(),
    rejectedReason: m.status === 'REJECTED' ? (m.decisionReason ?? '') : null,
    decidedAt: m.decidedAt?.toISOString() ?? null,
  };
}

/** Mọi chuỗi chữ trong một câu hỏi (nội dung, lựa chọn, cặp ghép, đáp án mẫu…), bỏ khoá kỹ thuật như `type`. */
function textsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    if (value.trim()) out.push(value);
  } else if (Array.isArray(value)) {
    for (const v of value) textsOf(v, out);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value))
      if (k !== 'type' && k !== 'id') textsOf(v, out);
  }
  return out;
}

/** Nội dung gửi AI kiểm duyệt: tên, mô tả, chữ của từng câu; không có thông tin chủ quiz (RB-80, RB-99). */
export function toModerationInput(
  quiz: QuizWithQuestions,
): QuizModerationInput {
  return {
    title: quiz.title,
    description: quiz.description,
    questions: quiz.questions.map((q) => {
      const input = toQuestionInput(q) as unknown as Record<string, unknown>;
      const { text, ...rest } = input;
      return {
        text: typeof text === 'string' ? text : '',
        options: textsOf(rest),
      };
    }),
  };
}

/**
 * Quy tắc xuất bản/nhập file dùng chung (RB-02a..h); nhận unknown để báo lỗi JSON sai cấu trúc. Lựa chọn có ảnh được để
 * trống chữ (RB-155): ảnh truyền riêng qua `media` (mediaOf của câu đã lưu), ảnh nằm trong `input` bị bỏ qua để tệp
 * nhập không qua được kiểm tra bằng ảnh giả.
 */
export function validateQuestionInput(
  input: unknown,
  questionIndex: number,
  media: QuestionMediaInput = {},
): QuizIssue[] {
  const issues: QuizIssue[] = [];
  const issue = (field: QuizIssue['field'], message: string) =>
    issues.push({ questionIndex, field, message });
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    issue('text', 'Câu hỏi phải là một đối tượng.');
    return issues;
  }
  const q = input as Record<string, unknown>;
  const type = q.type === undefined ? 'SINGLE_CHOICE' : q.type;
  if (!QUESTION_TYPES.includes(type as QuestionType)) {
    issue('type', 'Dạng câu hỏi không hợp lệ.');
    return issues;
  }
  if (typeof q.text !== 'string' || !q.text.trim())
    issue('text', 'Thiếu nội dung câu hỏi.');
  else if (q.text.length > QUESTION_LIMITS.textMaxLength)
    issue('text', 'Nội dung câu hỏi tối đa 500 ký tự.');
  const strings = (
    value: unknown,
    min: number,
    max: number,
    length: number = QUESTION_LIMITS.optionMaxLength,
    images: QuestionMediaInput['optionImages'] = [],
  ): value is string[] =>
    Array.isArray(value) &&
    value.length >= min &&
    value.length <= max &&
    value.every(
      (v, i) =>
        typeof v === 'string' &&
        (v.trim().length > 0 || Boolean(images?.[i])) &&
        v.length <= length,
    );
  const index = (n: unknown) =>
    Number.isInteger(n) &&
    (n as number) >= 0 &&
    (n as number) < QUESTION_LIMITS.choiceOptionCount;
  switch (type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
      if (!strings(q.options, 4, 4, undefined, media.optionImages))
        issue('options', 'Mỗi câu có đúng 4 lựa chọn không trống.');
      if (type === 'SINGLE_CHOICE' && !index(q.correctIndex))
        issue('correctIndex', 'Chọn một đáp án đúng từ 0 đến 3.');
      if (
        type === 'MULTIPLE_CHOICE' &&
        (!Array.isArray(q.correctIndexes) ||
          q.correctIndexes.length < 1 ||
          !q.correctIndexes.every(index) ||
          new Set(q.correctIndexes).size !== q.correctIndexes.length)
      )
        issue(
          'correctIndexes',
          'Chọn ít nhất một đáp án đúng từ 0 đến 3, không trùng.',
        );
      break;
    case 'TRUE_FALSE':
      if (typeof q.correct !== 'boolean')
        issue('correct', 'Chọn đáp án Đúng hoặc Sai.');
      break;
    case 'FILL_IN':
      if (
        !strings(
          q.acceptedAnswers,
          QUESTION_LIMITS.fillInAnswers.min,
          QUESTION_LIMITS.fillInAnswers.max,
          QUESTION_LIMITS.fillInAnswers.maxLength,
        )
      )
        issue(
          'acceptedAnswers',
          'Nhập từ 1 đến 10 đáp án, mỗi đáp án từ 1 đến 100 ký tự.',
        );
      else if (
        q.numeric === true &&
        q.acceptedAnswers.some((a) => parseNumericAnswer(a) === null)
      )
        issue('acceptedAnswers', 'Đáp án số phải đọc được thành số.');
      for (const field of [
        'numeric',
        'caseSensitive',
        'ignoreDiacritics',
        'ignoreWhitespace',
      ])
        if (q[field] !== undefined && typeof q[field] !== 'boolean')
          issue(
            'acceptedAnswers',
            'Quy tắc so đáp án phải là giá trị boolean.',
          );
      break;
    case 'ORDERING':
      if (
        !strings(
          q.items,
          QUESTION_LIMITS.orderingItems.min,
          QUESTION_LIMITS.orderingItems.max,
        )
      )
        issue(
          'items',
          'Nhập từ 3 đến 6 mục không trống, tối đa 200 ký tự mỗi mục.',
        );
      break;
    case 'MATCHING':
      if (
        !Array.isArray(q.pairs) ||
        q.pairs.length < QUESTION_LIMITS.matchingPairs.min ||
        q.pairs.length > QUESTION_LIMITS.matchingPairs.max ||
        q.pairs.some(
          (p) =>
            !p || typeof p !== 'object' || !strings([p.left, p.right], 2, 2),
        )
      )
        issue(
          'pairs',
          'Nhập từ 3 đến 6 cặp, mỗi vế không trống và tối đa 200 ký tự.',
        );
      break;
    case 'POLL':
      if (
        !strings(
          q.options,
          QUESTION_LIMITS.pollOptions.min,
          QUESTION_LIMITS.pollOptions.max,
        )
      )
        issue(
          'options',
          'Nhập từ 2 đến 6 lựa chọn không trống, tối đa 200 ký tự.',
        );
      break;
    case 'OPEN_ENDED':
      if (
        !Number.isInteger(q.maxLength) ||
        (q.maxLength as number) < 1 ||
        (q.maxLength as number) > QUESTION_LIMITS.openEndedMaxLength.max
      )
        issue('maxLength', 'Giới hạn trả lời phải là số nguyên từ 1 đến 2000.');
      break;
  }
  return issues;
}
