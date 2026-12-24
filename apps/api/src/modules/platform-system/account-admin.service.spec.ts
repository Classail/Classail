import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthUser } from '../../common/auth/auth-user';
import { EVENTS } from '../../common/events';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import type {
  AccountAdminRepository,
  AccountDetailRow,
} from './account-admin.repository';
import { AccountAdminService } from './account-admin.service';
import type { PlatformAccountQueryDto } from './platform-system.dto';
import type { PlansService } from './plans.service';

// F70: quản lý và khoá tài khoản (RB-118). Repository và Supabase giả, không cần database.

const NOW = new Date('2026-12-07T03:00:00.000Z');
const CREATED = new Date('2026-11-01T01:00:00.000Z');
const SIGNED_IN = new Date('2026-12-06T08:30:00.000Z');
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
const HA_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const HCMUS_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MY_PLAN = { code: 'personal-pro', state: 'ACTIVE' };

function account(patch: Partial<AccountDetailRow> = {}): AccountDetailRow {
  return {
    id: HA_ID,
    kind: 'REGULAR',
    space: { suspendedAt: null, suspendReason: null },
    email: 'ha.nt@hcmus.edu.vn',
    name: 'Nguyễn Thu Hà',
    isPlatformAdmin: false,
    suspendedAt: null,
    suspendReason: null,
    deletedAt: null,
    createdAt: CREATED,
    memberships: [
      { orgId: HCMUS_ID, orgName: 'ĐH Khoa học Tự nhiên', role: 'TEACHER' },
    ],
    publicQuizCount: 3,
    reportCount: 2,
    auditLogs: [],
    ...patch,
  };
}

function setup(row: AccountDetailRow | null = account()) {
  let current = row;
  const repo: jest.Mocked<AccountAdminRepository> = {
    list: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    findDetail: jest.fn<Promise<AccountDetailRow | null>, [string]>(
      async () => current,
    ),
    setSuspended: jest.fn(
      async (_id: string, at: Date | null, reason: string | null) => {
        if (!current) return false;
        const was = current.suspendedAt !== null;
        if (at ? was : !was) return false;
        current = { ...current, suspendedAt: at, suspendReason: reason };
        return true;
      },
    ),
    setSpaceSuspended: jest.fn(
      async (_id: string, at: Date | null, reason: string | null) => {
        if (!current?.space) return false;
        const was = current.space.suspendedAt !== null;
        if (at ? was : !was) return false;
        current = {
          ...current,
          space: { suspendedAt: at, suspendReason: reason },
        };
        return true;
      },
    ),
  };
  const plans = {
    myPlan: jest.fn().mockResolvedValue(MY_PLAN),
    accountSubscriptions: jest.fn().mockResolvedValue([]),
  };
  const supabase = {
    setBanned: jest.fn().mockResolvedValue(undefined),
    lastSignInAt: jest.fn().mockResolvedValue(SIGNED_IN),
  };
  const clock = { now: () => NOW } as ClockService;
  const events = { emit: jest.fn() };
  const service = new AccountAdminService(
    repo,
    supabase as unknown as SupabaseAdminService,
    clock,
    events as unknown as EventEmitter2,
    plans as unknown as PlansService,
  );
  return { service, repo, supabase, events, plans };
}

const query = (patch: Partial<PlatformAccountQueryDto> = {}) =>
  ({ page: 1, pageSize: 20, ...patch }) as PlatformAccountQueryDto;

