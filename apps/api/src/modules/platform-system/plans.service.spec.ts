import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { PLAN_FEATURES } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import type { Plan } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { CreatePlanDto } from './platform-system.dto';
import {
  PLANS_REPOSITORY,
  type OrgUsageCounts,
  type PlanRow,
  type PlansRepository,
  type SubscriptionRow,
} from './plans.repository';
import { PlansService, vnMonthStart } from './plans.service';

// F69: gói dịch vụ và hạn mức (RB-117). Repository giả, không cần database.

const NOW = new Date('2026-12-07T03:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const ORG_ID = '0a000000-0000-4000-8000-000000000001';
const SPACE_ID = '0b000000-0000-4000-8000-000000000001';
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
  memberships: [{ orgId: ORG_ID, role: 'ADMIN' }],
};

const plan = (patch: Partial<Plan> = {}): Plan => ({
  id: 'a0000000-0000-4000-8000-000000000002',
  code: 'standard',
  name: 'Tiêu chuẩn',
  description: 'Một khoa hoặc bộ môn.',
  maxMembers: 200,
  maxClasses: 50,
  maxConcurrentLive: 5,
  aiCallsPerMonth: 2000,
  maxLms: 0,
  maxAdmins: 1,
  kind: 'ORGANIZATION',
  features: [...PLAN_FEATURES],
  priceNote: null,
  active: true,
  createdAt: NOW,
  updatedAt: NOW,
  ...patch,
});
const STANDARD = plan();
const TRIAL = plan({
  id: 'a0000000-0000-4000-8000-000000000001',
  code: 'trial',
  name: 'Dùng thử',
  maxMembers: 50,
  maxClasses: 10,
  maxConcurrentLive: 2,
  aiCallsPerMonth: 200,
});
const row = (p: Plan, orgCount = 0): PlanRow => ({ ...p, orgCount });

const org = (p: Plan | null, planExpiresAt: Date | null = null) => ({
  id: ORG_ID,
  kind: 'ENTERPRISE' as const,
  planId: p?.id ?? null,
  planExpiresAt,
  plan: p,
});

const usage = (patch: Partial<OrgUsageCounts> = {}): OrgUsageCounts => ({
  members: 10,
  classes: 3,
  concurrentLive: 0,
  aiCallsThisMonth: 12,
  ...patch,
});

function fakeRepo(): jest.Mocked<PlansRepository> {
  return {
    listPlans: jest.fn().mockResolvedValue([row(STANDARD, 4), row(TRIAL)]),
    findPlan: jest.fn().mockResolvedValue(row(STANDARD, 4)),
    findPlanByCode: jest.fn().mockResolvedValue(STANDARD),
    createPlan: jest.fn(),
    updatePlan: jest.fn(),
    findOrg: jest.fn().mockResolvedValue(org(STANDARD)),
    listSubscriptions: jest.fn().mockResolvedValue([]),
    addSubscription: jest.fn(),
    applyDueSubscription: jest.fn().mockResolvedValue(undefined),
    usageCounts: jest.fn().mockResolvedValue(usage()),
    findAccount: jest.fn(),
    findPersonalSpace: jest.fn().mockResolvedValue(null),
    ensurePersonalSpace: jest.fn().mockResolvedValue(SPACE_ID),
    listOrgsTaughtBy: jest.fn().mockResolvedValue([]),
    countNewLearners: jest.fn((_org: string, ids: string[]) =>
      Promise.resolve(ids.length),
    ),
  };
}

let repo: jest.Mocked<PlansRepository>;
let events: { emit: jest.Mock };
let service: PlansService;

beforeEach(async () => {
  repo = fakeRepo();
  events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      PlansService,
      { provide: PLANS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  service = moduleRef.get(PlansService);
});

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toBeInstanceOf(AppError);
  await expect(p).rejects.toMatchObject({ code });
}

