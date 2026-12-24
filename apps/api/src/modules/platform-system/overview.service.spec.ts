import type { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import type { Env } from '../../config/env.validation';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { RedisService } from '../../infrastructure/redis/redis.service';
import type { OverviewCounts, OverviewRepository } from './overview.repository';
import { OverviewService } from './overview.service';

// Test cho OverviewService (F67, RB-115). Repository, Redis, cấu hình giả lập, không cần database.

const DAY_MS = 24 * 60 * 60 * 1000;
// Thứ Hai 07/12/2026 12:00 giờ Việt Nam.
const NOW = new Date('2026-12-07T05:00:00.000Z');
const PLAN = 'a0000000-0000-4000-8000-000000000002';

const OPS: AuthUser = {
  kind: 'REGULAR',
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'ops@hcmus.edu.vn',
  name: 'Vận hành HCMUS',
  activeOrgId: null,
  memberships: [],
  isPlatformAdmin: true,
};
const ORG_ADMIN: AuthUser = {
  ...OPS,
  kind: 'ORG_ADMIN',
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'admin@hcmus.edu.vn',
  isPlatformAdmin: false,
  memberships: [
    { orgId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', role: 'ADMIN' },
  ],
};

const COUNTS: OverviewCounts = {
  accounts: 1200,
  organizations: 3,
  publicQuizzes: 40,
  privateQuizzes: 260,
  liveSessions: 85,
  attempts: 3100,
  activeLast7Days: 310,
  activeLast30Days: 720,
  newAccountsThisWeek: 25,
  newOrganizationsThisWeek: 1,
  pendingModeration: 2,
  openReports: 4,
  classOwners: 64,
  proAccounts: 9,
};

const day = (n: number) => new Date(NOW.getTime() + n * DAY_MS);

function setup(
  opts: {
    env?: Partial<Env>;
    redis?: { ping: jest.Mock } | null;
    now?: Date;
    aiCost?: number;
  } = {},
) {
  const repo: jest.Mocked<OverviewRepository> = {
    counts: jest.fn().mockResolvedValue(COUNTS),
    trend: jest.fn().mockResolvedValue([]),
    orgPlans: jest.fn().mockResolvedValue([
      { planId: null, planExpiresAt: null },
      { planId: PLAN, planExpiresAt: null },
      { planId: PLAN, planExpiresAt: day(30) },
      { planId: PLAN, planExpiresAt: day(3) },
      { planId: PLAN, planExpiresAt: day(-2) },
      { planId: PLAN, planExpiresAt: day(-10) },
      { planId: PLAN, planExpiresAt: day(-40) },
    ]),
    aiCostSince: jest.fn().mockResolvedValue(opts.aiCost ?? 12.5),
    ping: jest.fn().mockResolvedValue(true),
  };
  const env: Partial<Env> = { ESSAY_AI_BUDGET_MONTH_USD: 50, ...opts.env };
  const config = {
    get: jest.fn((key: keyof Env) => env[key]),
  } as unknown as ConfigService<Env, true>;
  const redisClient =
    opts.redis === undefined
      ? { ping: jest.fn().mockResolvedValue('PONG') }
      : opts.redis;
  const redis = {
    client: redisClient,
    logError: jest.fn(),
  } as unknown as RedisService;
  const clock = { now: () => opts.now ?? NOW } as ClockService;
  const service = new OverviewService(repo, clock, redis, config);
  return { service, repo, redis };
}

describe('OverviewService (F67, RB-115)', () => {
  it('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY', async () => {
    const { service, repo } = setup();
    await expect(service.overview(ORG_ADMIN)).rejects.toMatchObject({
      code: 'PLATFORM_ADMIN_ONLY',
    });
    await expect(service.trends(ORG_ADMIN, {})).rejects.toBeInstanceOf(
      AppError,
    );
    expect(repo.counts).not.toHaveBeenCalled();
    expect(repo.trend).not.toHaveBeenCalled();
  });

  it('trả đủ số đếm, hàng chờ, trạng thái gói và dịch vụ', async () => {
    const { service } = setup({ env: { RENDER_GIT_COMMIT: 'abcdef1234567' } });
    const view = await service.overview(OPS);
    expect(view).toEqual({
      totals: {
        accounts: 1200,
        organizations: 3,
        publicQuizzes: 40,
        privateQuizzes: 260,
        liveSessions: 85,
        attempts: 3100,
      },
      activeAccounts: { last7Days: 310, last30Days: 720 },
      newThisWeek: { accounts: 25, organizations: 1 },
      pending: { moderation: 2, reports: 4 },
      // day(3): EXPIRING; day(-2): GRACE; day(-10), day(-40): READ_ONLY; còn lại NONE hoặc ACTIVE không đếm.
      plans: { expiring: 1, grace: 1, readOnly: 2 },
      personal: { classOwners: 64, pro: 9 },
      aiBudget: { monthCostUsd: 12.5, budgetUsd: 50, ratio: 0.25, warn: false },
      services: { database: 'UP', redis: 'UP', version: 'abcdef1' },
      generatedAt: NOW.toISOString(),
    });
  });

  it('database DOWN khi ping thất bại; không có RENDER_GIT_COMMIT thì version "dev"', async () => {
    const { service, repo } = setup();
    repo.ping.mockResolvedValue(false);
    const view = await service.overview(OPS);
    expect(view.services.database).toBe('DOWN');
    expect(view.services.version).toBe('dev');
  });

  it('ngân sách AI: warn khi chi phí tháng >= 80% ngân sách; chưa đặt ngân sách thì null, không warn', async () => {
    const atWarn = setup({ aiCost: 40 });
    expect((await atWarn.service.overview(OPS)).aiBudget).toEqual({
      monthCostUsd: 40,
      budgetUsd: 50,
      ratio: 0.8,
      warn: true,
    });
    // Chi phí tính từ 00:00 ngày 1 tháng 12 giờ Việt Nam (30/11 17:00 UTC).
    expect(atWarn.repo.aiCostSince).toHaveBeenCalledWith(
      new Date('2026-11-30T17:00:00.000Z'),
    );

    const below = setup({ aiCost: 39.99 });
    expect((await below.service.overview(OPS)).aiBudget.warn).toBe(false);

    const noBudget = setup({
      aiCost: 40,
      env: { ESSAY_AI_BUDGET_MONTH_USD: undefined },
    });
    expect((await noBudget.service.overview(OPS)).aiBudget).toEqual({
      monthCostUsd: 40,
      budgetUsd: null,
      ratio: null,
      warn: false,
    });
  });

  it('redis DISABLED khi không cấu hình, DOWN khi PING lỗi', async () => {
    const disabled = setup({ redis: null });
    expect((await disabled.service.overview(OPS)).services.redis).toBe(
      'DISABLED',
    );

    const failing = setup({
      redis: { ping: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) },
    });
    expect((await failing.service.overview(OPS)).services.redis).toBe('DOWN');
    expect(failing.redis.logError).toHaveBeenCalled();
  });

  it('redis DOWN khi PING không trả lời kịp', async () => {
    jest.useFakeTimers({ now: NOW });
    try {
      const hanging = setup({
        redis: {
          ping: jest.fn().mockReturnValue(new Promise(() => undefined)),
        },
      });
      const pending = hanging.service.overview(OPS);
      await jest.advanceTimersByTimeAsync(1000);
      expect((await pending).services.redis).toBe('DOWN');
    } finally {
      jest.useRealTimers();
    }
  });

  it('xu hướng đủ mọi ngày, ngày trống là 0, cũ nhất trước', async () => {
    const { service, repo } = setup();
    repo.trend.mockResolvedValue([
      {
        date: '2026-12-01',
        newAccounts: 3,
        newOrganizations: 1,
        liveSessions: 2,
        attempts: 9,
        activeAccounts: 14,
      },
      {
        date: '2026-12-07',
        newAccounts: 1,
        newOrganizations: 0,
        liveSessions: 4,
        attempts: 5,
        activeAccounts: 8,
      },
    ]);
    const points = await service.trends(OPS, { days: 7 });
    // Hôm nay (07/12 giờ Việt Nam) tính cả: [01/12 00:00, 08/12 00:00) giờ Việt Nam.
    expect(repo.trend).toHaveBeenCalledWith(
      new Date('2026-11-30T17:00:00.000Z'),
      new Date('2026-12-07T17:00:00.000Z'),
    );
    expect(points.map((p) => p.date)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ]);
    expect(points[0]).toEqual({
      date: '2026-12-01',
      newAccounts: 3,
      newOrganizations: 1,
      liveSessions: 2,
      attempts: 9,
      activeAccounts: 14,
    });
    expect(points[3]).toEqual({
      date: '2026-12-04',
      newAccounts: 0,
      newOrganizations: 0,
      liveSessions: 0,
      attempts: 0,
      activeAccounts: 0,
    });
    expect(points[6].activeAccounts).toBe(8);
  });

  it('xu hướng mặc định 30 ngày', async () => {
    const { service } = setup();
    const points = await service.trends(OPS, {});
    expect(points).toHaveLength(30);
    expect(points[29].date).toBe('2026-12-07');
    expect(points[0].date).toBe('2026-11-08');
  });

  it('tuần này bắt đầu 00:00 thứ Hai giờ Việt Nam', async () => {
    // Chủ nhật 13/12/2026 23:30 giờ Việt Nam: tuần bắt đầu thứ Hai 07/12 00:00 giờ Việt Nam (06/12 17:00 UTC).
    const sunday = setup({ now: new Date('2026-12-13T16:30:00.000Z') });
    await sunday.service.overview(OPS);
    expect(sunday.repo.counts).toHaveBeenCalledWith(
      new Date('2026-12-13T16:30:00.000Z'),
      new Date('2026-12-06T17:00:00.000Z'),
    );

    // Thứ Hai 07/12 00:10 giờ Việt Nam (vẫn là Chủ nhật 06/12 theo UTC): tuần mới đã bắt đầu.
    const monday = setup({ now: new Date('2026-12-06T17:10:00.000Z') });
    await monday.service.overview(OPS);
    expect(monday.repo.counts).toHaveBeenCalledWith(
      new Date('2026-12-06T17:10:00.000Z'),
      new Date('2026-12-06T17:00:00.000Z'),
    );
  });
});
