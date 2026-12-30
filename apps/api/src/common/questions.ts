import { randomInt } from 'node:crypto';
import {
  OPTION_IMAGE_QUESTION_TYPES,
  QUESTION_LIMITS,
  normalizeFillIn,
  parseNumericAnswer,
  questionTypeOf,
  type AnyQuestionForPlayer,
  type AnyQuestionInput,
  type AnyQuestionSnapshot,
  type FillInMatching,
  type MatchingPair,
  type QuestionDraft,
  type QuestionImage,
  type QuestionImageOwnerView,
  type QuestionImageRef,
  type QuestionMediaInput,
  type QuestionMediaOwnerView,
  type QuestionMediaView,
  type QuestionType,
} from '@classail/contracts';
import { AppError } from './errors/app-error';
import type { Prisma, Question } from '../generated/prisma/client';

type FillInQuestionSnapshot = Extract<AnyQuestionSnapshot, { type: 'FILL_IN' }>;

// Đổi qua lại giữa bảng questions, nội dung soạn (AnyQuestionInput), bản chụp (AnyQuestionSnapshot) và câu gửi
// cho người làm (AnyQuestionForPlayer). Một chỗ duy nhất biết cột details chứa gì cho từng dạng
// (docs/backend/question-types.md mục 2). quizzes, live, assignments, paper-exams đều gọi các hàm ở đây.

/**
 * Hàng của bảng questions mà các hàm dưới cần.
 * `explanation` là tuỳ chọn để các bản chụp JSON cũ không có trường này vẫn đọc được; thiếu `media` là không có ảnh.
 */
export type QuestionRow = Pick<
  Question,
  'type' | 'text' | 'options' | 'correctIndex' | 'details'
> &
  Partial<Pick<Question, 'explanation' | 'media'>>;

/**
 * Dữ liệu ghi xuống bảng questions (thiếu quizId, position: repository tự thêm).
 */
export interface QuestionData {
  type: QuestionType;
  text: string;
  options: string[];
  correctIndex: number | null;
  details: Prisma.InputJsonValue | null;
  explanation?: string | null;
  /** Ảnh của câu, chỉ `imageId` và `alt` (DR-42); null khi không có ảnh. */
  media: Prisma.InputJsonValue | null;
}

/** Nội dung cột details theo dạng. SINGLE_CHOICE và POLL không dùng details (null). */
export type QuestionDetails =
  | { correctIndexes: number[] } // MULTIPLE_CHOICE
  | { correct: boolean | null } // TRUE_FALSE
  | ({ acceptedAnswers: string[] } & FillInMatching) // FILL_IN
  | Record<string, never> // ORDERING: thứ tự đúng là options
  | { rights: string[] } // MATCHING: options là vế trái
  | { maxLength: number }; // OPEN_ENDED

