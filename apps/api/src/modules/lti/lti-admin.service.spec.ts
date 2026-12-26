import { once } from 'node:events';
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type RequestListener,
  type RequestOptions,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { PlansService } from '../platform-system/plans.service';
import { LtiAdminService } from './lti-admin.service';
import {
  fetchPublicHttps,
  isPublicAddress,
  isPublicHttpsUrl,
  type LtiToolKeys,
  type PublicFetchDeps,
} from './lti-tool';
import type { SaveLtiPlatformDto, SaveMyLtiPlatformDto } from './lti.dto';
import type {
  LtiPlatformAdminRow,
  LtiPlatformData,
  LtiRepository,
} from './lti.repository';

// Quản trị tích hợp LMS (F95): công tắc chung, thêm, sửa, tắt, xoá, xác minh LMS. LMS của tôi (F96): gói, hạn mức, địa chỉ
// công khai. Gọi an toàn tới địa chỉ người dùng khai báo (lti-tool.ts).

const ADMIN = { id: 'admin-1', isPlatformAdmin: true } as AuthUser;
const TEACHER = { id: 'teacher-1' } as AuthUser;
const NOW = new Date('2026-12-15T02:00:00.000Z');

const DTO: SaveLtiPlatformDto = {
  name: 'Moodle HCMUS',
  vendor: 'MOODLE',
  issuer: 'https://courses.fit.hcmus.edu.vn/',
  clientId: ' abc ',
  deploymentIds: ['1', ' 1 ', '2'],
  authUrl: 'https://courses.fit.hcmus.edu.vn/mod/lti/auth.php',
  tokenUrl: 'https://courses.fit.hcmus.edu.vn/mod/lti/token.php',
  jwksUrl: 'https://courses.fit.hcmus.edu.vn/mod/lti/certs.php',
  emailDomains: ['@HCMUS.edu.vn', 'hcmus.edu.vn'],
};

const { emailDomains: _, ...MINE } = DTO;
const MY_DTO: SaveMyLtiPlatformDto = {
  ...MINE,
  name: 'Moodle nhóm CSC10004',
  clientId: 'cua-toi',
};

function row(
  data: LtiPlatformData & { ownerId?: string },
  id = 'p1',
): LtiPlatformAdminRow {
  return {
    ...data,
    ownerId: data.ownerId ?? null,
    id,
    lastLaunchAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ownerName: data.ownerId ? 'Nguyễn Thu Hà' : null,
    linkedUsers: 2,
    resourceLinks: 1,
  };
}

