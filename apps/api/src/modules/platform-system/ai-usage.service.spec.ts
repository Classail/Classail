import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AiUsagePrismaRepository } from './ai-usage.prisma-repository';
import {
  AI_USAGE_REPOSITORY,
  type AiUsageAggRow,
  type AiUsageRepository,
} from './ai-usage.repository';
import { AiUsageService } from './ai-usage.service';

// F71: lượt gọi AI và chi phí (RB-119). Repository giả, không cần database.

const NOW = new Date('2026-12-07T09:00:00.000Z');
/** 00:00 ngày 1/12/2026 giờ Việt Nam. */
const MONTH_START = new Date('2026-11-30T17:00:00.000Z');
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
  isPlatformAdmin: false,
  memberships: [
    { orgId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', role: 'ADMIN' },
  ],
};
const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ACCOUNT_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const row = (key: string, patch: Partial<AiUsageAggRow> = {}) => ({
  key,
  calls: 10,
  errors: 1,
  inputTokens: 20_000,
  outputTokens: 3_000,
  costUsd: 0.05,
  avgLatencyMs: 1200,
  ...patch,
});

/** 1/12 đến hết 3/12 giờ Việt Nam. */
const RANGE = {
  from: '2026-12-01T00:00:00.000+07:00',
  to: '2026-12-04T00:00:00.000+07:00',
};

async function setup(env: Record<string, unknown> = {}) {
  const repo: jest.Mocked<AiUsageRepository> = {
    aggregate: jest.fn().mockResolvedValue([]),
    topOrgs: jest.fn().mockResolvedValue([]),
    topAccounts: jest.fn().mockResolvedValue([]),
    costSince: jest.fn().mockResolvedValue(0),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AiUsageService,
      { provide: AI_USAGE_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: ConfigService, useValue: { get: (k: string) => env[k] } },
    ],
  }).compile();
  return { service: moduleRef.get(AiUsageService), repo };
}

describe('AiUsageService (F71, RB-119)', () => {
  it('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY', async () => {
    const { service, repo } = await setup();
    await expect(service.report(ORG_ADMIN, RANGE)).rejects.toMatchObject({
      code: 'PLATFORM_ADMIN_ONLY',
    });
    expect(repo.aggregate).not.toHaveBeenCalled();
    expect(repo.topAccounts).not.toHaveBeenCalled();
  });

  it('to trước from hoặc quá 92 ngày thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    for (const query of [
      { from: RANGE.to, to: RANGE.from },
      { from: RANGE.from, to: RANGE.from },
      {
        from: '2026-09-01T00:00:00.000+07:00',
        to: '2026-12-02T00:00:00.001+07:00',
      },
    ])
      await expect(service.report(OPS, query)).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
        fieldErrors: [expect.objectContaining({ field: 'to' })],
      });
    expect(repo.aggregate).not.toHaveBeenCalled();
    // Đúng 92 ngày vẫn được.
    await expect(
      service.report(OPS, {
        from: '2026-09-01T00:00:00.000+07:00',
        to: '2026-12-02T00:00:00.000+07:00',
      }),
    ).resolves.toMatchObject({ byDay: expect.any(Array) });
  });

  it('theo ngày đủ mọi ngày, ngày trống là 0', async () => {
    const { service, repo } = await setup();
    repo.aggregate.mockImplementation(async (_f, _t, by) =>
      by === 'day' ? [row('2026-12-02', { calls: 4, costUsd: 0.02 })] : [],
    );
    const report = await service.report(OPS, RANGE);
    expect(repo.aggregate).toHaveBeenCalledWith(
      new Date('2026-11-30T17:00:00.000Z'),
      new Date('2026-12-03T17:00:00.000Z'),
      'day',
    );
    expect(report.from).toBe('2026-11-30T17:00:00.000Z');
    expect(report.to).toBe('2026-12-03T17:00:00.000Z');
    expect(report.byDay.map((d) => [d.date, d.calls, d.costUsd])).toEqual([
      ['2026-12-01', 0, 0],
      ['2026-12-02', 4, 0.02],
      ['2026-12-03', 0, 0],
    ]);
    expect(report.byDay[0].avgLatencyMs).toBeNull();
    // Không có lượt nào: tổng là 0, thời gian trung bình null.
    expect(report.totals).toEqual({
      calls: 0,
      errors: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      avgLatencyMs: null,
    });
  });

  it('tỉ lệ lỗi và thời gian phản hồi trung bình chỉ tính dòng có dữ liệu', async () => {
    const { service, repo } = await setup();
    repo.aggregate.mockImplementation(async (_f, _t, by) => {
      if (by === 'all')
        return [
          row('all', {
            calls: 12,
            errors: 3,
            costUsd: 0.1 + 0.2,
            avgLatencyMs: 1234.6,
          }),
        ];
      if (by === 'model')
        return [
          row('gemini-3.5-flash-lite', { costUsd: 0.01 }),
          row('gemini-4-hydrogen', { costUsd: 0.29 }),
        ];
      if (by === 'feature')
        return [row('ESSAY_GRADING', { avgLatencyMs: null })];
      return [];
    });
    repo.topOrgs.mockResolvedValue([
      {
        orgId: ORG_ID,
        orgName: 'Trường ĐH Khoa học Tự nhiên',
        calls: 12,
        costUsd: 0.30000000000000004,
      },
    ]);
    repo.topAccounts.mockResolvedValue([
      {
        accountId: ACCOUNT_ID,
        name: 'Nguyễn Thu Hà',
        email: 'ntha@hcmus.edu.vn',
        calls: 12,
        costUsd: 0.3,
      },
    ]);
    const report = await service.report(OPS, RANGE);
    expect(report.totals).toMatchObject({
      calls: 12,
      errors: 3,
      costUsd: 0.3,
      avgLatencyMs: 1235,
    });
    // Mô hình tốn nhiều trước; tính năng đủ AI_FEATURES, chưa có lượt là 0 và thời gian null.
    expect(report.byModel.map((m) => m.key)).toEqual([
      'gemini-4-hydrogen',
      'gemini-3.5-flash-lite',
    ]);
    expect(report.byFeature).toEqual([
      expect.objectContaining({
        key: 'ESSAY_GRADING',
        calls: 10,
        avgLatencyMs: null,
      }),
      expect.objectContaining({
        key: 'QUIZ_MODERATION',
        calls: 0,
        avgLatencyMs: null,
      }),
    ]);
    expect(report.topOrgs).toEqual([
      expect.objectContaining({ orgId: ORG_ID, costUsd: 0.3 }),
    ]);
    expect(report.topAccounts[0]).toMatchObject({
      accountId: ACCOUNT_ID,
      email: 'ntha@hcmus.edu.vn',
    });
    // Không có trường nội dung gửi tới AI.
    expect(JSON.stringify(report)).not.toMatch(/prompt|question|transcript/i);
  });

  it('ngân sách warn khi >= 80%; chưa đặt thì null', async () => {
    let { service, repo } = await setup({ ESSAY_AI_BUDGET_MONTH_USD: 10 });
    repo.costSince.mockResolvedValue(8);
    await expect(service.budget()).resolves.toEqual({
      monthCostUsd: 8,
      budgetUsd: 10,
      ratio: 0.8,
      warn: true,
    });
    expect(repo.costSince).toHaveBeenCalledWith(MONTH_START);
    repo.costSince.mockResolvedValue(7.99);
    await expect(service.budget()).resolves.toMatchObject({
      ratio: 0.799,
      warn: false,
    });

    ({ service, repo } = await setup());
    repo.costSince.mockResolvedValue(3);
    await expect(service.budget()).resolves.toEqual({
      monthCostUsd: 3,
      budgetUsd: null,
      ratio: null,
      warn: false,
    });
    const report = await service.report(OPS, RANGE);
    expect(report.budget.budgetUsd).toBeNull();
  });
});

