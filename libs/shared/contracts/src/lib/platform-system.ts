// Quản trị hệ thống trong trang quản trị Classail (E16, BRD v1.0 BR-33 đến BR-38, RB-115 đến RB-121, DR-33 đến DR-35).
// Chỉ quản trị nền tảng (RB-98) gọi được các endpoint /platform-admin/... dưới đây. Ranh giới với quản trị tổ chức:
// không mời, xoá thành viên, đổi vai trò, không xem lớp, bài giao, điểm (RB-115).
import type { Id, IsoDate, PageQuery } from './http';
import type { AuditLogEntry } from './operations';
import type { OrgRole } from './statuses';

// ---------- Hằng số dùng chung ----------

/** Lý do tạm khoá tổ chức, khoá tài khoản: 1 đến 500 ký tự sau khi trim (RB-116, RB-118). */
export const SUSPEND_REASON_MAX_LENGTH = 500;
/** Sau ngày hết hạn gói, tổ chức còn dùng bình thường thêm 7 ngày (kèm cảnh báo) rồi mới chỉ đọc (RB-117). */
export const PLAN_GRACE_DAYS = 7;
/** Gói còn từ 7 ngày trở xuống thì là "sắp hết hạn" (RB-117). */
export const PLAN_EXPIRING_DAYS = 7;
/** Mã gói: 2 đến 32 ký tự chữ thường, số, gạch ngang; bắt đầu bằng chữ (RB-117). */
export const PLAN_CODE_PATTERN = /^[a-z][a-z0-9-]{1,31}$/;
export const PLAN_NAME_MAX_LENGTH = 80;
export const PLAN_DESCRIPTION_MAX_LENGTH = 300;
export const PLAN_PRICE_NOTE_MAX_LENGTH = 200;
/** Ghi chú khi gán, gia hạn gói (số hợp đồng, hoá đơn): tối đa 500 ký tự. */
export const SUBSCRIPTION_NOTE_MAX_LENGTH = 500;
/** Nội dung thông báo hệ thống mỗi ngôn ngữ: 1 đến 300 ký tự (RB-120). */
export const NOTICE_TEXT_MAX_LENGTH = 300;
/** Chi phí AI trong tháng vượt 80% ngân sách thì cảnh báo ở trang tổng quan (RB-119). */
export const AI_BUDGET_WARN_RATIO = 0.8;
/** Khoảng thời gian tối đa của báo cáo chi phí AI (RB-119). */
export const AI_USAGE_MAX_DAYS = 92;

// ---------- Tổng quan hệ thống (F67, BR-33, RB-115) ----------

export type ServiceState = 'UP' | 'DOWN' | 'DISABLED';

/** Tình trạng dịch vụ, cùng nguồn với GET /health. */
export interface ServiceStatus {
  database: ServiceState;
  /** DISABLED khi không cấu hình REDIS_URL (chạy một máy). */
  redis: ServiceState;
  /** Phiên bản API đang chạy (commit hoặc version trong package.json). */
  version: string;
}

/** GET /platform-admin/overview — số liệu tổng hợp toàn nền tảng, không có dữ liệu của từng người học (RB-115). */
export interface SystemOverview {
  totals: {
    /** Tài khoản chưa xoá. */
    accounts: number;
    organizations: number;
    /** Quiz đang công khai (PUBLIC, không bị ẩn). */
    publicQuizzes: number;
    /** Quiz đã xuất bản còn lại (riêng tư, không công khai). */
    privateQuizzes: number;
    liveSessions: number;
    /** Lượt làm bài tự làm đã nộp. */
    attempts: number;
  };
  /** Tài khoản có hoạt động (tạo, làm bài, tham gia live) trong 7 và 30 ngày gần nhất. */
  activeAccounts: { last7Days: number; last30Days: number };
  /** Tạo mới từ thứ Hai tuần này (giờ Việt Nam). */
  newThisWeek: { accounts: number; organizations: number };
  /** Việc đang chờ quản trị nền tảng. */
  pending: { moderation: number; reports: number };
  /** Tổ chức sắp hết hạn gói, đang ân hạn, đã chỉ đọc (RB-117). */
  plans: { expiring: number; grace: number; readOnly: number };
  /** Tài khoản có lớp chưa lưu trữ, và tài khoản đang dùng gói cá nhân có tính năng Pro, kể cả đang ân hạn (RB-125). */
  personal: { classOwners: number; pro: number };
  /** Ngân sách AI tháng này (RB-119); `warn` khi vượt AI_BUDGET_WARN_RATIO. */
  aiBudget: AiBudgetStatus;
  services: ServiceStatus;
  generatedAt: IsoDate;
}

