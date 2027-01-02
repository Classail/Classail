import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import { assertTransition, canTransition } from '../../common/state-machine';
import { NodeEnv, validateEnv } from '../../config/env.validation';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { isInvitationExpired, normalizeOrgName } from './organizations.mapper';
import { OrganizationsPolicy } from './organizations.policy';
import {
  ORGANIZATIONS_REPOSITORY,
  type OrganizationsRepository,
} from './organizations.repository';
import {
  INVITATION_TTL_MS,
  MEMBER_TRANSITIONS,
  OrganizationsService,
} from './organizations.service';
import { OrganizationsPrismaRepository } from './organizations.prisma-repository';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';

// Mẫu unit test cho service: repository, email, Supabase, sự kiện là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong. Dữ liệu mẫu: HCMUS.

/** Cột ảnh đại diện của tài khoản chưa có ảnh (RB-150). */
const NO_AVATAR = {
  avatarChoice: 'PROVIDER' as const,
  avatarPreset: null,
  avatarImagePath: null,
  providerAvatarPath: null,
  providerAvatarCheckedAt: null,
};

const ORG_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_ORG_ID = '55555555-5555-4555-8555-555555555555';
const NOW = new Date('2026-11-07T08:00:00.000Z');

const YEN: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'ORG_ADMIN',
  email: 'yen.lh@hcmus.edu.vn',
  name: 'Lương Hải Yến',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'ADMIN' }],
};
const MINH: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'REGULAR',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Minh',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};