/** Fisher-Yates; trộn lại nếu còn đúng thứ tự gốc khi có ít nhất hai phần tử. */
export function shuffledIndexes(n: number, random = randomInt): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  if (n < 2) return order;
  do {
    for (let i = n - 1; i > 0; i--) {
      const j = random(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (order.every((value, index) => value === index));
  return order;
}

const FILL_IN_DEFAULTS: FillInMatching = {
  caseSensitive: false,
  ignoreDiacritics: false,
  ignoreWhitespace: false,
  numeric: false,
};

const detailsOf = <T>(row: QuestionRow) => (row.details ?? {}) as T;
const four = (options: string[]) =>
  [0, 1, 2, 3].map((i) => options[i] ?? '') as [string, string, string, string];

const normalizedExplanation = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
};

const hasExplanation = (value: object) =>
  Object.prototype.hasOwnProperty.call(value, 'explanation');

const explanationOf = (row: QuestionRow): string | null | undefined =>
  hasExplanation(row) ? (row.explanation ?? null) : undefined;

// ---------- Ảnh của câu (RB-155 đến RB-157) ----------

/** Nơi có ảnh: hàng bảng questions, QuestionData (`media`) hoặc bản chụp (`image`, `optionImages` nằm ngay trong câu). */
export type QuestionMediaSource = { media?: unknown } | QuestionMediaInput;

/** Ảnh đã đổi từ imageId sang URL ký (QuestionImagesService.resolve); mô tả ảnh nằm ở câu nên không có ở đây. */
export type ResolvedQuestionImage = Omit<QuestionImage, 'alt'>;
export type QuestionImageMap = ReadonlyMap<string, ResolvedQuestionImage>;

/**
 * Ảnh không tìm được tệp (không còn dòng trong question_images). Trình duyệt báo lỗi tải ngay nên người xem vẫn thấy mô
 * tả ảnh; kích thước chỉ để giữ chỗ.
 */
export const UNAVAILABLE_QUESTION_IMAGE: ResolvedQuestionImage = {
  url: 'about:invalid',
  urlExpiresAt: new Date(0).toISOString(),
  width: 800,
  height: 600,
};

/** Chỉ giữ imageId, alt; id viết thường như Postgres trả về để so khớp được. */
function imageRefOf(value: unknown): QuestionImageRef | null {
  if (!value || typeof value !== 'object') return null;
  const { imageId, alt } = value as Record<string, unknown>;
  if (typeof imageId !== 'string' || !imageId) return null;
  return {
    imageId: imageId.toLowerCase(),
    alt: typeof alt === 'string' ? alt.trim() : '',
  };
}

/** Bỏ mọi trường ngoài imageId, alt; không có ảnh nào thì trả đối tượng rỗng. */
function readMedia(value: unknown): QuestionMediaInput {
  const raw = (value ?? {}) as Record<string, unknown>;
  const image = imageRefOf(raw.image);
  const optionImages = Array.isArray(raw.optionImages)
    ? raw.optionImages.map(imageRefOf)
    : [];
  return {
    ...(image ? { image } : {}),
    ...(optionImages.some(Boolean) ? { optionImages } : {}),
  };
}

/**
 * Ảnh của câu từ hàng bảng questions hoặc bản chụp; chỉ có khoá `image`, `optionImages` khi thật sự có ảnh. Có imageId
 * nên không gửi thẳng cho người làm (RB-16): dùng toPlayerMedia.
 */
export function mediaOf(source: QuestionMediaSource): QuestionMediaInput {
  return readMedia('media' in source ? source.media : source);
}

/** Mọi imageId trong danh sách câu hoặc bản chụp, không trùng; truyền cho QuestionImagesService.resolve. */
export function questionImageIds(
  sources: readonly QuestionMediaSource[],
): string[] {
  const refs = sources.flatMap((source) => {
    const media = mediaOf(source);
    return [media.image, ...(media.optionImages ?? [])];
  });
  return [...new Set(refs.flatMap((ref) => (ref ? [ref.imageId] : [])))];
}

function mapMedia<T>(
  source: QuestionMediaSource,
  view: (ref: QuestionImageRef) => T,
): { image?: T; optionImages?: (T | null)[] } {
  const { image, optionImages } = mediaOf(source);
  return {
    ...(image ? { image: view(image) } : {}),
    ...(optionImages
      ? { optionImages: optionImages.map((ref) => (ref ? view(ref) : null)) }
      : {}),
  };
}

const imageView = (
  ref: QuestionImageRef,
  images: QuestionImageMap,
): QuestionImage => {
  // Chép từng trường: không để lọt trường nội bộ (đường dẫn tệp) ra phản hồi.
  const { url, urlExpiresAt, width, height } =
    images.get(ref.imageId) ?? UNAVAILABLE_QUESTION_IMAGE;
  return { url, urlExpiresAt, width, height, alt: ref.alt };
};

/**
 * Ảnh gửi cho người làm, người xem kết quả, báo cáo: không có imageId (RB-16, RB-157). Câu không có ảnh trả đối tượng
 * rỗng nên phản hồi giữ dạng cũ.
 */
export function toPlayerMedia(
  source: QuestionMediaSource,
  images: QuestionImageMap,
): QuestionMediaView {
  return mapMedia(source, (ref) => imageView(ref, images));
}

/** Một ảnh cho chủ quiz, có imageId để gửi lại khi lưu. */
export function toOwnerImage(
  ref: QuestionImageRef,
  images: QuestionImageMap,
): QuestionImageOwnerView {
  return { imageId: ref.imageId, ...imageView(ref, images) };
}

/** Ảnh gửi cho chủ quiz và quản trị nền tảng (QuizDetail). */
export function toOwnerMedia(
  source: QuestionMediaSource,
  images: QuestionImageMap,
): QuestionMediaOwnerView {
  return mapMedia(source, (ref) => toOwnerImage(ref, images));
}

/** Cột media: optionImages chỉ ở dạng có ảnh lựa chọn, đủ một phần tử mỗi lựa chọn. */
function mediaData(input: QuestionDraft): Prisma.InputJsonValue | null {
  const { image, optionImages } = readMedia(input);
  const options = OPTION_IMAGE_QUESTION_TYPES.includes(questionTypeOf(input))
    ? Array.from(
        { length: QUESTION_LIMITS.choiceOptionCount },
        (_, i) => optionImages?.[i] ?? null,
      )
    : [];
  const media: QuestionMediaInput = {
    ...(image ? { image } : {}),
    ...(options.some(Boolean) ? { optionImages: options } : {}),
  };
  return Object.keys(media).length > 0
    ? (media as Prisma.InputJsonObject)
    : null;
}

/**
 * Nội dung soạn → dữ liệu ghi bảng questions. Không kiểm tra hợp lệ: việc của validateQuestion (F18). Ảnh chỉ giữ
 * imageId, alt nên truyền thẳng câu của QuizDetail cũng không lưu URL.
 */
export function toQuestionData(input: QuestionDraft): QuestionData {
  const base = {
    text: input.text,
    correctIndex: null,
    details: null,
    media: mediaData(input),
    ...(hasExplanation(input)
      ? { explanation: normalizedExplanation(input.explanation) }
      : {}),
  };
  switch (input.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return {
        ...base,
        type: 'SINGLE_CHOICE',
        options: [...input.options],
        correctIndex: input.correctIndex,
      };
    case 'MULTIPLE_CHOICE':
      return {
        ...base,
        type: input.type,
        options: [...input.options],
        details: {
          correctIndexes: [...input.correctIndexes].sort((a, b) => a - b),
        },
      };
    case 'TRUE_FALSE':
      return {
        ...base,
        type: input.type,
        options: [],
        details: { correct: input.correct },
      };
    case 'FILL_IN':
      return {
        ...base,
        type: input.type,
        options: [],
        details: {
          acceptedAnswers: [...input.acceptedAnswers],
          caseSensitive: input.caseSensitive,
          ignoreDiacritics: input.ignoreDiacritics,
          ignoreWhitespace: input.ignoreWhitespace,
          numeric: input.numeric,
        },
      };
    case 'ORDERING':
      return {
        ...base,
        type: input.type,
        options: [...input.items],
        details: {},
      };
    case 'MATCHING':
      return {
        ...base,
        type: input.type,
        options: input.pairs.map((p) => p.left),
        details: { rights: input.pairs.map((p) => p.right) },
      };
    case 'POLL':
      return { ...base, type: input.type, options: [...input.options] };
    case 'OPEN_ENDED':
      return {
        ...base,
        type: input.type,
        options: [],
        details: { maxLength: input.maxLength },
      };
  }
}

/**
 * Hàng bảng questions → nội dung soạn cho chủ sở hữu (có đáp án). Câu cũ không có type trả SINGLE_CHOICE.
 * Không có ảnh: nội dung này còn gửi AI kiểm duyệt (RB-99), nơi nào cần ảnh thì gọi mediaOf.
 */
export function toQuestionInput(row: QuestionRow): AnyQuestionInput {
  const explanation = explanationOf(row);
  const withExplanation = <T extends object>(
    input: T,
  ): T & {
    explanation?: string | null;
  } => (explanation === undefined ? input : { ...input, explanation });
  switch (row.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return withExplanation({
        type: 'SINGLE_CHOICE',
        text: row.text,
        options: four(row.options),
        correctIndex: row.correctIndex,
      });
    case 'MULTIPLE_CHOICE':
      return withExplanation({
        type: row.type,
        text: row.text,
        options: four(row.options),
        correctIndexes:
          detailsOf<{ correctIndexes?: number[] }>(row).correctIndexes ?? [],
      });
    case 'TRUE_FALSE':
      return withExplanation({
        type: row.type,
        text: row.text,
        correct: detailsOf<{ correct?: boolean | null }>(row).correct ?? null,
      });
    case 'FILL_IN': {
      const d =
        detailsOf<Partial<{ acceptedAnswers: string[] } & FillInMatching>>(row);
      return withExplanation({
        type: row.type,
        text: row.text,
        ...FILL_IN_DEFAULTS,
        ...d,
        acceptedAnswers: d.acceptedAnswers ?? [],
      });
    }
    case 'ORDERING':
      return withExplanation({
        type: row.type,
        text: row.text,
        items: [...row.options],
      });
    case 'MATCHING': {
      const rights = detailsOf<{ rights?: string[] }>(row).rights ?? [];
      const pairs: MatchingPair[] = row.options.map((left, i) => ({
        left,
        right: rights[i] ?? '',
      }));
      return withExplanation({ type: row.type, text: row.text, pairs });
    }
    case 'POLL':
      return withExplanation({
        type: row.type,
        text: row.text,
        options: [...row.options],
      });
    case 'OPEN_ENDED':
      return withExplanation({
        type: row.type,
        text: row.text,
        maxLength:
          detailsOf<{ maxLength?: number }>(row).maxLength ??
          QUESTION_LIMITS.openEndedMaxLength.default,
      });
  }
}

/** Hàng bảng questions → nội dung soạn kèm ảnh, để chép câu sang quiz khác cùng quiz gốc (bản sửa). */
export function toQuestionDraft(row: QuestionRow): QuestionDraft {
  return { ...toQuestionInput(row), ...mediaOf(row) };
}

/**
 * Hàng bảng questions (đã hợp lệ, quiz đã xuất bản) → bản chụp lưu vào hoạt động (RB-04). ORDERING và MATCHING
 * trộn thứ tự hiện một lần ở đây; mọi người làm cùng hoạt động thấy cùng thứ tự. SINGLE_CHOICE giữ đúng dạng
 * QuestionSnapshot cũ (không thêm type) để code đang đọc bản chụp không đổi.
 * `explanation` được chép khi khác null để bản chụp câu không có giải thích giữ nguyên dạng cũ.
 * Ảnh chép theo imageId, alt để đổi ảnh ở quiz không đổi hoạt động đã mở (RB-157); câu không ảnh giữ nguyên dạng cũ.
 * toQuestionForPlayer không bao giờ chép hai phần này (RB-16).
 */
export function toQuestionSnapshot(
  row: QuestionRow,
  random = randomInt,
): AnyQuestionSnapshot {
  const input = toQuestionInput(row);
  const media = mediaOf(row);
  const withExtras = <T extends object>(snapshot: T): T => ({
    ...snapshot,
    ...(input.explanation ? { explanation: input.explanation } : {}),
    ...media,
  });
  switch (input.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return withExtras({
        text: input.text,
        options: input.options,
        correctIndex: input.correctIndex ?? 0,
      });
    case 'TRUE_FALSE':
      return withExtras({
        type: input.type,
        text: input.text,
        correct: input.correct ?? true,
      });
    case 'ORDERING':
      return withExtras({
        ...input,
        displayOrder: shuffledIndexes(input.items.length, random),
      });
    case 'MATCHING':
      return withExtras({
        ...input,
        rightOrder: shuffledIndexes(input.pairs.length, random),
      });
    default:
      return withExtras(input);
  }
}

/**
 * Bản chụp → câu gửi cho người làm: bỏ đáp án, đặt thứ tự hiện (RB-16). Không có ảnh vì hàm này không ký URL; nơi gọi
 * ghép thêm toPlayerMedia.
 */
export function toQuestionForPlayer(
  snapshot: AnyQuestionSnapshot,
  index: number,
): AnyQuestionForPlayer {
  switch (snapshot.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return { index, text: snapshot.text, options: snapshot.options };
    case 'MULTIPLE_CHOICE':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        options: snapshot.options,
      };
    case 'TRUE_FALSE':
      return { index, type: snapshot.type, text: snapshot.text };
    case 'FILL_IN':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        numeric: snapshot.numeric,
      };
    case 'ORDERING':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        items: snapshot.displayOrder.map((k) => snapshot.items[k]),
      };
    case 'MATCHING':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        left: snapshot.pairs.map((p) => p.left),
        right: snapshot.rightOrder.map((k) => snapshot.pairs[k].right),
      };
    case 'POLL':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        options: [...snapshot.options],
      };
    case 'OPEN_ENDED':
      return {
        index,
        type: snapshot.type,
        text: snapshot.text,
        maxLength: snapshot.maxLength,
      };
  }
}