const auditCalls = () =>
  events.emit.mock.calls.filter(([name]) => name === EVENTS.auditAction);

describe('PlansService (F69, RB-117)', () => {
  it('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY', async () => {
    await expectCode(service.listPlans(ORG_ADMIN), 'PLATFORM_ADMIN_ONLY');
    await expectCode(
      service.updatePlan(ORG_ADMIN, STANDARD.id, { name: 'X' }),
      'PLATFORM_ADMIN_ONLY',
    );
    await expectCode(
      service.assignPlan(ORG_ADMIN, ORG_ID, {
        planId: STANDARD.id,
        startsAt: NOW.toISOString(),
        expiresAt: null,
      }),
      'PLATFORM_ADMIN_ONLY',
    );
    expect(repo.listPlans).not.toHaveBeenCalled();
    expect(repo.addSubscription).not.toHaveBeenCalled();
  });

  it('danh mục gói trả hạn mức và số tổ chức đang dùng', async () => {
    const plans = await service.listPlans(OPS);
    expect(plans[0]).toMatchObject({
      code: 'standard',
      limits: {
        maxMembers: 200,
        maxClasses: 50,
        maxConcurrentLive: 5,
        aiCallsPerMonth: 2000,
      },
      orgCount: 4,
      active: true,
      createdAt: NOW.toISOString(),
    });
  });

  it('tạo gói ghi đủ trường, phát plan.create', async () => {
    const created = plan({ id: 'p-new', code: 'csc-khoa', name: 'Khoa CNTT' });
    repo.createPlan.mockResolvedValue(row(created));
    const dto: CreatePlanDto = {
      code: 'csc-khoa',
      name: 'Khoa CNTT',
      limits: {
        maxMembers: 300,
        maxClasses: 60,
        maxConcurrentLive: 6,
        aiCallsPerMonth: 0,
      },
    };
    const view = await service.createPlan(OPS, dto);
    expect(repo.createPlan).toHaveBeenCalledWith({
      code: 'csc-khoa',
      name: 'Khoa CNTT',
      description: null,
      kind: 'ORGANIZATION',
      features: [...PLAN_FEATURES],
      maxMembers: 300,
      maxClasses: 60,
      maxConcurrentLive: 6,
      aiCallsPerMonth: 0,
      maxLms: 0,
      maxAdmins: 1,
      priceNote: null,
    });
    expect(view.id).toBe('p-new');
    expect(auditCalls()).toEqual([
      [
        EVENTS.auditAction,
        {
          actorId: OPS.id,
          action: 'plan.create',
          targetId: 'p-new',
          orgId: null,
        },
      ],
    ]);
  });

  it('tạo gói trùng mã thì PLAN_CODE_EXISTS', async () => {
    repo.createPlan.mockRejectedValue(
      new AppError('PLAN_CODE_EXISTS', 'Mã gói "standard" đã có.'),
    );
    await expectCode(
      service.createPlan(OPS, {
        code: 'standard',
        name: 'Tiêu chuẩn 2',
        limits: {
          maxMembers: 1,
          maxClasses: 1,
          maxConcurrentLive: 1,
          aiCallsPerMonth: 1,
        },
      }),
      'PLAN_CODE_EXISTS',
    );
    expect(auditCalls()).toEqual([]);
  });

  it('sửa gói không đổi mã; ngừng bán giữ gói của tổ chức đang dùng', async () => {
    repo.updatePlan.mockResolvedValue(
      row(plan({ active: false, maxClasses: 40 }), 4),
    );
    const view = await service.updatePlan(OPS, STANDARD.id, {
      active: false,
      limits: { maxClasses: 40 },
    });
    // Chỉ gửi trường có trong request; không có code, không đụng tới organizations.
    expect(repo.updatePlan).toHaveBeenCalledWith(STANDARD.id, {
      active: false,
      maxClasses: 40,
    });
    expect(view).toMatchObject({
      code: 'standard',
      active: false,
      orgCount: 4,
    });
    expect(repo.addSubscription).not.toHaveBeenCalled();
    expect(auditCalls()[0][1]).toMatchObject({
      action: 'plan.update',
      targetId: STANDARD.id,
      orgId: null,
    });
  });

  it('sửa gói không có hay request rỗng', async () => {
    repo.findPlan.mockResolvedValueOnce(null);
    await expectCode(
      service.updatePlan(OPS, 'missing', { name: 'X' }),
      'PLAN_NOT_FOUND',
    );
    const view = await service.updatePlan(OPS, STANDARD.id, {});
    expect(view.code).toBe('standard');
    expect(repo.updatePlan).not.toHaveBeenCalled();
    expect(auditCalls()).toEqual([]);
  });

  it('gán gói ngừng bán thì PLAN_INACTIVE', async () => {
    repo.findPlan.mockResolvedValue(row(plan({ active: false })));
    await expectCode(
      service.assignPlan(OPS, ORG_ID, {
        planId: STANDARD.id,
        startsAt: NOW.toISOString(),
        expiresAt: null,
      }),
      'PLAN_INACTIVE',
    );
    expect(repo.addSubscription).not.toHaveBeenCalled();
  });

  it('gán gói cho tổ chức hay gói không có thì 404', async () => {
    repo.findOrg.mockResolvedValueOnce(null);
    const dto = {
      planId: STANDARD.id,
      startsAt: NOW.toISOString(),
      expiresAt: null,
    };
    await expectCode(
      service.assignPlan(OPS, ORG_ID, dto),
      'ORGANIZATION_NOT_FOUND',
    );
    repo.findPlan.mockResolvedValueOnce(null);
    await expectCode(service.assignPlan(OPS, ORG_ID, dto), 'PLAN_NOT_FOUND');
  });

  it('gán gói với expiresAt trước startsAt thì VALIDATION_FAILED', async () => {
    const p = service.assignPlan(OPS, ORG_ID, {
      planId: STANDARD.id,
      startsAt: '2026-12-08T00:00:00.000+07:00',
      expiresAt: '2026-12-01T00:00:00.000+07:00',
    });
    await expectCode(p, 'VALIDATION_FAILED');
    await expect(p).rejects.toMatchObject({
      fieldErrors: [expect.objectContaining({ field: 'expiresAt' })],
    });
    expect(repo.addSubscription).not.toHaveBeenCalled();
  });

  it('gán gói ghi lịch sử, đổi gói hiện tại và phát org.plan_assign', async () => {
    const sub: SubscriptionRow = {
      id: 'sub-1',
      orgId: ORG_ID,
      planId: TRIAL.id,
      startsAt: NOW,
      expiresAt: new Date(NOW.getTime() + 30 * DAY),
      note: 'HĐ 12/2026-HCMUS, đã nhận chuyển khoản',
      createdById: OPS.id,
      createdAt: NOW,
      plan: { name: 'Dùng thử' },
      createdByName: 'Vận hành HCMUS',
    };
    repo.findPlan.mockResolvedValue(row(TRIAL));
    repo.addSubscription.mockResolvedValue(sub);
    const view = await service.assignPlan(OPS, ORG_ID, {
      planId: TRIAL.id,
      startsAt: NOW.toISOString(),
      expiresAt: sub.expiresAt!.toISOString(),
      note: sub.note,
    });
    expect(repo.addSubscription).toHaveBeenCalledWith({
      orgId: ORG_ID,
      planId: TRIAL.id,
      startsAt: NOW,
      expiresAt: sub.expiresAt,
      note: sub.note,
      createdById: OPS.id,
      at: NOW,
    });
    expect(view).toEqual({
      id: 'sub-1',
      planId: TRIAL.id,
      planName: 'Dùng thử',
      startsAt: NOW.toISOString(),
      expiresAt: sub.expiresAt!.toISOString(),
      note: sub.note,
      createdByName: 'Vận hành HCMUS',
      createdAt: NOW.toISOString(),
    });
    expect(auditCalls()).toEqual([
      [
        EVENTS.auditAction,
        {
          actorId: OPS.id,
          action: 'org.plan_assign',
          targetId: ORG_ID,
          orgId: ORG_ID,
        },
      ],
    ]);
  });

  it('tổ chức chưa gán gói dùng hạn mức gói standard', async () => {
    repo.findOrg.mockResolvedValue(org(null));
    repo.usageCounts.mockResolvedValue(usage({ classes: 50 }));
    const u = await service.usageOf(ORG_ID);
    expect(repo.findPlanByCode).toHaveBeenCalledWith('standard');
    expect(u).toMatchObject({
      planId: null,
      planName: null,
      state: 'NONE',
      limits: { maxClasses: 50, maxMembers: 200 },
    });
    await expectCode(
      service.assertCanCreate(ORG_ID, 'class'),
      'PLAN_LIMIT_REACHED',
    );
  });

  it('READ_ONLY chặn tạo mới bằng PLAN_READ_ONLY; GRACE vẫn cho tạo', async () => {
    repo.findOrg.mockResolvedValue(
      org(STANDARD, new Date(NOW.getTime() - 8 * DAY)),
    );
    for (const kind of ['member', 'class', 'live'] as const)
      await expectCode(service.assertCanCreate(ORG_ID, kind), 'PLAN_READ_ONLY');
    // Giao bài kiểm với adding 0: chỉ chặn READ_ONLY.
    await expectCode(
      service.assertCanCreate(ORG_ID, 'class', 0),
      'PLAN_READ_ONLY',
    );

    repo.findOrg.mockResolvedValue(
      org(STANDARD, new Date(NOW.getTime() - 3 * DAY)),
    );
    await expect(
      service.assertCanCreate(ORG_ID, 'class'),
    ).resolves.toBeUndefined();
  });

  it('kiểm hạn mức chuyển gói đặt trước đã tới ngày trước khi đọc gói', async () => {
    await service.assertCanCreate(ORG_ID, 'live');
    expect(repo.applyDueSubscription).toHaveBeenCalledWith(ORG_ID, NOW);
    expect(repo.applyDueSubscription.mock.invocationCallOrder[0]).toBeLessThan(
      repo.findOrg.mock.invocationCallOrder[0],
    );
  });

  it('vượt hạn mức lớp, live đồng thời thì PLAN_LIMIT_REACHED; thành viên thì ORG_MEMBER_LIMIT', async () => {
    repo.findOrg.mockResolvedValue(org(TRIAL));
    repo.usageCounts.mockResolvedValue(
      usage({ members: 48, classes: 10, concurrentLive: 2 }),
    );
    const cls = service.assertCanCreate(ORG_ID, 'class');
    await expectCode(cls, 'PLAN_LIMIT_REACHED');
    await expect(cls).rejects.toMatchObject({
      detail: expect.stringContaining('Gói Dùng thử cho tối đa 10 lớp'),
    });
    await expectCode(
      service.assertCanCreate(ORG_ID, 'live'),
      'PLAN_LIMIT_REACHED',
    );
    // 48 + 2 = 50 vừa đủ; thêm 3 thì vượt.
    await expect(
      service.assertCanCreate(ORG_ID, 'member', 2),
    ).resolves.toBeUndefined();
    const mem = service.assertCanCreate(ORG_ID, 'member', 3);
    await expectCode(mem, 'ORG_MEMBER_LIMIT');
    await expect(mem).rejects.toMatchObject({
      detail: expect.stringContaining('tối đa 50 thành viên'),
    });
  });

  it('hạ hạn mức không chặn giao bài (adding 0) khi đã vượt', async () => {
    repo.findOrg.mockResolvedValue(org(TRIAL));
    repo.usageCounts.mockResolvedValue(usage({ classes: 30 }));
    await expect(
      service.assertCanCreate(ORG_ID, 'class', 0),
    ).resolves.toBeUndefined();
    expect(repo.usageCounts).not.toHaveBeenCalled();
  });

  it('usageOf trả mức đã dùng và graceEndsAt', async () => {
    const expiresAt = new Date(NOW.getTime() + 2 * DAY);
    repo.findOrg.mockResolvedValue(org(TRIAL, expiresAt));
    const u = await service.usageOf(ORG_ID);
    expect(repo.usageCounts).toHaveBeenCalledWith(
      expect.objectContaining({ id: ORG_ID, kind: 'ENTERPRISE' }),
      NOW,
      vnMonthStart(NOW),
    );
    expect(u).toEqual({
      planId: TRIAL.id,
      planName: 'Dùng thử',
      state: 'EXPIRING',
      expiresAt: expiresAt.toISOString(),
      graceEndsAt: new Date(expiresAt.getTime() + 7 * DAY).toISOString(),
      limits: {
        maxMembers: 50,
        maxClasses: 10,
        maxConcurrentLive: 2,
        aiCallsPerMonth: 200,
        maxLms: 0,
        maxAdmins: 1,
      },
      used: usage(),
    });
  });

  it('usageOf tổ chức không có thì ORGANIZATION_NOT_FOUND', async () => {
    repo.findOrg.mockResolvedValue(null);
    await expectCode(service.usageOf(ORG_ID), 'ORGANIZATION_NOT_FOUND');
  });

  it('đầu tháng tính theo giờ Việt Nam', () => {
    // 2026-11-30 18:00 UTC là 01:00 ngày 1/12 giờ Việt Nam.
    expect(vnMonthStart(new Date('2026-11-30T18:00:00.000Z'))).toEqual(
      new Date('2026-11-30T17:00:00.000Z'),
    );
  });
});

