/** Số đếm toàn nền tảng cho trang tổng quan (RB-115). Chỉ số tổng hợp, không có dữ liệu từng người học. */
export interface OverviewCounts {
  accounts: number;
  organizations: number;
  publicQuizzes: number;
  privateQuizzes: number;
  liveSessions: number;
  attempts: number;
  activeLast7Days: number;
  activeLast30Days: number;
  newAccountsThisWeek: number;
  newOrganizationsThisWeek: number;
  pendingModeration: number;
  openReports: number;
  /** Tài khoản có lớp chưa lưu trữ. */
  classOwners: number;
  /** Tài khoản có gói cá nhân có tính năng Pro, chưa hết ân hạn (RB-125). */
  proAccounts: number;
}

/** Một ngày (giờ Việt Nam) của biểu đồ xu hướng; ngày không có dữ liệu thì repository không trả, service điền 0. */
export interface TrendRow {
  date: string;
  newAccounts: number;
  newOrganizations: number;
  liveSessions: number;
  attempts: number;
  activeAccounts: number;
}

export const OVERVIEW_REPOSITORY = Symbol('OVERVIEW_REPOSITORY');

export interface OverviewRepository {
  /** `weekStart`: 00:00 thứ Hai tuần này giờ Việt Nam; `now` để tính 7 và 30 ngày. */
  counts(now: Date, weekStart: Date): Promise<OverviewCounts>;
  /** Các ngày trong [from, to), nhóm theo ngày giờ Việt Nam. */
  trend(from: Date, to: Date): Promise<TrendRow[]>;
  /** planId và planExpiresAt của mọi tổ chức để đếm trạng thái gói (planStateOf). */
  orgPlans(): Promise<{ planId: string | null; planExpiresAt: Date | null }[]>;
  /** Tổng costUsd của ai_calls từ `from`. */
  aiCostSince(from: Date): Promise<number>;
  /** Database truy vấn được không. */
  ping(): Promise<boolean>;
}
