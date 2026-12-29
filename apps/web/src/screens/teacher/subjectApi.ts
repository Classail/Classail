import type {
  AddSubjectQuizzesRequest,
  AssignClassToSubjectRequest,
  ClassSummary,
  CreateSubjectClassRequest,
  CreateSubjectRequest,
  Paginated,
  SubjectDetail,
  SubjectQuery,
  SubjectSummary,
  UpdateSubjectRequest,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';

const pageSize = 100;

export const subjectApi = {
  list: (query: SubjectQuery = {}) =>
    api<Paginated<SubjectSummary>>('/subjects', {
      query: { ...query, pageSize },
    }).then((page) => page.data),
  get: (id: string) => api<SubjectDetail>(`/subjects/${id}`),
  create: (body: CreateSubjectRequest) =>
    api<SubjectDetail>('/subjects', { method: 'POST', body }),
  update: (id: string, body: UpdateSubjectRequest) =>
    api<SubjectDetail>(`/subjects/${id}`, { method: 'PATCH', body }),
  addQuizzes: (id: string, body: AddSubjectQuizzesRequest) =>
    api<SubjectDetail>(`/subjects/${id}/quizzes`, { method: 'POST', body }),
  removeQuiz: (id: string, quizId: string) =>
    api<void>(`/subjects/${id}/quizzes/${quizId}`, { method: 'DELETE' }),
  createClass: (id: string, body: CreateSubjectClassRequest) =>
    api<ClassSummary>(`/subjects/${id}/classes`, { method: 'POST', body }),
  assignClass: (
    id: string,
    classId: string,
    body: AssignClassToSubjectRequest,
  ) =>
    api<ClassSummary>(`/subjects/${id}/classes/${classId}`, {
      method: 'PUT',
      body,
    }),
  unclassifiedClasses: () =>
    api<Paginated<ClassSummary>>('/classes', {
      query: { subjectId: 'none', archived: false, pageSize },
      // Xếp lớp vào môn là việc của Chủ nhóm (RB-142).
    }).then((page) => page.data.filter((c) => c.myRole !== 'ADMIN')),
};