// F75: gói cá nhân (BR-40, RB-125, RB-126, RB-134).
describe('PlansService: gói cá nhân', () => {
  const ACCOUNT = '0c000000-0000-4000-8000-000000000001';
  const FREE = plan({
    id: 'a0000000-0000-4000-8000-000000000011',
    code: 'personal-free',
    name: 'Miễn phí',
    kind: 'PERSONAL',
    features: [],
    maxMembers: 50,
    maxClasses: 3,
    maxConcurrentLive: 0,
    aiCallsPerMonth: 0,
  });
  const PRO = plan({
    id: 'a0000000-0000-4000-8000-000000000012',
    code: 'personal-pro',
    name: 'Cá nhân Pro',
    kind: 'PERSONAL',
    maxMembers: 500,
    maxClasses: 30,
    maxConcurrentLive: 3,
    aiCallsPerMonth: 500,
    maxLms: 3,
    maxAdmins: 10,
  });
  const space = (p: Plan | null, planExpiresAt: Date | null = null) => ({
    ...org(p, planExpiresAt),
    id: SPACE_ID,
    kind: 'PERSONAL' as const,
  });
  const expiredDays = (days: number) => new Date(NOW.getTime() - days * DAY);

  beforeEach(() => {
    repo.findPlanByCode.mockImplementation(async (code) =>
      code === 'personal-free' ? FREE : STANDARD,
    );
    repo.findOrg.mockImplementation(async (id) =>
      id === SPACE_ID ? space(null) : org(STANDARD),
    );
    repo.usageCounts.mockResolvedValue(
      usage({ members: 49, classes: 3, aiCallsThisMonth: 0 }),
    );
  });

  it('chưa gán gói thì dùng Miễn phí: chặn mọi tính năng Pro, lớp thứ 4 báo hạn mức 3 lớp (RB-125, AC-60, AC-61)', async () => {
    for (const feature of PLAN_FEATURES)
      await expectCode(
        service.requireFeature(SPACE_ID, feature, 'read'),
        'PLAN_FEATURE_REQUIRED',
      );
    const cls = service.assertCanCreate(SPACE_ID, 'class');
    await expectCode(cls, 'PLAN_LIMIT_REACHED');
    await expect(cls).rejects.toMatchObject({
      detail: expect.stringContaining('Gói Miễn phí cho tối đa 3 lớp'),
    });
  });

  it('có Cá nhân Pro thì mở mọi tính năng và hạn mức Pro, cả trong 7 ngày ân hạn (RB-126)', async () => {
    for (const expiresAt of [null, expiredDays(6)]) {
      repo.findOrg.mockResolvedValue(space(PRO, expiresAt));
      for (const feature of PLAN_FEATURES)
        await expect(
          service.requireFeature(SPACE_ID, feature),
        ).resolves.toBeUndefined();
      await expect(
        service.assertCanCreate(SPACE_ID, 'class'),
      ).resolves.toBeUndefined();
    }
  });

  it('hết 7 ngày ân hạn thì về Miễn phí: chỉ xem được bảng điểm, vẫn giao bài, không bao giờ PLAN_READ_ONLY (RB-126, AC-61)', async () => {
    repo.findOrg.mockResolvedValue(space(PRO, expiredDays(8)));
    await expect(
      service.requireFeature(SPACE_ID, 'GRADEBOOK', 'read'),
    ).resolves.toBeUndefined();
    await expectCode(
      service.requireFeature(SPACE_ID, 'GRADEBOOK'),
      'PLAN_FEATURE_REQUIRED',
    );
    await expectCode(
      service.requireFeature(SPACE_ID, 'ROSTER_IMPORT', 'read'),
      'PLAN_FEATURE_REQUIRED',
    );
    await expect(
      service.assertCanCreate(SPACE_ID, 'class', 0),
    ).resolves.toBeUndefined();
    await expectCode(
      service.assertCanCreate(SPACE_ID, 'class'),
      'PLAN_LIMIT_REACHED',
    );
  });

  it('người học: chỉ tính người mới của chủ lớp; chủ nhận PLAN_LIMIT_REACHED, người học nhận CLASS_FULL (RB-125)', async () => {
    // Đang có 49 trên 50.
    await expect(
      service.assertCanAddLearners(SPACE_ID, { accountIds: ['a'] }),
    ).resolves.toBeUndefined();
    await expectCode(
      service.assertCanAddLearners(SPACE_ID, {
        accountIds: ['a'],
        newPeople: 1,
      }),
      'PLAN_LIMIT_REACHED',
    );
    repo.usageCounts.mockResolvedValue(usage({ members: 50 }));
    await expectCode(
      service.assertCanAddLearners(SPACE_ID, { accountIds: ['a'] }, 'learner'),
      'CLASS_FULL',
    );
    // Đã học lớp khác của cùng chủ thì vào được dù đang đủ người.
    repo.countNewLearners.mockResolvedValue(0);
    await expect(
      service.assertCanAddLearners(SPACE_ID, { accountIds: ['a'] }, 'learner'),
    ).resolves.toBeUndefined();
  });

  it('lớp của tổ chức không áp hạn mức người học cá nhân; tính năng theo gói tổ chức (RB-135)', async () => {
    repo.usageCounts.mockResolvedValue(usage({ members: 9999 }));
    await expect(
      service.assertCanAddLearners(ORG_ID, { accountIds: ['a'] }),
    ).resolves.toBeUndefined();
    await expect(
      service.requireFeature(ORG_ID, 'GRADEBOOK'),
    ).resolves.toBeUndefined();
    repo.findOrg.mockResolvedValue(org(plan({ features: [] })));
    await expectCode(
      service.requireFeature(ORG_ID, 'GRADEBOOK'),
      'PLAN_FEATURE_REQUIRED',
    );
  });

  it('tính năng theo tài khoản: gói cá nhân, hoặc tổ chức còn lớp và gói còn hạn (RB-135)', async () => {
    await expectCode(
      service.requireAccountFeature(ACCOUNT, 'GAMES'),
      'PLAN_FEATURE_REQUIRED',
    );
    expect(repo.ensurePersonalSpace).not.toHaveBeenCalled();

    repo.listOrgsTaughtBy.mockResolvedValue([ORG_ID]);
    await expect(
      service.requireAccountFeature(ACCOUNT, 'GAMES'),
    ).resolves.toBeUndefined();
    await expectCode(
      service.requireAccountFeature(ACCOUNT, 'SUBJECTS', true),
      'PLAN_FEATURE_REQUIRED',
    );
    repo.findOrg.mockResolvedValue(org(STANDARD, expiredDays(8)));
    await expectCode(
      service.requireAccountFeature(ACCOUNT, 'GAMES'),
      'PLAN_FEATURE_REQUIRED',
    );

    repo.listOrgsTaughtBy.mockResolvedValue([]);
    repo.findPersonalSpace.mockResolvedValue(SPACE_ID);
    repo.findOrg.mockResolvedValue(space(PRO));
    await expect(
      service.requireAccountFeature(ACCOUNT, 'SUBJECTS', true),
    ).resolves.toBeUndefined();
  });

  it('lượt AI: gói không có AI, còn lượt, hết lượt của tháng (RB-117, RB-134)', async () => {
    await expect(service.aiGradingAccess(SPACE_ID)).resolves.toBe('NO_FEATURE');
    repo.findOrg.mockResolvedValue(space(PRO));
    repo.usageCounts.mockResolvedValue(usage({ aiCallsThisMonth: 499 }));
    await expect(service.aiGradingAccess(SPACE_ID)).resolves.toBe('OK');
    repo.usageCounts.mockResolvedValue(usage({ aiCallsThisMonth: 500 }));
    await expect(service.aiGradingAccess(SPACE_ID)).resolves.toBe('NO_QUOTA');
  });

  it('myPlan: chưa có không gian là Miễn phí chưa dùng gì; Pro hết ân hạn ghi gói đã gán và tính năng chỉ xem', async () => {
    await expect(service.myPlan(ACCOUNT)).resolves.toMatchObject({
      code: 'personal-free',
      state: 'NONE',
      assignedPlanName: null,
      features: [],
      limits: { maxClasses: 3, maxLearners: 50, maxLms: 0 },
      used: { classes: 0, learners: 0 },
    });
    expect(repo.usageCounts).not.toHaveBeenCalled();
    expect(repo.ensurePersonalSpace).not.toHaveBeenCalled();

    repo.findPersonalSpace.mockResolvedValue(SPACE_ID);
    const expiresAt = expiredDays(8);
    repo.findOrg.mockResolvedValue(space(PRO, expiresAt));
    await expect(service.myPlan(ACCOUNT)).resolves.toMatchObject({
      code: 'personal-free',
      name: 'Miễn phí',
      state: 'READ_ONLY',
      assignedPlanName: 'Cá nhân Pro',
      expiresAt: expiresAt.toISOString(),
      features: [],
      readOnlyFeatures: ['GRADEBOOK'],
      used: { classes: 3, learners: 49 },
    });

    repo.findOrg.mockResolvedValue(
      space(PRO, new Date(NOW.getTime() + 3 * DAY)),
    );
    await expect(service.myPlan(ACCOUNT)).resolves.toMatchObject({
      code: 'personal-pro',
      state: 'EXPIRING',
      features: [...PLAN_FEATURES],
      readOnlyFeatures: [],
    });
  });

  it('classPlanOf: hạn mức Admin mỗi nhóm và tính năng theo gói của chỗ chứa (RB-142, RB-126)', async () => {
    await expect(service.classPlanOf(SPACE_ID)).resolves.toEqual({
      name: 'Miễn phí',
      features: [],
      readOnlyFeatures: [],
      adminLimit: 1,
    });
    repo.findOrg.mockResolvedValue(space(PRO));
    await expect(service.classPlanOf(SPACE_ID)).resolves.toMatchObject({
      features: [...PLAN_FEATURES],
      adminLimit: 10,
    });
    repo.findOrg.mockResolvedValue(space(PRO, expiredDays(8)));
    await expect(service.classPlanOf(SPACE_ID)).resolves.toMatchObject({
      features: [],
      readOnlyFeatures: ['GRADEBOOK'],
      adminLimit: 1,
    });
  });

  it('database chưa có gói Miễn phí thì vẫn dùng hạn mức mặc định, không mở tính năng nào', async () => {
    repo.findPlanByCode.mockResolvedValue(null);
    await expect(service.myPlan(ACCOUNT)).resolves.toMatchObject({
      code: 'personal-free',
      features: [],
      limits: { maxClasses: 3, maxLearners: 50 },
    });
  });

  describe('gán gói cho tài khoản', () => {
    const dto = {
      planId: PRO.id,
      startsAt: NOW.toISOString(),
      expiresAt: null,
    };
    beforeEach(() => {
      repo.findPlan.mockResolvedValue(row(PRO));
      repo.findAccount.mockResolvedValue({
        id: ACCOUNT,
        name: 'Nguyễn Thu Hà',
        kind: 'REGULAR',
      });
      repo.addSubscription.mockResolvedValue({
        id: 'sub',
        planId: PRO.id,
        startsAt: NOW,
        expiresAt: null,
        note: null,
        createdAt: NOW,
        plan: { name: PRO.name },
        createdBy: { name: OPS.name },
      } as unknown as SubscriptionRow);
    });

    it('chỉ quản trị nền tảng; tạo không gian cá nhân, ghi lịch sử và nhật ký account.plan_assign', async () => {
      await expectCode(
        service.assignPersonalPlan(ORG_ADMIN, ACCOUNT, dto),
        'PLATFORM_ADMIN_ONLY',
      );
      await expect(
        service.assignPersonalPlan(OPS, ACCOUNT, dto),
      ).resolves.toMatchObject({ planName: 'Cá nhân Pro' });
      expect(repo.addSubscription).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: SPACE_ID,
          planId: PRO.id,
          expiresAt: null,
          createdById: OPS.id,
        }),
      );
      expect(auditCalls()).toEqual([
        [
          EVENTS.auditAction,
          {
            actorId: OPS.id,
            action: 'account.plan_assign',
            targetId: ACCOUNT,
            orgId: null,
          },
        ],
      ]);
    });

    it('sai loại gói, tài khoản quản trị tổ chức, tài khoản không có thì từ chối, không tạo không gian (DR-36)', async () => {
      repo.findPlan.mockResolvedValue(row(STANDARD));
      await expectCode(
        service.assignPersonalPlan(OPS, ACCOUNT, dto),
        'VALIDATION_FAILED',
      );
      repo.findPlan.mockResolvedValue(row(PRO));
      await expectCode(
        service.assignPlan(OPS, ORG_ID, dto),
        'VALIDATION_FAILED',
      );
      await expectCode(
        service.assignPlan(OPS, SPACE_ID, dto),
        'ORGANIZATION_NOT_FOUND',
      );
      repo.findAccount.mockResolvedValue({
        id: ACCOUNT,
        name: 'Lê Quang Vinh',
        kind: 'ORG_ADMIN',
      });
      await expectCode(
        service.assignPersonalPlan(OPS, ACCOUNT, dto),
        'VALIDATION_FAILED',
      );
      repo.findAccount.mockResolvedValue(null);
      await expectCode(
        service.assignPersonalPlan(OPS, ACCOUNT, dto),
        'ACCOUNT_NOT_FOUND',
      );
      expect(repo.ensurePersonalSpace).not.toHaveBeenCalled();
      expect(repo.addSubscription).not.toHaveBeenCalled();
    });
  });
});