/** Một ngày của biểu đồ xu hướng (ngày theo giờ Việt Nam, YYYY-MM-DD). */
export interface OverviewTrendPoint {
  date: string;
  newAccounts: number;
  newOrganizations: number;
  liveSessions: number;
  attempts: number;
  activeAccounts: number;
}

/** GET /platform-admin/overview/trends?days=30 — 1 đến 90 ngày, cũ nhất trước, đủ mọi ngày (ngày trống là 0). */
export interface OverviewTrendQuery {
  days?: number;
}

// ---------- Gói dịch vụ và hạn mức (F69, BR-35, RB-117) ----------

/** Loại gói (DR-36): gói tổ chức chỉ gán cho tổ chức, gói cá nhân chỉ gán cho tài khoản. */
export const PLAN_KINDS = ['ORGANIZATION', 'PERSONAL'] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

/**
 * Tính năng của lớp theo gói của chủ lớp (RB-134). Việc không có ở đây (tạo lớp, mã và link vào lớp, giao bài, giới hạn
 * thời gian, kết quả từng bài, live bằng PIN, giải đấu cấp lớp) mọi gói đều dùng được.
 */
export const PLAN_FEATURES = [
  /** Môn học và học kỳ. */
  'SUBJECTS',
  /** Nhập danh sách lớp, thêm sinh viên theo MSSV. */
  'ROSTER_IMPORT',
  /** Live lớp ghép kết quả theo MSSV (RB-58). */
  'CLASS_LIVE',
  /** Bảng điểm lớp và xuất file. */
  'GRADEBOOK',
  /** Chống gian lận khi làm bài (RB-107). */
  'ANTI_CHEAT',
  /** Tích hợp LMS (BR-44). */
  'LMS',
  /** Kiểm tra giấy, trắc nghiệm và tự luận. */
  'PAPER_EXAMS',
  /** AI gợi ý điểm tự luận. */
  'AI_GRADING',
  /** Trò chơi lớp học. */
  'GAMES',
  /** Sơ đồ phòng thi và buổi thi. */
  'EXAM_ROOMS',
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

export interface PlanLimits {
  /** Gói tổ chức: thành viên. Gói cá nhân: người học, đếm mỗi người một lần trên mọi lớp của chủ (RB-125). */
  maxMembers: number;
  maxClasses: number;
  /** Phiên live lớp đang chạy cùng lúc. */
  maxConcurrentLive: number;
  /** Lượt gọi AI mỗi tháng (giờ Việt Nam). */
  aiCallsPerMonth: number;
  /** LMS tài khoản tự khai báo (RB-125); response luôn có, bỏ trống khi tạo gói là 0. */
  maxLms?: number;
  /** Admin của mỗi nhóm (RB-142); response luôn có, bỏ trống khi tạo gói là 1. */
  maxAdmins?: number;
}

/**
 * Trạng thái gói của tổ chức (RB-117):
 * - NONE: chưa gán gói (dùng hạn mức mặc định của gói Tiêu chuẩn).
 * - ACTIVE: còn hạn hoặc không hết hạn; EXPIRING: còn từ PLAN_EXPIRING_DAYS ngày trở xuống.
 * - GRACE: đã quá hạn, trong PLAN_GRACE_DAYS ngày ân hạn, vẫn dùng bình thường kèm cảnh báo.
 * - READ_ONLY: hết ân hạn; chỉ xem, không tạo lớp, giao bài, mở live lớp, mời thành viên.
 */
export const PLAN_STATES = [
  'NONE',
  'ACTIVE',
  'EXPIRING',
  'GRACE',
  'READ_ONLY',
] as const;
export type PlanState = (typeof PLAN_STATES)[number];

/** GET /platform-admin/plans — một gói trong danh mục, đang bán trước rồi theo tên. */
export interface PlanView {
  id: Id;
  code: string;
  name: string;
  description: string | null;
  kind: PlanKind;
  features: PlanFeature[];
  limits: PlanLimits;
  priceNote: string | null;
  active: boolean;
  /** Số tổ chức (gói cá nhân: số tài khoản) đang dùng gói. */
  orgCount: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** POST /platform-admin/plans. Mọi hạn mức là số nguyên 0 đến 1.000.000. */
export interface CreatePlanRequest {
  code: string;
  name: string;
  description?: string | null;
  /** Mặc định ORGANIZATION; không đổi sau khi tạo. */
  kind?: PlanKind;
  /** Bỏ trống: gói tổ chức có mọi tính năng, gói cá nhân không có tính năng nào. */
  features?: PlanFeature[];
  limits: PlanLimits;
  priceNote?: string | null;
}

/** PATCH /platform-admin/plans/{planId}. Không đổi mã gói. Hạ hạn mức không xoá dữ liệu đã có (RB-117). */
export interface UpdatePlanRequest {
  name?: string;
  description?: string | null;
  features?: PlanFeature[];
  limits?: Partial<PlanLimits>;
  priceNote?: string | null;
  /** false: ngừng bán; tổ chức đang dùng giữ nguyên gói. */
  active?: boolean;
}

/**
 * POST /platform-admin/organizations/{orgId}/subscriptions — gán, gia hạn hay đổi gói tổ chức (RB-117).
 * POST /platform-admin/accounts/{accountId}/subscriptions — gán, gia hạn hay đổi gói cá nhân (RB-125). Thanh toán ghi nhận
 * tay qua `note`. `expiresAt` null: không hết hạn; phải sau `startsAt`.
 */
export interface AssignPlanRequest {
  planId: Id;
  startsAt: IsoDate;
  expiresAt: IsoDate | null;
  note?: string | null;
}

/** Một dòng lịch sử gói của tổ chức, mới nhất trước. */
export interface OrgSubscriptionView {
  id: Id;
  planId: Id;
  planName: string;
  startsAt: IsoDate;
  expiresAt: IsoDate | null;
  note: string | null;
  /** null khi do migration hay script. */
  createdByName: string | null;
  createdAt: IsoDate;
}

/**
 * Gói cá nhân của người đang đăng nhập (GET /me, RB-125, RB-126, RB-134): áp cho các lớp người này tạo. Lớp cũ nằm
 * trong một tổ chức dùng gói của tổ chức đó (RB-135), không theo phần này.
 */
export interface MyPlan {
  /** Gói đang có hiệu lực: Pro hết ân hạn thì là gói Miễn phí. */
  code: string;
  name: string;
  /**
   * NONE: chưa gán gói, dùng Miễn phí. EXPIRING, GRACE: web cảnh báo, vẫn dùng bình thường. READ_ONLY: gói đã gán hết
   * ân hạn nên về Miễn phí.
   */
  state: PlanState;
  /** Gói đội vận hành đã gán (kể cả khi đã hết ân hạn); null khi chưa gán. */
  assignedPlanName: string | null;
  expiresAt: IsoDate | null;
  graceEndsAt: IsoDate | null;
  /** Tính năng Pro dùng được. */
  features: PlanFeature[];
  /** Tính năng chỉ còn xem sau khi gói hết ân hạn (bảng điểm, RB-126); rỗng khi gói còn dùng được. */
  readOnlyFeatures: PlanFeature[];
  limits: {
    maxClasses: number;
    maxLearners: number;
    maxConcurrentLive: number;
    aiCallsPerMonth: number;
    maxLms: number;
  };
  used: {
    /** Lớp chưa lưu trữ. */
    classes: number;
    /** Người học đang ở các lớp của mình, mỗi người một lần. */
    learners: number;
    concurrentLive: number;
    aiCallsThisMonth: number;
  };
}

/**
 * Gói và mức đã dùng của một tổ chức; quản trị tổ chức và quản trị nền tảng cùng thấy (RB-117). Quản trị tổ chức đọc
 * qua GET /organizations/{orgId}/plan (web cảnh báo khi EXPIRING, GRACE, READ_ONLY); quản trị nền tảng thấy trong
 * PlatformOrgDetail.usage.
 */
export interface OrgPlanUsage {
  planId: Id | null;
  planName: string | null;
  state: PlanState;
  expiresAt: IsoDate | null;
  /** expiresAt + PLAN_GRACE_DAYS; null khi không hết hạn. */
  graceEndsAt: IsoDate | null;
  limits: PlanLimits;
  used: {
    /** Thành viên JOINED và lời mời còn hạn (như cách đếm ORG_MEMBER_LIMIT). */
    members: number;
    /** Lớp chưa lưu trữ. */
    classes: number;
    /** Phiên live lớp đang chạy. */
    concurrentLive: number;
    /** Lượt gọi AI từ đầu tháng (giờ Việt Nam). */
    aiCallsThisMonth: number;
  };
}

// ---------- Tổ chức ở mức hệ thống (F68, BR-34, RB-116) ----------

export const PLATFORM_ORG_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type PlatformOrgStatus = (typeof PLATFORM_ORG_STATUSES)[number];

/** Bộ lọc GET /platform-admin/organizations. `q` tìm theo tên hoặc tên miền email (không phân biệt hoa thường). */
export interface PlatformOrgQuery extends PageQuery {
  q?: string;
  planId?: Id;
  status?: PlatformOrgStatus;
  planState?: PlanState;
}

/** Một tổ chức trong danh sách, mới tạo trước. */
export interface PlatformOrgListItem {
  id: Id;
  name: string;
  domain: string | null;
  planName: string | null;
  planState: PlanState;
  planExpiresAt: IsoDate | null;
  memberCount: number;
  maxMembers: number;
  /** Tên các quản trị viên tổ chức (JOINED). */
  adminNames: string[];
  status: PlatformOrgStatus;
  createdAt: IsoDate;
}

/** GET /platform-admin/organizations/{orgId}. Chỉ số đếm, không có danh sách thành viên, lớp hay điểm (RB-115). */
export interface PlatformOrgDetail extends PlatformOrgListItem {
  suspendedAt: IsoDate | null;
  suspendReason: string | null;
  /** Thành viên JOINED theo vai trò. */
  membersByRole: Partial<Record<OrgRole, number>>;
  classCount: number;
  subjectCount: number;
  /** Hoạt động 30 ngày gần nhất. */
  activity30d: { liveSessions: number; assignments: number; attempts: number };
  usage: OrgPlanUsage;
  subscriptions: OrgSubscriptionView[];
  /** 20 thao tác gần nhất của quản trị nền tảng với tổ chức này (khoá, mở khoá, gán gói). */
  auditLogs: AuditLogEntry[];
}

/**
 * POST /platform-admin/organizations/{orgId}/suspend, /platform-admin/accounts/{accountId}/suspend,
 * /platform-admin/accounts/{accountId}/classes/suspend.
 */
export interface SuspendRequest {
  reason: string;
}

// ---------- Tài khoản ở mức hệ thống (F70, BR-36, RB-118) ----------

export const PLATFORM_ACCOUNT_STATUSES = [
  'ACTIVE',
  'SUSPENDED',
  'DELETED',
] as const;
export type PlatformAccountStatus = (typeof PLATFORM_ACCOUNT_STATUSES)[number];

/** Bộ lọc GET /platform-admin/accounts. `q` tìm theo email hoặc tên (ít nhất 2 ký tự, không phân biệt hoa thường). */
export interface PlatformAccountQuery extends PageQuery {
  q?: string;
  status?: PlatformAccountStatus;
}

export interface PlatformAccountMembership {
  orgId: Id;
  orgName: string;
  role: OrgRole;
}

/** Một tài khoản trong danh sách, mới tạo trước. */
export interface PlatformAccountListItem {
  id: Id;
  email: string;
  name: string;
  status: PlatformAccountStatus;
  isPlatformAdmin: boolean;
  createdAt: IsoDate;
  /** Lấy từ Supabase Auth (auth.users.last_sign_in_at); null khi chưa đăng nhập hay không đọc được. */
  lastSignInAt: IsoDate | null;
  memberships: PlatformAccountMembership[];
}

/** GET /platform-admin/accounts/{accountId}. Không có bài làm, điểm (RB-118). */
export interface PlatformAccountDetail extends PlatformAccountListItem {
  suspendedAt: IsoDate | null;
  suspendReason: string | null;
  publicQuizCount: number;
  /** Báo cáo vi phạm (mọi trạng thái) nhắm vào quiz của tài khoản này. */
  reportCount: number;
  /** null với tài khoản quản trị tổ chức (không dùng gói cá nhân) và tài khoản đã xoá. */
  personal: PlatformAccountPersonal | null;
  /** 20 thao tác gần nhất của quản trị nền tảng với tài khoản này. */
  auditLogs: AuditLogEntry[];
}

/** Gói cá nhân và các lớp do tài khoản làm chủ, như đội vận hành thấy (RB-124, RB-125). */
export interface PlatformAccountPersonal {
  plan: MyPlan;
  /** Lịch sử gói, mới nhất trước. */
  subscriptions: OrgSubscriptionView[];
  /** Chỗ chứa lớp của tài khoản (RB-122); null khi chưa từng tạo lớp, môn hay được gán gói nên chưa có gì để khoá. */
  space: { suspendedAt: IsoDate | null; suspendReason: string | null } | null;
}

// ---------- Lượt gọi AI và chi phí (F71, BR-37, RB-119) ----------

export const AI_FEATURES = ['ESSAY_GRADING', 'QUIZ_MODERATION'] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/** Ngân sách AI tháng này (giờ Việt Nam). `budgetUsd` null khi chưa đặt ESSAY_AI_BUDGET_MONTH_USD. */
export interface AiBudgetStatus {
  monthCostUsd: number;
  budgetUsd: number | null;
  /** monthCostUsd / budgetUsd; null khi chưa đặt ngân sách. */
  ratio: number | null;
  warn: boolean;
}

/** GET /platform-admin/ai-usage?from=&to= — `from` tính cả, `to` không tính; tối đa AI_USAGE_MAX_DAYS ngày. */
export interface AiUsageQuery {
  from: IsoDate;
  to: IsoDate;
}

export interface AiUsageTotals {
  calls: number;
  /** Lượt có ok = false. */
  errors: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Trung bình trên các lượt có latencyMs; null khi không có. */
  avgLatencyMs: number | null;
}

export interface AiUsageDay extends AiUsageTotals {
  /** YYYY-MM-DD giờ Việt Nam. */
  date: string;
}

export interface AiUsageBucket extends AiUsageTotals {
  /** Tên mô hình hoặc AiFeature, tuỳ bảng. */
  key: string;
}

export interface AiUsageTopOrg {
  orgId: Id;
  orgName: string;
  calls: number;
  costUsd: number;
}

export interface AiUsageTopAccount {
  accountId: Id;
  name: string;
  email: string;
  calls: number;
  costUsd: number;
}

/** Báo cáo chi phí AI. Không có nội dung gửi tới AI (tên, câu hỏi quiz) (RB-119). */
export interface AiUsageReport {
  from: IsoDate;
  to: IsoDate;
  totals: AiUsageTotals;
  byDay: AiUsageDay[];
  byModel: AiUsageBucket[];
  byFeature: AiUsageBucket[];
  /** 10 tổ chức, 10 tài khoản tốn nhiều nhất trong khoảng. */
  topOrgs: AiUsageTopOrg[];
  topAccounts: AiUsageTopAccount[];
  budget: AiBudgetStatus;
}

// ---------- Thông báo hệ thống (F72, BR-38, RB-120) ----------

export const SYSTEM_NOTICE_LEVELS = ['INFO', 'WARNING'] as const;
export type SystemNoticeLevel = (typeof SYSTEM_NOTICE_LEVELS)[number];

/** SCHEDULED: chưa tới giờ; ACTIVE: đang hiện; ENDED: đã qua endsAt; REMOVED: quản trị đã gỡ. */
export const SYSTEM_NOTICE_STATES = [
  'SCHEDULED',
  'ACTIVE',
  'ENDED',
  'REMOVED',
] as const;
export type SystemNoticeState = (typeof SYSTEM_NOTICE_STATES)[number];

/** GET /platform-admin/notices — mọi thông báo, mới nhất trước. */
export interface SystemNoticeView {
  id: Id;
  level: SystemNoticeLevel;
  textVi: string;
  textEn: string;
  startsAt: IsoDate;
  endsAt: IsoDate;
  /** null: mọi người dùng. */
  orgId: Id | null;
  orgName: string | null;
  state: SystemNoticeState;
  createdByName: string | null;
  createdAt: IsoDate;
}

/** POST /platform-admin/notices, PATCH /platform-admin/notices/{noticeId}. endsAt phải sau startsAt. */
export interface SaveSystemNoticeRequest {
  level: SystemNoticeLevel;
  textVi: string;
  textEn: string;
  startsAt: IsoDate;
  endsAt: IsoDate;
  orgId?: Id | null;
}

/**
 * GET /system-notices/active — công khai (không cần đăng nhập), cache ngắn. Thông báo đang hiện cho mọi người, cộng
 * thông báo của các tổ chức người gọi là thành viên khi có token. Web ẩn dải ở màn live (Sân khấu).
 */
export interface ActiveSystemNotice {
  id: Id;
  level: SystemNoticeLevel;
  text: { vi: string; en: string };
  endsAt: IsoDate;
}
