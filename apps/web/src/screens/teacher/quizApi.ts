import {
  OPTION_IMAGE_QUESTION_TYPES,
  questionTypeOf,
} from '@classail/contracts';
import type {
  DuplicateQuizRequest,
  Paginated,
  AnyQuestionInput,
  QuestionDraft,
  QuestionImageOwnerView,
  QuestionImageRef,
  QuestionImportPreview,
  QuestionImportFormat,
  QuestionMediaInput,
  QuizDetail,
  QuizSummary,
  QuizValidation,
  QuizVisibility,
  SaveQuizRequest,
} from '@classail/contracts';
import {
  api,
  apiPath,
  authHeaders,
  ApiError,
  isApiError,
} from '@classail/web-core/api';
import { P } from '../../routes';
import { tr } from '@classail/web-core/i18n';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

/**
 * Gọi API nhóm quiz cho T-01, T-02, T-03 (docs/backend/rest-api.md, mục Quizzes).
 * Mọi quy tắc (chủ sở hữu, version, điều kiện xuất bản, bản sửa) nằm ở NestJS; đây chỉ là lớp gọi.
 */
export const quizApi = {
  /** Thư viện của tôi; API đã bỏ bản sửa khỏi danh sách (gắn cờ hasRevision ở quiz gốc). */
  list: () =>
    api<Paginated<QuizSummary>>('/quizzes', {
      query: { pageSize: 100 },
    }).then((page) => page.data),
  create: () => api<QuizDetail>('/quizzes', { method: 'POST' }),
  get: (id: string) => api<QuizDetail>(`/quizzes/${id}`),
  save: (id: string, body: SaveQuizRequest) =>
    api<QuizDetail>(`/quizzes/${id}`, { method: 'PUT', body }),
  setVisibility: (id: string, visibility: QuizVisibility) =>
    api<QuizDetail>(`/quizzes/${id}`, {
      method: 'PATCH',
      body: { visibility },
    }),
  remove: (id: string) => api<void>(`/quizzes/${id}`, { method: 'DELETE' }),
  validation: (id: string) => api<QuizValidation>(`/quizzes/${id}/validation`),
  publish: (id: string, visibility: QuizVisibility) =>
    api<QuizDetail>(`/quizzes/${id}/publish`, {
      method: 'POST',
      body: { visibility },
    }),
  duplicate: (id: string, body: DuplicateQuizRequest) =>
    api<QuizDetail>(`/quizzes/${id}/duplicate`, { method: 'POST', body }),
  /** Bản sửa đang có của quiz đã xuất bản; chưa có thì trả null (REVISION_NOT_FOUND). */
  revision: (id: string) =>
    api<QuizDetail>(`/quizzes/${id}/revision`).catch((e: unknown) => {
      if (isApiError(e, 'REVISION_NOT_FOUND')) return null;
      throw e;
    }),
  /** Tạo bản sửa, hoặc trả bản đang có. */
  createRevision: (id: string) =>
    api<QuizDetail>(`/quizzes/${id}/revision`, { method: 'POST' }),
  /** `id` là quiz gốc đã xuất bản, không phải id của bản sửa. */
  publishRevision: (id: string) =>
    api<QuizDetail>(`/quizzes/${id}/revision/publish`, { method: 'POST' }),
  /** Tải hoặc thay ảnh bìa (trường `file`, RB-101); trả chi tiết kèm URL ký mới. */
  putCover: (id: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return api<QuizDetail>(`/quizzes/${id}/cover`, { method: 'PUT', body });
  },
  /** Tải một ảnh cho câu hỏi (trường `file`, RB-155); chưa gắn vào câu nào, không đổi version của quiz. */
  uploadImage: (id: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return api<QuestionImageOwnerView>(`/quizzes/${id}/images`, {
      method: 'POST',
      body,
    });
  },
  removeCover: (id: string) =>
    api<QuizDetail>(`/quizzes/${id}/cover`, { method: 'DELETE' }),
};

/** Trang Không có quyền dạng chung (C-06), dùng khi quiz không có hoặc thuộc người khác. */
export const QUIZ_FORBIDDEN = `${P.forbidden}?type=generic`;

