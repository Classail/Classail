import type {
  AuditLogEntry,
  AuditLogQuery,
  ClassReportQueueItem,
  ClassReportQueueQuery,
  ModerationQueueItem,
  Paginated,
  PlatformClassView,
  PlatformQuizView,
  PublicClassPostView,
  ReportQueueItem,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';

const groupPath = (id: string) => `/platform-admin/classes/${id}`;

/** REST của quản trị nền tảng (F52, docs/backend/rest-api.md mục Quản trị nền tảng). */
export const platformApi = {
  moderationQueue: () =>
    api<Paginated<ModerationQueueItem>>('/platform-admin/moderation-queue', {
      query: { pageSize: 100 },
    }),
  reportQueue: () =>
    api<Paginated<ReportQueueItem>>('/platform-admin/report-queue', {
      query: { pageSize: 100 },
    }),
  quiz: (id: string) => api<PlatformQuizView>(`/platform-admin/quizzes/${id}`),
  auditLogs: (query: AuditLogQuery) =>
    api<Paginated<AuditLogEntry>>('/platform-admin/audit-logs', {
      query: { ...query },
    }),
  approve: (moderationId: string) =>
    api<PlatformQuizView>(
      `/platform-admin/moderations/${moderationId}/approve`,
      { method: 'POST' },
    ),
  reject: (moderationId: string, reason: string) =>
    api<PlatformQuizView>(
      `/platform-admin/moderations/${moderationId}/reject`,
      {
        method: 'POST',
        body: { reason },
      },
    ),
  hide: (id: string, reason: string) =>
    api<PlatformQuizView>(`/platform-admin/quizzes/${id}/hide`, {
      method: 'POST',
      body: { reason },
    }),
  unhide: (id: string) =>
    api<PlatformQuizView>(`/platform-admin/quizzes/${id}/unhide`, {
      method: 'POST',
    }),
  dismissReports: (id: string) =>
    api<PlatformQuizView>(`/platform-admin/quizzes/${id}/reports/dismiss`, {
      method: 'POST',
    }),
  // Nhóm bị báo cáo (RB-148, docs/backend/groups.md)
  groupQueue: (query: ClassReportQueueQuery = {}) =>
    api<Paginated<ClassReportQueueItem>>('/platform-admin/class-report-queue', {
      query: { ...query, pageSize: 100 },
    }),
  group: (id: string) => api<PlatformClassView>(groupPath(id)),
  groupPosts: (id: string, page: number) =>
    api<Paginated<PublicClassPostView>>(`${groupPath(id)}/posts`, {
      query: { page, pageSize: 20 },
    }),
  hideGroup: (id: string, reason: string) =>
    api<PlatformClassView>(`${groupPath(id)}/hide`, {
      method: 'POST',
      body: { reason },
    }),
  unhideGroup: (id: string) =>
    api<PlatformClassView>(`${groupPath(id)}/unhide`, { method: 'POST' }),
  dismissGroupReports: (id: string) =>
    api<PlatformClassView>(`${groupPath(id)}/reports/dismiss`, {
      method: 'POST',
    }),
};
