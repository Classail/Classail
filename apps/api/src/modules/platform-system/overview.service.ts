import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_BUDGET_WARN_RATIO,
  type AiBudgetStatus,
  type OverviewTrendPoint,
  type ServiceState,
  type SystemOverview,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import type { OverviewTrendQueryDto } from './platform-system.dto';
import {
  OVERVIEW_REPOSITORY,
  type OverviewRepository,
  type TrendRow,
} from './overview.repository';
import { assertPlatformAdmin, planStateOf } from './plan-state';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Giờ Việt Nam: UTC+7, không đổi giờ theo mùa. */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
/** PING Redis quá thời gian này coi như DOWN, để trang tổng quan không treo khi Redis chết. */
const REDIS_PING_TIMEOUT_MS = 1000;
const DEFAULT_TREND_DAYS = 30;

/** 00:00 giờ Việt Nam của ngày chứa `now`, dạng thời điểm UTC. */
function vnDayStart(now: Date): Date {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(
    Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate()) -
      VN_OFFSET_MS,
  );
}

/** 00:00 thứ Hai tuần chứa `now` theo giờ Việt Nam. */
function vnWeekStart(now: Date): Date {
  const day = vnDayStart(now);
  const weekday = new Date(day.getTime() + VN_OFFSET_MS).getUTCDay();
  return new Date(day.getTime() - ((weekday + 6) % 7) * DAY_MS);
}

/** 00:00 ngày 1 tháng chứa `now` theo giờ Việt Nam. */
function vnMonthStart(now: Date): Date {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(
    Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1) - VN_OFFSET_MS,
  );
}

