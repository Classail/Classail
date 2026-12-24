import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { OrgPlanUsage, OrgSubscriptionView } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  OrgAdminPrismaRepository,
  planStateWhere,
} from './org-admin.prisma-repository';
import type {
  OrgAdminRepository,
  OrgDetailRow,
  OrgListRow,
} from './org-admin.repository';
import { OrgAdminService } from './org-admin.service';
import type { PlatformOrgQueryDto } from './platform-system.dto';
import type { PlansService } from './plans.service';

// F68: quản lý tổ chức ở mức hệ thống (RB-116). Repository và PlansService giả, không cần database.

const NOW = new Date('2026-12-07T03:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PLAN_ID = 'a0000000-0000-4000-8000-000000000002';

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

const listRow = (patch: Partial<OrgListRow> = {}): OrgListRow => ({
  id: ORG_ID,
  name: 'Khoa CNTT HCMUS',
  domain: 'hcmus.edu.vn',
  planId: PLAN_ID,
  planExpiresAt: null,
  suspendedAt: null,
  suspendReason: null,
  createdAt: new Date('2026-11-01T00:00:00.000Z'),
  plan: { name: 'Tiêu chuẩn', maxMembers: 200 },
  memberCount: 42,
  adminNames: ['Nguyễn Thị Hà'],
  ...patch,
});

const detailRow = (patch: Partial<OrgDetailRow> = {}): OrgDetailRow => ({
  ...listRow(),
  membersByRole: { ADMIN: 1, TEACHER: 5, LEARNER: 36 },
  classCount: 4,
  subjectCount: 2,
  activity30d: { liveSessions: 3, assignments: 6, attempts: 120 },
  auditLogs: [
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      actorId: OPS.id,
      action: 'org.plan_assign',
      targetId: ORG_ID,
      orgId: ORG_ID,
      at: new Date('2026-11-02T00:00:00.000Z'),
    },
  ],
  ...patch,
});

const usage: OrgPlanUsage = {
  planId: PLAN_ID,
  planName: 'Tiêu chuẩn',
  state: 'ACTIVE',
  expiresAt: null,
  graceEndsAt: null,
  limits: {
    maxMembers: 200,
    maxClasses: 50,
    maxConcurrentLive: 5,
    aiCallsPerMonth: 2000,
  },
  used: { members: 42, classes: 4, concurrentLive: 0, aiCallsThisMonth: 10 },
};