describe('AccountAdminService (F70, RB-118)', () => {
  let logError: jest.SpyInstance;
  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(() => logError.mockRestore());

  it('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY', async () => {
    const { service, repo, supabase } = setup();
    for (const call of [
      () => service.list(ORG_ADMIN, query()),
      () => service.get(ORG_ADMIN, HA_ID),
      () => service.suspend(ORG_ADMIN, HA_ID, { reason: 'Lừa đảo' }),
      () => service.unsuspend(ORG_ADMIN, HA_ID),
      () => service.suspendClasses(ORG_ADMIN, HA_ID, { reason: 'Spam' }),
      () => service.unsuspendClasses(ORG_ADMIN, HA_ID),
    ])
      await expect(call()).rejects.toMatchObject({
        code: 'PLATFORM_ADMIN_ONLY',
      });
    expect(repo.list).not.toHaveBeenCalled();
    expect(repo.setSuspended).not.toHaveBeenCalled();
    expect(repo.setSpaceSuspended).not.toHaveBeenCalled();
    expect(supabase.setBanned).not.toHaveBeenCalled();
  });

  it('tra cứu theo email, tên; lỗi Supabase thì lastSignInAt null', async () => {
    const { service, repo, supabase } = setup();
    const huy = account({
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      email: 'huy.pq@hcmus.edu.vn',
      name: 'Phạm Quang Huy',
      suspendedAt: NOW,
      suspendReason: 'Spam',
    });
    repo.list.mockResolvedValue({ items: [account(), huy], total: 42 });
    supabase.lastSignInAt
      .mockResolvedValueOnce(SIGNED_IN)
      .mockRejectedValueOnce(new Error('Supabase getUserById: down'));

    const page = await service.list(
      OPS,
      query({ q: 'hcmus', status: 'ACTIVE', page: 2, pageSize: 2 }),
    );

    expect(repo.list).toHaveBeenCalledWith({
      q: 'hcmus',
      status: 'ACTIVE',
      skip: 2,
      take: 2,
    });
    expect(page.meta).toEqual({ page: 2, pageSize: 2, total: 42 });
    expect(page.data).toEqual([
      {
        id: HA_ID,
        email: 'ha.nt@hcmus.edu.vn',
        name: 'Nguyễn Thu Hà',
        status: 'ACTIVE',
        isPlatformAdmin: false,
        createdAt: CREATED.toISOString(),
        lastSignInAt: SIGNED_IN.toISOString(),
        memberships: [
          {
            orgId: HCMUS_ID,
            orgName: 'ĐH Khoa học Tự nhiên',
            role: 'TEACHER',
          },
        ],
      },
      expect.objectContaining({ status: 'SUSPENDED', lastSignInAt: null }),
    ]);
    // Danh sách không lộ lý do khoá hay số đếm của chi tiết.
    expect(page.data[1]).not.toHaveProperty('suspendReason');
  });

  it('đọc lastSignInAt song song theo nhóm, không quá 10 lượt cùng lúc', async () => {
    const { service, repo, supabase } = setup();
    const rows = Array.from({ length: 25 }, (_, i) =>
      account({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }),
    );
    repo.list.mockResolvedValue({ items: rows, total: 25 });
    let running = 0;
    let peak = 0;
    supabase.lastSignInAt.mockImplementation(async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      return null;
    });
    const page = await service.list(OPS, query({ pageSize: 25 }));
    expect(page.data).toHaveLength(25);
    expect(supabase.lastSignInAt).toHaveBeenCalledTimes(25);
    expect(peak).toBeLessThanOrEqual(10);
    expect(page.data.map((a) => a.id)).toEqual(rows.map((r) => r.id));
  });

  it('chi tiết có tổ chức, vai trò, số quiz công khai, số báo cáo, nhật ký; tài khoản đã xoá hiện DELETED', async () => {
    const { service } = setup(
      account({
        auditLogs: [
          {
            id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
            actorId: OPS.id,
            action: 'account.suspend',
            targetId: HA_ID,
            orgId: null,
            at: NOW,
          },
        ],
      }),
    );
    const detail = await service.get(OPS, HA_ID);
    expect(detail).toMatchObject({
      status: 'ACTIVE',
      publicQuizCount: 3,
      reportCount: 2,
      suspendedAt: null,
      suspendReason: null,
      lastSignInAt: SIGNED_IN.toISOString(),
      auditLogs: [
        {
          action: 'account.suspend',
          actorId: OPS.id,
          targetId: HA_ID,
          orgId: null,
          at: NOW.toISOString(),
        },
      ],
    });

    const deleted = setup(account({ deletedAt: NOW }));
    await expect(deleted.service.get(OPS, HA_ID)).resolves.toMatchObject({
      status: 'DELETED',
    });
  });

  it('khoá ghi suspendedAt, cấm ở Supabase và phát account.suspend', async () => {
    const { service, repo, supabase, events } = setup();
    const detail = await service.suspend(OPS, HA_ID, {
      reason: 'Phát tán quiz lừa đảo',
    });
    expect(repo.setSuspended).toHaveBeenCalledWith(
      HA_ID,
      NOW,
      'Phát tán quiz lừa đảo',
    );
    expect(supabase.setBanned).toHaveBeenCalledWith(HA_ID, true);
    // Ghi database trước, gọi Supabase sau.
    expect(repo.setSuspended.mock.invocationCallOrder[0]).toBeLessThan(
      supabase.setBanned.mock.invocationCallOrder[0],
    );
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: OPS.id,
      action: 'account.suspend',
      targetId: HA_ID,
      orgId: null,
    });
    expect(detail).toMatchObject({
      status: 'SUSPENDED',
      suspendedAt: NOW.toISOString(),
      suspendReason: 'Phát tán quiz lừa đảo',
    });
  });

  it('khoá tài khoản đã khoá thì trả trạng thái hiện tại, gọi lại Supabase, không ghi nhật ký lần hai', async () => {
    const { service, supabase, events } = setup(
      account({ suspendedAt: CREATED, suspendReason: 'Spam' }),
    );
    const detail = await service.suspend(OPS, HA_ID, { reason: 'Lần hai' });
    expect(detail).toMatchObject({
      status: 'SUSPENDED',
      suspendReason: 'Spam',
    });
    expect(supabase.setBanned).toHaveBeenCalledWith(HA_ID, true);
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('không khoá được quản trị nền tảng hay chính mình', async () => {
    const admin = setup(account({ isPlatformAdmin: true }));
    await expect(
      admin.service.suspend(OPS, HA_ID, { reason: 'Thử' }),
    ).rejects.toMatchObject({ code: 'CANNOT_SUSPEND_PLATFORM_ADMIN' });
    expect(admin.repo.setSuspended).not.toHaveBeenCalled();
    expect(admin.supabase.setBanned).not.toHaveBeenCalled();

    const self = setup(account({ id: OPS.id }));
    await expect(
      self.service.suspend(OPS, OPS.id, { reason: 'Thử' }),
    ).rejects.toMatchObject({ code: 'CANNOT_SUSPEND_PLATFORM_ADMIN' });
    expect(self.repo.setSuspended).not.toHaveBeenCalled();
    expect(self.events.emit).not.toHaveBeenCalled();
  });

  it('Supabase lỗi khi khoá vẫn trả thành công và ghi log', async () => {
    const { service, supabase, events } = setup();
    supabase.setBanned.mockRejectedValue(
      new Error('Supabase updateUserById: down'),
    );
    await expect(
      service.suspend(OPS, HA_ID, { reason: 'Spam' }),
    ).resolves.toMatchObject({ status: 'SUSPENDED' });
    expect(logError).toHaveBeenCalledWith(expect.stringContaining(HA_ID));
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({ action: 'account.suspend' }),
    );
  });

  it('mở khoá bỏ cấm ở Supabase và phát account.unsuspend', async () => {
    const { service, repo, supabase, events } = setup(
      account({ suspendedAt: CREATED, suspendReason: 'Spam' }),
    );
    const detail = await service.unsuspend(OPS, HA_ID);
    expect(repo.setSuspended).toHaveBeenCalledWith(HA_ID, null, null);
    expect(supabase.setBanned).toHaveBeenCalledWith(HA_ID, false);
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: OPS.id,
      action: 'account.unsuspend',
      targetId: HA_ID,
      orgId: null,
    });
    expect(detail).toMatchObject({
      status: 'ACTIVE',
      suspendedAt: null,
      suspendReason: null,
    });
  });

  it('mở khoá tài khoản không bị khoá thì trả 200 trạng thái hiện tại, không ghi nhật ký', async () => {
    const { service, events } = setup();
    await expect(service.unsuspend(OPS, HA_ID)).resolves.toMatchObject({
      status: 'ACTIVE',
    });
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('tài khoản đã xoá hay không tồn tại thì ACCOUNT_NOT_FOUND', async () => {
    const missing = setup(null);
    await expect(missing.service.get(OPS, HA_ID)).rejects.toMatchObject({
      code: 'ACCOUNT_NOT_FOUND',
    });
    await expect(
      missing.service.suspend(OPS, HA_ID, { reason: 'Spam' }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });

    const deleted = setup(account({ deletedAt: NOW }));
    await expect(
      deleted.service.suspend(OPS, HA_ID, { reason: 'Spam' }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    await expect(deleted.service.unsuspend(OPS, HA_ID)).rejects.toMatchObject({
      code: 'ACCOUNT_NOT_FOUND',
    });
    expect(deleted.repo.setSuspended).not.toHaveBeenCalled();
    expect(deleted.supabase.setBanned).not.toHaveBeenCalled();
  });

  it('chi tiết kèm gói cá nhân; tài khoản quản trị tổ chức và đã xoá thì null (RB-125)', async () => {
    const regular = setup();
    await expect(regular.service.get(OPS, HA_ID)).resolves.toMatchObject({
      personal: {
        plan: MY_PLAN,
        subscriptions: [],
        space: { suspendedAt: null, suspendReason: null },
      },
    });
    const fresh = setup(account({ space: null }));
    await expect(fresh.service.get(OPS, HA_ID)).resolves.toMatchObject({
      personal: { plan: MY_PLAN, space: null },
    });
    for (const patch of [{ kind: 'ORG_ADMIN' as const }, { deletedAt: NOW }]) {
      const other = setup(account(patch));
      await expect(other.service.get(OPS, HA_ID)).resolves.toMatchObject({
        personal: null,
      });
      expect(other.plans.myPlan).not.toHaveBeenCalled();
    }
  });

  it('khoá lớp của tài khoản: không cấm đăng nhập, ghi nhật ký một lần (RB-124)', async () => {
    const { service, repo, supabase, events } = setup();
    const reason = 'Thu tiền người học';
    const locked = await service.suspendClasses(OPS, HA_ID, { reason });
    expect(repo.setSpaceSuspended).toHaveBeenCalledWith(HA_ID, NOW, reason);
    expect(locked).toMatchObject({
      status: 'ACTIVE',
      personal: {
        space: { suspendedAt: NOW.toISOString(), suspendReason: reason },
      },
    });
    await service.suspendClasses(OPS, HA_ID, { reason: 'Lần hai' });
    const opened = await service.unsuspendClasses(OPS, HA_ID);
    expect(opened.personal?.space).toEqual({
      suspendedAt: null,
      suspendReason: null,
    });
    expect(events.emit.mock.calls.map(([, e]) => e.action)).toEqual([
      'account.classes_suspend',
      'account.classes_unsuspend',
    ]);
    expect(supabase.setBanned).not.toHaveBeenCalled();
    expect(repo.setSuspended).not.toHaveBeenCalled();
  });

  it('tài khoản chưa tạo lớp thì ACCOUNT_HAS_NO_CLASSES', async () => {
    const { service, events } = setup(account({ space: null }));
    await expect(
      service.suspendClasses(OPS, HA_ID, { reason: 'Spam' }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_HAS_NO_CLASSES' });
    expect(events.emit).not.toHaveBeenCalled();
  });
});