async function setup() {
  const repo: jest.Mocked<OrganizationsRepository> = {
    createWithAdmin: jest.fn(),
    listOrganizationNames: jest.fn().mockResolvedValue([]),
    findById: jest.fn(),
    update: jest.fn(),
    listMembers: jest.fn(),
    findMember: jest.fn(),
    findMemberByActivationTokenHash: jest.fn(),
    findMembersByEmails: jest.fn(),
    countJoinedAdmins: jest.fn(),
    findAccountsByEmails: jest.fn(),
    findAccountWithUsage: jest.fn(),
    upsertInvitation: jest.fn(),
    renewInvitation: jest.fn(),
    updateRole: jest.fn(),
    removeMember: jest.fn(),
    accept: jest.fn(),
    decline: jest.fn(),
    activate: jest.fn(),
    activateByVerifiedSession: jest.fn(),
    findMembersByEmailAcrossOrgs: jest.fn(),
    updateActivationToken: jest.fn(),
  };
  const supabase = {
    isConfigured: true,
    createUser: jest.fn().mockResolvedValue({ id: 'mock-auth-id' }),
    setPassword: jest.fn().mockResolvedValue(undefined),
    sendActivationEmail: jest.fn().mockResolvedValue('invite'),
  };
  // Gói của tổ chức (F69): mặc định cho tạo; test hạn mức đặt mockRejectedValue.
  const plans = {
    assertCanCreate: jest.fn().mockResolvedValue(undefined),
    usageOf: jest.fn(),
  };
  const events = { emit: jest.fn() };
  const clock = { now: jest.fn().mockReturnValue(NOW) };
  const moduleRef = await Test.createTestingModule({
    providers: [
      OrganizationsService,
      OrganizationsPolicy,
      { provide: ORGANIZATIONS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: clock },
      {
        provide: ConfigService,
        useValue: { get: () => 'http://localhost:3000' },
      },
      { provide: SupabaseAdminService, useValue: supabase },
      { provide: EventEmitter2, useValue: events },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  return {
    service: moduleRef.get(OrganizationsService),
    plans,
    policy: moduleRef.get(OrganizationsPolicy),
    repo,
    supabase,
    events,
    clock,
  };
}

describe('OrganizationsService', () => {
  it('khởi tạo được với các phụ thuộc giả', async () => {
    const { service } = await setup();
    expect(service).toBeInstanceOf(OrganizationsService);
  });

  describe('policy.assertAdminOf (mẫu đã làm)', () => {
    it('cho quản trị viên của tổ chức', async () => {
      const { policy } = await setup();
      expect(() => policy.assertAdminOf(YEN, ORG_ID)).not.toThrow();
    });

    it('chặn giảng viên và quản trị viên tổ chức khác (ADMIN_ACCOUNT_ONLY, RB-43)', async () => {
      const { policy } = await setup();
      expect(() => policy.assertAdminOf(MINH, ORG_ID)).toThrow(AppError);
      expect(() => policy.assertAdminOf(YEN, OTHER_ORG_ID)).toThrow(
        expect.objectContaining({ code: 'ADMIN_ACCOUNT_ONLY' }),
      );
    });
  });

  describe('MEMBER_TRANSITIONS (mẫu đã làm)', () => {
    it('cho kích hoạt, chấp nhận, từ chối, gửi lại và mời lại', () => {
      expect(canTransition(MEMBER_TRANSITIONS, 'INACTIVE', 'PENDING')).toBe(
        true,
      );
      expect(canTransition(MEMBER_TRANSITIONS, 'PENDING', 'JOINED')).toBe(true);
      expect(canTransition(MEMBER_TRANSITIONS, 'PENDING', 'DECLINED')).toBe(
        true,
      );
      expect(canTransition(MEMBER_TRANSITIONS, 'DECLINED', 'PENDING')).toBe(
        true,
      );
    });

    it('cho INACTIVE → JOINED để service dùng riêng cho dòng LEARNER có studentId; chặn các chuyển khác từ JOINED', () => {
      expect(canTransition(MEMBER_TRANSITIONS, 'INACTIVE', 'JOINED')).toBe(
        true,
      );
      expect(canTransition(MEMBER_TRANSITIONS, 'DECLINED', 'JOINED')).toBe(
        false,
      );
      expect(() =>
        assertTransition(
          MEMBER_TRANSITIONS,
          'JOINED',
          'PENDING',
          'INVITATION_ALREADY_ANSWERED',
        ),
      ).toThrow(
        expect.objectContaining({ code: 'INVITATION_ALREADY_ANSWERED' }),
      );
    });
  });

  describe('normalizeOrgName', () => {
    it('NFC, bỏ khoảng trắng đầu cuối, gộp khoảng trắng, chữ thường', () => {
      expect(normalizeOrgName('  Trường  ĐH\tKHTN ')).toBe('trường đh khtn');
      expect(normalizeOrgName('Trường'.normalize('NFD'))).toBe(
        normalizeOrgName('trường'),
      );
    });
  });

  describe('isInvitationExpired (mẫu đã làm)', () => {
    const past = new Date(NOW.getTime() - 1);
    const future = new Date(NOW.getTime() + INVITATION_TTL_MS);

    it('lời mời chưa trả lời quá hạn theo giờ máy chủ là hết hạn (RB-32)', () => {
      expect(
        isInvitationExpired({ status: 'PENDING', expiresAt: past }, NOW),
      ).toBe(true);
      expect(
        isInvitationExpired({ status: 'INACTIVE', expiresAt: past }, NOW),
      ).toBe(true);
      expect(
        isInvitationExpired({ status: 'PENDING', expiresAt: future }, NOW),
      ).toBe(false);
    });

    it('thành viên đã tham gia hay đã từ chối không bao giờ hết hạn', () => {
      expect(
        isInvitationExpired({ status: 'JOINED', expiresAt: past }, NOW),
      ).toBe(false);
      expect(
        isInvitationExpired({ status: 'DECLINED', expiresAt: past }, NOW),
      ).toBe(false);
    });
  });

  const mockOrg = (patch = {}) => ({
    id: ORG_ID,
    name: 'ĐH KHTN',
    domain: 'hcmus.edu.vn',
    plan: 'enterprise',
    maxMembers: 200,
    planId: null,
    planExpiresAt: null,
    kind: 'ENTERPRISE' as const,
    ownerId: null,
    suspendedAt: null,
    suspendReason: null,
    ...NO_AVATAR,
    createdAt: NOW,
    updatedAt: NOW,
    _count: { members: 1 },
    ...patch,
  });

  const mockMember = (patch = {}) => ({
    id: 'm1',
    orgId: ORG_ID,
    accountId: MINH.id,
    email: MINH.email,
    name: MINH.name,
    role: 'TEACHER' as const,
    status: 'JOINED' as const,
    removedAt: null,
    studentId: null,
    invitedById: YEN.id,
    invitedAt: NOW,
    expiresAt: new Date(NOW.getTime() + INVITATION_TTL_MS),
    respondedAt: NOW,
    activationTokenHash: null,
    activationSentAt: null,
    activationSendCount: 0,
    org: { id: ORG_ID, name: 'ĐH KHTN' },
    invitedBy: { name: YEN.name },
    ...patch,
  });

  const mockAccountUsage = (patch = {}) => ({
    id: MINH.id,
    kind: 'REGULAR' as const,
    email: MINH.email,
    name: MINH.name,
    activeOrgId: ORG_ID,
    termsVersion: null,
    termsAcceptedAt: null,
    deletedAt: null,
    theme: 'SYSTEM' as const,
    locale: 'VI' as const,
    isPlatformAdmin: false,
    suspendedAt: null,
    suspendReason: null,
    ...NO_AVATAR,
    createdAt: NOW,
    updatedAt: NOW,
    memberships: [],
    _count: {
      quizzes: 0,
      classesOwned: 0,
      classMemberships: 0,
      assignmentsOwned: 0,
      assignmentsGiven: 0,
      attempts: 0,
      liveSessions: 0,
    },
    ...patch,
  });

  describe('create', () => {
    it('tạo tổ chức, dòng ADMIN JOINED cho người gọi và đặt activeOrgId (BR-ORG-01)', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ id: YEN.id, memberships: [] }),
      );
      repo.createWithAdmin.mockResolvedValue(mockOrg());
      const res = await service.create(YEN, {
        name: 'ĐH KHTN',
        domain: 'hcmus.edu.vn',
      });
      expect(repo.createWithAdmin).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'ĐH KHTN',
          domain: 'hcmus.edu.vn',
          admin: { id: YEN.id, email: YEN.email, name: YEN.name },
        }),
      );
      expect(res.id).toBe(ORG_ID);
      expect(res.plan).toBe('enterprise');
      expect(res.maxMembers).toBe(200);
      expect(res.memberCount).toBe(1);
    });

    it('chặn tài khoản đã soạn quiz, dạy hoặc học (ACCOUNT_IN_USE, RB-44)', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ id: MINH.id, _count: { quizzes: 1 } }),
      );
      await expect(
        service.create(MINH, { name: 'ĐH Mới' }),
      ).rejects.toMatchObject({
        code: 'ACCOUNT_IN_USE',
      });
    });

    it('cho tài khoản quản trị của tổ chức khác đăng ký thêm', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({
          id: YEN.id,
          memberships: [
            { orgId: OTHER_ORG_ID, role: 'ADMIN', status: 'JOINED' },
          ],
        }),
      );
      repo.createWithAdmin.mockResolvedValue(mockOrg({ id: 'new-org' }));
      const res = await service.create(YEN, { name: 'Tổ chức thứ hai' });
      expect(res.id).toBe('new-org');
    });

    it('domain rỗng thành null, có giá trị thì chữ thường', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ id: YEN.id }),
      );
      repo.createWithAdmin.mockResolvedValue(mockOrg());
      await service.create(YEN, {
        name: 'ĐH KHTN',
        domain: '  HCMUS.EDU.VN  ',
      });
      expect(repo.createWithAdmin).toHaveBeenCalledWith(
        expect.objectContaining({ domain: 'hcmus.edu.vn' }),
      );

      await service.create(YEN, { name: 'ĐH KHTN', domain: '   ' });
      expect(repo.createWithAdmin).toHaveBeenCalledWith(
        expect.objectContaining({ domain: null }),
      );
    });

    it('chặn tên trùng tổ chức đã có sau khi chuẩn hoá (ORG_NAME_EXISTS 409, BR-ORG-01)', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ id: YEN.id, memberships: [] }),
      );
      repo.listOrganizationNames.mockResolvedValue([
        {
          id: OTHER_ORG_ID,
          name: 'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM',
        },
      ]);
      for (const name of [
        'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM',
        '  trường đại học   khoa học tự nhiên, đhqg tp.hcm ',
        // Chữ tổ hợp (NFD) của cùng tên: gõ bằng bộ gõ khác vẫn bị chặn.
        'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM'.normalize('NFD'),
      ]) {
        await expect(service.create(YEN, { name })).rejects.toMatchObject({
          code: 'ORG_NAME_EXISTS',
          status: 409,
          fieldErrors: [expect.objectContaining({ field: 'name' })],
        });
      }
      expect(repo.createWithAdmin).not.toHaveBeenCalled();
    });

    it('cho tên khác tên đã có', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ id: YEN.id, memberships: [] }),
      );
      repo.listOrganizationNames.mockResolvedValue([
        { id: OTHER_ORG_ID, name: 'Trường Đại học Khoa học Tự nhiên' },
      ]);
      repo.createWithAdmin.mockResolvedValue(mockOrg());
      await service.create(YEN, {
        name: 'Khoa Công nghệ Thông tin, Trường Đại học Khoa học Tự nhiên',
      });
      expect(repo.createWithAdmin).toHaveBeenCalledTimes(1);
    });

    it('trả ACCOUNT_NOT_FOUND khi không có dòng accounts', async () => {
      const { service, repo } = await setup();
      repo.findAccountWithUsage.mockResolvedValue(null);
      await expect(
        service.create(YEN, { name: 'ĐH KHTN' }),
      ).rejects.toMatchObject({
        code: 'ACCOUNT_NOT_FOUND',
      });
    });
  });

  describe('get và update', () => {
    it('chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY)', async () => {
      const { service } = await setup();
      await expect(service.get(MINH, ORG_ID)).rejects.toMatchObject({
        code: 'ADMIN_ACCOUNT_ONLY',
      });
      await expect(
        service.update(MINH, ORG_ID, { name: 'Tên mới' }),
      ).rejects.toMatchObject({
        code: 'ADMIN_ACCOUNT_ONLY',
      });
    });

    it('trả ORGANIZATION_NOT_FOUND khi không có tổ chức', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(service.get(YEN, ORG_ID)).rejects.toMatchObject({
        code: 'ORGANIZATION_NOT_FOUND',
      });
    });

    it('gói và mức đã dùng: chỉ quản trị tổ chức, lấy từ PlansService.usageOf (RB-117)', async () => {
      const { service, plans } = await setup();
      const usage = {
        planId: 'a0000000-0000-4000-8000-000000000002',
        planName: 'Tiêu chuẩn',
        state: 'GRACE' as const,
        expiresAt: '2026-12-05T00:00:00.000Z',
        graceEndsAt: '2026-12-12T00:00:00.000Z',
        limits: {
          maxMembers: 200,
          maxClasses: 50,
          maxConcurrentLive: 5,
          aiCallsPerMonth: 2000,
        },
        used: {
          members: 12,
          classes: 3,
          concurrentLive: 0,
          aiCallsThisMonth: 0,
        },
      };
      plans.usageOf.mockResolvedValue(usage);
      await expect(service.plan(YEN, ORG_ID)).resolves.toEqual(usage);
      expect(plans.usageOf).toHaveBeenCalledWith(ORG_ID);

      plans.usageOf.mockClear();
      await expect(service.plan(MINH, ORG_ID)).rejects.toMatchObject({
        code: 'ADMIN_ACCOUNT_ONLY',
      });
      expect(plans.usageOf).not.toHaveBeenCalled();
    });

    it('memberCount chỉ đếm thành viên JOINED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg({ _count: { members: 5 } }));
      const res = await service.get(YEN, ORG_ID);
      expect(res.memberCount).toBe(5);
    });

    it('đổi tên trùng tổ chức khác thì ORG_NAME_EXISTS, giữ tên của chính mình thì được (BR-ORG-01)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.listOrganizationNames.mockResolvedValue([
        { id: ORG_ID, name: 'ĐH KHTN' },
        { id: OTHER_ORG_ID, name: 'Khoa CNTT, ĐH KHTN' },
      ]);
      await expect(
        service.update(YEN, ORG_ID, { name: 'khoa cntt,  đh khtn' }),
      ).rejects.toMatchObject({ code: 'ORG_NAME_EXISTS' });
      expect(repo.update).not.toHaveBeenCalled();

      repo.update.mockResolvedValue(mockOrg({ name: 'Đh Khtn' }));
      await service.update(YEN, ORG_ID, { name: 'Đh Khtn' });
      expect(repo.update).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({ name: 'Đh Khtn' }),
      );
    });

    it('chỉ sửa tên miền thì không kiểm tra tên', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.update.mockResolvedValue(mockOrg());
      await service.update(YEN, ORG_ID, { domain: 'hcmus.edu.vn' });
      expect(repo.listOrganizationNames).not.toHaveBeenCalled();
    });

    it('chỉ ghi trường có trong dto; domain null hoặc rỗng thì xoá tên miền', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.update.mockResolvedValue(mockOrg({ domain: null }));
      await service.update(YEN, ORG_ID, { domain: '   ' });
      expect(repo.update).toHaveBeenCalledWith(ORG_ID, { domain: null });
    });
  });

  describe('listMembers', () => {
    it('chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY, RB-43)', async () => {
      const { service } = await setup();
      await expect(service.listMembers(MINH, ORG_ID, {})).rejects.toMatchObject(
        { code: 'ADMIN_ACCOUNT_ONLY' },
      );
    });

    it('gồm mọi trạng thái, lọc role, status, q (BR-ORG-03)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.listMembers.mockResolvedValue({ items: [mockMember()], total: 1 });
      const res = await service.listMembers(YEN, ORG_ID, {
        role: 'TEACHER',
        q: 'Minh',
      });
      expect(repo.listMembers).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: ORG_ID,
          role: 'TEACHER',
          q: 'Minh',
        }),
      );
      expect(res.data).toHaveLength(1);
    });

    it('mặc định sắp invitedAt giảm dần, sort lạ thì dùng mặc định', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.listMembers.mockResolvedValue({ items: [], total: 0 });
      await service.listMembers(YEN, ORG_ID, {});
      expect(repo.listMembers).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { invitedAt: 'desc' },
        }),
      );
    });

    it('đánh dấu expired cho PENDING, INACTIVE quá hạn theo clock.now() (RB-32)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      const expiredMember = mockMember({
        status: 'PENDING',
        expiresAt: new Date(NOW.getTime() - 1000),
      });
      repo.listMembers.mockResolvedValue({ items: [expiredMember], total: 1 });
      const res = await service.listMembers(YEN, ORG_ID, {});
      expect(res.data[0].expired).toBe(true);
    });
  });

  describe('changeMemberRole', () => {
    it('chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY, RB-43)', async () => {
      const { service } = await setup();
      await expect(
        service.changeMemberRole(MINH, ORG_ID, 'm1', { role: 'LEARNER' }),
      ).rejects.toMatchObject({ code: 'ADMIN_ACCOUNT_ONLY' });
    });

    it('đổi giữa Giảng viên và Người học, kể cả lời mời chưa trả lời (RB-44)', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ role: 'TEACHER', status: 'PENDING' }),
      );
      repo.updateRole.mockResolvedValue(
        mockMember({ role: 'LEARNER', status: 'PENDING' }),
      );
      const res = await service.changeMemberRole(YEN, ORG_ID, 'm1', {
        role: 'LEARNER',
      });
      expect(repo.updateRole).toHaveBeenCalledWith('m1', 'LEARNER');
      expect(res.role).toBe('LEARNER');
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: YEN.id,
        action: 'org.member_role_change',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('không đổi vai trò của dòng ADMIN (ROLE_CHANGE_NOT_ALLOWED)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ role: 'ADMIN' }));
      await expect(
        service.changeMemberRole(YEN, ORG_ID, 'm1', { role: 'LEARNER' }),
      ).rejects.toMatchObject({ code: 'ROLE_CHANGE_NOT_ALLOWED' });
    });

    it('trả MEMBER_NOT_FOUND khi dòng thuộc tổ chức khác', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ orgId: OTHER_ORG_ID }));
      await expect(
        service.changeMemberRole(YEN, ORG_ID, 'm1', { role: 'LEARNER' }),
      ).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    });

    it('cùng vai trò thì trả nguyên, không ghi', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ role: 'TEACHER' }));
      const res = await service.changeMemberRole(YEN, ORG_ID, 'm1', {
        role: 'TEACHER',
      });
      expect(repo.updateRole).not.toHaveBeenCalled();
      expect(res.role).toBe('TEACHER');
    });
  });

  describe('removeMember', () => {
    it('chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY, RB-43)', async () => {
      const { service } = await setup();
      await expect(
        service.removeMember(MINH, ORG_ID, 'm1'),
      ).rejects.toMatchObject({ code: 'ADMIN_ACCOUNT_ONLY' });
    });

    type RemoveCheck = NonNullable<
      Parameters<OrganizationsRepository['removeMember']>[2]
    >;
    /** Giả lập repository: chạy hàm kiểm tra với dòng hiện tại và số quản trị viên đọc trong giao dịch. */
    const removeWithAdmins =
      (adminCount: number): OrganizationsRepository['removeMember'] =>
      async (member, _at, assertCanRemove) => {
        assertCanRemove?.(
          member as unknown as Parameters<RemoveCheck>[0],
          adminCount,
        );
      };

    it('không loại quản trị viên đã tham gia cuối cùng (LAST_ADMIN, RB-44)', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ role: 'ADMIN', status: 'JOINED' }),
      );
      repo.removeMember.mockImplementation(removeWithAdmins(1));
      await expect(
        service.removeMember(YEN, ORG_ID, 'm1'),
      ).rejects.toMatchObject({
        code: 'LAST_ADMIN',
      });
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('đếm quản trị viên trong giao dịch của repository, không đếm trước ở ngoài (SCRUM-288)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ role: 'ADMIN', status: 'JOINED' }),
      );
      await service.removeMember(YEN, ORG_ID, 'm1');
      expect(repo.countJoinedAdmins).not.toHaveBeenCalled();
      expect(repo.removeMember).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'm1' }),
        NOW,
        expect.any(Function),
      );
    });

    it('quản trị viên tự loại mình được khi còn quản trị viên khác', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ role: 'ADMIN', status: 'JOINED' }),
      );
      repo.removeMember.mockImplementation(removeWithAdmins(2));
      await expect(
        service.removeMember(YEN, ORG_ID, 'm1'),
      ).resolves.not.toThrow();
      expect(repo.removeMember).toHaveBeenCalled();
    });

    it('ghi mốc loại, bỏ activeOrgId, giữ MSSV, lớp và kết quả (RB-34, DR-11)', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(mockMember());
      repo.removeMember.mockImplementation(removeWithAdmins(1));
      await service.removeMember(YEN, ORG_ID, 'm1');
      expect(repo.removeMember).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'm1' }),
        NOW,
        expect.any(Function),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: YEN.id,
        action: 'org.member_remove',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('trả MEMBER_NOT_FOUND khi dòng thuộc tổ chức khác', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ orgId: OTHER_ORG_ID }));
      await expect(
        service.removeMember(YEN, ORG_ID, 'm1'),
      ).rejects.toMatchObject({
        code: 'MEMBER_NOT_FOUND',
      });
    });
  });

  describe('previewInvitations và invite', () => {
    it('gửi 3 email gồm 1 sai định dạng, 1 đã có tài khoản, 1 chưa có: chỉ 2 email hợp lệ được gửi, xem trước đúng TH1/TH2 (BR-ORG-02)', async () => {
      const { service, repo, supabase } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          id: 'existing-id',
          email: 'existing@hcmus.edu.vn',
          name: 'Đã có tài khoản',
          memberships: [],
        }),
      ]);
      supabase.createUser.mockResolvedValue({ id: 'new-auth-id' });
      repo.upsertInvitation.mockImplementation(async (data) =>
        mockMember({
          email: data.email,
          status: data.status,
          accountId: data.accountId,
        }),
      );

      const previewRes = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['invalid-format', 'existing@hcmus.edu.vn', 'new@hcmus.edu.vn'],
        role: 'TEACHER',
      });

      expect(previewRes.items).toEqual([
        { email: 'invalid-format', outcome: 'INVALID' },
        { email: 'existing@hcmus.edu.vn', outcome: 'TH1' },
        { email: 'new@hcmus.edu.vn', outcome: 'TH2' },
      ]);
      expect(previewRes.sent).toBe(2);
      expect(previewRes.skipped).toBe(1);

      const inviteRes = await service.invite(YEN, ORG_ID, {
        emails: ['invalid-format', 'existing@hcmus.edu.vn', 'new@hcmus.edu.vn'],
        role: 'TEACHER',
      });

      expect(inviteRes.sent).toBe(2);
      expect(inviteRes.skipped).toBe(1);
      expect(supabase.createUser).toHaveBeenCalledTimes(1);
      expect(supabase.createUser).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'new@hcmus.edu.vn' }),
      );
    });

    it('kiểm hạn mức gói với số lời mời sẽ gửi; vượt thì ORG_MEMBER_LIMIT, không gửi email nào (RB-117)', async () => {
      const { service, repo, supabase, plans } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          id: 'existing-id',
          email: 'existing@hcmus.edu.vn',
          memberships: [],
        }),
      ]);
      plans.assertCanCreate.mockRejectedValueOnce(
        new AppError(
          'ORG_MEMBER_LIMIT',
          'Gói Tiêu chuẩn cho tối đa 200 thành viên.',
        ),
      );
      await expect(
        service.invite(YEN, ORG_ID, {
          emails: [
            'invalid-format',
            'existing@hcmus.edu.vn',
            'new@hcmus.edu.vn',
          ],
          role: 'TEACHER',
        }),
      ).rejects.toMatchObject({ code: 'ORG_MEMBER_LIMIT' });
      // Email sai định dạng không tính; TH1 và TH2 tính.
      expect(plans.assertCanCreate).toHaveBeenCalledWith(ORG_ID, 'member', 2);
      expect(repo.upsertInvitation).not.toHaveBeenCalled();
      expect(supabase.createUser).not.toHaveBeenCalled();
    });

    it('phân loại INVALID, SKIP, BUSY, ADMIN, TH1, TH2 theo thứ tự nhập (BR-ORG-02)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          email: 'admin@hcmus.edu.vn',
          kind: 'ORG_ADMIN',
          memberships: [{ orgId: ORG_ID, role: 'ADMIN', status: 'JOINED' }],
        }),
        mockAccountUsage({
          email: 'teacher@hcmus.edu.vn',
          memberships: [{ orgId: ORG_ID, role: 'TEACHER', status: 'JOINED' }],
        }),
      ]);

      const res = await service.previewInvitations(YEN, ORG_ID, {
        emails: [
          'invalid-email',
          'teacher@hcmus.edu.vn',
          'admin@hcmus.edu.vn',
          'newuser@hcmus.edu.vn',
        ],
        role: 'ADMIN',
      });

      expect(res.items.map((i) => i.outcome)).toEqual([
        'INVALID',
        'BUSY',
        'TH1',
        'TH2',
      ]);
    });

    it('email trùng trong cùng yêu cầu thì lần sau là SKIP', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([]);

      const res = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['test@hcmus.edu.vn', 'TEST@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(res.items.map((i) => i.outcome)).toEqual(['TH2', 'SKIP']);
    });

    it('SKIP khi đã JOINED hoặc lời mời PENDING, INACTIVE còn hạn', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([
        mockMember({ email: 'joined@hcmus.edu.vn', status: 'JOINED' }),
        mockMember({
          email: 'pending@hcmus.edu.vn',
          status: 'PENDING',
          expiresAt: new Date(NOW.getTime() + 10000),
        }),
      ]);
      repo.findAccountsByEmails.mockResolvedValue([]);

      const res = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['joined@hcmus.edu.vn', 'pending@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(res.items.map((i) => i.outcome)).toEqual(['SKIP', 'SKIP']);
    });

    it('mời lại email DECLINED hoặc lời mời đã hết hạn (RB-32)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([
        mockMember({ email: 'declined@hcmus.edu.vn', status: 'DECLINED' }),
        mockMember({
          email: 'expired@hcmus.edu.vn',
          status: 'PENDING',
          expiresAt: new Date(NOW.getTime() - 1000),
        }),
      ]);
      repo.findAccountsByEmails.mockResolvedValue([]);

      const res = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['declined@hcmus.edu.vn', 'expired@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(res.items.map((i) => i.outcome)).toEqual(['TH2', 'TH2']);
    });

    it('không mời Quản trị cho tài khoản đã dạy, học hoặc soạn quiz (BUSY, RB-44)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          email: 'busy@hcmus.edu.vn',
          _count: { quizzes: 2 },
        }),
      ]);

      const res = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['busy@hcmus.edu.vn'],
        role: 'ADMIN',
      });
      expect(res.items[0].outcome).toBe('BUSY');
    });

    it('không mời Giảng viên hay Người học cho tài khoản quản trị (ADMIN, RB-44)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          email: 'admin@hcmus.edu.vn',
          kind: 'ORG_ADMIN',
          memberships: [{ orgId: ORG_ID, role: 'ADMIN', status: 'JOINED' }],
        }),
      ]);

      const res = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['admin@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(res.items[0].outcome).toBe('ADMIN');
    });

    it('vẫn chặn tài khoản ORG_ADMIN đã bị loại khỏi mọi tổ chức (SCRUM-186)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          email: 'removed-admin@hcmus.edu.vn',
          kind: 'ORG_ADMIN',
          memberships: [],
        }),
      ]);

      const result = await service.previewInvitations(YEN, ORG_ID, {
        emails: ['removed-admin@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(result.items[0].outcome).toBe('ADMIN');
    });

    it('đặt kind ORG_ADMIN khi chấp nhận lời mời ADMIN', async () => {
      const tx = {
        orgMember: {
          update: jest.fn().mockResolvedValue({ role: 'ADMIN' }),
        },
        account: {
          update: jest.fn(),
          updateMany: jest.fn(),
        },
        notification: { updateMany: jest.fn() },
      };
      const repo = new OrganizationsPrismaRepository({
        db: {
          $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
        },
      } as unknown as PrismaService);

      await repo.accept({ id: 'member-id', orgId: ORG_ID }, 'account-id', NOW);
      expect(tx.account.update).toHaveBeenCalledWith({
        where: { id: 'account-id' },
        data: { kind: 'ORG_ADMIN' },
      });
    });

    it('xem trước không ghi gì, không gọi Supabase, không phát sự kiện', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([]);

      await service.previewInvitations(YEN, ORG_ID, {
        emails: ['new@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(repo.upsertInvitation).not.toHaveBeenCalled();
      expect(supabase.createUser).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('TH1: dòng PENDING hạn 7 ngày, không tạo tài khoản, phát invitationCreated có accountId (RB-32)', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          email: 'th1@hcmus.edu.vn',
          id: 'acc-th1',
          name: 'User TH1',
        }),
      ]);
      repo.upsertInvitation.mockResolvedValue(
        mockMember({
          email: 'th1@hcmus.edu.vn',
          status: 'PENDING',
          accountId: 'acc-th1',
        }),
      );

      await service.invite(YEN, ORG_ID, {
        emails: ['th1@hcmus.edu.vn'],
        role: 'TEACHER',
      });

      expect(supabase.createUser).not.toHaveBeenCalled();
      expect(repo.upsertInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'PENDING',
          accountId: 'acc-th1',
          activationTokenHash: null,
        }),
      );
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          accountId: 'acc-th1',
          activationToken: null,
        }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: YEN.id,
        action: 'org.invite',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('TH2: tạo người dùng Auth không mật khẩu, dòng INACTIVE, chỉ lưu hashToken, sự kiện có token gốc', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([]);
      supabase.createUser.mockResolvedValue({ id: 'new-auth-id' });
      repo.upsertInvitation.mockResolvedValue(
        mockMember({
          email: 'new@hcmus.edu.vn',
          status: 'INACTIVE',
          accountId: 'new-auth-id',
        }),
      );

      await service.invite(YEN, ORG_ID, {
        emails: ['new@hcmus.edu.vn'],
        role: 'LEARNER',
      });

      expect(supabase.createUser).toHaveBeenCalledWith({
        email: 'new@hcmus.edu.vn',
        name: 'new',
        emailConfirmed: false,
      });
      expect(repo.upsertInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'INACTIVE',
          accountId: 'new-auth-id',
          activationTokenHash: expect.any(String),
        }),
      );
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({
          accountId: null,
          activationToken: expect.any(String),
        }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: YEN.id,
        action: 'org.invite',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('TH2: dùng lại tài khoản chưa kích hoạt, không gọi createUser lần nữa', async () => {
      const { service, repo, supabase } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({
          id: 'existing-inactive-id',
          email: 'inactive@hcmus.edu.vn',
          memberships: [
            { orgId: OTHER_ORG_ID, role: 'LEARNER', status: 'INACTIVE' },
          ],
        }),
      ]);
      repo.upsertInvitation.mockResolvedValue(mockMember());

      await service.invite(YEN, ORG_ID, {
        emails: ['inactive@hcmus.edu.vn'],
        role: 'LEARNER',
      });
      expect(supabase.createUser).not.toHaveBeenCalled();
      expect(repo.upsertInvitation).toHaveBeenCalledWith(
        expect.objectContaining({ accountId: 'existing-inactive-id' }),
      );
    });

    it('một email lỗi khi tạo tài khoản không làm hỏng cả yêu cầu: email đó FAILED, email khác vẫn gửi (SCRUM-288)', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([]);
      supabase.createUser
        .mockRejectedValueOnce(new Error('Supabase lỗi'))
        .mockResolvedValueOnce({ id: 'ok-auth-id' });
      repo.upsertInvitation.mockImplementation(async (data) =>
        mockMember({
          id: 'm-ok',
          email: data.email,
          status: data.status,
          accountId: data.accountId,
        }),
      );

      const res = await service.invite(YEN, ORG_ID, {
        emails: ['loi@hcmus.edu.vn', 'ok@hcmus.edu.vn'],
        role: 'LEARNER',
      });

      expect(res.items).toEqual([
        { email: 'loi@hcmus.edu.vn', outcome: 'FAILED' },
        { email: 'ok@hcmus.edu.vn', outcome: 'TH2' },
      ]);
      expect(res.sent).toBe(1);
      expect(res.skipped).toBe(1);
      expect(repo.upsertInvitation).toHaveBeenCalledTimes(1);
      expect(repo.upsertInvitation).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'ok@hcmus.edu.vn' }),
      );
      expect(
        events.emit.mock.calls.filter(
          ([name]) => name === EVENTS.invitationCreated,
        ),
      ).toHaveLength(1);
    });

    it('email nhập có chữ hoa và khoảng trắng được chuẩn hoá trước khi ghi (SCRUM-288)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([
        mockAccountUsage({ email: MINH.email }),
      ]);
      repo.upsertInvitation.mockResolvedValue(mockMember());

      await service.invite(YEN, ORG_ID, {
        emails: ['  Minh.Tran@HCMUS.edu.vn '],
        role: 'TEACHER',
      });
      expect(repo.findMembersByEmails).toHaveBeenCalledWith(ORG_ID, [
        MINH.email,
      ]);
      expect(repo.findAccountsByEmails).toHaveBeenCalledWith([MINH.email]);
      expect(repo.upsertInvitation).toHaveBeenCalledWith(
        expect.objectContaining({ email: MINH.email, status: 'PENDING' }),
      );
    });

    it('sent đếm TH1 và TH2, skipped là phần còn lại', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(mockOrg());
      repo.findMembersByEmails.mockResolvedValue([]);
      repo.findAccountsByEmails.mockResolvedValue([]);
      repo.upsertInvitation.mockResolvedValue(mockMember());

      const res = await service.invite(YEN, ORG_ID, {
        emails: ['a@hcmus.edu.vn', 'invalid', 'a@hcmus.edu.vn'],
        role: 'TEACHER',
      });
      expect(res.sent).toBe(1);
      expect(res.skipped).toBe(2);
    });
  });

  describe('resendInvitation', () => {
    it('gửi lại PENDING và gia hạn 7 ngày tính từ clock.now() (RB-32)', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'PENDING', accountId: MINH.id }),
      );
      repo.findAccountWithUsage.mockResolvedValue(mockAccountUsage());
      repo.renewInvitation.mockResolvedValue(mockMember({ status: 'PENDING' }));

      await service.resendInvitation(YEN, ORG_ID, 'm1');
      expect(repo.renewInvitation).toHaveBeenCalledWith(
        'm1',
        expect.objectContaining({
          status: 'PENDING',
          expiresAt: new Date(NOW.getTime() + INVITATION_TTL_MS),
          activationTokenHash: null,
        }),
      );
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.any(Object),
      );
    });

    it('INACTIVE nhận token mới, liên kết cũ hết hiệu lực', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'INACTIVE' }));
      repo.renewInvitation.mockResolvedValue(
        mockMember({ status: 'INACTIVE' }),
      );

      await service.resendInvitation(YEN, ORG_ID, 'm1');
      expect(repo.renewInvitation).toHaveBeenCalledWith(
        'm1',
        expect.objectContaining({
          status: 'INACTIVE',
          activationTokenHash: expect.any(String),
          sent: { at: NOW, count: 1 },
        }),
      );
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.objectContaining({ activationToken: expect.any(String) }),
      );
    });

    it('INACTIVE dùng bộ đếm đã lưu của từng người nhận', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({
          status: 'INACTIVE',
          activationSentAt: new Date(NOW.getTime() - 10 * 60 * 1000),
          activationSendCount: 3,
        }),
      );
      repo.renewInvitation.mockResolvedValue(
        mockMember({ status: 'INACTIVE' }),
      );

      await service.resendInvitation(YEN, ORG_ID, 'm1');

      expect(repo.renewInvitation).toHaveBeenCalledWith(
        'm1',
        expect.objectContaining({ sent: { at: NOW, count: 4 } }),
      );
    });

    it('INACTIVE vượt 5 lần trong một giờ thì trả ACTIVATION_RESEND_LIMIT và không gửi', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({
          status: 'INACTIVE',
          activationSentAt: new Date(NOW.getTime() - 10 * 60 * 1000),
          activationSendCount: 5,
        }),
      );

      await expect(
        service.resendInvitation(YEN, ORG_ID, 'm1'),
      ).rejects.toMatchObject({ code: 'ACTIVATION_RESEND_LIMIT' });
      expect(repo.renewInvitation).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('INACTIVE quá một giờ thì bắt đầu lại bộ đếm từ 1', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({
          status: 'INACTIVE',
          activationSentAt: new Date(NOW.getTime() - 3601 * 1000),
          activationSendCount: 5,
        }),
      );
      repo.renewInvitation.mockResolvedValue(
        mockMember({ status: 'INACTIVE' }),
      );

      await service.resendInvitation(YEN, ORG_ID, 'm1');

      expect(repo.renewInvitation).toHaveBeenCalledWith(
        'm1',
        expect.objectContaining({ sent: { at: NOW, count: 1 } }),
      );
    });

    it('mời lại DECLINED thành PENDING', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'DECLINED', accountId: MINH.id }),
      );
      repo.findAccountWithUsage.mockResolvedValue(mockAccountUsage());
      repo.renewInvitation.mockResolvedValue(mockMember({ status: 'PENDING' }));

      await service.resendInvitation(YEN, ORG_ID, 'm1');
      expect(repo.renewInvitation).toHaveBeenCalledWith(
        'm1',
        expect.objectContaining({ status: 'PENDING' }),
      );
    });

    it('mời lại người đã từ chối kiểm hạn mức gói; gửi lại lời mời còn hạn thì không (RB-117)', async () => {
      const { service, repo, plans } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'DECLINED', accountId: MINH.id }),
      );
      repo.findAccountWithUsage.mockResolvedValue(mockAccountUsage());
      plans.assertCanCreate.mockRejectedValueOnce(
        new AppError('PLAN_READ_ONLY', 'Gói dịch vụ của tổ chức đã hết hạn.'),
      );
      await expect(
        service.resendInvitation(YEN, ORG_ID, 'm1'),
      ).rejects.toMatchObject({ code: 'PLAN_READ_ONLY' });
      expect(plans.assertCanCreate).toHaveBeenCalledWith(ORG_ID, 'member', 1);
      expect(repo.renewInvitation).not.toHaveBeenCalled();

      plans.assertCanCreate.mockClear();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'PENDING', accountId: MINH.id }),
      );
      repo.renewInvitation.mockResolvedValue(mockMember({ status: 'PENDING' }));
      await service.resendInvitation(YEN, ORG_ID, 'm1');
      expect(plans.assertCanCreate).not.toHaveBeenCalled();
    });

    it('không gửi lại cho thành viên đã JOINED (INVITATION_ALREADY_ANSWERED)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'JOINED' }));
      await expect(
        service.resendInvitation(YEN, ORG_ID, 'm1'),
      ).rejects.toMatchObject({
        code: 'INVITATION_ALREADY_ANSWERED',
      });
    });

    it('kiểm tra lại xung đột vai trò khi mời lại (ACCOUNT_IN_USE, RB-44)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'PENDING', role: 'ADMIN', accountId: MINH.id }),
      );
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ _count: { quizzes: 3 } }),
      );
      await expect(
        service.resendInvitation(YEN, ORG_ID, 'm1'),
      ).rejects.toMatchObject({
        code: 'ACCOUNT_IN_USE',
      });
    });

    it('phát invitationCreated để gửi lại email và thông báo', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'PENDING', accountId: MINH.id }),
      );
      repo.findAccountWithUsage.mockResolvedValue(mockAccountUsage());
      repo.renewInvitation.mockResolvedValue(mockMember());

      await service.resendInvitation(YEN, ORG_ID, 'm1');
      expect(events.emit).toHaveBeenCalledWith(
        'invitation.created',
        expect.any(Object),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: YEN.id,
        action: 'org.invite_resend',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
  });

  describe('getInvitation, acceptInvitation, declineInvitation', () => {
    it('trả INVITATION_NOT_FOUND khi không có lời mời', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(null);
      await expect(service.getInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'INVITATION_NOT_FOUND',
      });
      await expect(service.acceptInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'INVITATION_NOT_FOUND',
      });
      await expect(service.declineInvitation(MINH, 'm1')).rejects.toMatchObject(
        {
          code: 'INVITATION_NOT_FOUND',
        },
      );
    });

    it('chỉ người nhận xem, chấp nhận, từ chối (NOT_OWNER)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ accountId: 'someone-else' }),
      );
      await expect(service.getInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      await expect(service.acceptInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      await expect(service.declineInvitation(MINH, 'm1')).rejects.toMatchObject(
        {
          code: 'NOT_OWNER',
        },
      );
    });

    it('chấp nhận: JOINED, respondedAt, đặt activeOrgId nếu còn trống', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'PENDING' }));
      repo.findAccountWithUsage.mockResolvedValue(mockAccountUsage());
      repo.accept.mockResolvedValue(mockMember({ status: 'JOINED' }));

      const res = await service.acceptInvitation(MINH, 'm1');
      expect(repo.accept).toHaveBeenCalledWith(
        expect.anything(),
        MINH.id,
        expect.any(Date),
      );
      expect(res.status).toBe('JOINED');
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: MINH.id,
        action: 'org.invite_accept',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('chấp nhận lặp khi đã JOINED trả lại lời mời, không lỗi', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'JOINED' }));
      const res = await service.acceptInvitation(MINH, 'm1');
      expect(repo.accept).not.toHaveBeenCalled();
      expect(res.status).toBe('JOINED');
    });

    it('chấp nhận lời mời hết hạn trả INVITATION_EXPIRED (RB-32)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({
          status: 'PENDING',
          expiresAt: new Date(NOW.getTime() - 1000),
        }),
      );
      await expect(service.acceptInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'INVITATION_EXPIRED',
      });
    });

    it('chấp nhận lời mời đã từ chối trả INVITATION_ALREADY_ANSWERED', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'DECLINED' }));
      await expect(service.acceptInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'INVITATION_ALREADY_ANSWERED',
      });
    });

    it('chấp nhận bị chặn khi tài khoản nay xung đột vai trò (ACCOUNT_IN_USE, RB-44)', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({ status: 'PENDING', role: 'ADMIN' }),
      );
      repo.findAccountWithUsage.mockResolvedValue(
        mockAccountUsage({ _count: { quizzes: 5 } }),
      );
      await expect(service.acceptInvitation(MINH, 'm1')).rejects.toMatchObject({
        code: 'ACCOUNT_IN_USE',
      });
    });

    it('từ chối: DECLINED, không đổi gì ở tài khoản (RB-33)', async () => {
      const { service, repo, events } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'PENDING' }));
      repo.decline.mockResolvedValue(mockMember({ status: 'DECLINED' }));

      const res = await service.declineInvitation(MINH, 'm1');
      expect(repo.decline).toHaveBeenCalledWith('m1', expect.any(Date));
      expect(res.status).toBe('DECLINED');
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: MINH.id,
        action: 'org.invite_decline',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('từ chối khi đã JOINED trả INVITATION_ALREADY_ANSWERED', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(mockMember({ status: 'JOINED' }));
      await expect(service.declineInvitation(MINH, 'm1')).rejects.toMatchObject(
        {
          code: 'INVITATION_ALREADY_ANSWERED',
        },
      );
    });

    it('từ chối lời mời hết hạn trả INVITATION_EXPIRED', async () => {
      const { service, repo } = await setup();
      repo.findMember.mockResolvedValue(
        mockMember({
          status: 'PENDING',
          expiresAt: new Date(NOW.getTime() - 1000),
        }),
      );
      await expect(service.declineInvitation(MINH, 'm1')).rejects.toMatchObject(
        {
          code: 'INVITATION_EXPIRED',
        },
      );
    });
  });

  describe('getActivation và activate', () => {
    it('tìm bằng hashToken(token); sai hoặc đã dùng thì INVITATION_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(null);
      await expect(
        service.getActivation('invalid-token'),
      ).rejects.toMatchObject({
        code: 'INVITATION_NOT_FOUND',
      });
      await expect(
        service.activate('invalid-token', {
          name: 'Duy',
          password: 'password123',
        }),
      ).rejects.toMatchObject({ code: 'INVITATION_NOT_FOUND' });
    });

    it('GET trả expired true thay vì lỗi khi liên kết quá hạn', async () => {
      const { service, repo } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({
          status: 'INACTIVE',
          expiresAt: new Date(NOW.getTime() - 1000),
        }),
      );
      const res = await service.getActivation('valid-token');
      expect(res.expired).toBe(true);
    });

    it('kích hoạt xong lời mời ở trạng thái PENDING, chỉ khi chấp nhận mới tạo vai trò JOINED (BR-ORG-04, RB-33)', async () => {
      const { service, repo, supabase } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({
          status: 'INACTIVE',
          accountId: 'acc-th2',
          expiresAt: new Date(NOW.getTime() + 100000),
        }),
      );
      repo.activate.mockResolvedValue(
        mockMember({
          status: 'PENDING',
          accountId: 'acc-th2',
        }),
      );

      const activated = await service.activate('valid-token', {
        name: 'Người dùng mới',
        password: 'password123',
      });

      expect(supabase.setPassword).toHaveBeenCalledWith(
        'acc-th2',
        'password123',
      );
      expect(activated.status).toBe('PENDING');
      expect(repo.accept).not.toHaveBeenCalled();
    });

    it('POST đặt mật khẩu qua Supabase, đổi tên, INACTIVE → PENDING, xoá token (BR-ORG-04)', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({ status: 'INACTIVE', accountId: 'act-acc-id' }),
      );
      repo.activate.mockResolvedValue(
        mockMember({ status: 'PENDING', name: 'Đoàn Duy' }),
      );

      const res = await service.activate('valid-token', {
        name: 'Đoàn Duy',
        password: 'Password@2026',
      });

      expect(supabase.setPassword).toHaveBeenCalledWith(
        'act-acc-id',
        'Password@2026',
      );
      expect(repo.activate).toHaveBeenCalledWith(
        'm1',
        'act-acc-id',
        'Đoàn Duy',
        'PENDING',
        NOW,
      );
      expect(res.status).toBe('PENDING');
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: 'act-acc-id',
        action: 'account.activate',
        targetId: 'act-acc-id',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('kích hoạt LEARNER đã nhập qua lớp (có studentId) thành JOINED (F12)', async () => {
      const { service, repo, supabase } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({
          role: 'LEARNER',
          status: 'INACTIVE',
          studentId: '22120001',
          accountId: 'acc-student',
          expiresAt: new Date(NOW.getTime() + 100000),
        }),
      );
      repo.activate.mockResolvedValue(
        mockMember({
          role: 'LEARNER',
          status: 'JOINED',
          accountId: 'acc-student',
        }),
      );

      const activated = await service.activate('valid-token', {
        name: 'Sinh viên A',
        password: 'password123',
      });

      expect(supabase.setPassword).toHaveBeenCalledWith(
        'acc-student',
        'password123',
      );
      expect(repo.activate).toHaveBeenCalledWith(
        expect.any(String),
        'acc-student',
        'Sinh viên A',
        'JOINED',
        NOW,
      );
      expect(activated.status).toBe('JOINED');
    });

    it('kích hoạt lời mời LEARNER của quản trị viên thành PENDING để người nhận tự trả lời', async () => {
      const { service, repo } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({
          role: 'LEARNER',
          status: 'INACTIVE',
          studentId: null,
          accountId: 'acc-invited-learner',
          expiresAt: new Date(NOW.getTime() + 100000),
        }),
      );
      repo.activate.mockResolvedValue(
        mockMember({
          role: 'LEARNER',
          status: 'PENDING',
          studentId: null,
          accountId: 'acc-invited-learner',
        }),
      );

      const activated = await service.activate('valid-token', {
        name: 'Sinh viên được mời',
        password: 'password123',
      });

      expect(repo.activate).toHaveBeenCalledWith(
        expect.any(String),
        'acc-invited-learner',
        'Sinh viên được mời',
        'PENDING',
        NOW,
      );
      expect(activated.status).toBe('PENDING');
    });

    it('POST với liên kết hết hạn trả ACTIVATION_EXPIRED (RB-33)', async () => {
      const { service, repo } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({
          status: 'INACTIVE',
          expiresAt: new Date(NOW.getTime() - 1000),
        }),
      );
      await expect(
        service.activate('valid-token', {
          name: 'Duy',
          password: 'Password@2026',
        }),
      ).rejects.toMatchObject({ code: 'ACTIVATION_EXPIRED' });
    });

    it('POST không tự tham gia tổ chức: trả lời mời PENDING để mở I-01', async () => {
      const { service, repo } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(
        mockMember({ status: 'INACTIVE', accountId: 'acc-1' }),
      );
      repo.activate.mockResolvedValue(mockMember({ status: 'PENDING' }));

      const res = await service.activate('token', {
        name: 'Duy',
        password: 'Pass',
      });
      expect(res.status).toBe('PENDING');
    });
  });

  describe('onInvitationCreated (RB-95)', () => {
    const base = {
      memberId: 'm1',
      orgId: ORG_ID,
      orgName: 'ĐH KHTN',
      invitedByName: 'Lương Hải Yến',
    };

    it('TH1 (đã có tài khoản): không gửi email, thông báo trong ứng dụng do notifications tạo', async () => {
      const { service, supabase } = await setup();
      await service.onInvitationCreated({
        ...base,
        email: 'minh.tran@hcmus.edu.vn',
        role: 'TEACHER',
        accountId: MINH.id,
        activationToken: null,
      });
      expect(supabase.sendActivationEmail).not.toHaveBeenCalled();
    });

    it('TH2: nhờ Supabase gửi email kích hoạt dẫn tới /activate/<token> của web', async () => {
      const { service, supabase } = await setup();
      await service.onInvitationCreated({
        ...base,
        memberId: 'm2',
        email: 'new@hcmus.edu.vn',
        role: 'LEARNER',
        accountId: null,
        activationToken: 'token-123',
      });
      expect(supabase.sendActivationEmail).toHaveBeenCalledWith({
        email: 'new@hcmus.edu.vn',
        redirectTo: 'http://localhost:3000/activate/token-123',
        orgName: 'ĐH KHTN',
        invitedByName: 'Lương Hải Yến',
      });
    });

    it('Supabase lỗi thì chỉ ghi log, không ném lỗi', async () => {
      const { service, supabase } = await setup();
      supabase.sendActivationEmail.mockRejectedValue(new Error('rate limit'));
      await expect(
        service.onInvitationCreated({
          ...base,
          email: 'new@hcmus.edu.vn',
          role: 'LEARNER',
          accountId: null,
          activationToken: 'token-123',
        }),
      ).resolves.toBeUndefined();
    });

    it('chưa nối Supabase thì không gọi gửi email', async () => {
      const { service, supabase } = await setup();
      supabase.isConfigured = false;
      await service.onInvitationCreated({
        ...base,
        email: 'new@hcmus.edu.vn',
        role: 'LEARNER',
        accountId: null,
        activationToken: 'token-123',
      });
      expect(supabase.sendActivationEmail).not.toHaveBeenCalled();
    });
  });

  describe('resendActivation (F12)', () => {
    it('gửi lại email kích hoạt thành công cho tài khoản INACTIVE, phát invitationCreated', async () => {
      const { service, repo, events } = await setup();
      const member = mockMember({
        email: 'student@hcmus.edu.vn',
        status: 'INACTIVE',
        role: 'LEARNER',
      });
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([member]);
      repo.updateActivationToken.mockResolvedValue(member);

      const res = await service.resendActivationByEmail('student@hcmus.edu.vn');
      expect(res).toEqual({ resent: true });
      expect(repo.updateActivationToken).toHaveBeenCalledWith(
        member.id,
        expect.any(String),
        expect.any(Date),
        { at: NOW, count: 1 },
      );
      expect(events.emit).toHaveBeenCalledWith(
        EVENTS.invitationCreated,
        expect.objectContaining({ email: 'student@hcmus.edu.vn' }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: null,
        action: 'org.invite_resend',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('gửi lại qua token đã hết hạn thành công (resendActivationByToken)', async () => {
      const { service, repo, events } = await setup();
      const member = mockMember({
        email: 'student@hcmus.edu.vn',
        status: 'INACTIVE',
      });
      repo.findMemberByActivationTokenHash.mockResolvedValue(member);
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([member]);
      repo.updateActivationToken.mockResolvedValue(member);

      const res = await service.resendActivationByToken('some-token');
      expect(res).toEqual({ resent: true });
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: null,
        action: 'org.invite_resend',
        targetId: 'm1',
        orgId: ORG_ID,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });

    it('token không tồn tại hoặc đã dùng khi gửi lại thì ném INVITATION_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findMemberByActivationTokenHash.mockResolvedValue(null);
      await expect(
        service.resendActivationByToken('invalid-token'),
      ).rejects.toMatchObject({ code: 'INVITATION_NOT_FOUND' });
    });

    const expectNothingSent = (
      repo: jest.Mocked<OrganizationsRepository>,
      events: { emit: jest.Mock },
    ) => {
      expect(repo.updateActivationToken).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    };

    it('email không tồn tại vẫn trả cùng phản hồi thành công, không gửi gì (không lộ email, SCRUM-288)', async () => {
      const { service, repo, events } = await setup();
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([]);

      await expect(
        service.resendActivationByEmail('notfound@hcmus.edu.vn'),
      ).resolves.toEqual({ resent: true });
      expectNothingSent(repo, events);
    });

    it('tài khoản đã kích hoạt (có dòng JOINED) vẫn trả cùng phản hồi, không gửi (SCRUM-288)', async () => {
      const { service, repo, events } = await setup();
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([
        mockMember({ email: 'joined@hcmus.edu.vn', status: 'JOINED' }),
        mockMember({
          id: 'm2',
          orgId: OTHER_ORG_ID,
          email: 'joined@hcmus.edu.vn',
          status: 'INACTIVE',
        }),
      ]);

      await expect(
        service.resendActivationByEmail('joined@hcmus.edu.vn'),
      ).resolves.toEqual({ resent: true });
      expectNothingSent(repo, events);
    });

    it('không có lời mời chờ kích hoạt vẫn trả cùng phản hồi, không gửi (SCRUM-288)', async () => {
      const { service, repo, events } = await setup();
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([
        mockMember({ email: 'pending@hcmus.edu.vn', status: 'PENDING' }),
      ]);

      await expect(
        service.resendActivationByEmail('pending@hcmus.edu.vn'),
      ).resolves.toEqual({ resent: true });
      expectNothingSent(repo, events);
    });

    it('đã gửi 5 lần trong giờ thì không gửi nữa nhưng vẫn trả cùng phản hồi (RB-57, SCRUM-288)', async () => {
      const { service, repo, events } = await setup();
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([
        mockMember({
          email: 'ratelimit@hcmus.edu.vn',
          status: 'INACTIVE',
          activationSentAt: new Date(NOW.getTime() - 10 * 60 * 1000),
          activationSendCount: 5,
        }),
      ]);

      await expect(
        service.resendActivationByEmail('ratelimit@hcmus.edu.vn'),
      ).resolves.toEqual({ resent: true });
      expectNothingSent(repo, events);
    });

    it('đếm số lần gửi trong giờ bằng cột của org_members, không giữ trong bộ nhớ (SCRUM-288)', async () => {
      const { service, repo } = await setup();
      const member = mockMember({
        email: 'student@hcmus.edu.vn',
        status: 'INACTIVE',
        activationSentAt: new Date(NOW.getTime() - 10 * 60 * 1000),
        activationSendCount: 2,
      });
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([member]);
      repo.updateActivationToken.mockResolvedValue(member);

      await service.resendActivationByEmail('Student@HCMUS.edu.vn ');
      expect(repo.findMembersByEmailAcrossOrgs).toHaveBeenCalledWith(
        'student@hcmus.edu.vn',
      );
      expect(repo.updateActivationToken).toHaveBeenCalledWith(
        member.id,
        expect.any(String),
        expect.any(Date),
        { at: NOW, count: 3 },
      );
    });

    it('lần gửi gần nhất đã quá 1 giờ thì đếm lại từ 1', async () => {
      const { service, repo } = await setup();
      const member = mockMember({
        email: 'student@hcmus.edu.vn',
        status: 'INACTIVE',
        activationSentAt: new Date(NOW.getTime() - 3601 * 1000),
        activationSendCount: 5,
      });
      repo.findMembersByEmailAcrossOrgs.mockResolvedValue([member]);
      repo.updateActivationToken.mockResolvedValue(member);

      await expect(
        service.resendActivationByEmail('student@hcmus.edu.vn'),
      ).resolves.toEqual({ resent: true });
      expect(repo.updateActivationToken).toHaveBeenCalledWith(
        member.id,
        expect.any(String),
        expect.any(Date),
        { at: NOW, count: 1 },
      );
    });
  });

  describe('validateEnv (DoD F12)', () => {
    it('API từ chối khởi động khi AUTH_DEV_BYPASS bật cùng NODE_ENV=production', () => {
      expect(() =>
        validateEnv({
          NODE_ENV: NodeEnv.Production,
          AUTH_DEV_BYPASS: 'true',
          TRUST_PROXY: '1',
          DATABASE_URL: 'postgresql://test',
          SUPABASE_URL: 'https://test.supabase.co',
          SUPABASE_SECRET_KEY: 'sb_secret_test',
          SUPABASE_JWKS_URL: 'https://test.supabase.co/.well-known/jwks.json',
        }),
      ).toThrow('AUTH_DEV_BYPASS: không được bật ở production');
    });

    it('API khởi động được khi AUTH_DEV_BYPASS tắt ở production', () => {
      expect(() =>
        validateEnv({
          NODE_ENV: NodeEnv.Production,
          AUTH_DEV_BYPASS: 'false',
          TRUST_PROXY: '1',
          DATABASE_URL: 'postgresql://test',
          SUPABASE_URL: 'https://test.supabase.co',
          SUPABASE_SECRET_KEY: 'sb_secret_test',
          SUPABASE_JWKS_URL: 'https://test.supabase.co/.well-known/jwks.json',
        }),
      ).not.toThrow();
    });

    it('biến môi trường rỗng coi như không đặt: không làm hỏng kiểm tra URL, không thành số 0 (SCRUM-286)', () => {
      const env = validateEnv({
        NODE_ENV: NodeEnv.Development,
        PORT: '',
        SUPABASE_URL: '',
        SUPABASE_JWKS_URL: '  ',
        TRUST_PROXY: '',
        ESSAY_AI_BUDGET_EXAM_USD: '',
        ESSAY_AI_BUDGET_MONTH_USD: '',
        REDIS_URL: '',
      });
      expect(env.PORT).toBe(3333);
      expect(env.SUPABASE_URL).toBeUndefined();
      expect(env.SUPABASE_JWKS_URL).toBeUndefined();
      expect(env.TRUST_PROXY).toBeUndefined();
      expect(env.ESSAY_AI_BUDGET_EXAM_USD).toBeUndefined();
      expect(env.ESSAY_AI_BUDGET_MONTH_USD).toBeUndefined();
      expect('REDIS_URL' in env).toBe(false);
    });

    it('biến bắt buộc ở production mà để rỗng thì báo thiếu, không báo sai định dạng URL (SCRUM-286)', () => {
      let message = '';
      try {
        validateEnv({
          NODE_ENV: NodeEnv.Production,
          DATABASE_URL: 'postgresql://test',
          SUPABASE_URL: '',
          SUPABASE_SECRET_KEY: 'sb_secret_test',
          SUPABASE_JWKS_URL: 'https://test.supabase.co/.well-known/jwks.json',
          TRUST_PROXY: '1',
        });
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).toContain('SUPABASE_URL: bắt buộc ở production');
      expect(message).not.toContain('must be a URL');
    });

    it('production thiếu TRUST_PROXY thì từ chối khởi động: sau proxy mọi người chung một IP trong giới hạn tần suất (SCRUM-286)', () => {
      const base = {
        NODE_ENV: NodeEnv.Production,
        DATABASE_URL: 'postgresql://test',
        SUPABASE_URL: 'https://test.supabase.co',
        SUPABASE_SECRET_KEY: 'sb_secret_test',
        SUPABASE_JWKS_URL: 'https://test.supabase.co/.well-known/jwks.json',
      };
      for (const TRUST_PROXY of [undefined, '', '0'])
        expect(() => validateEnv({ ...base, TRUST_PROXY })).toThrow(
          'TRUST_PROXY: bắt buộc ở production',
        );
      expect(validateEnv({ ...base, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
      expect(() =>
        validateEnv({ NODE_ENV: NodeEnv.Development, TRUST_PROXY: '' }),
      ).not.toThrow();
    });

    it('API cho phép AUTH_DEV_BYPASS ở môi trường development', () => {
      expect(() =>
        validateEnv({
          NODE_ENV: NodeEnv.Development,
          AUTH_DEV_BYPASS: 'true',
        }),
      ).not.toThrow();
    });
  });
});

describe('OrganizationsPrismaRepository (SCRUM-288)', () => {
  const ORG = '44444444-4444-4444-8444-444444444444';
  const repoWith = (db: object) =>
    new OrganizationsPrismaRepository({ db } as unknown as PrismaService);

  it('countJoinedAdmins không đếm tài khoản đã xoá', async () => {
    const count = jest.fn().mockResolvedValue(1);
    await repoWith({ orgMember: { count } }).countJoinedAdmins(ORG);
    expect(count).toHaveBeenCalledWith({
      where: {
        orgId: ORG,
        role: 'ADMIN',
        status: 'JOINED',
        removedAt: null,
        account: { is: { deletedAt: null } },
      },
    });
  });

  it('so email không phân biệt hoa thường khi tìm dòng, tài khoản', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const accountFindMany = jest.fn().mockResolvedValue([]);
    const repo = repoWith({
      orgMember: { findMany },
      account: { findMany: accountFindMany },
    });
    await repo.findMembersByEmails(ORG, ['a@hcmus.edu.vn']);
    await repo.findMembersByEmailAcrossOrgs('a@hcmus.edu.vn');
    await repo.findAccountsByEmails(['a@hcmus.edu.vn']);
    expect(findMany.mock.calls[0][0].where.email).toEqual({
      in: ['a@hcmus.edu.vn'],
      mode: 'insensitive',
    });
    expect(findMany.mock.calls[0][0].where.removedAt).toBeNull();
    expect(findMany.mock.calls[1][0].where.email).toEqual({
      in: ['a@hcmus.edu.vn'],
      mode: 'insensitive',
    });
    expect(findMany.mock.calls[1][0].where.removedAt).toBeNull();
    expect(accountFindMany.mock.calls[0][0].where.email).toEqual({
      in: ['a@hcmus.edu.vn'],
      mode: 'insensitive',
    });
  });

  it('upsertInvitation ghi đè dòng cũ có email khác hoa thường thay vì tạo dòng trùng', async () => {
    const tx = {
      orgMember: {
        findFirst: jest.fn().mockResolvedValue({ id: 'm-old' }),
        update: jest.fn().mockResolvedValue({ id: 'm-old' }),
        create: jest.fn(),
      },
    };
    const repo = repoWith({
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    });
    const at = new Date('2026-12-05T08:00:00.000Z');
    await repo.upsertInvitation({
      orgId: ORG,
      email: 'a@hcmus.edu.vn',
      name: 'a',
      role: 'TEACHER',
      status: 'PENDING',
      accountId: 'acc',
      invitedById: 'admin',
      invitedAt: at,
      expiresAt: at,
      activationTokenHash: null,
    });
    expect(tx.orgMember.findFirst).toHaveBeenCalledWith({
      where: {
        orgId: ORG,
        email: { in: ['a@hcmus.edu.vn'], mode: 'insensitive' },
      },
      select: { id: true },
    });
    expect(tx.orgMember.create).not.toHaveBeenCalled();
    expect(tx.orgMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'm-old' },
        data: expect.objectContaining({
          email: 'a@hcmus.edu.vn',
          removedAt: null,
        }),
      }),
    );
  });

  it('renewInvitation ghi bộ đếm gửi lại khi có metadata sent', async () => {
    const update = jest.fn().mockResolvedValue({ id: 'm1' });
    const repo = repoWith({ orgMember: { update } });

    await repo.renewInvitation('m1', {
      status: 'INACTIVE',
      invitedById: 'account-1',
      invitedAt: NOW,
      expiresAt: new Date(NOW.getTime() + INVITATION_TTL_MS),
      activationTokenHash: 'hash-new',
      sent: { at: NOW, count: 4 },
    });

    expect(update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: expect.objectContaining({
        activationSentAt: NOW,
        activationSendCount: 4,
      }),
      include: expect.any(Object),
    });
  });

  describe('removeMember ghi thời điểm loại trong một giao dịch', () => {
    const member = { id: 'm-admin', orgId: ORG, accountId: 'acc-admin' };
    const fakeTx = (adminCount: number) => ({
      $queryRaw: jest.fn().mockResolvedValue([]),
      orgMember: {
        findUnique: jest.fn().mockResolvedValue({
          role: 'ADMIN',
          status: 'JOINED',
          removedAt: null,
        }),
        count: jest.fn().mockResolvedValue(adminCount),
        update: jest.fn(),
      },
      account: { updateMany: jest.fn() },
      classMember: { updateMany: jest.fn() },
    });

    it('khoá tổ chức, đếm quản trị viên rồi ghi removedAt', async () => {
      const tx = fakeTx(2);
      const check = jest.fn();
      await repoWith({
        $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      }).removeMember(member, NOW, check);
      expect(check).toHaveBeenCalledWith(
        { role: 'ADMIN', status: 'JOINED' },
        2,
      );
      expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        tx.orgMember.count.mock.invocationCallOrder[0],
      );
      expect(tx.orgMember.count.mock.invocationCallOrder[0]).toBeLessThan(
        tx.orgMember.update.mock.invocationCallOrder[0],
      );
      expect(tx.orgMember.update).toHaveBeenCalledWith({
        where: { id: 'm-admin' },
        data: { removedAt: NOW },
      });
      const inOrgClasses = {
        accountId: 'acc-admin',
        removedAt: null,
        classroom: { is: { orgId: ORG } },
      };
      expect(tx.classMember.updateMany.mock.calls).toEqual([
        [
          {
            where: { ...inOrgClasses, role: 'ADMIN' },
            data: { role: 'MEMBER', roleSetAt: NOW },
          },
        ],
        [
          {
            where: inOrgClasses,
            data: { removedAt: NOW, removal: 'REMOVED' },
          },
        ],
      ]);
    });

    it('hàm kiểm tra ném lỗi thì không xoá (huỷ giao dịch)', async () => {
      const tx = fakeTx(1);
      const check = jest.fn(() => {
        throw new AppError('LAST_ADMIN', 'x');
      });
      await expect(
        repoWith({
          $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
        }).removeMember(member, NOW, check),
      ).rejects.toMatchObject({ code: 'LAST_ADMIN' });
      expect(tx.orgMember.update).not.toHaveBeenCalled();
      expect(tx.account.updateMany).not.toHaveBeenCalled();
    });
  });

  it('activate chỉ JOINED dòng có token và dòng danh bạ ở không gian cá nhân, không động lời mời tổ chức khác (RB-122)', async () => {
    const at = new Date('2026-11-08T09:00:00.000Z');
    const update = jest.fn().mockResolvedValue({
      id: 'm1',
      orgId: ORG,
      status: 'JOINED',
      org: { kind: 'PERSONAL' },
    });
    const updateMany = jest.fn();
    const tx = {
      orgMember: { update, updateMany },
      account: { update: jest.fn().mockResolvedValue({}) },
    };
    await repoWith({
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    }).activate('m1', 'acc-student', 'Sinh viên A', 'JOINED', at);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'm1' } }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'JOINED', respondedAt: at }),
      }),
    );
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        accountId: 'acc-student',
        id: { not: 'm1' },
        status: 'INACTIVE',
        removedAt: null,
        studentId: { not: null },
        org: { kind: 'PERSONAL' },
      },
      data: { status: 'JOINED', respondedAt: at, activationTokenHash: null },
    });
    // Không gian cá nhân không làm tổ chức đang chọn.
    expect(tx.account.update).toHaveBeenCalledWith({
      where: { id: 'acc-student' },
      data: { name: 'Sinh viên A' },
    });
  });
});