const subscriptions: OrgSubscriptionView[] = [
  {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    planId: PLAN_ID,
    planName: 'Tiêu chuẩn',
    startsAt: '2026-11-01T00:00:00.000Z',
    expiresAt: null,
    note: null,
    createdByName: null,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
];

function setup(detail: OrgDetailRow | null = detailRow()) {
  const repo = {
    list: jest.fn().mockResolvedValue({ items: [listRow()], total: 1 }),
    standardMaxMembers: jest.fn().mockResolvedValue(200),
    findDetail: jest.fn().mockResolvedValue(detail),
    setSuspended: jest.fn().mockResolvedValue(true),
  } satisfies jest.Mocked<OrgAdminRepository>;
  const plans = {
    usageOf: jest.fn().mockResolvedValue(usage),
    subscriptionsOf: jest.fn().mockResolvedValue(subscriptions),
  };
  const clock = { now: () => NOW };
  const events = { emit: jest.fn() };
  const service = new OrgAdminService(
    repo,
    plans as unknown as PlansService,
    clock as ClockService,
    events as unknown as EventEmitter2,
  );
  return { service, repo, plans, events };
}

const query = (patch: Partial<PlatformOrgQueryDto> = {}) =>
  ({ page: 1, pageSize: 20, ...patch }) as PlatformOrgQueryDto;

describe('OrgAdminService (F68, RB-116)', () => {
  it('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY', async () => {
    const { service, repo, events } = setup();
    const calls = [
      service.list(ORG_ADMIN, query()),
      service.get(ORG_ADMIN, ORG_ID),
      service.suspend(ORG_ADMIN, ORG_ID, { reason: 'Vi phạm' }),
      service.unsuspend(ORG_ADMIN, ORG_ID),
    ];
    for (const call of calls)
      await expect(call).rejects.toMatchObject({ code: 'PLATFORM_ADMIN_ONLY' });
    expect(repo.list).not.toHaveBeenCalled();
    expect(repo.setSuspended).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('danh sách lọc theo tên, tên miền, gói, trạng thái khoá, trạng thái gói', async () => {
    const { service, repo } = setup();
    const res = await service.list(
      OPS,
      query({
        q: 'hcmus',
        planId: PLAN_ID,
        status: 'SUSPENDED',
        planState: 'EXPIRING',
        page: 2,
        pageSize: 10,
      }),
    );
    expect(repo.list).toHaveBeenCalledWith({
      q: 'hcmus',
      planId: PLAN_ID,
      suspended: true,
      planState: 'EXPIRING',
      now: NOW,
      skip: 10,
      take: 10,
    });
    expect(res.meta).toEqual({ page: 2, pageSize: 10, total: 1 });
    expect(res.data[0]).toEqual({
      id: ORG_ID,
      name: 'Khoa CNTT HCMUS',
      domain: 'hcmus.edu.vn',
      planName: 'Tiêu chuẩn',
      planState: 'ACTIVE',
      planExpiresAt: null,
      memberCount: 42,
      maxMembers: 200,
      adminNames: ['Nguyễn Thị Hà'],
      status: 'ACTIVE',
      createdAt: '2026-11-01T00:00:00.000Z',
    });
    // Mọi tổ chức đều có gói: không cần hỏi hạn mức gói Tiêu chuẩn.
    expect(repo.standardMaxMembers).not.toHaveBeenCalled();

    await service.list(OPS, query({ status: 'ACTIVE' }));
    expect(repo.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ suspended: false, q: undefined }),
    );
    await service.list(OPS, query());
    expect(repo.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ suspended: undefined, planState: undefined }),
    );
  });

  it('tổ chức chưa gán gói dùng hạn mức gói Tiêu chuẩn; trạng thái gói và khoá tính theo giờ máy chủ', async () => {
    const { service, repo } = setup();
    repo.list.mockResolvedValue({
      items: [
        listRow({ planId: null, plan: null }),
        listRow({
          planExpiresAt: new Date(NOW.getTime() - 8 * DAY),
          suspendedAt: NOW,
          suspendReason: 'Vi phạm',
        }),
      ],
      total: 2,
    });
    repo.standardMaxMembers.mockResolvedValue(150);
    const res = await service.list(OPS, query());
    expect(res.data.map((o) => [o.planState, o.maxMembers, o.status])).toEqual([
      ['NONE', 150, 'ACTIVE'],
      ['READ_ONLY', 200, 'SUSPENDED'],
    ]);
  });

  it('chi tiết chỉ có số đếm, không có danh sách thành viên hay điểm', async () => {
    const { service, repo, plans } = setup();
    const res = await service.get(OPS, ORG_ID);
    expect(repo.findDetail).toHaveBeenCalledWith(
      ORG_ID,
      NOW,
      new Date(NOW.getTime() - 30 * DAY),
    );
    expect(plans.usageOf).toHaveBeenCalledWith(ORG_ID);
    expect(plans.subscriptionsOf).toHaveBeenCalledWith(ORG_ID);
    expect(res).toMatchObject({
      id: ORG_ID,
      membersByRole: { ADMIN: 1, TEACHER: 5, LEARNER: 36 },
      classCount: 4,
      subjectCount: 2,
      activity30d: { liveSessions: 3, assignments: 6, attempts: 120 },
      maxMembers: 200,
      usage,
      subscriptions,
      suspendedAt: null,
      suspendReason: null,
      auditLogs: [
        {
          id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          actorId: OPS.id,
          action: 'org.plan_assign',
          targetId: ORG_ID,
          orgId: ORG_ID,
          at: '2026-11-02T00:00:00.000Z',
        },
      ],
    });
    // Không có trường nào chứa danh sách thành viên, lớp hay điểm (RB-115).
    expect(Object.keys(res)).not.toEqual(
      expect.arrayContaining(['members', 'classes', 'scores']),
    );
  });

  it('khoá kèm lý do ghi suspendedAt và phát org.suspend', async () => {
    const { service, repo, events } = setup();
    repo.findDetail
      .mockResolvedValueOnce(detailRow())
      .mockResolvedValue(
        detailRow({ suspendedAt: NOW, suspendReason: 'Phát tán quiz lừa đảo' }),
      );
    const res = await service.suspend(OPS, ORG_ID, {
      reason: 'Phát tán quiz lừa đảo',
    });
    expect(repo.setSuspended).toHaveBeenCalledWith(
      ORG_ID,
      NOW,
      'Phát tán quiz lừa đảo',
    );
    expect(events.emit).toHaveBeenCalledTimes(1);
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: OPS.id,
      action: 'org.suspend',
      targetId: ORG_ID,
      orgId: ORG_ID,
    });
    expect(res).toMatchObject({
      status: 'SUSPENDED',
      suspendedAt: NOW.toISOString(),
      suspendReason: 'Phát tán quiz lừa đảo',
    });
  });

  it('khoá tổ chức đang khoá thì không ghi nhật ký lần hai', async () => {
    const { service, repo, events } = setup(
      detailRow({ suspendedAt: NOW, suspendReason: 'Lần trước' }),
    );
    const res = await service.suspend(OPS, ORG_ID, { reason: 'Lần sau' });
    expect(repo.setSuspended).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
    expect(res.suspendReason).toBe('Lần trước');

    // Quản trị khác vừa khoá giữa lúc đọc và ghi: repository trả false, không ghi nhật ký.
    const race = setup();
    race.repo.setSuspended.mockResolvedValue(false);
    await race.service.suspend(OPS, ORG_ID, { reason: 'Vi phạm' });
    expect(race.events.emit).not.toHaveBeenCalled();
  });

  it('mở khoá xoá suspendedAt, suspendReason và phát org.unsuspend', async () => {
    const { service, repo, events } = setup(
      detailRow({ suspendedAt: NOW, suspendReason: 'Vi phạm' }),
    );
    repo.findDetail
      .mockResolvedValueOnce(
        detailRow({ suspendedAt: NOW, suspendReason: 'Vi phạm' }),
      )
      .mockResolvedValue(detailRow());
    const res = await service.unsuspend(OPS, ORG_ID);
    expect(repo.setSuspended).toHaveBeenCalledWith(ORG_ID, null, null);
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: OPS.id,
      action: 'org.unsuspend',
      targetId: ORG_ID,
      orgId: ORG_ID,
    });
    expect(res).toMatchObject({
      status: 'ACTIVE',
      suspendedAt: null,
      suspendReason: null,
    });

    // Mở tổ chức không khoá: trả chi tiết, không ghi.
    const open = setup();
    await open.service.unsuspend(OPS, ORG_ID);
    expect(open.repo.setSuspended).not.toHaveBeenCalled();
    expect(open.events.emit).not.toHaveBeenCalled();
  });

  it('tổ chức không tồn tại thì ORGANIZATION_NOT_FOUND', async () => {
    const { service, repo, plans } = setup(null);
    for (const call of [
      service.get(OPS, ORG_ID),
      service.suspend(OPS, ORG_ID, { reason: 'Vi phạm' }),
      service.unsuspend(OPS, ORG_ID),
    ]) {
      const err = await call.catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AppError);
      expect(err).toMatchObject({ code: 'ORGANIZATION_NOT_FOUND' });
    }
    expect(repo.setSuspended).not.toHaveBeenCalled();
    expect(plans.usageOf).not.toHaveBeenCalled();
  });
});

