import type {
  CreateEssayExamRequest,
  EssayExamDetail,
  EssayExamSummary,
  EssayPdfKind,
  EssayQuestionInput,
  Paginated,
  UpdateEssayExamRequest,
} from '@aquora/contracts';
import { ESSAY_LIMITS } from '@aquora/contracts';
import { api, downloadFile } from '../../lib/api';

// Gọi API bài tự luận (F28, BRD v0.9 BR-TEA-15, RB-75, RB-76). Endpoint: docs/backend/rest-api.md mục Essay exams.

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