/**
 * Nối một đáp án chấp nhận mới vào câu FILL_IN trong bản chụp câu hỏi (BR-25, RB-104).
 * Chỉ thêm (không sửa, không xoá đáp án cũ), trả bản chụp mới không làm thay đổi mảng/đối tượng đầu vào.
 * Dùng chung cho bài tự làm và phiên live để áp dụng cùng quy tắc so chữ, số và giới hạn.
 */
export function appendFillInAcceptedAnswer(
  questions: readonly AnyQuestionSnapshot[],
  index: number,
  rawAnswer: string,
): {
  previous: FillInQuestionSnapshot;
  updated: FillInQuestionSnapshot;
  nextQuestions: AnyQuestionSnapshot[];
} {
  if (!Number.isInteger(index) || index < 0 || index >= questions.length)
    throw new AppError(
      'VALIDATION_FAILED',
      'Chỉ số câu hỏi phải nằm trong phạm vi của bài.',
    );

  const target = questions[index];
  if (questionTypeOf(target) !== 'FILL_IN' || target.type !== 'FILL_IN')
    throw new AppError(
      'QUESTION_NOT_FILL_IN',
      'Chỉ thêm được đáp án cho câu điền.',
    );

  const trimmed = rawAnswer.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > QUESTION_LIMITS.fillInAnswers.maxLength
  )
    throw new AppError(
      'VALIDATION_FAILED',
      `Đáp án phải từ 1 đến ${QUESTION_LIMITS.fillInAnswers.maxLength} ký tự.`,
    );

  if (target.numeric) {
    const parsed = parseNumericAnswer(trimmed);
    if (parsed === null)
      throw new AppError(
        'VALIDATION_FAILED',
        'Đáp án của câu điền số phải là số hợp lệ.',
      );
    const exists = target.acceptedAnswers.some((existing) => {
      const n = parseNumericAnswer(existing);
      return (
        n !== null && Math.abs(n - parsed) <= 1e-9 * Math.max(1, Math.abs(n))
      );
    });
    if (exists)
      throw new AppError(
        'ACCEPTED_ANSWER_EXISTS',
        'Đáp án này đã được chấp nhận.',
      );
  } else {
    const normalized = normalizeFillIn(trimmed, target);
    const exists = target.acceptedAnswers.some(
      (existing) => normalizeFillIn(existing, target) === normalized,
    );
    if (exists)
      throw new AppError(
        'ACCEPTED_ANSWER_EXISTS',
        'Đáp án này đã được chấp nhận.',
      );
  }

  if (target.acceptedAnswers.length >= QUESTION_LIMITS.fillInAnswers.max)
    throw new AppError(
      'VALIDATION_FAILED',
      `Mỗi câu điền tối đa ${QUESTION_LIMITS.fillInAnswers.max} đáp án chấp nhận.`,
    );

  const updated: FillInQuestionSnapshot = {
    ...target,
    acceptedAnswers: [...target.acceptedAnswers, trimmed],
  };
  const nextQuestions = questions.map((question, position) =>
    position === index ? updated : question,
  );
  return { previous: target, updated, nextQuestions };
}