function makeService() {
  const store: LtiPlatformAdminRow[] = [];
  const repo = {
    getFlag: jest.fn().mockResolvedValue(null),
    setFlag: jest.fn(async (_k: string, enabled: boolean) => ({
      enabled,
      updatedAt: NOW,
    })),
    listPlatforms: jest.fn(async () => store),
    findPlatform: jest.fn(
      async (id: string) => store.find((p) => p.id === id) ?? null,
    ),
    findPlatformByIssuerClient: jest.fn(
      async (issuer: string, clientId: string) =>
        store.find((p) => p.issuer === issuer && p.clientId === clientId) ??
        null,
    ),
    createPlatform: jest.fn(async (data: LtiPlatformData) => {
      const r = row(data, `p${store.length + 1}`);
      store.push(r);
      return r;
    }),
    listOwnedPlatforms: jest.fn(async (ownerId: string) =>
      store.filter((p) => p.ownerId === ownerId),
    ),
    createOwnedPlatform: jest.fn(
      async (data: LtiPlatformData & { ownerId: string }, max: number) => {
        if (store.filter((p) => p.ownerId === data.ownerId).length >= max)
          return null;
        const r = row(data, `p${store.length + 1}`);
        store.push(r);
        return r;
      },
    ),
    updatePlatform: jest.fn(
      async (id: string, data: Partial<LtiPlatformData>, _forget?: string) => {
        const i = store.findIndex((p) => p.id === id);
        store[i] = { ...store[i], ...data };
        return store[i];
      },
    ),
    deletePlatform: jest.fn(async (id: string) => {
      store.splice(
        store.findIndex((p) => p.id === id),
        1,
      );
    }),
  };
  const info = {
    launchUrl: 'https://api/lti/launch',
    loginUrl: 'https://api/lti/login',
    jwksUrl: 'https://api/lti/jwks',
    keyConfigured: true,
  };
  const keys = {
    config: {},
    info: () => info,
    infoFor: (key: { id: string } | null) => ({
      ...info,
      jwksUrl: key && `${info.jwksUrl}/${key.id}`,
    }),
    ownerKey: jest.fn(async (ownerId: string) => ({
      row: { id: `khoa-${ownerId}` },
    })),
  } as unknown as LtiToolKeys;
  const events = { emit: jest.fn() } as unknown as EventEmitter2 & {
    emit: jest.Mock;
  };
  const plans = {
    requireAccountFeature: jest.fn().mockResolvedValue(undefined),
    myPlan: jest
      .fn()
      .mockResolvedValue({ features: ['LMS'], limits: { maxLms: 3 } }),
  };
  const isPublicUrl = jest.fn(async (_url: string) => true);
  const service = new LtiAdminService(
    repo as unknown as LtiRepository,
    keys,
    events,
    plans as unknown as PlansService,
    { now: () => NOW } as ClockService,
    isPublicUrl,
  );
  return { service, repo, store, events, plans, isPublicUrl };
}

