import type {
  CreatePaperExamRequest,
  Paginated,
  PaperExamDetail,
  PaperExamResults,
  PaperExamSummary,
  PaperPdfPageResult,
  PaperSheetDetail,
  PaperSheetLayout,
  PaperSheetStatus,
  PaperSheetView,
  PublishPaperExamResponse,
  UpdatePaperAnswerKeyRequest,
  UpdatePaperExamRequest,
  UpdatePaperSheetRequest,
} from '@classail/contracts';
import { api, downloadFile } from '@classail/web-core/api';

// Gọi API bài kiểm tra giấy (F21, F23; BRD v0.7 BR-TEA-10, RB-47 đến RB-53). Endpoint: docs/backend/rest-api.md mục Paper exams.

export const listPaperExams = (classId: string) =>
  api<Paginated<PaperExamSummary>>('/paper-exams', {
    query: { classId, pageSize: 100 },
  });

export const getPaperExam = (id: string) =>
  api<PaperExamDetail>(`/paper-exams/${id}`);

export const createPaperExam = (body: CreatePaperExamRequest) =>
  api<PaperExamDetail>('/paper-exams', { method: 'POST', body });

export const updatePaperExam = (id: string, body: UpdatePaperExamRequest) =>
  api<PaperExamDetail>(`/paper-exams/${id}`, { method: 'PATCH', body });

export const regeneratePaperVersions = (id: string) =>
  api<PaperExamDetail>(`/paper-exams/${id}/versions`, { method: 'POST' });

export const lockPaperExam = (id: string) =>
  api<PaperExamDetail>(`/paper-exams/${id}/lock`, { method: 'POST' });

export const deletePaperExam = (id: string) =>
  api<void>(`/paper-exams/${id}`, { method: 'DELETE' });

export const downloadPaperExamPdf = (id: string, version: string) =>
  downloadFile(
    `/paper-exams/${id}/pdf?kind=exam&version=${encodeURIComponent(version)}`,
    `de-thi-ma-${version}.pdf`,
  );

export const downloadPaperSheetsPdf = (
  id: string,
  kind: 'sheet' | 'roster-sheets',
) =>
  downloadFile(
    `/paper-exams/${id}/pdf?kind=${kind}`,
    kind === 'roster-sheets' ? 'phieu-tra-loi-ca-lop.pdf' : 'phieu-tra-loi.pdf',
  );

export const LAYOUT_CAPACITY: Record<PaperSheetLayout, number> = {
  Q20: 20,
  Q40: 40,
  Q60: 60,
};

export const updatePaperAnswerKey = (
  id: string,
  index: number,
  body: UpdatePaperAnswerKeyRequest,
) =>
  api<PaperExamDetail>(`/paper-exams/${id}/questions/${index}`, {
    method: 'PATCH',
    body,
  });

export const getPaperExamResults = (id: string) =>
  api<PaperExamResults>(`/paper-exams/${id}/results`);

export const downloadPaperExamResultsExcel = (id: string) =>
  downloadFile(`/paper-exams/${id}/results.xlsx`, 'ket-qua-kiem-tra-giay.xlsx');

export const publishPaperExam = (id: string) =>
  api<PublishPaperExamResponse>(`/paper-exams/${id}/publish`, {
    method: 'POST',
  });

/** Danh sách phiếu đã quét. Ảnh từng tờ gửi qua hàng đợi (lib/paperScan/uploads.ts). */
export const listPaperSheets = (
  examId: string,
  query: { status?: PaperSheetStatus; page?: number; pageSize: number },
) => api<Paginated<PaperSheetView>>(`/paper-exams/${examId}/sheets`, { query });

export const getPaperSheet = (id: string) =>
  api<PaperSheetDetail>(`/paper-sheets/${id}`);

export const updatePaperSheet = (id: string, body: UpdatePaperSheetRequest) =>
  api<PaperSheetView>(`/paper-sheets/${id}`, { method: 'PATCH', body });

/**
 * PDF từ máy scan, mỗi trang một phiếu. Gửi lại cùng tệp thì trang đã nhận không tạo phiếu thứ hai. Máy không gắn ứng
 * dụng cho .pdf thì trình duyệt để trống loại tệp, mà API chỉ nhận đúng `application/pdf`.
 */
export const uploadPaperPdf = (examId: string, file: File) => {
  const form = new FormData();
  form.append(
    'file',
    file.type === 'application/pdf'
      ? file
      : new File([file], file.name, { type: 'application/pdf' }),
  );
  return api<PaperPdfPageResult[]>(`/paper-exams/${examId}/sheet-files`, {
    method: 'POST',
    body: form,
  });
};
