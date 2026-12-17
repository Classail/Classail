import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { EVENTS } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { SaveSystemNoticeDto } from './platform-system.dto';
import {
  SYSTEM_NOTICES_REPOSITORY,
  type NoticeRow,
  type SystemNoticesRepository,
} from './system-notices.repository';
import { noticeStateOf, SystemNoticesService } from './system-notices.service';

// F72: thông báo hệ thống (RB-120). Repository giả, không cần database.

const NOW = new Date('2026-12-10T08:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const NOTICE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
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
  memberships: [{ orgId: ORG_ID, role: 'ADMIN' }],
};

const row = (patch: Partial<NoticeRow> = {}): NoticeRow => ({
  id: NOTICE_ID,
  level: 'WARNING',
  textVi: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
  textEn: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
  startsAt: at(-1),
  endsAt: at(1),
  orgId: null,
  createdById: OPS.id,
  createdAt: at(-2),
  updatedAt: at(-2),
  removedAt: null,
  orgName: null,
  createdByName: 'Vận hành HCMUS',
  ...patch,
});

const dto = (patch: Partial<SaveSystemNoticeDto> = {}): SaveSystemNoticeDto =>
  Object.assign(
    {},
    {
      level: 'WARNING' as const,
      textVi: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
      textEn: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
      startsAt: at(1).toISOString(),
      endsAt: at(2).toISOString(),
    },
    patch,
  );