describe('AiUsagePrismaRepository (F71)', () => {
  it('đổi số từ SQL sang number, bỏ dòng tổng rỗng', async () => {
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce([
        {
          key: 'all',
          calls: 0,
          errors: 0,
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
          avgLatencyMs: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          key: '2026-12-02',
          calls: 2,
          errors: 1,
          inputTokens: 100,
          outputTokens: 20,
          costUsd: 0.001,
          avgLatencyMs: 800,
        },
      ]);
    const prisma = { db: { $queryRaw: queryRaw } } as unknown as PrismaService;
    const repo = new AiUsagePrismaRepository(prisma);
    const from = new Date('2026-11-30T17:00:00.000Z');
    const to = new Date('2026-12-03T17:00:00.000Z');
    await expect(repo.aggregate(from, to, 'all')).resolves.toEqual([]);
    await expect(repo.aggregate(from, to, 'day')).resolves.toEqual([
      {
        key: '2026-12-02',
        calls: 2,
        errors: 1,
        inputTokens: 100,
        outputTokens: 20,
        costUsd: 0.001,
        avgLatencyMs: 800,
      },
    ]);
    // Theo ngày: nhóm theo ngày giờ Việt Nam.
    const fragments = (queryRaw.mock.calls[1] as unknown[])
      .slice(1)
      .map((v) => (v as { sql?: string }).sql ?? '');
    expect(fragments.join(' ')).toContain("AT TIME ZONE 'Asia/Ho_Chi_Minh'");
    expect(fragments.join(' ')).toContain('GROUP BY 1');
  });

  it('tổ chức đã xoá vẫn có trong danh sách, tên rỗng', async () => {
    const prisma = {
      db: {
        aiCall: {
          groupBy: jest.fn().mockResolvedValue([
            { orgId: ORG_ID, _count: { _all: 5 }, _sum: { costUsd: 0.2 } },
            {
              orgId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
              _count: { _all: 1 },
              _sum: { costUsd: null },
            },
          ]),
        },
        organization: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { id: ORG_ID, name: 'Trường ĐH Khoa học Tự nhiên' },
            ]),
        },
      },
    } as unknown as PrismaService;
    const repo = new AiUsagePrismaRepository(prisma);
    await expect(
      repo.topOrgs(new Date(0), new Date('2026-12-04T00:00:00.000Z')),
    ).resolves.toEqual([
      {
        orgId: ORG_ID,
        orgName: 'Trường ĐH Khoa học Tự nhiên',
        calls: 5,
        costUsd: 0.2,
      },
      {
        orgId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        orgName: '',
        calls: 1,
        costUsd: 0,
      },
    ]);
  });
});
