import type {
  AuditLogEntry,
  AuditLogQuery,
  ModerationQueueItem,
  Paginated,
  PlatformQuizView,
  ReportQueueItem,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';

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
};
