import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import { LtiAdminService } from './lti-admin.service';
import type { LtiToolKeys } from './lti-tool';
import type { SaveLtiPlatformDto } from './lti.dto';
import type {
  LtiPlatformAdminRow,
  LtiPlatformData,
  LtiRepository,
} from './lti.repository';

// Quản trị tích hợp LMS (F95): công tắc chung, thêm, sửa, tắt, xoá LMS; chỉ quản trị nền tảng; ghi nhật ký.

const ADMIN = { id: 'admin-1', isPlatformAdmin: true } as AuthUser;
const TEACHER = { id: 'teacher-1' } as AuthUser;
const ORG = '0a000000-0000-4000-8000-000000000001';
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
  orgId: ORG,
};

function row(data: LtiPlatformData, id = 'p1'): LtiPlatformAdminRow {
  return {
    ...data,
    id,
    lastLaunchAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    orgName: data.orgId ? 'HCMUS' : null,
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
    updatePlatform: jest.fn(async (id: string, data: LtiPlatformData) => {
      const i = store.findIndex((p) => p.id === id);
      store[i] = { ...store[i], ...data };
      return store[i];
    }),
    deletePlatform: jest.fn(async (id: string) => {
      store.splice(
        store.findIndex((p) => p.id === id),
        1,
      );
    }),
    orgExists: jest.fn(async (id: string) => id === ORG),
  };
  const keys = {
    info: () => ({
      launchUrl: 'https://api/lti/launch',
      loginUrl: 'https://api/lti/login',
      jwksUrl: 'https://api/lti/jwks',
      keyConfigured: true,
    }),
  } as unknown as LtiToolKeys;
  const events = { emit: jest.fn() } as unknown as EventEmitter2 & {
    emit: jest.Mock;
  };
  const service = new LtiAdminService(
    repo as unknown as LtiRepository,
    keys,
    events,
  );
  return { service, repo, store, events };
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

  it('thêm LMS: chuẩn hoá Platform ID, Client ID, bỏ trùng deployment và tên miền, mặc định bật', async () => {
    const { service, repo, events } = makeService();
    const view = await service.create(ADMIN, DTO);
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
      orgId: ORG,
      enabled: true,
      createdById: ADMIN.id,
    });
    expect(view).toMatchObject({ id: 'p1', orgName: 'HCMUS', linkedUsers: 2 });
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({
        action: 'lti.platform_create',
        targetId: 'p1',
        orgId: ORG,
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

  it('tổ chức không tồn tại: 404; danh sách rỗng sau khi bỏ khoảng trắng: 400', async () => {
    const { service } = makeService();
    await expect(
      service.create(ADMIN, {
        ...DTO,
        orgId: '0a000000-0000-4000-8000-0000000000ff',
      }),
    ).rejects.toMatchObject({ code: 'ORGANIZATION_NOT_FOUND' });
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