/** Ngày giờ Việt Nam dạng YYYY-MM-DD. */
function vnDateKey(at: Date): string {
  return new Date(at.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Tổng quan hệ thống cho đội vận hành (F67, BR-33, RB-115).
 *
 * Quy tắc:
 * - Chỉ quản trị nền tảng (assertPlatformAdmin, 403 PLATFORM_ADMIN_ONLY).
 * - Chỉ số tổng hợp; không trả tên, email, điểm, bài làm của người học.
 * - "Tuần này" tính từ 00:00 thứ Hai giờ Việt Nam; "7 ngày", "30 ngày" tính lùi từ lúc gọi.
 * - Trạng thái gói đếm bằng planStateOf (EXPIRING, GRACE, READ_ONLY) với giờ của ClockService.
 * - Ngân sách AI: chi phí từ đầu tháng giờ Việt Nam so với ESSAY_AI_BUDGET_MONTH_USD; warn khi tỉ lệ >= AI_BUDGET_WARN_RATIO
 *   (RB-119). Chưa đặt ngân sách thì budgetUsd, ratio null và warn false.
 * - Dịch vụ: database UP/DOWN theo ping; redis DISABLED khi không cấu hình, UP/DOWN theo lệnh PING; version lấy
 *   GIT_COMMIT (commit ghi trong image), không có thì RENDER_GIT_COMMIT (7 ký tự đầu); không có cả hai thì "dev".
 * - Xu hướng: 1 đến 90 ngày (mặc định 30), cũ nhất trước, đủ mọi ngày, ngày trống là 0.
 */
@Injectable()
export class OverviewService {
  constructor(
    @Inject(OVERVIEW_REPOSITORY) private readonly repo: OverviewRepository,
    private readonly clock: ClockService,
    private readonly redis: RedisService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** GET /platform-admin/overview. */
  async overview(user: AuthUser): Promise<SystemOverview> {
    assertPlatformAdmin(user);
    const now = this.clock.now();
    const [counts, orgPlans, monthCost, databaseUp, redis] = await Promise.all([
      this.repo.counts(now, vnWeekStart(now)),
      this.repo.orgPlans(),
      this.repo.aiCostSince(vnMonthStart(now)),
      this.repo.ping(),
      this.redisState(),
    ]);
    const plans = { expiring: 0, grace: 0, readOnly: 0 };
    for (const org of orgPlans) {
      const state = planStateOf(org, now);
      if (state === 'EXPIRING') plans.expiring++;
      else if (state === 'GRACE') plans.grace++;
      else if (state === 'READ_ONLY') plans.readOnly++;
    }
    return {
      totals: {
        accounts: counts.accounts,
        organizations: counts.organizations,
        publicQuizzes: counts.publicQuizzes,
        privateQuizzes: counts.privateQuizzes,
        liveSessions: counts.liveSessions,
        attempts: counts.attempts,
      },
      activeAccounts: {
        last7Days: counts.activeLast7Days,
        last30Days: counts.activeLast30Days,
      },
      newThisWeek: {
        accounts: counts.newAccountsThisWeek,
        organizations: counts.newOrganizationsThisWeek,
      },
      pending: {
        moderation: counts.pendingModeration,
        reports: counts.openReports,
      },
      plans,
      personal: { classOwners: counts.classOwners, pro: counts.proAccounts },
      aiBudget: this.aiBudget(monthCost),
      services: {
        database: databaseUp ? 'UP' : 'DOWN',
        redis,
        version: this.version(),
      },
      generatedAt: now.toISOString(),
    };
  }

  /** GET /platform-admin/overview/trends. */
  async trends(
    user: AuthUser,
    query: OverviewTrendQueryDto,
  ): Promise<OverviewTrendPoint[]> {
    assertPlatformAdmin(user);
    const days = query.days ?? DEFAULT_TREND_DAYS;
    // Hôm nay tính cả: khoảng [00:00 của (days - 1) ngày trước, 00:00 ngày mai) giờ Việt Nam.
    const to = new Date(vnDayStart(this.clock.now()).getTime() + DAY_MS);
    const from = new Date(to.getTime() - days * DAY_MS);
    const rows = new Map<string, TrendRow>(
      (await this.repo.trend(from, to)).map((row) => [row.date, row]),
    );
    return Array.from({ length: days }, (_, i) => {
      const date = vnDateKey(new Date(from.getTime() + i * DAY_MS));
      const row = rows.get(date);
      return {
        date,
        newAccounts: row?.newAccounts ?? 0,
        newOrganizations: row?.newOrganizations ?? 0,
        liveSessions: row?.liveSessions ?? 0,
        attempts: row?.attempts ?? 0,
        activeAccounts: row?.activeAccounts ?? 0,
      };
    });
  }

  /** Chi phí AI tháng này so với ESSAY_AI_BUDGET_MONTH_USD (RB-119). Ngân sách 0 coi như đã dùng hết. */
  private aiBudget(monthCost: number): AiBudgetStatus {
    const monthCostUsd = Math.round(monthCost * 1e6) / 1e6;
    const budgetUsd =
      this.config.get('ESSAY_AI_BUDGET_MONTH_USD', { infer: true }) ?? null;
    if (budgetUsd === null)
      return { monthCostUsd, budgetUsd: null, ratio: null, warn: false };
    const ratio = budgetUsd > 0 ? monthCostUsd / budgetUsd : 1;
    return {
      monthCostUsd,
      budgetUsd,
      ratio,
      warn: ratio >= AI_BUDGET_WARN_RATIO,
    };
  }

  /** DISABLED khi không có REDIS_URL; UP khi PING trả lời trong REDIS_PING_TIMEOUT_MS, không thì DOWN. */
  private async redisState(): Promise<ServiceState> {
    const client = this.redis.client;
    if (!client) return 'DISABLED';
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('timeout')),
        REDIS_PING_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([client.ping(), timeout]);
      return 'UP';
    } catch (e) {
      this.redis.logError(e);
      return 'DOWN';
    } finally {
      clearTimeout(timer);
    }
  }

  /** 7 ký tự đầu của GIT_COMMIT hay RENDER_GIT_COMMIT; chạy máy cá nhân thì "dev". */
  private version(): string {
    const commit =
      this.config.get('GIT_COMMIT', { infer: true }) ??
      this.config.get('RENDER_GIT_COMMIT', { infer: true });
    return commit ? commit.slice(0, 7) : 'dev';
  }
}