describe('OrgAdminPrismaRepository (F68)', () => {
  it('planStateWhere khớp planStateOf ở các mốc ngày', () => {
    expect(planStateWhere('NONE', NOW)).toEqual({ planId: null });
    expect(planStateWhere('EXPIRING', NOW)).toEqual({
      planId: { not: null },
      planExpiresAt: { gt: NOW, lte: new Date(NOW.getTime() + 7 * DAY) },
    });
    expect(planStateWhere('GRACE', NOW)).toEqual({
      planId: { not: null },
      planExpiresAt: { gt: new Date(NOW.getTime() - 7 * DAY), lte: NOW },
    });
    expect(planStateWhere('READ_ONLY', NOW)).toEqual({
      planId: { not: null },
      planExpiresAt: { lte: new Date(NOW.getTime() - 7 * DAY) },
    });
    expect(planStateWhere('ACTIVE', NOW)).toEqual({
      planId: { not: null },
      OR: [
        { planExpiresAt: null },
        { planExpiresAt: { gt: new Date(NOW.getTime() + 7 * DAY) } },
      ],
    });
  });

  it('khoá, mở khoá ghi có điều kiện theo trạng thái hiện tại', async () => {
    const updateMany = jest
      .fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    const repo = new OrgAdminPrismaRepository({
      db: { organization: { updateMany } },
    } as unknown as PrismaService);
    await expect(repo.setSuspended(ORG_ID, NOW, 'Vi phạm')).resolves.toBe(true);
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: ORG_ID, kind: 'ENTERPRISE', suspendedAt: null },
      data: { suspendedAt: NOW, suspendReason: 'Vi phạm' },
    });
    await expect(repo.setSuspended(ORG_ID, null, null)).resolves.toBe(false);
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: ORG_ID, kind: 'ENTERPRISE', suspendedAt: { not: null } },
      data: { suspendedAt: null, suspendReason: null },
    });
  });

  it('danh sách tìm tên, tên miền không phân biệt hoa thường, mới tạo trước', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const repo = new OrgAdminPrismaRepository({
      db: { organization: { findMany, count } },
    } as unknown as PrismaService);
    await repo.list({
      q: 'HCMUS',
      suspended: false,
      now: NOW,
      skip: 0,
      take: 20,
    });
    const where = {
      AND: [
        { kind: 'ENTERPRISE' },
        {
          OR: [
            { name: { contains: 'HCMUS', mode: 'insensitive' } },
            { domain: { contains: 'HCMUS', mode: 'insensitive' } },
          ],
        },
        { suspendedAt: null },
      ],
    };
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: 0,
        take: 20,
      }),
    );
    expect(count).toHaveBeenCalledWith({ where });
  });
});