describe('activateByVerifiedSession: kích hoạt bằng phiên Google/Microsoft (SCRUM-291, RB-57, RB-133)', () => {
  it('ghi nhật ký account.activate cho từng dòng đã đổi và trả số dòng', async () => {
    const { service, repo, events } = await setup();
    repo.activateByVerifiedSession.mockResolvedValue([
      { id: 'member-class', orgId: ORG_ID, status: 'JOINED' },
      { id: 'member-invite', orgId: OTHER_ORG_ID, status: 'PENDING' },
    ]);

    await expect(service.activateByVerifiedSession(MINH.id)).resolves.toBe(2);

    expect(repo.activateByVerifiedSession).toHaveBeenCalledWith(MINH.id, NOW);
    expect(events.emit).toHaveBeenCalledTimes(2);
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: MINH.id,
      action: 'account.activate',
      targetId: MINH.id,
      orgId: ORG_ID,
    });
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: MINH.id,
      action: 'account.activate',
      targetId: MINH.id,
      orgId: OTHER_ORG_ID,
    });
  });

  it('không có dòng nào để kích hoạt thì trả 0, không ghi nhật ký, không gọi Supabase', async () => {
    const { service, repo, events, supabase } = await setup();
    repo.activateByVerifiedSession.mockResolvedValue([]);

    await expect(service.activateByVerifiedSession(MINH.id)).resolves.toBe(0);

    expect(events.emit).not.toHaveBeenCalled();
    expect(supabase.setPassword).not.toHaveBeenCalled();
  });
});
