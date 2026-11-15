import type {
  DuplicateQuizRequest,
  Paginated,
  QuestionInput,
  QuizDetail,
  QuizSummary,
  QuizValidation,
  QuizVisibility,
  SaveQuizRequest,
} from '@aquora/contracts';
import { api, isApiError } from '../../lib/api';
import { P } from '../../routes';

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

/** Phần nội dung gửi lên khi lưu nháp (bỏ id câu hỏi phía máy khách). */
export const toQuestionInput = (q: QuestionInput): QuestionInput => ({
  text: q.text,
  options: [...q.options] as QuestionInput['options'],
  correctIndex: q.correctIndex,
});
