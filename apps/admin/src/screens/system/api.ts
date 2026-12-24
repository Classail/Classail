import type {
  ActiveSystemNotice,
  AiUsageQuery,
  AiUsageReport,
  AssignPlanRequest,
  CreatePlanRequest,
  LtiAdminState,
  LtiPlatformView,
  OrgSubscriptionView,
  OverviewTrendPoint,
  Paginated,
  PlanView,
  PlatformAccountDetail,
  PlatformAccountListItem,
  PlatformAccountQuery,
  PlatformOrgDetail,
  PlatformOrgListItem,
  PlatformOrgQuery,
  SaveLtiPlatformRequest,
  SaveSystemNoticeRequest,
  SystemNoticeView,
  SystemOverview,
  UpdatePlanRequest,
} from '@classail/contracts';
import { api } from '@classail/web-core/api';

/** REST của quản trị hệ thống (E16, docs/backend/rest-api.md mục Quản trị hệ thống). */
export const systemApi = {
  // F67
  overview: () => api<SystemOverview>('/platform-admin/overview'),
  trends: (days = 30) =>
    api<OverviewTrendPoint[]>('/platform-admin/overview/trends', {
      query: { days },
    }),
  // F68
  orgs: (query: PlatformOrgQuery) =>
    api<Paginated<PlatformOrgListItem>>('/platform-admin/organizations', {
      query: { ...query },
    }),
  org: (id: string) =>
    api<PlatformOrgDetail>(`/platform-admin/organizations/${id}`),
  suspendOrg: (id: string, reason: string) =>
    api<PlatformOrgDetail>(`/platform-admin/organizations/${id}/suspend`, {
      method: 'POST',
      body: { reason },
    }),
  unsuspendOrg: (id: string) =>
    api<PlatformOrgDetail>(`/platform-admin/organizations/${id}/unsuspend`, {
      method: 'POST',
    }),
  // F69
  plans: () => api<PlanView[]>('/platform-admin/plans'),
  createPlan: (body: CreatePlanRequest) =>
    api<PlanView>('/platform-admin/plans', { method: 'POST', body }),
  updatePlan: (id: string, body: UpdatePlanRequest) =>
    api<PlanView>(`/platform-admin/plans/${id}`, { method: 'PATCH', body }),
  assignPlan: (orgId: string, body: AssignPlanRequest) =>
    api<OrgSubscriptionView>(
      `/platform-admin/organizations/${orgId}/subscriptions`,
      { method: 'POST', body },
    ),
  // F70
  accounts: (query: PlatformAccountQuery) =>
    api<Paginated<PlatformAccountListItem>>('/platform-admin/accounts', {
      query: { ...query },
    }),
  account: (id: string) =>
    api<PlatformAccountDetail>(`/platform-admin/accounts/${id}`),
  suspendAccount: (id: string, reason: string) =>
    api<PlatformAccountDetail>(`/platform-admin/accounts/${id}/suspend`, {
      method: 'POST',
      body: { reason },
    }),
  unsuspendAccount: (id: string) =>
    api<PlatformAccountDetail>(`/platform-admin/accounts/${id}/unsuspend`, {
      method: 'POST',
    }),
  assignPersonalPlan: (accountId: string, body: AssignPlanRequest) =>
    api<OrgSubscriptionView>(
      `/platform-admin/accounts/${accountId}/subscriptions`,
      { method: 'POST', body },
    ),
  suspendAccountClasses: (id: string, reason: string) =>
    api<PlatformAccountDetail>(
      `/platform-admin/accounts/${id}/classes/suspend`,
      { method: 'POST', body: { reason } },
    ),
  unsuspendAccountClasses: (id: string) =>
    api<PlatformAccountDetail>(
      `/platform-admin/accounts/${id}/classes/unsuspend`,
      { method: 'POST' },
    ),
  // F71
  aiUsage: (query: AiUsageQuery) =>
    api<AiUsageReport>('/platform-admin/ai-usage', { query: { ...query } }),
  // F72
  notices: () => api<SystemNoticeView[]>('/platform-admin/notices'),
  createNotice: (body: SaveSystemNoticeRequest) =>
    api<SystemNoticeView>('/platform-admin/notices', { method: 'POST', body }),
  updateNotice: (id: string, body: SaveSystemNoticeRequest) =>
    api<SystemNoticeView>(`/platform-admin/notices/${id}`, {
      method: 'PATCH',
      body,
    }),
  removeNotice: (id: string) =>
    api<SystemNoticeView>(`/platform-admin/notices/${id}`, {
      method: 'DELETE',
    }),
  /** Dải thông báo (web cũng gọi endpoint này); admin dùng để xem trước. */
  activeNotices: () => api<ActiveSystemNotice[]>('/system-notices/active'),
  // F95
  lti: () => api<LtiAdminState>('/platform-admin/lti'),
  setLtiEnabled: (enabled: boolean) =>
    api<LtiAdminState>('/platform-admin/lti', {
      method: 'PATCH',
      body: { enabled },
    }),
  createLtiPlatform: (body: SaveLtiPlatformRequest) =>
    api<LtiPlatformView>('/platform-admin/lti/platforms', {
      method: 'POST',
      body,
    }),
  updateLtiPlatform: (id: string, body: SaveLtiPlatformRequest) =>
    api<LtiPlatformView>(`/platform-admin/lti/platforms/${id}`, {
      method: 'PATCH',
      body,
    }),
  removeLtiPlatform: (id: string) =>
    api<void>(`/platform-admin/lti/platforms/${id}`, { method: 'DELETE' }),
};