describe('LtiAdminService', () => {
  it('chỉ quản trị nền tảng: người khác nhận PLATFORM_ADMIN_ONLY', async () => {
    const { service } = makeService();
    await expect(service.state(TEACHER)).rejects.toMatchObject({
      code: 'PLATFORM_ADMIN_ONLY',
    });
    await expect(
      service.updateSettings(TEACHER, { enabled: true }),
    ).rejects.toBeInstanceOf(AppError);
    await expect(service.create(TEACHER, DTO)).rejects.toBeInstanceOf(AppError);
  });

  it('chưa có dòng công tắc: tắt; bật thì lưu, trả trạng thái mới, ghi nhật ký', async () => {
    const { service, repo, events } = makeService();
    await expect(service.state(ADMIN)).resolves.toMatchObject({
      enabled: false,
      updatedAt: null,
      tool: { keyConfigured: true },
      platforms: [],
    });
    repo.getFlag.mockResolvedValue({ enabled: true, updatedAt: NOW });
    await expect(
      service.updateSettings(ADMIN, { enabled: true }),
    ).resolves.toMatchObject({ enabled: true });
    expect(repo.setFlag).toHaveBeenCalledWith('lti', true, ADMIN.id);
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: ADMIN.id,
      action: 'lti.settings_update',
      targetId: null,
      orgId: null,
    });
  });

  it('thêm LMS: chuẩn hoá, bỏ trùng, mặc định bật và Đã xác minh; orgId của bản cũ bị bỏ qua', async () => {
    const { service, repo, events } = makeService();
    const view = await service.create(ADMIN, { ...DTO, orgId: 'o-1' });
    expect(repo.createPlatform).toHaveBeenCalledWith({
      name: 'Moodle HCMUS',
      vendor: 'MOODLE',
      issuer: 'https://courses.fit.hcmus.edu.vn',
      clientId: 'abc',
      deploymentIds: ['1', '2'],
      authUrl: DTO.authUrl,
      tokenUrl: DTO.tokenUrl,
      jwksUrl: DTO.jwksUrl,
      emailDomains: ['hcmus.edu.vn'],
      status: 'VERIFIED',
      verifiedAt: NOW,
      verifiedById: ADMIN.id,
      enabled: true,
      lockedAt: null,
      createdById: ADMIN.id,
    });
    expect(view).toMatchObject({
      id: 'p1',
      ownerName: null,
      status: 'VERIFIED',
      linkedUsers: 2,
    });
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({
        action: 'lti.platform_create',
        targetId: 'p1',
        orgId: null,
      }),
    );
  });

  it('trùng (Platform ID, Client ID): 409 LTI_PLATFORM_EXISTS; sửa chính nó thì được', async () => {
    const { service } = makeService();
    await service.create(ADMIN, DTO);
    await expect(service.create(ADMIN, DTO)).rejects.toMatchObject({
      code: 'LTI_PLATFORM_EXISTS',
    });
    await expect(
      service.update(ADMIN, 'p1', { ...DTO, name: 'Moodle khoa CNTT' }),
    ).resolves.toMatchObject({ name: 'Moodle khoa CNTT' });
  });

  it('database báo trùng lúc lưu (P2002, hai người lưu cùng lúc): cũng 409', async () => {
    const { service, repo } = makeService();
    repo.createPlatform.mockRejectedValueOnce(
      Object.assign(new Error('x'), { code: 'P2002' }),
    );
    await expect(service.create(ADMIN, DTO)).rejects.toMatchObject({
      code: 'LTI_PLATFORM_EXISTS',
    });
  });

  it('danh sách rỗng sau khi bỏ khoảng trắng: 400', async () => {
    const { service } = makeService();
    await expect(
      service.create(ADMIN, { ...DTO, deploymentIds: [' '] }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(
      service.create(ADMIN, { ...DTO, emailDomains: [] }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('tắt một LMS bằng PATCH enabled=false; LMS không tồn tại: 404', async () => {
    const { service } = makeService();
    await service.create(ADMIN, DTO);
    await expect(
      service.update(ADMIN, 'p1', { ...DTO, enabled: false }),
    ).resolves.toMatchObject({ enabled: false });
    await expect(service.update(ADMIN, 'p9', DTO)).rejects.toMatchObject({
      code: 'LTI_PLATFORM_NOT_FOUND',
    });
  });

  it('xoá LMS: xoá rồi ghi nhật ký; xoá LMS không tồn tại: 404', async () => {
    const { service, repo, events } = makeService();
    await service.create(ADMIN, DTO);
    await service.remove(ADMIN, 'p1');
    expect(repo.deletePlatform).toHaveBeenCalledWith('p1');
    expect(events.emit).toHaveBeenLastCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({
        action: 'lti.platform_delete',
        targetId: 'p1',
      }),
    );
    await expect(service.remove(ADMIN, 'p1')).rejects.toMatchObject({
      code: 'LTI_PLATFORM_NOT_FOUND',
    });
  });
});

describe('LMS của tôi (F96, RB-136)', () => {
  const HUY = { id: 'teacher-2' } as AuthUser;
  const refused = (code: string, field?: string) =>
    field
      ? { code, fieldErrors: [expect.objectContaining({ field })] }
      : { code };

  it('có gói: khai báo dùng được ngay ở mức Tự khai báo, chỉ mình thấy, ghi nhật ký (AC-69)', async () => {
    const { service, repo, events, plans } = makeService();
    const view = await service.createMine(TEACHER, MY_DTO);
    expect(plans.requireAccountFeature).toHaveBeenCalledWith(
      TEACHER.id,
      'LMS',
      true,
    );
    expect(repo.createOwnedPlatform).toHaveBeenCalledWith(
      expect.objectContaining({
        issuer: 'https://courses.fit.hcmus.edu.vn',
        status: 'SELF_DECLARED',
        emailDomains: [],
        ownerId: TEACHER.id,
        createdById: TEACHER.id,
        enabled: true,
      }),
      3,
    );
    expect(view).toMatchObject({ status: 'SELF_DECLARED', locked: false });
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({
        actorId: TEACHER.id,
        action: 'lti.platform_create',
      }),
    );
    await expect(service.myState(TEACHER)).resolves.toMatchObject({
      enabled: false,
      maxLms: 3,
      // Không phải địa chỉ khoá chung …/lti/jwks.
      tool: { jwksUrl: `https://api/lti/jwks/khoa-${TEACHER.id}` },
      platforms: [{ id: 'p1' }],
    });
    await expect(service.myState(HUY)).resolves.toMatchObject({
      platforms: [],
    });
  });

  it('gói Miễn phí bị từ chối (AC-70), maxLms là 0; tài khoản quản trị tổ chức bị từ chối', async () => {
    const { service, repo, plans } = makeService();
    plans.requireAccountFeature.mockRejectedValue(
      new AppError('PLAN_FEATURE_REQUIRED', 'x'),
    );
    plans.myPlan.mockResolvedValue({ features: [], limits: { maxLms: 0 } });
    await expect(service.createMine(TEACHER, MY_DTO)).rejects.toMatchObject(
      refused('PLAN_FEATURE_REQUIRED'),
    );
    expect(repo.createOwnedPlatform).not.toHaveBeenCalled();
    await expect(service.myState(TEACHER)).resolves.toMatchObject({
      maxLms: 0,
      tool: { jwksUrl: null },
    });
    await expect(
      service.myState({ id: 'x', kind: 'ORG_ADMIN' } as AuthUser),
    ).rejects.toMatchObject(refused('REGULAR_ACCOUNT_ONLY'));
  });

  it('đủ số LMS của gói: 422 PLAN_LIMIT_REACHED', async () => {
    const { service } = makeService();
    for (const n of [1, 2, 3])
      await service.createMine(TEACHER, { ...MY_DTO, clientId: `c${n}` });
    await expect(
      service.createMine(TEACHER, { ...MY_DTO, clientId: 'c4' }),
    ).rejects.toMatchObject(refused('PLAN_LIMIT_REACHED'));
  });

  it('địa chỉ không công khai (AC-72): từ chối, báo đúng ô', async () => {
    const { service, repo, isPublicUrl } = makeService();
    isPublicUrl.mockImplementation(async (url) => !url.endsWith('certs.php'));
    await expect(service.createMine(TEACHER, MY_DTO)).rejects.toMatchObject(
      refused('VALIDATION_FAILED', 'jwksUrl'),
    );
    expect(repo.createOwnedPlatform).not.toHaveBeenCalled();
  });

  it('LMS của người khác hay của đội vận hành: như không tồn tại', async () => {
    const { service } = makeService();
    await service.createMine(TEACHER, MY_DTO);
    await service.create(ADMIN, DTO);
    for (const id of ['p1', 'p2', 'p9']) {
      await expect(service.updateMine(HUY, id, MY_DTO)).rejects.toMatchObject(
        refused('LTI_PLATFORM_NOT_FOUND'),
      );
      await expect(service.removeMine(HUY, id)).rejects.toMatchObject(
        refused('LTI_PLATFORM_NOT_FOUND'),
      );
    }
  });

  it('hết gói: đổi tên, tắt, xoá được; sửa kết nối thì không', async () => {
    const { service, plans } = makeService();
    await service.createMine(TEACHER, MY_DTO);
    plans.requireAccountFeature.mockRejectedValue(
      new AppError('PLAN_FEATURE_REQUIRED', 'x'),
    );
    await expect(
      service.updateMine(TEACHER, 'p1', {
        ...MY_DTO,
        name: 'Tên mới',
        enabled: false,
      }),
    ).resolves.toMatchObject({ name: 'Tên mới', enabled: false });
    await expect(
      service.updateMine(TEACHER, 'p1', { ...MY_DTO, deploymentIds: ['9'] }),
    ).rejects.toMatchObject(refused('PLAN_FEATURE_REQUIRED'));
    await service.removeMine(TEACHER, 'p1');
    await expect(service.myState(TEACHER)).resolves.toMatchObject({
      platforms: [],
    });
  });

  it('đổi Platform ID xoá ghép người dùng và liên kết hoạt động; sửa ô khác thì giữ', async () => {
    const { service, repo } = makeService();
    await service.createMine(TEACHER, MY_DTO);
    await service.updateMine(TEACHER, 'p1', {
      ...MY_DTO,
      deploymentIds: ['7'],
    });
    expect(repo.updatePlatform.mock.lastCall?.[2]).toBeUndefined();
    const other = 'https://lms.fit.hcmus.edu.vn';
    await service.updateMine(TEACHER, 'p1', {
      ...MY_DTO,
      issuer: other,
      authUrl: `${other}/a`,
      tokenUrl: `${other}/t`,
      jwksUrl: `${other}/j`,
    });
    expect(repo.updatePlatform.mock.lastCall?.[2]).toBe('all');
  });

  it('đội vận hành xác minh: cần tên miền, xoá ghép cũ, ghi nhật ký; sửa kết nối thì về Tự khai báo', async () => {
    const { service, repo, store, events } = makeService();
    await service.createMine(TEACHER, MY_DTO);
    const asAdmin = { ...MY_DTO, status: 'VERIFIED' as const };
    await expect(
      service.update(ADMIN, 'p1', { ...asAdmin, emailDomains: [] }),
    ).rejects.toMatchObject(refused('VALIDATION_FAILED', 'emailDomains'));
    await expect(
      service.update(ADMIN, 'p1', {
        ...MY_DTO,
        emailDomains: ['hcmus.edu.vn'],
      }),
    ).rejects.toMatchObject(refused('VALIDATION_FAILED', 'emailDomains'));

    await expect(
      service.update(ADMIN, 'p1', {
        ...asAdmin,
        emailDomains: ['hcmus.edu.vn'],
      }),
    ).resolves.toMatchObject({
      status: 'VERIFIED',
      emailDomains: ['hcmus.edu.vn'],
      ownerName: 'Nguyễn Thu Hà',
    });
    expect(store[0]).toMatchObject({ verifiedById: ADMIN.id, verifiedAt: NOW });
    expect(repo.updatePlatform.mock.lastCall?.[2]).toBe('users');
    expect(events.emit).toHaveBeenLastCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({ action: 'lti.platform_verify' }),
    );

    await expect(
      service.updateMine(TEACHER, 'p1', { ...MY_DTO, name: 'Đổi tên' }),
    ).resolves.toMatchObject({ status: 'VERIFIED' });
    await expect(
      service.updateMine(TEACHER, 'p1', { ...MY_DTO, clientId: 'khac' }),
    ).resolves.toMatchObject({ status: 'SELF_DECLARED', verifiedAt: null });
    expect(store[0]).toMatchObject({ emailDomains: [], verifiedById: null });
  });

  it('đội vận hành tắt: người khai báo không tự bật, sửa hay xoá được tới khi được bật lại', async () => {
    const { service } = makeService();
    await service.createMine(TEACHER, MY_DTO);
    const off = { ...MY_DTO, emailDomains: [], enabled: false };
    await expect(service.update(ADMIN, 'p1', off)).resolves.toMatchObject({
      enabled: false,
    });
    await expect(service.myState(TEACHER)).resolves.toMatchObject({
      platforms: [{ locked: true, enabled: true }],
    });
    for (const attempt of [
      service.updateMine(TEACHER, 'p1', { ...MY_DTO, enabled: true }),
      service.removeMine(TEACHER, 'p1'),
    ])
      await expect(attempt).rejects.toMatchObject(
        refused('LTI_PLATFORM_LOCKED'),
      );
    await service.update(ADMIN, 'p1', { ...off, enabled: true });
    await expect(service.removeMine(TEACHER, 'p1')).resolves.toBeUndefined();
  });

  it('đội vận hành đổi sang LMS khác: không giữ liên kết của LMS cũ (SCRUM-404)', async () => {
    const { service, repo } = makeService();
    await service.create(ADMIN, DTO);
    const forgets = async (patch: Partial<SaveLtiPlatformDto>) => {
      await service.update(ADMIN, 'p1', { ...DTO, ...patch });
      return repo.updatePlatform.mock.lastCall?.[2];
    };
    // Không đổi nơi cấp danh tính: giữ hết, kể cả khi Platform ID chỉ khác dấu / cuối.
    await expect(
      forgets({
        name: 'Moodle khoa CNTT',
        issuer: 'https://courses.fit.hcmus.edu.vn',
        deploymentIds: ['7'],
        emailDomains: ['fit.hcmus.edu.vn'],
      }),
    ).resolves.toBeUndefined();
    await expect(forgets({ clientId: 'khac' })).resolves.toBe('users');
    await expect(
      forgets({ clientId: 'khac', jwksUrl: 'https://lms.hcmus.edu.vn/jwks' }),
    ).resolves.toBe('users');
    await expect(forgets({ issuer: 'https://lms.hcmus.edu.vn' })).resolves.toBe(
      'all',
    );
  });

  it('vừa xác minh vừa đổi Platform ID: xoá cả liên kết hoạt động (SCRUM-404)', async () => {
    const { service, repo } = makeService();
    await service.createMine(TEACHER, MY_DTO);
    await service.update(ADMIN, 'p1', {
      ...MY_DTO,
      issuer: 'https://lms.hcmus.edu.vn',
      status: 'VERIFIED',
      emailDomains: ['hcmus.edu.vn'],
    });
    expect(repo.updatePlatform.mock.lastCall?.[2]).toBe('all');
  });

  it('LMS đội vận hành khai báo không chuyển về Tự khai báo được', async () => {
    const { service } = makeService();
    const dto = { ...DTO, status: 'SELF_DECLARED' as const };
    await expect(service.create(ADMIN, dto)).rejects.toMatchObject(
      refused('VALIDATION_FAILED', 'status'),
    );
    await service.create(ADMIN, DTO);
    await expect(service.update(ADMIN, 'p1', dto)).rejects.toMatchObject(
      refused('VALIDATION_FAILED', 'status'),
    );
  });
});

describe('Địa chỉ người dùng khai báo (RISK-19, AC-72)', () => {
  it.each([
    ['1.1.1.1', true],
    ['172.15.0.1', true],
    ['2606:4700:4700::1111', true],
    ['127.0.0.1', false],
    ['10.1.2.3', false],
    ['172.31.255.1', false],
    ['192.168.1.1', false],
    ['169.254.169.254', false],
    ['100.64.0.1', false],
    ['0.0.0.0', false],
    ['224.0.0.1', false],
    ['::1', false],
    ['::ffff:127.0.0.1', false],
    ['64:ff9b::7f00:1', false],
    ['fe80::1', false],
    ['fd00::1', false],
    ['2002:7f00:1::', false],
    ['2001:db8::1', false],
    ['khong-phai-ip', false],
  ])('isPublicAddress(%s) = %s', (ip, expected) => {
    expect(isPublicAddress(ip)).toBe(expected);
  });

  const lookupOf =
    (...addresses: string[]): PublicFetchDeps['lookup'] =>
    async () =>
      addresses.map((address) => ({ address, family: 4 }));

  it.each([
    'http://1.1.1.1/x',
    'https://user:pass@1.1.1.1/x',
    'https://127.0.0.1/x',
    'https://2130706433/x',
    'https://0x7f.1/x',
    'https://[::1]/x',
    'https://[::ffff:10.0.0.1]/x',
    'ftp://1.1.1.1/x',
    'khong-phai-url',
  ])('isPublicHttpsUrl từ chối %s', async (url) => {
    await expect(
      isPublicHttpsUrl(url, { lookup: lookupOf('1.1.1.1') }),
    ).resolves.toBe(false);
  });

  it('tên miền trỏ vào trong, dù chỉ một địa chỉ, hay không tra được: từ chối', async () => {
    const url = 'https://lms.hcmus.edu.vn/x';
    const check = (lookup: PublicFetchDeps['lookup']) =>
      isPublicHttpsUrl(url, { lookup });
    await expect(check(lookupOf('1.1.1.1'))).resolves.toBe(true);
    await expect(check(lookupOf('10.0.0.5'))).resolves.toBe(false);
    await expect(check(lookupOf('1.1.1.1', '10.0.0.5'))).resolves.toBe(false);
    await expect(check(lookupOf())).resolves.toBe(false);
    await expect(
      check(async () => {
        throw new Error('ENOTFOUND');
      }),
    ).resolves.toBe(false);
  });

  /** https.request thay bằng http tới máy chủ cục bộ; địa chỉ mà hàm lookup trả cho kết nối được ghi lại. */
  async function withServer(
    handler: RequestListener,
    run: (deps: Partial<PublicFetchDeps>, connected: string[]) => Promise<void>,
  ) {
    const server = createServer(handler).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const connected: string[] = [];
    const request = ((
      url: URL,
      options: RequestOptions,
      cb: (res: IncomingMessage) => void,
    ) => {
      (options.lookup as unknown as (...args: unknown[]) => void)(
        url.hostname,
        { all: true },
        (_err: unknown, list: { address: string }[]) =>
          connected.push(...list.map((a) => a.address)),
      );
      const { lookup: _unused, ...rest } = options;
      return httpRequest(`http://127.0.0.1:${port}${url.pathname}`, rest, cb);
    }) as unknown as PublicFetchDeps['request'];
    try {
      await run({ request, lookup: lookupOf('1.1.1.1') }, connected);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }
  const URL_ = 'https://lms.hcmus.edu.vn/mod/lti/token.php';

  it('gửi đúng phương thức, header, nội dung tới địa chỉ vừa kiểm; trả thân phản hồi', async () => {
    await withServer(
      (req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          res.setHeader('content-type', 'application/json');
          res.end(
            JSON.stringify({ m: req.method, h: req.headers['x-a'], body }),
          );
        });
      },
      async (deps, connected) => {
        const res = await fetchPublicHttps(
          URL_,
          { method: 'POST', headers: { 'X-A': '1' }, body: 'a=b' },
          deps,
        );
        expect(await res.json()).toEqual({ m: 'POST', h: '1', body: 'a=b' });
        expect(connected).toEqual(['1.1.1.1']);
      },
    );
  });

  it('không theo chuyển hướng: trả nguyên 302, chỉ gọi một lần', async () => {
    let calls = 0;
    await withServer(
      (_req, res) => {
        calls++;
        res.writeHead(302, { location: 'http://169.254.169.254/' }).end();
      },
      async (deps) => {
        const res = await fetchPublicHttps(URL_, {}, deps);
        expect(res.status).toBe(302);
        expect(calls).toBe(1);
      },
    );
  });

  it('phản hồi quá lớn hay quá lâu: báo lỗi', async () => {
    await withServer(
      (_req, res) => void res.end('x'.repeat(5000)),
      async (deps) => {
        await expect(
          fetchPublicHttps(URL_, {}, { ...deps, maxBytes: 1000 }),
        ).rejects.toThrow();
      },
    );
    await withServer(
      () => undefined,
      async (deps) => {
        await expect(
          fetchPublicHttps(URL_, {}, { ...deps, timeoutMs: 50 }),
        ).rejects.toThrow();
      },
    );
  });

  it('địa chỉ nội bộ: không gọi', async () => {
    const request = jest.fn();
    await expect(
      fetchPublicHttps(
        URL_,
        {},
        {
          lookup: lookupOf('192.168.1.10'),
          request: request as unknown as PublicFetchDeps['request'],
        },
      ),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});
