import type {
  ArrangeSeatsRequest,
  AttendanceRequest,
  ClassSummary,
  CreateExamSeatingRequest,
  CreateIncidentRequest,
  ExamRoomInput,
  ExamRoomView,
  ExamSeatingDetail,
  ExamSeatingSummary,
  MoveSeatRequest,
  Paginated,
  PaperExamSummary,
  SeatingReconcileReport,
  UpdateExamSeatingRequest,
} from '@classail/contracts';
import { api, downloadFile } from '@classail/web-core/api';

// Gọi API sơ đồ phòng và buổi thi (F45 đến F47; docs/backend/rest-api.md mục Exam rooms).

export const listExamRooms = () => api<ExamRoomView[]>('/exam-rooms');
export const getExamRoom = (id: string) =>
  api<ExamRoomView>(`/exam-rooms/${id}`);
export const createExamRoom = (body: ExamRoomInput) =>
  api<ExamRoomView>('/exam-rooms', { method: 'POST', body });
export const updateExamRoom = (id: string, body: ExamRoomInput) =>
  api<ExamRoomView>(`/exam-rooms/${id}`, { method: 'PATCH', body });
export const deleteExamRoom = (id: string) =>
  api<void>(`/exam-rooms/${id}`, { method: 'DELETE' });

export const listSeatings = () => api<ExamSeatingSummary[]>('/exam-seatings');
export const getSeating = (id: string) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}`);
export const createSeating = (body: CreateExamSeatingRequest) =>
  api<ExamSeatingDetail>('/exam-seatings', { method: 'POST', body });
export const updateSeating = (id: string, body: UpdateExamSeatingRequest) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}`, { method: 'PATCH', body });
export const deleteSeating = (id: string) =>
  api<void>(`/exam-seatings/${id}`, { method: 'DELETE' });
export const arrangeSeating = (id: string, body: ArrangeSeatsRequest) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/arrange`, {
    method: 'POST',
    body,
  });
export const moveSeat = (id: string, body: MoveSeatRequest) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/move`, { method: 'POST', body });
export const setAttendance = (id: string, body: AttendanceRequest) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/attendance`, {
    method: 'PUT',
    body,
  });
export const createIncident = (id: string, body: CreateIncidentRequest) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/incidents`, {
    method: 'POST',
    body,
  });
export const deleteIncident = (id: string, incidentId: string) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/incidents/${incidentId}`, {
    method: 'DELETE',
  });
export const finishSeating = (id: string) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/finish`, { method: 'POST' });
export const reopenSeating = (id: string) =>
  api<ExamSeatingDetail>(`/exam-seatings/${id}/reopen`, { method: 'POST' });
export const reconcileSeating = (id: string) =>
  api<SeatingReconcileReport>(`/exam-seatings/${id}/reconcile`);
export const downloadSeatingPdf = (
  id: string,
  kind: 'seat-list' | 'sign-sheet' | 'minutes',
  room: string,
) =>
  downloadFile(`/exam-seatings/${id}/pdf?kind=${kind}`, `${kind}-${room}.pdf`);

export const listMyClasses = () =>
  api<Paginated<ClassSummary>>('/classes', { query: { pageSize: 100 } });
export const listClassPaperExams = (classId: string) =>
  api<Paginated<PaperExamSummary>>('/paper-exams', {
    query: { classId, pageSize: 100 },
  });