/**
 * Lỗi khi mở một quiz theo id trên URL mà người dùng không được xem: không phải chủ sở hữu (403),
 * không có quiz (404), hoặc id không đúng dạng (400 từ ParseUUIDPipe).
 */
export const isQuizForbidden = (e: unknown): boolean =>
  isApiError(e, 'NOT_OWNER', 'QUIZ_NOT_FOUND') ||
  (isApiError(e, 'VALIDATION_FAILED') && e.fieldErrors.length === 0);

/**
 * Phần nội dung gửi lên khi lưu nháp (bỏ id câu hỏi phía máy khách). Giải thích đáp án (RB-103) dùng chung mọi dạng:
 * giữ khi có nội dung, bỏ khi rỗng để API lưu `null`. Ảnh (RB-155) chỉ gửi id và mô tả; câu không có ảnh thì không có
 * trường ảnh.
 */
export const toQuestionInput = (
  q: AnyQuestionInput & QuestionMediaInput,
): QuestionDraft => {
  const base: QuestionDraft = toTypedInput(q);
  if (q.explanation?.trim()) base.explanation = q.explanation;
  if (q.image) base.image = imageRef(q.image);
  if (
    OPTION_IMAGE_QUESTION_TYPES.includes(questionTypeOf(q)) &&
    q.optionImages?.some(Boolean)
  )
    base.optionImages = q.optionImages.map((image) =>
      image ? imageRef(image) : null,
    );
  return base;
};
const imageRef = ({ imageId, alt }: QuestionImageRef): QuestionImageRef => ({
  imageId,
  alt,
});

/** Trường riêng của dạng đang soạn; loại id/key và trường của dạng trước. */
const toTypedInput = (q: AnyQuestionInput): AnyQuestionInput => {
  const text = q.text;
  switch (q.type) {
    case undefined:
    case 'SINGLE_CHOICE':
      return {
        type: 'SINGLE_CHOICE',
        text,
        options: [...q.options],
        correctIndex: q.correctIndex,
      };
    case 'MULTIPLE_CHOICE':
      return {
        type: q.type,
        text,
        options: [...q.options],
        correctIndexes: [...q.correctIndexes],
      };
    case 'TRUE_FALSE':
      return { type: q.type, text, correct: q.correct };
    case 'FILL_IN':
      return {
        type: q.type,
        text,
        acceptedAnswers: [...q.acceptedAnswers],
        caseSensitive: q.caseSensitive,
        ignoreDiacritics: q.ignoreDiacritics,
        ignoreWhitespace: q.ignoreWhitespace,
        numeric: q.numeric,
      };
    case 'ORDERING':
      return { type: q.type, text, items: [...q.items] };
    case 'MATCHING':
      return { type: q.type, text, pairs: q.pairs.map((p) => ({ ...p })) };
    case 'POLL':
      return { type: q.type, text, options: [...q.options] };
    case 'OPEN_ENDED':
      return { type: q.type, text, maxLength: q.maxLength };
  }
};

export async function importQuestions<T = QuestionImportPreview>(
  path: string,
  file: File,
  extra: Record<string, string> = {},
): Promise<T> {
  const body = new FormData();
  body.append('file', file);
  for (const [key, value] of Object.entries(extra)) body.append(key, value);
  const res = await fetch(apiPath(path), {
    method: 'POST',
    headers: await authHeaders(),
    body,
  });
  const data = await res.json();
  if (!res.ok)
    throw new ApiError(
      res.status,
      data.code ?? 'HTTP_ERROR',
      data.detail ?? tr(dTeacherShared, 'importFailed'),
      data.errors ?? [],
    );
  return data as T;
}
export const importPreview = (file: File) =>
  importQuestions('/quizzes/import/preview', file);
export const importAsNewQuiz = (file: File, title?: string) =>
  importQuestions<QuizDetail>('/quizzes/import', file, title ? { title } : {});
export const importIntoQuiz = (id: string, version: number, file: File) =>
  importQuestions<QuizDetail>(`/quizzes/${id}/import`, file, {
    version: String(version),
  });
export const importTemplatePath = (format: QuestionImportFormat) =>
  `/quizzes/import/templates/${format}`;