async function setup() {
  const repo: jest.Mocked<SystemNoticesRepository> = {
    list: jest.fn().mockResolvedValue([]),
    find: jest.fn().mockResolvedValue(row()),
    create: jest.fn().mockImplementation(async (d) => row({ ...d })),
    update: jest.fn().mockImplementation(async (id, d) => row({ id, ...d })),
    remove: jest
      .fn()
      .mockImplementation(async (id, removedAt) => row({ id, removedAt })),
    findActive: jest.fn().mockResolvedValue([]),
    orgExists: jest.fn().mockResolvedValue(true),
  };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      SystemNoticesService,
      { provide: SYSTEM_NOTICES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  return { service: moduleRef.get(SystemNoticesService), repo, events };
}

describe('SystemNoticesService (F72, RB-120)', () => {
  it('người không phải quản trị nền tảng nhận PLATFORM_ADMIN_ONLY khi quản lý thông báo', async () => {
    const { service, repo, events } = await setup();
    for (const call of [
      () => service.list(ORG_ADMIN),
      () => service.create(ORG_ADMIN, dto()),
      () => service.update(ORG_ADMIN, NOTICE_ID, dto()),
      () => service.remove(ORG_ADMIN, NOTICE_ID),
    ])
      await expect(call()).rejects.toMatchObject({
        code: 'PLATFORM_ADMIN_ONLY',
      });
    expect(repo.list).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.remove).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('endsAt không sau startsAt thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    for (const endsAt of [at(1).toISOString(), at(0).toISOString()])
      await expect(
        service.create(OPS, dto({ startsAt: at(1).toISOString(), endsAt })),
      ).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
        fieldErrors: [expect.objectContaining({ field: 'endsAt' })],
      });
    await expect(
      service.update(
        OPS,
        NOTICE_ID,
        dto({ startsAt: at(3).toISOString(), endsAt: at(2).toISOString() }),
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('orgId không tồn tại thì ORGANIZATION_NOT_FOUND', async () => {
    const { service, repo } = await setup();
    repo.orgExists.mockResolvedValue(false);
    await expect(
      service.create(OPS, dto({ orgId: ORG_ID })),
    ).rejects.toMatchObject({ code: 'ORGANIZATION_NOT_FOUND' });
    expect(repo.orgExists).toHaveBeenCalledWith(ORG_ID);
    expect(repo.create).not.toHaveBeenCalled();

    repo.orgExists.mockResolvedValue(true);
    const view = await service.create(OPS, dto({ orgId: ORG_ID }));
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: ORG_ID, createdById: OPS.id }),
    );
    expect(view.orgId).toBe(ORG_ID);
  });

  it('không gửi orgId hay gửi null thì thông báo cho mọi người, không kiểm tổ chức', async () => {
    const { service, repo } = await setup();
    await service.create(OPS, dto());
    await service.create(OPS, dto({ orgId: null }));
    expect(repo.orgExists).not.toHaveBeenCalled();
    expect(repo.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        orgId: null,
        startsAt: at(1),
        endsAt: at(2),
      }),
    );
  });

  it('trạng thái SCHEDULED, ACTIVE, ENDED, REMOVED theo giờ hiện tại', async () => {
    const base = { startsAt: at(0), endsAt: at(2), removedAt: null };
    expect(noticeStateOf(base, at(-0.5))).toBe('SCHEDULED');
    expect(noticeStateOf(base, at(0))).toBe('ACTIVE');
    expect(noticeStateOf(base, at(1.9))).toBe('ACTIVE');
    expect(noticeStateOf(base, at(2))).toBe('ENDED');
    expect(noticeStateOf({ ...base, removedAt: at(-1) }, at(1))).toBe(
      'REMOVED',
    );

    const { service, repo } = await setup();
    repo.list.mockResolvedValue([
      row({ id: '1', startsAt: at(1), endsAt: at(2) }),
      row({ id: '2' }),
      row({ id: '3', startsAt: at(-3), endsAt: at(-1) }),
      row({ id: '4', removedAt: at(-0.5) }),
    ]);
    const views = await service.list(OPS);
    expect(views.map((v) => v.state)).toEqual([
      'SCHEDULED',
      'ACTIVE',
      'ENDED',
      'REMOVED',
    ]);
    expect(views[1]).toEqual({
      id: '2',
      level: 'WARNING',
      textVi: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
      textEn: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
      startsAt: at(-1).toISOString(),
      endsAt: at(1).toISOString(),
      orgId: null,
      orgName: null,
      state: 'ACTIVE',
      createdByName: 'Vận hành HCMUS',
      createdAt: at(-2).toISOString(),
    });
  });

  it('không sửa được thông báo đã gỡ hay đã kết thúc', async () => {
    const { service, repo } = await setup();
    repo.find.mockResolvedValueOnce(row({ removedAt: at(-0.5) }));
    await expect(service.update(OPS, NOTICE_ID, dto())).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    repo.find.mockResolvedValueOnce(row({ startsAt: at(-3), endsAt: at(-1) }));
    await expect(service.update(OPS, NOTICE_ID, dto())).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(repo.update).not.toHaveBeenCalled();

    // Đang hiện hay chưa tới giờ thì sửa được.
    const view = await service.update(OPS, NOTICE_ID, dto({ level: 'INFO' }));
    expect(repo.update).toHaveBeenCalledWith(
      NOTICE_ID,
      expect.objectContaining({ level: 'INFO', orgId: null }),
    );
    expect(view.state).toBe('SCHEDULED');
  });

  it('thông báo không tồn tại thì NOTICE_NOT_FOUND', async () => {
    const { service, repo } = await setup();
    repo.find.mockResolvedValue(null);
    await expect(service.update(OPS, NOTICE_ID, dto())).rejects.toMatchObject({
      code: 'NOTICE_NOT_FOUND',
    });
    await expect(service.remove(OPS, NOTICE_ID)).rejects.toMatchObject({
      code: 'NOTICE_NOT_FOUND',
    });
  });

  it('gỡ ghi removedAt; gỡ lại thông báo đã gỡ thì trả nguyên, không ghi nhật ký lần hai', async () => {
    const { service, repo, events } = await setup();
    const view = await service.remove(OPS, NOTICE_ID);
    expect(repo.remove).toHaveBeenCalledWith(NOTICE_ID, NOW);
    expect(view.state).toBe('REMOVED');
    expect(events.emit).toHaveBeenCalledTimes(1);

    repo.find.mockResolvedValue(row({ removedAt: at(-1) }));
    const again = await service.remove(OPS, NOTICE_ID);
    expect(again.state).toBe('REMOVED');
    expect(repo.remove).toHaveBeenCalledTimes(1);
    expect(events.emit).toHaveBeenCalledTimes(1);
  });

  it('active trả thông báo chung và của tổ chức người gọi, khách chỉ thấy thông báo chung', async () => {
    const { service, repo } = await setup();
    repo.findActive.mockResolvedValue([row({ orgId: ORG_ID })]);

    const forMember = await service.active(ORG_ADMIN);
    expect(repo.findActive).toHaveBeenLastCalledWith(NOW, [ORG_ID]);
    expect(forMember).toEqual([
      {
        id: NOTICE_ID,
        level: 'WARNING',
        text: {
          vi: 'Classail bảo trì từ 22:00 đến 23:00 tối nay.',
          en: 'Classail will be under maintenance from 22:00 to 23:00 tonight.',
        },
        endsAt: at(1).toISOString(),
      },
    ]);

    await service.active(undefined);
    expect(repo.findActive).toHaveBeenLastCalledWith(NOW, []);
  });

  it('phát notice.create, notice.update, notice.remove', async () => {
    const { service, events } = await setup();
    const created = await service.create(OPS, dto({ orgId: ORG_ID }));
    await service.update(OPS, NOTICE_ID, dto());
    await service.remove(OPS, NOTICE_ID);
    expect(events.emit.mock.calls).toEqual([
      [
        EVENTS.auditAction,
        {
          actorId: OPS.id,
          action: 'notice.create',
          targetId: created.id,
          orgId: ORG_ID,
        },
      ],
      [
        EVENTS.auditAction,
        {
          actorId: OPS.id,
          action: 'notice.update',
          targetId: NOTICE_ID,
          orgId: null,
        },
      ],
      [
        EVENTS.auditAction,
        {
          actorId: OPS.id,
          action: 'notice.remove',
          targetId: NOTICE_ID,
          orgId: null,
        },
      ],
    ]);
  });
});
