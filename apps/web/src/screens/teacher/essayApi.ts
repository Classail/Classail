import type {
  ApproveConfidentResponse,
  CreateEssayExamRequest,
  EssayExamDetail,
  EssayExamSummary,
  EssayPageIssue,
  EssayPageStatus,
  EssayPageView,
  EssayPdfKind,
  EssayQuestionInput,
  EssayScriptDetail,
  EssayScriptStatus,
  EssayScriptView,
  MyEssayResult,
  Paginated,
  ResolveEssayPageRequest,
  ReviewEssayScriptRequest,
  UpdateEssayExamRequest,
} from '@aquora/contracts';
import { ESSAY_LIMITS } from '@aquora/contracts';
import { api, downloadFile } from '../../lib/api';

// Gọi API bài tự luận (F28, F30; BRD v0.9 BR-TEA-15, RB-75 đến RB-82). Endpoint: docs/backend/rest-api.md mục Essay exams.

export const listEssayExams = (classId: string) =>
  api<Paginated<EssayExamSummary>>('/essay-exams', {
    query: { classId, pageSize: 100 },
  });

export const getEssayExam = (id: string) =>
  api<EssayExamDetail>(`/essay-exams/${id}`);

export const createEssayExam = (body: CreateEssayExamRequest) =>
  api<EssayExamDetail>('/essay-exams', { method: 'POST', body });

export const updateEssayExam = (id: string, body: UpdateEssayExamRequest) =>
  api<EssayExamDetail>(`/essay-exams/${id}`, { method: 'PATCH', body });

export const lockEssayExam = (id: string) =>
  api<EssayExamDetail>(`/essay-exams/${id}/lock`, { method: 'POST' });

export const deleteEssayExam = (id: string) =>
  api<void>(`/essay-exams/${id}`, { method: 'DELETE' });

export const downloadEssaySheets = (id: string, kind: EssayPdfKind) =>
  downloadFile(
    `/essay-exams/${id}/pdf?kind=${kind}`,
    kind === 'roster-sheets' ? 'phieu-tu-luan-ca-lop.pdf' : 'phieu-tu-luan.pdf',
  );

/** Câu mới: một tiêu chí, 1 điểm, số dòng mặc định. */
export const blankQuestion = (): EssayQuestionInput => ({
  text: '',
  maxPoints: 1,
  sampleAnswer: '',
  rubric: [{ description: '', points: 1 }],
  answerLines: ESSAY_LIMITS.answerLines.default,
});

/** Điểm tối đa của câu = tổng điểm tiêu chí (RB-75), làm tròn để tránh sai số số thực. */
export const rubricTotal = (q: Pick<EssayQuestionInput, 'rubric'>) =>
  Math.round(
    q.rubric.reduce(
      (s, c) => s + (Number.isFinite(c.points) ? c.points : 0),
      0,
    ) * 100,
  ) / 100;

export const formatPoints = (p: number) =>
  p.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

// ---------- Duyệt và công bố (F30) ----------

export const listEssayScripts = (examId: string) =>
  api<EssayScriptView[]>(`/essay-exams/${examId}/scripts`);

export const getEssayScript = (scriptId: string) =>
  api<EssayScriptDetail>(`/essay-scripts/${scriptId}`);

export const reviewEssayScript = (
  scriptId: string,
  body: ReviewEssayScriptRequest,
) =>
  api<EssayScriptDetail>(`/essay-scripts/${scriptId}`, {
    method: 'PATCH',
    body,
  });

export const approveConfidentScripts = (examId: string) =>
  api<ApproveConfidentResponse>(`/essay-exams/${examId}/approve-confident`, {
    method: 'POST',
  });

export const publishEssayExam = (examId: string) =>
  api<EssayExamDetail>(`/essay-exams/${examId}/publish`, { method: 'POST' });

export const listEssayPages = (examId: string, status?: EssayPageStatus) =>
  api<EssayPageView[]>(`/essay-exams/${examId}/pages`, {
    query: status ? { status } : {},
  });

export const resolveEssayPage = (
  pageId: string,
  body: ResolveEssayPageRequest,
) => api<EssayPageView>(`/essay-pages/${pageId}`, { method: 'PATCH', body });

export const getMyEssayResult = (examId: string) =>
  api<MyEssayResult>(`/essay-exams/${examId}/my-result`);

export const SCRIPT_STATUS: Record<
  EssayScriptStatus,
  { label: string; bg: string }
> = {
  INCOMPLETE: { label: 'Thiếu trang', bg: 'var(--warning-bg)' },
  AI_PENDING: { label: 'AI đang gợi ý', bg: 'var(--info-bg)' },
  NEEDS_REVIEW: { label: 'Chờ duyệt', bg: '#F3EFFA' },
  APPROVED: { label: 'Đã duyệt', bg: 'var(--success-bg)' },
};

export const PAGE_ISSUE: Record<EssayPageIssue, string> = {
  QR_UNREADABLE: 'Không đọc được mã QR',
  WRONG_EXAM: 'Trang của bài khác',
  STUDENT_ID_UNREADABLE: 'Không đọc được MSSV',
  LOW_CONFIDENCE: 'Ô MSSV tô mờ',
  NOT_IN_ROSTER: 'MSSV không có trong danh sách lớp',
  SCRIPT_APPROVED: 'Bài làm của MSSV này đã duyệt',
};
