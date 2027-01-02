import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { DELETED_ACCOUNT_NAME, LEGAL_TERMS_VERSION } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { SupabaseJwtGuard } from '../../common/auth/supabase-jwt.guard';
import { PlansService } from '../platform-system/plans.service';
import { AccountsPolicy } from './accounts.policy';
import {
  ACCOUNTS_REPOSITORY,
  type AccountProfile,
  type AccountsRepository,
  type InvitationRecord,
} from './accounts.repository';
import { AccountsService } from './accounts.service';
import {
  AvatarImageStore,
  shownAvatarPath,
  type AvatarFields,
} from './avatar.image-store';
import { GoogleAvatarSource } from './google-avatar.source';
import { AccountsPrismaRepository } from './accounts.prisma-repository';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { reportError } from '../../common/errors/error-tracking';
import {
  createValidationPipe,
  vietnameseMessage,
} from '../../common/http/validation-pipe';

jest.mock('jose', () => ({
  createRemoteJWKSet: jest.fn(),
  jwtVerify: jest.fn(),
}));
import {
  AcceptTermsDto,
  UpdateAvatarDto,
  UpdateMeDto,
  UpdatePreferencesDto,
  type UploadedAvatarFile,
} from './accounts.dto';
import { ImportStudentsDto } from '../classes/classes.dto';
import { InviteDto } from '../organizations/organizations.dto';
import { AddSubjectQuizzesDto } from '../subjects/subjects.dto';

// Mẫu unit test cho service: repository và Supabase là đối tượng giả (jest.fn), không cần database hay mạng.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

/** Cột ảnh đại diện của tài khoản chưa có ảnh (RB-150). */
const NO_AVATAR = {
  avatarChoice: 'PROVIDER' as const,
  avatarPreset: null,
  avatarImagePath: null,
  providerAvatarPath: null,
  providerAvatarCheckedAt: null,
};

const HCMUS = '44444444-4444-4444-8444-444444444444';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
};
const ADMIN: AuthUser = {
  kind: 'ORG_ADMIN',
  id: '22222222-2222-4222-8222-222222222222',
  email: 'vinh.lq@hcmus.edu.vn',
  name: 'Lê Quang Vinh',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'ADMIN' }],
};
const NOW = new Date('2026-11-07T08:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const MY_PLAN = { code: 'personal-free', name: 'Miễn phí', features: [] };

const invitation = (
  patch: Partial<InvitationRecord> = {},
): InvitationRecord => ({
  id: '55555555-5555-4555-8555-555555555555',
  orgId: HCMUS,
  accountId: HA.id,
  email: HA.email,
  name: HA.name,
  role: 'TEACHER',
  status: 'PENDING',
  removedAt: null,
  studentId: null,
  invitedById: ADMIN.id,
  invitedAt: new Date(NOW.getTime() - DAY),
  expiresAt: new Date(NOW.getTime() + 6 * DAY),
  respondedAt: null,
  activationTokenHash: null,
  activationSentAt: null,
  activationSendCount: 0,
  org: { name: 'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM' },
  invitedBy: { name: ADMIN.name },
  ...patch,
});

// Tài khoản xoá dở (SCRUM-368) phải báo Sentry để vận hành hoàn tất tay.
jest.mock('../../common/errors/error-tracking', () => ({
  ...jest.requireActual('../../common/errors/error-tracking'),
  reportError: jest.fn(),
}));

async function setup() {
  const events = { emit: jest.fn() };
  const repo: jest.Mocked<AccountsRepository> = {
    findProfile: jest.fn(),
    updateName: jest.fn(),
    updatePreferences: jest.fn(),
    setActiveOrg: jest.fn(),
    listInvitations: jest.fn(),
    acceptTerms: jest.fn(),
    findDeletionBlockers: jest.fn(),
    anonymize: jest.fn().mockResolvedValue({ blockers: [], avatarPaths: [] }),
    saveAvatar: jest.fn(),
    claimProviderAvatar: jest.fn().mockResolvedValue(true),
    findExportData: jest.fn(),
  };
  const supabase = {
    isConfigured: true,
    loginProfile: jest
      .fn()
      .mockResolvedValue({ emailConfirmed: false, googleAvatarUrl: null }),
    deleteUser: jest.fn(),
  };
  // Gói của chỗ chứa (RB-134): mặc định có đủ tính năng; test chặn đặt mockRejectedValue.
  const plans = {
    myPlan: jest.fn().mockResolvedValue(MY_PLAN),
  };
  // Kho ảnh giả: ký URL và đọc tệp theo đường dẫn; phần xử lý ảnh thật có test ở avatar.image-store.spec.ts.
  const signed = (path: string) => ({
    url: `https://kho.test/${path}`,
    expiresAt: NOW.toISOString(),
  });
  const avatars = {
    put: jest.fn().mockResolvedValue(`${HA.id}/moi.webp`),
    remove: jest.fn().mockResolvedValue(true),
    readDataUrl: jest.fn((path: string | null) =>
      Promise.resolve(path ? `data:${path}` : null),
    ),
    signedUrls: jest.fn((paths: string[]) =>
      Promise.resolve(new Map(paths.map((path) => [path, signed(path)]))),
    ),
    views: jest.fn((accounts: AvatarFields[]) =>
      Promise.resolve(
        accounts.map((account) => {
          const path = shownAvatarPath(account);
          return path ? { kind: 'IMAGE' as const, ...signed(path) } : null;
        }),
      ),
    ),
  };
  const google = { download: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AccountsService,
      { provide: AvatarImageStore, useValue: avatars },
      { provide: GoogleAvatarSource, useValue: google },
      AccountsPolicy,
      { provide: ACCOUNTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: SupabaseAdminService, useValue: supabase },
      { provide: EventEmitter2, useValue: events },
      { provide: PlansService, useValue: plans },
    ],
  }).compile();
  return {
    service: moduleRef.get(AccountsService),
    policy: moduleRef.get(AccountsPolicy),
    repo,
    supabase,
    events,
    plans,
    avatars,
    google,
  };
}

describe('AccountsService', () => {
  describe('policy (uỷ cho common/access/org-access.ts)', () => {
    it('tài khoản quản trị tổ chức chỉ có giao diện admin (RB-43)', async () => {
      const { policy } = await setup();
      expect(policy.modes(ADMIN)).toEqual(['admin']);
      expect(policy.canTeachClasses(ADMIN)).toBe(false);
    });

    it('tài khoản thường soạn quiz, mở Lớp, Giao bài và học lớp của người khác (RB-46)', async () => {
      const { policy } = await setup();
      expect(policy.modes(HA)).toEqual(['teacher', 'learner']);
      expect(policy.canTeachClasses(HA)).toBe(true);
    });
  });

  describe('getMe', () => {
    it('trả ACCOUNT_NOT_FOUND khi không có hồ sơ', async () => {
      const { service, repo } = await setup();
      repo.findProfile.mockResolvedValue(null);
      await expect(service.getMe(HA)).rejects.toMatchObject({
        code: 'ACCOUNT_NOT_FOUND',
      });
    });

    it('memberships chỉ gồm tổ chức JOINED, kèm tên tổ chức (RB-31)', async () => {
      const { service, repo, supabase } = await setup();
      supabase.loginProfile.mockResolvedValue({
        emailConfirmed: true,
        googleAvatarUrl: null,
      });
      repo.findProfile.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: HCMUS,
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
        memberships: [
          {
            id: 'm1',
            orgId: HCMUS,
            accountId: HA.id,
            email: HA.email,
            name: HA.name,
            role: 'TEACHER',
            status: 'JOINED',
            removedAt: null,
            studentId: null,
            invitedById: ADMIN.id,
            invitedAt: NOW,
            expiresAt: NOW,
            respondedAt: NOW,
            activationTokenHash: null,
            activationSentAt: null,
            activationSendCount: 0,
            org: { name: 'ĐH KHTN' },
          },
        ],
      });
      const me = await service.getMe(HA);
      expect(me.memberships).toEqual([
        { orgId: HCMUS, orgName: 'ĐH KHTN', role: 'TEACHER' },
      ]);
    });

    it('tính modes và canTeachClasses theo loại tài khoản (RB-43, RB-46)', async () => {
      const { service, repo } = await setup();
      repo.findProfile.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: HCMUS,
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
      });
      const meTeacher = await service.getMe(HA);
      expect(meTeacher.modes).toEqual(['teacher', 'learner']);
      expect(meTeacher.canTeachClasses).toBe(true);

      repo.findProfile.mockResolvedValue({
        id: ADMIN.id,
        email: ADMIN.email,
        name: ADMIN.name,
        activeOrgId: HCMUS,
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
      });
      const meAdmin = await service.getMe(ADMIN);
      expect(meAdmin.modes).toEqual(['admin']);
      // Tài khoản quản trị tổ chức không có gói cá nhân (RB-125).
      expect(meTeacher.plan).toEqual(MY_PLAN);
      expect(meAdmin.plan).toBeNull();
      expect(meAdmin.canTeachClasses).toBe(false);
    });

    it('emailVerified lấy từ Supabase; Supabase chưa cấu hình thì false', async () => {
      const { service, repo, supabase } = await setup();
      repo.findProfile.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: HCMUS,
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
      });
      supabase.loginProfile.mockResolvedValue({
        emailConfirmed: true,
        googleAvatarUrl: null,
      });
      const res1 = await service.getMe(HA);
      expect(res1.emailVerified).toBe(true);

      supabase.isConfigured = false;
      const res2 = await service.getMe(HA);
      expect(res2.emailVerified).toBe(false);
    });
  });

  describe('updateMe', () => {
    it('ghi tên đã trim rồi trả MeResponse mới (BR-TEA-01)', async () => {
      const { service, repo } = await setup();
      repo.updateName.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: 'Nguyễn Thu Hà Mới',
        activeOrgId: HCMUS,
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
      });
      const res = await service.updateMe(HA, { name: 'Nguyễn Thu Hà Mới' });
      expect(repo.updateName).toHaveBeenCalledWith(HA.id, 'Nguyễn Thu Hà Mới');
      expect(res.name).toBe('Nguyễn Thu Hà Mới');
    });

    it('tài khoản quản trị cũng đổi được tên của mình (RB-43)', async () => {
      const { service, repo } = await setup();
      repo.updateName.mockResolvedValue({
        id: ADMIN.id,
        email: ADMIN.email,
        name: 'Lê Quang Vinh Mới',
        activeOrgId: HCMUS,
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
      });
      const res = await service.updateMe(ADMIN, { name: 'Lê Quang Vinh Mới' });
      expect(repo.updateName).toHaveBeenCalledWith(
        ADMIN.id,
        'Lê Quang Vinh Mới',
      );
      expect(res.name).toBe('Lê Quang Vinh Mới');
    });
  });

  describe('updatePreferences (F55)', () => {
    const profile = (theme: 'LIGHT' | 'DARK' | 'SYSTEM') => ({
      id: HA.id,
      email: HA.email,
      name: HA.name,
      activeOrgId: HCMUS,
      termsVersion: null,
      termsAcceptedAt: null,
      deletedAt: null,
      theme,
      locale: 'VI' as const,
      isPlatformAdmin: false,
      suspendedAt: null,
      suspendReason: null,
      ...NO_AVATAR,
      createdAt: NOW,
      updatedAt: NOW,
      memberships: [],
    });

    it('ghi giao diện đã chọn và trả trong MeResponse (RB-97)', async () => {
      const { service, repo, supabase } = await setup();
      supabase.loginProfile.mockResolvedValue({
        emailConfirmed: true,
        googleAvatarUrl: null,
      });
      repo.updatePreferences.mockResolvedValue(profile('DARK'));
      const me = await service.updatePreferences(HA, { theme: 'DARK' });
      expect(repo.updatePreferences).toHaveBeenCalledWith(HA.id, {
        theme: 'DARK',
        locale: undefined,
      });
      expect(me.theme).toBe('DARK');
    });

    it('ghi ngôn ngữ, giữ nguyên giao diện (RB-96)', async () => {
      const { service, repo, supabase } = await setup();
      supabase.loginProfile.mockResolvedValue({
        emailConfirmed: true,
        googleAvatarUrl: null,
      });
      repo.updatePreferences.mockResolvedValue({
        ...profile('SYSTEM'),
        locale: 'EN',
      });
      const me = await service.updatePreferences(HA, { locale: 'EN' });
      expect(repo.updatePreferences).toHaveBeenCalledWith(HA.id, {
        theme: undefined,
        locale: 'EN',
      });
      expect(me.locale).toBe('EN');
    });

    it('body rỗng thì không ghi, trả hồ sơ hiện tại', async () => {
      const { service, repo, supabase } = await setup();
      supabase.loginProfile.mockResolvedValue({
        emailConfirmed: true,
        googleAvatarUrl: null,
      });
      repo.findProfile.mockResolvedValue(profile('SYSTEM'));
      const me = await service.updatePreferences(HA, {});
      expect(repo.updatePreferences).not.toHaveBeenCalled();
      expect(me.theme).toBe('SYSTEM');
    });
  });

  describe('setActiveOrganization', () => {
    it('chỉ chọn được tổ chức đã tham gia (RB-31)', async () => {
      const { service, repo } = await setup();
      repo.setActiveOrg.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: HCMUS,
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
      });
      const res = await service.setActiveOrganization(HA, {
        organizationId: HCMUS,
      });
      expect(repo.setActiveOrg).toHaveBeenCalledWith(HA.id, HCMUS);
      expect(res.activeOrgId).toBe(HCMUS);
    });

    it('tổ chức chưa tham gia hoặc chỉ có lời mời trả ORGANIZATION_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      const otherOrg = '99999999-9999-4999-8999-999999999999';
      await expect(
        service.setActiveOrganization(HA, { organizationId: otherOrg }),
      ).rejects.toMatchObject({ code: 'ORGANIZATION_NOT_FOUND' });
      expect(repo.setActiveOrg).not.toHaveBeenCalled();
    });

    it('tổ chức đã tham gia nhưng đang bị tạm khoá trả ORG_SUSPENDED (RB-116)', async () => {
      const { service, repo } = await setup();
      const suspended: AuthUser = {
        ...HA,
        kind: 'REGULAR',
        memberships: [],
        suspendedOrgIds: [HCMUS],
        suspendedMemberships: [{ orgId: HCMUS, role: 'TEACHER' }],
      };
      await expect(
        service.setActiveOrganization(suspended, { organizationId: HCMUS }),
      ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
      expect(repo.setActiveOrg).not.toHaveBeenCalled();
    });

    it('chọn lại tổ chức đang chọn vẫn thành công (idempotent)', async () => {
      const { service, repo } = await setup();
      repo.setActiveOrg.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: HCMUS,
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
      });
      const res = await service.setActiveOrganization(HA, {
        organizationId: HCMUS,
      });
      expect(res.activeOrgId).toBe(HCMUS);
    });

    it('organizationId = null về ngữ cảnh cá nhân, bỏ qua kiểm tra tổ chức (C-07)', async () => {
      const { service, repo } = await setup();
      repo.setActiveOrg.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: null,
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
      });
      const res = await service.setActiveOrganization(HA, {
        organizationId: null,
      });
      expect(repo.setActiveOrg).toHaveBeenCalledWith(HA.id, null);
      expect(res.activeOrgId).toBeNull();
    });
  });

  describe('listInvitations', () => {
    it('lấy lời mời theo id và email của người gọi', async () => {
      const { service, repo } = await setup();
      repo.listInvitations.mockResolvedValue([]);
      await service.listInvitations(HA);
      expect(repo.listInvitations).toHaveBeenCalledWith(HA.id, HA.email);
    });

    it('đánh dấu lời mời quá hạn theo giờ máy chủ (RB-32, NFR-09)', async () => {
      const { service, repo } = await setup();
      repo.listInvitations.mockResolvedValue([
        invitation(),
        invitation({ expiresAt: new Date(NOW.getTime() - 1) }),
      ]);
      const views = await service.listInvitations(HA);
      expect(views.map((v) => v.expired)).toEqual([false, true]);
      expect(views[0]).toMatchObject({
        orgName: 'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM',
        invitedBy: ADMIN.name,
        status: 'PENDING',
      });
    });

    it('chỉ trả lời mời PENDING hoặc INACTIVE, không trả JOINED, DECLINED (BR-ORG-04, kiểm tra ở repository)', async () => {
      const { service, repo } = await setup();
      repo.listInvitations.mockResolvedValue([
        invitation({ status: 'PENDING' }),
        invitation({ status: 'INACTIVE' }),
      ]);
      const views = await service.listInvitations(HA);
      expect(views).toHaveLength(2);
      expect(views.map((v) => v.status)).toEqual(['PENDING', 'INACTIVE']);
    });
  });

  describe('acceptTerms (F36, SCRUM-174)', () => {
    it('phiên bản khác LEGAL_TERMS_VERSION trả TERMS_VERSION_OUTDATED (RB-62)', async () => {
      const { service, repo } = await setup();
      await expect(
        service.acceptTerms(HA, { termsVersion: 'old' }),
      ).rejects.toMatchObject({ code: 'TERMS_VERSION_OUTDATED' });
      expect(repo.acceptTerms).not.toHaveBeenCalled();
    });
    it('ghi phiên bản và thời điểm theo clock.now()', async () => {
      const { service, repo } = await setup();
      repo.acceptTerms.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: null,
        termsVersion: LEGAL_TERMS_VERSION,
        termsAcceptedAt: NOW,
        deletedAt: null,
        theme: 'SYSTEM',
        locale: 'VI',
        isPlatformAdmin: false,
        suspendedAt: null,
        suspendReason: null,
        ...NO_AVATAR,
        createdAt: NOW,
        updatedAt: NOW,
        memberships: [],
      });
      const me = await service.acceptTerms(HA, {
        termsVersion: LEGAL_TERMS_VERSION,
      });
      expect(repo.acceptTerms).toHaveBeenCalledWith(
        HA.id,
        LEGAL_TERMS_VERSION,
        NOW,
      );
      expect(me.mustAcceptTerms).toBe(false);
    });
    it('đồng ý lại cùng phiên bản vẫn thành công', async () => {
      const { service, repo } = await setup();
      repo.acceptTerms.mockResolvedValue({
        id: HA.id,
        email: HA.email,
        name: HA.name,
        activeOrgId: null,
        termsVersion: LEGAL_TERMS_VERSION,
        termsAcceptedAt: NOW,
        deletedAt: null,
        theme: 'SYSTEM',
        locale: 'VI',
        isPlatformAdmin: false,
        suspendedAt: null,
        suspendReason: null,
        ...NO_AVATAR,
        createdAt: NOW,
        updatedAt: NOW,
        memberships: [],
      });
      await expect(
        service.acceptTerms(HA, {
          termsVersion: LEGAL_TERMS_VERSION,
        }),
      ).resolves.toMatchObject({ mustAcceptTerms: false });
    });
  });

  describe('checkDeletion (F36, SCRUM-174)', () => {
    it('canDelete true khi không có lý do chặn', async () => {
      const { service, repo } = await setup();
      repo.findDeletionBlockers.mockResolvedValue([]);
      await expect(service.checkDeletion(HA)).resolves.toEqual({
        canDelete: true,
        blockers: [],
      });
    });
    it('trả lý do chặn từ repository', async () => {
      const { service, repo } = await setup();
      repo.findDeletionBlockers.mockResolvedValue(['LIVE_RUNNING']);
      await expect(service.checkDeletion(HA)).resolves.toEqual({
        canDelete: false,
        blockers: ['LIVE_RUNNING'],
      });
    });
  });

  describe('deleteMe (F36, SCRUM-174)', () => {
    it('email sai từ chối và không ẩn danh', async () => {
      const { service, repo } = await setup();
      await expect(
        service.deleteMe(HA, { confirmEmail: 'other@hcmus.edu.vn' }),
      ).rejects.toMatchObject({ code: 'ACCOUNT_DELETE_CONFIRM_MISMATCH' });
      expect(repo.anonymize).not.toHaveBeenCalled();
    });
    it('chặn xoá khi còn tài nguyên mở', async () => {
      const { service, repo } = await setup();
      repo.findDeletionBlockers.mockResolvedValue(['ASSIGNMENT_OPEN']);
      await expect(
        service.deleteMe(HA, { confirmEmail: HA.email }),
      ).rejects.toMatchObject({ code: 'ACCOUNT_DELETE_BLOCKED' });
    });
    it('xoá Auth trước khi ẩn danh và xử lý email không phân biệt hoa thường', async () => {
      const { service, repo, supabase } = await setup();
      repo.findDeletionBlockers.mockResolvedValue([]);
      await service.deleteMe(HA, { confirmEmail: HA.email.toUpperCase() });
      expect(repo.anonymize).toHaveBeenCalledWith(HA.id, NOW);
      expect(supabase.deleteUser).toHaveBeenCalledWith(HA.id);
      expect(supabase.deleteUser.mock.invocationCallOrder[0]).toBeLessThan(
        repo.anonymize.mock.invocationCallOrder[0],
      );
    });
    it('Supabase lỗi trả 500, không ẩn danh và không phát audit', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findDeletionBlockers.mockResolvedValue([]);
      supabase.deleteUser.mockRejectedValue(new Error('provider unavailable'));
      await expect(
        service.deleteMe(HA, { confirmEmail: HA.email }),
      ).rejects.toMatchObject({
        code: 'INTERNAL_ERROR',
        detail: 'Chưa xoá được tài khoản, thử lại sau.',
      });
      expect(repo.anonymize).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('Supabase chưa cấu hình trả 503 AUTH_NOT_CONFIGURED, không ẩn danh', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findDeletionBlockers.mockResolvedValue([]);
      supabase.isConfigured = false;

      await expect(
        service.deleteMe(HA, { confirmEmail: HA.email }),
      ).rejects.toMatchObject({
        code: 'AUTH_NOT_CONFIGURED',
        status: 503,
      });
      expect(supabase.deleteUser).not.toHaveBeenCalled();
      expect(repo.anonymize).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('live hay bài giao mở trong lúc xoá Auth: ẩn danh kiểm lại, trả 409, không phát audit; xong việc thì xoá lại được (SCRUM-368)', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findDeletionBlockers.mockResolvedValue([]);
      // Lúc kiểm đầu tiên chưa có gì; trong lúc gọi Supabase xoá Auth thì tab khác mở phiên live.
      repo.anonymize.mockResolvedValueOnce({
        blockers: ['LIVE_RUNNING'],
        avatarPaths: [],
      });
      jest.mocked(reportError).mockClear();

      await expect(
        service.deleteMe(HA, { confirmEmail: HA.email }),
      ).rejects.toMatchObject({
        code: 'ACCOUNT_DELETE_BLOCKED',
        detail:
          'Chưa hoàn tất xoá tài khoản vì bạn đang có phiên live chưa kết thúc. Kết thúc hoạt động đó rồi xoá lại.',
      });
      expect(supabase.deleteUser).toHaveBeenCalledWith(HA.id);
      expect(events.emit).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining(HA.id),
        }),
      );

      // Kết thúc phiên live rồi gọi lại: Auth đã không còn nên lần này ẩn danh xong và phát audit.
      await service.deleteMe(HA, { confirmEmail: HA.email });
      expect(repo.anonymize).toHaveBeenCalledTimes(2);
      expect(events.emit).toHaveBeenCalledTimes(1);
    });
    it('ẩn danh lỗi sau khi đã xoá Auth thì ném lại lỗi, không phát audit', async () => {
      const { service, repo, supabase, events } = await setup();
      repo.findDeletionBlockers.mockResolvedValue([]);
      repo.anonymize.mockRejectedValueOnce(new Error('db timeout'));

      await expect(
        service.deleteMe(HA, { confirmEmail: HA.email }),
      ).rejects.toThrow('db timeout');
      expect(supabase.deleteUser).toHaveBeenCalledWith(HA.id);
      expect(events.emit).not.toHaveBeenCalled();

      // Gọi lại: deleteUser coi Auth không còn là đã xoá, nên lần này ẩn danh xong và phát audit.
      await service.deleteMe(HA, { confirmEmail: HA.email });
      expect(repo.anonymize).toHaveBeenCalledTimes(2);
      expect(events.emit).toHaveBeenCalledTimes(1);
      expect(events.emit.mock.calls[0][1]).toMatchObject({
        action: 'account.delete',
      });
    });
  });

  describe('exportMyData (F36, SCRUM-174)', () => {
    it('đọc export theo id của người gọi', async () => {
      const { service, repo } = await setup();
      const account = {
        id: HA.id,
        email: HA.email,
        name: HA.name,
        termsVersion: null,
        termsAcceptedAt: null,
        createdAt: NOW,
      } as never;
      repo.findExportData.mockResolvedValue({
        account,
        memberships: [],
        classes: [],
        attempts: [],
        liveParticipations: [],
        paperExams: [],
        quizzes: [],
      });
      const out = await service.exportMyData(HA);
      expect(repo.findExportData).toHaveBeenCalledWith(HA.id);
      expect(out.exportedAt).toBe(NOW.toISOString());
    });
    it('định dạng exportedAt ISO theo clock.now()', async () => {
      const { service, repo } = await setup();
      repo.findExportData.mockResolvedValue({
        account: {
          id: HA.id,
          email: HA.email,
          name: HA.name,
          termsVersion: null,
          termsAcceptedAt: null,
          createdAt: NOW,
        } as never,
        memberships: [],
        classes: [],
        attempts: [],
        liveParticipations: [],
        paperExams: [],
        quizzes: [],
      });
      await expect(service.exportMyData(HA)).resolves.toMatchObject({
        exportedAt: NOW.toISOString(),
      });
    });
  });

  describe('ảnh đại diện (SCRUM-442, RB-150, RB-151)', () => {
    const GOOGLE = 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c';
    const profile = (patch: Partial<AccountProfile> = {}): AccountProfile => ({
      ...NO_AVATAR,
      id: HA.id,
      email: HA.email,
      name: HA.name,
      activeOrgId: null,
      termsVersion: LEGAL_TERMS_VERSION,
      termsAcceptedAt: NOW,
      deletedAt: null,
      theme: 'SYSTEM',
      locale: 'VI',
      isPlatformAdmin: false,
      suspendedAt: null,
      suspendReason: null,
      createdAt: NOW,
      updatedAt: NOW,
      memberships: [],
      ...patch,
    });
    /** Repository giả ghi thật vào một hồ sơ, để kiểm chuỗi thao tác của người dùng. */
    async function setupWith(initial: Partial<AccountProfile> = {}) {
      const ctx = await setup();
      let current = profile(initial);
      ctx.repo.findProfile.mockImplementation(async () => current);
      ctx.repo.saveAvatar.mockImplementation(async (_id, change) => {
        const old = [current.avatarImagePath, current.providerAvatarPath];
        current = { ...current, ...change };
        const kept = [current.avatarImagePath, current.providerAvatarPath];
        return {
          profile: current,
          replacedPaths: old.filter(
            (path): path is string => path !== null && !kept.includes(path),
          ),
        };
      });
      return ctx;
    }
    const jpeg = (patch: Partial<UploadedAvatarFile> = {}) => ({
      buffer: Buffer.from('anh'),
      mimetype: 'image/jpeg',
      size: 3,
      ...patch,
    });
    const google = (ctx: Awaited<ReturnType<typeof setup>>) =>
      ctx.supabase.loginProfile.mockResolvedValue({
        emailConfirmed: true,
        googleAvatarUrl: GOOGLE,
      });

    it('đăng nhập Google lần đầu: chép ảnh về kho và hiện ngay', async () => {
      const ctx = await setupWith();
      google(ctx);
      ctx.google.download.mockResolvedValue(Buffer.from('anh google'));
      ctx.avatars.put.mockResolvedValue('ha/google.webp');

      await expect(ctx.service.getMe(HA)).resolves.toMatchObject({
        emailVerified: true,
        avatar: { kind: 'IMAGE', url: 'https://kho.test/ha/google.webp' },
        avatarChoice: 'PROVIDER',
        providerAvatar: { url: 'https://kho.test/ha/google.webp' },
      });
      expect(ctx.google.download).toHaveBeenCalledWith(GOOGLE);

      await ctx.service.getMe(HA);
      expect(ctx.google.download).toHaveBeenCalledTimes(1);
    });

    it('đăng nhập lại bằng Google không ghi đè ảnh người dùng đã chọn', async () => {
      const ctx = await setupWith({
        avatarChoice: 'UPLOAD',
        avatarImagePath: 'ha/tu-chon.webp',
      });
      google(ctx);
      ctx.google.download.mockResolvedValue(Buffer.from('anh google'));
      ctx.avatars.put.mockResolvedValue('ha/google.webp');
      const me = await ctx.service.getMe(HA);
      expect(me.avatar).toMatchObject({
        url: 'https://kho.test/ha/tu-chon.webp',
      });
      // Vẫn chép về để dùng lại được từ hộp đổi ảnh.
      expect(me.providerAvatar).toMatchObject({
        url: 'https://kho.test/ha/google.webp',
      });
      expect(ctx.avatars.remove).toHaveBeenCalledWith([]);
    });

    it('chưa đồng ý điều khoản, vừa thử xong hay request khác đang chép thì không gọi Google', async () => {
      const recently = new Date(NOW.getTime() - 60_000);
      for (const initial of [
        { termsVersion: null },
        // Bản 1.0 chưa nhắc tới ảnh đại diện: phải đồng ý lại rồi mới chép.
        { termsVersion: '1.0' },
        { providerAvatarCheckedAt: recently },
      ]) {
        const ctx = await setupWith(initial);
        google(ctx);
        await expect(ctx.service.getMe(HA)).resolves.toMatchObject({
          avatar: null,
        });
        expect(ctx.repo.claimProviderAvatar).not.toHaveBeenCalled();
      }
      const ctx = await setupWith();
      google(ctx);
      ctx.repo.claimProviderAvatar.mockResolvedValue(false);
      await ctx.service.getMe(HA);
      expect(ctx.google.download).not.toHaveBeenCalled();
    });

    it('Google hay kho ảnh lỗi thì GET /me vẫn trả, hiện chữ cái đầu', async () => {
      const ctx = await setupWith();
      google(ctx);
      ctx.google.download.mockRejectedValue(new Error('mất mạng'));
      await expect(ctx.service.getMe(HA)).resolves.toMatchObject({
        emailVerified: true,
        avatar: null,
        providerAvatar: null,
      });
    });

    it('Google treo thì GET /me chỉ chờ có hạn', async () => {
      const ctx = await setupWith();
      google(ctx);
      ctx.google.download.mockReturnValue(new Promise(() => undefined));
      jest.useFakeTimers();
      try {
        const me = ctx.service.getMe(HA);
        await jest.advanceTimersByTimeAsync(3_000);
        await expect(me).resolves.toMatchObject({ avatar: null });
      } finally {
        jest.useRealTimers();
      }
    });

    it('tải ảnh lên thì dùng ngay; thay ảnh và chọn ảnh có sẵn đều xoá ảnh cũ khỏi kho', async () => {
      const ctx = await setupWith({ providerAvatarPath: 'ha/google.webp' });
      ctx.avatars.put.mockResolvedValueOnce('ha/1.webp');
      await expect(
        ctx.service.putAvatarImage(HA, jpeg()),
      ).resolves.toMatchObject({
        avatarChoice: 'UPLOAD',
        avatar: { url: 'https://kho.test/ha/1.webp' },
      });
      ctx.avatars.put.mockResolvedValueOnce('ha/2.webp');
      await ctx.service.putAvatarImage(HA, jpeg());
      expect(ctx.avatars.remove).toHaveBeenLastCalledWith(['ha/1.webp']);

      await expect(
        ctx.service.updateAvatar(HA, { choice: 'PRESET', preset: 'avatar-02' }),
      ).resolves.toMatchObject({ avatarChoice: 'PRESET' });
      expect(ctx.repo.saveAvatar).toHaveBeenLastCalledWith(HA.id, {
        avatarChoice: 'PRESET',
        avatarPreset: 'avatar-02',
        avatarImagePath: null,
      });
      expect(ctx.avatars.remove).toHaveBeenLastCalledWith(['ha/2.webp']);
    });

    it('gỡ ảnh thì về chữ cái đầu dù có ảnh Google; chọn lại ảnh Google được', async () => {
      const ctx = await setupWith({ providerAvatarPath: 'ha/google.webp' });
      await expect(ctx.service.removeAvatar(HA)).resolves.toMatchObject({
        avatarChoice: 'NONE',
        avatar: null,
        providerAvatar: { url: 'https://kho.test/ha/google.webp' },
      });
      await expect(
        ctx.service.updateAvatar(HA, { choice: 'PROVIDER' }),
      ).resolves.toMatchObject({
        avatar: { url: 'https://kho.test/ha/google.webp' },
      });
    });

    it('ảnh Microsoft chỉ thay ảnh nhà cung cấp, không đổi ảnh đã chọn', async () => {
      const ctx = await setupWith({
        avatarChoice: 'UPLOAD',
        avatarImagePath: 'ha/tu-chon.webp',
        providerAvatarPath: 'ha/ms-cu.webp',
      });
      ctx.avatars.put.mockResolvedValue('ha/ms.webp');
      await expect(
        ctx.service.putAvatarImage(HA, jpeg(), 'MICROSOFT'),
      ).resolves.toMatchObject({
        avatar: { url: 'https://kho.test/ha/tu-chon.webp' },
        providerAvatar: { url: 'https://kho.test/ha/ms.webp' },
      });
      expect(ctx.avatars.remove).toHaveBeenCalledWith(['ha/ms-cu.webp']);
    });

    it('thiếu tệp, sai loại hay quá 2 MB thì ACCOUNT_AVATAR_INVALID, không lưu', async () => {
      const ctx = await setupWith();
      for (const file of [
        undefined,
        jpeg({ mimetype: 'application/pdf' }),
        jpeg({ size: 2 * 1024 * 1024 + 1 }),
      ])
        await expect(
          ctx.service.putAvatarImage(HA, file),
        ).rejects.toMatchObject({ code: 'ACCOUNT_AVATAR_INVALID' });
      expect(ctx.avatars.put).not.toHaveBeenCalled();
    });

    it('ghi database lỗi hay tài khoản vừa bị xoá thì xoá ảnh mới, giữ ảnh cũ', async () => {
      const ctx = await setupWith({ avatarImagePath: 'ha/cu.webp' });
      ctx.avatars.put.mockResolvedValue('ha/moi.webp');
      ctx.repo.saveAvatar.mockRejectedValueOnce(new Error('db timeout'));
      await expect(ctx.service.putAvatarImage(HA, jpeg())).rejects.toThrow(
        'db timeout',
      );
      ctx.repo.saveAvatar.mockResolvedValueOnce(null);
      await expect(
        ctx.service.putAvatarImage(HA, jpeg()),
      ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
      expect(ctx.avatars.remove.mock.calls).toEqual([
        [['ha/moi.webp']],
        [['ha/moi.webp']],
      ]);
    });

    it('xoá tài khoản thì xoá ảnh khỏi kho; xoá không được thì báo vận hành (RB-64)', async () => {
      const ctx = await setupWith();
      const avatarPaths = ['ha/tu-chon.webp', 'ha/google.webp'];
      ctx.repo.findDeletionBlockers.mockResolvedValue([]);
      ctx.repo.anonymize.mockResolvedValue({ blockers: [], avatarPaths });
      jest.mocked(reportError).mockClear();
      await ctx.service.deleteMe(HA, { confirmEmail: HA.email });
      expect(ctx.avatars.remove).toHaveBeenCalledWith(avatarPaths);
      expect(reportError).not.toHaveBeenCalled();

      ctx.avatars.remove.mockResolvedValue(false);
      await ctx.service.deleteMe(HA, { confirmEmail: HA.email });
      expect(reportError).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('ha/google.webp'),
        }),
      );
      expect(ctx.events.emit).toHaveBeenCalledTimes(2);
    });

    it('tải dữ liệu của tôi có ảnh (RB-66)', async () => {
      const ctx = await setupWith();
      ctx.repo.findExportData.mockResolvedValue({
        account: {
          ...profile({
            avatarChoice: 'UPLOAD',
            avatarImagePath: 'ha/tu-chon.webp',
          }),
          kind: 'REGULAR',
        },
        memberships: [],
        classes: [],
        attempts: [],
        liveParticipations: [],
        paperExams: [],
        quizzes: [],
      });
      const out = await ctx.service.exportMyData(HA);
      expect(out.profile.avatar).toEqual({
        choice: 'UPLOAD',
        preset: null,
        image: 'data:ha/tu-chon.webp',
        providerImage: null,
      });
    });

    it('DTO: ảnh có sẵn phải có mã đúng; PROVIDER không cần mã', async () => {
      const pipe = createValidationPipe();
      const parse = (value: unknown) =>
        pipe.transform(value, { type: 'body', metatype: UpdateAvatarDto });
      await expect(
        parse({ choice: 'PRESET', preset: 'avatar-12' }),
      ).resolves.toMatchObject({ preset: 'avatar-12' });
      await expect(parse({ choice: 'PROVIDER' })).resolves.toMatchObject({
        choice: 'PROVIDER',
      });
      for (const value of [
        { choice: 'PRESET' },
        { choice: 'PRESET', preset: 'avatar-99' },
        { choice: 'UPLOAD' },
        {},
      ])
        await expect(parse(value)).rejects.toMatchObject({
          code: 'VALIDATION_FAILED',
        });
    });
  });
});

describe('SupabaseJwtGuard: chưa kích hoạt (SCRUM-186)', () => {
  it('từ chối tài khoản chỉ có membership INACTIVE, nhưng không chặn khi đã JOINED nơi khác', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({
        id: HA.id,
        kind: 'REGULAR',
        email: HA.email,
        name: HA.name,
        deletedAt: null,
        activeOrgId: null,
        isPlatformAdmin: false,
        suspendedAt: null,
        termsVersion: LEGAL_TERMS_VERSION,
        memberships: [
          {
            orgId: HCMUS,
            role: 'LEARNER',
            status: 'INACTIVE',
            org: { kind: 'ENTERPRISE', suspendedAt: null },
          },
        ],
      })
      .mockResolvedValueOnce({
        id: HA.id,
        kind: 'REGULAR',
        email: HA.email,
        name: HA.name,
        deletedAt: null,
        activeOrgId: HCMUS,
        isPlatformAdmin: false,
        suspendedAt: null,
        termsVersion: LEGAL_TERMS_VERSION,
        memberships: [
          {
            orgId: HCMUS,
            role: 'TEACHER',
            status: 'JOINED',
            org: { kind: 'ENTERPRISE', suspendedAt: null },
          },
          {
            orgId: HCMUS,
            role: 'LEARNER',
            status: 'INACTIVE',
            org: { kind: 'ENTERPRISE', suspendedAt: null },
          },
        ],
      });
    const guard = new SupabaseJwtGuard(
      {} as never,
      { get: () => 'true' } as never,
      {
        db: {
          account: { findUnique },
          organization: { findMany: jest.fn().mockResolvedValue([]) },
        },
      } as never,
      {} as never,
    );

    await expect(
      guard.authenticate({ 'x-dev-account-id': HA.id }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(
      guard.authenticate({ 'x-dev-account-id': HA.id }),
    ).resolves.toMatchObject({
      memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
    });
    expect(findUnique).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        select: expect.objectContaining({
          memberships: {
            where: {
              status: { in: ['JOINED', 'INACTIVE'] },
              removedAt: null,
            },
            select: expect.any(Object),
          },
        }),
      }),
    );
  });
});

describe('SupabaseJwtGuard: không gian cá nhân và chỗ chứa bị khoá (RB-116, RB-122)', () => {
  const PERSONAL = '88888888-8888-4888-8888-888888888888';
  const load = (memberships: object[], suspended: string[] = []) => {
    const findMany = jest
      .fn()
      .mockResolvedValue(suspended.map((id) => ({ id })));
    const guard = new SupabaseJwtGuard(
      {} as never,
      { get: () => 'true' } as never,
      {
        db: {
          account: {
            findUnique: jest.fn().mockResolvedValue({
              id: HA.id,
              kind: 'REGULAR',
              email: HA.email,
              name: HA.name,
              deletedAt: null,
              activeOrgId: null,
              isPlatformAdmin: false,
              suspendedAt: null,
              termsVersion: LEGAL_TERMS_VERSION,
              memberships,
            }),
          },
          organization: { findMany },
        },
      } as never,
      {} as never,
    );
    return {
      findMany,
      user: guard.authenticate({ 'x-dev-account-id': HA.id }),
    };
  };
  const row = (
    orgId: string,
    kind: string,
    suspendedAt: Date | null = null,
  ) => ({
    orgId,
    role: 'LEARNER',
    status: 'JOINED',
    org: { kind, suspendedAt },
  });

  it('dòng danh bạ trong không gian cá nhân không thành tổ chức đã tham gia', async () => {
    const { user } = load([
      row(PERSONAL, 'PERSONAL'),
      row(HCMUS, 'ENTERPRISE'),
    ]);
    await expect(user).resolves.toMatchObject({
      memberships: [{ orgId: HCMUS, role: 'LEARNER' }],
    });
  });

  it('chỗ chứa bị khoá của lớp mình dạy hay học vào suspendedOrgIds dù không có dòng thành viên', async () => {
    const { user, findMany } = load([], [HCMUS]);
    const loaded = await user;
    expect(loaded?.suspendedOrgIds).toEqual([HCMUS]);
    expect(loaded?.suspendedMemberships).toBeUndefined();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          suspendedAt: { not: null },
          OR: [
            { ownerId: HA.id },
            { classes: { some: { ownerId: HA.id } } },
            {
              classes: {
                some: {
                  members: { some: { accountId: HA.id, removedAt: null } },
                },
              },
            },
          ],
        },
      }),
    );
  });

  it('tổ chức vừa có dòng thành viên vừa chứa lớp chỉ ghi một lần', async () => {
    const { user } = load([row(HCMUS, 'ENTERPRISE', NOW)], [HCMUS]);
    await expect(user).resolves.toMatchObject({
      memberships: [],
      suspendedOrgIds: [HCMUS],
      suspendedMemberships: [{ orgId: HCMUS, role: 'LEARNER' }],
    });
  });
});

describe('SupabaseJwtGuard: xác minh Google/Microsoft (SCRUM-291)', () => {
  const oauthClaims = { sub: HA.id, amr: [{ method: 'oauth', timestamp: 1 }] };
  const config = {
    get: (key: string) =>
      ({
        AUTH_DEV_BYPASS: 'false',
        SUPABASE_JWKS_URL:
          'https://example.supabase.co/auth/v1/.well-known/jwks.json',
        SUPABASE_URL: 'https://example.supabase.co',
      })[key],
  };
  const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const PAST = new Date(Date.now() - 1000);
  const membership = (status: string, expiresAt = FUTURE, orgId = HCMUS) => ({
    orgId,
    role: 'LEARNER',
    status,
    expiresAt,
    org: { kind: 'ENTERPRISE', suspendedAt: null },
  });
  const account = (memberships: object[], kind = 'REGULAR') => ({
    id: HA.id,
    kind,
    email: HA.email,
    name: HA.name,
    deletedAt: null,
    activeOrgId: null,
    isPlatformAdmin: false,
    suspendedAt: null,
    termsVersion: LEGAL_TERMS_VERSION,
    memberships,
  });
  // Guard chỉ gọi cổng kích hoạt (OrganizationsService cài đặt), không tự ghi database.
  const makeGuard = (
    findUnique: jest.Mock,
    activateByVerifiedSession: jest.Mock = jest.fn(),
  ) => ({
    guard: new SupabaseJwtGuard(
      {} as never,
      config as never,
      {
        db: {
          account: { findUnique },
          organization: { findMany: jest.fn().mockResolvedValue([]) },
        },
      } as never,
      { activateByVerifiedSession } as never,
    ),
    activateByVerifiedSession,
  });

  beforeEach(() => {
    const jwtVerify = jest.requireMock('jose').jwtVerify as jest.Mock;
    jwtVerify.mockReset();
    jwtVerify.mockResolvedValue({ payload: oauthClaims });
  });

  it('phiên OAuth còn lời mời INACTIVE còn hạn: gọi OrganizationsService kích hoạt rồi nạp lại hồ sơ', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce(account([membership('INACTIVE')]))
      .mockResolvedValueOnce(
        account([
          membership('JOINED'),
          membership('PENDING', FUTURE, 'other-org'),
        ]),
      );
    const { guard, activateByVerifiedSession } = makeGuard(
      findUnique,
      jest.fn().mockResolvedValue(1),
    );

    await expect(
      guard.authenticate({ authorization: 'Bearer oauth-token' }),
    ).resolves.toMatchObject({
      memberships: [{ orgId: HCMUS, role: 'LEARNER' }],
    });
    expect(activateByVerifiedSession).toHaveBeenCalledTimes(1);
    expect(activateByVerifiedSession).toHaveBeenCalledWith(HA.id);
    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it('phiên OAuth đã có dòng JOINED và không còn INACTIVE thì không gọi kích hoạt', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValue(account([membership('JOINED')]));
    const { guard, activateByVerifiedSession } = makeGuard(findUnique);

    await expect(
      guard.authenticate({ authorization: 'Bearer oauth-token' }),
    ).resolves.toMatchObject({ memberships: [{ orgId: HCMUS }] });
    expect(activateByVerifiedSession).not.toHaveBeenCalled();
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('không tự kích hoạt khi phiên dùng mật khẩu hoặc lời mời đã hết hạn', async () => {
    const jwtVerify = jest.requireMock('jose').jwtVerify as jest.Mock;
    jwtVerify.mockResolvedValueOnce({
      payload: { sub: HA.id, amr: [{ method: 'password', timestamp: 1 }] },
    });
    const password = makeGuard(
      jest.fn().mockResolvedValue(account([membership('INACTIVE')])),
    );
    await expect(
      password.guard.authenticate({ authorization: 'Bearer password-token' }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(password.activateByVerifiedSession).not.toHaveBeenCalled();

    const expired = makeGuard(
      jest.fn().mockResolvedValue(account([membership('INACTIVE', PAST)])),
    );
    await expect(
      expired.guard.authenticate({ authorization: 'Bearer oauth-token' }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(expired.activateByVerifiedSession).not.toHaveBeenCalled();
  });

  it('chặn OAuth với tài khoản quản trị tổ chức trước khi đổi membership', async () => {
    const findUnique = jest.fn().mockResolvedValue(
      account(
        [
          {
            orgId: HCMUS,
            role: 'ADMIN',
            status: 'JOINED',
            expiresAt: FUTURE,
            org: { kind: 'ENTERPRISE', suspendedAt: null },
          },
        ],
        'ORG_ADMIN',
      ),
    );
    const { guard, activateByVerifiedSession } = makeGuard(findUnique);

    await expect(
      guard.authenticate({ authorization: 'Bearer oauth-token' }),
    ).rejects.toMatchObject({
      code: 'REGULAR_ACCOUNT_ONLY',
      message:
        'Tài khoản quản trị tổ chức chỉ đăng nhập bằng email và mật khẩu.',
    });
    expect(activateByVerifiedSession).not.toHaveBeenCalled();
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('kích hoạt lỗi thì trả INTERNAL_ERROR và không nạp lại hồ sơ', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValue(account([membership('INACTIVE')]));
    const { guard } = makeGuard(
      findUnique,
      jest.fn().mockRejectedValue(new Error('db down')),
    );

    await expect(
      guard.authenticate({ authorization: 'Bearer oauth-token' }),
    ).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    expect(findUnique).toHaveBeenCalledTimes(1);
  });
});

describe('Thông báo kiểm tra dữ liệu tiếng Việt (SCRUM-188)', () => {
  const pipe = createValidationPipe();
  const fieldErrorsOf = async (
    metatype: new () => object,
    value: unknown,
  ): Promise<{ field: string; message: string }[]> => {
    try {
      await pipe.transform(value, { type: 'body', metatype });
    } catch (e) {
      return (e as { fieldErrors?: { field: string; message: string }[] })
        .fieldErrors as { field: string; message: string }[];
    }
    throw new Error('Không có lỗi kiểm tra dữ liệu');
  };
  const noEnglish = (errors: { message: string }[]) =>
    errors.every((e) => !/\b(must|should)\b/.test(e.message));

  it('câu mặc định tiếng Anh của class-validator được đổi sang tiếng Việt', () => {
    expect(vietnameseMessage('isString', 'name must be a string')).toBe(
      'Phải là chuỗi chữ.',
    );
    expect(
      vietnameseMessage(
        'maxLength',
        'name must be shorter than or equal to 20 characters',
      ),
    ).toBe('Tối đa 20 ký tự.');
    expect(
      vietnameseMessage('whitelistValidation', 'property foo should not exist'),
    ).toBe('Trường này không được phép gửi lên.');
    expect(vietnameseMessage('isUuid', 'Tên đã có message riêng.')).toBe(
      'Tên đã có message riêng.',
    );
  });

  it('accounts: thiếu phiên bản điều khoản, tên quá 60 ký tự', async () => {
    // Pipe tự đổi số sang chuỗi (enableImplicitConversion) nên thử bằng trường bị thiếu.
    const e1 = await fieldErrorsOf(AcceptTermsDto, {});
    expect(e1[0]).toMatchObject({ field: 'termsVersion' });
    expect(noEnglish(e1)).toBe(true);
    const e2 = await fieldErrorsOf(UpdateMeDto, { name: 'a'.repeat(61) });
    expect(e2[0].message).toBe('Tên hiển thị tối đa 60 ký tự.');
    const e3 = await fieldErrorsOf(UpdatePreferencesDto, { theme: 'BLUE' });
    expect(e3[0].message).toBe('Giao diện phải là LIGHT, DARK hoặc SYSTEM.');
    const e4 = await fieldErrorsOf(UpdatePreferencesDto, { locale: 'FR' });
    expect(e4[0].message).toBe('Ngôn ngữ phải là VI hoặc EN.');
  });

  it('classes: dòng nhập danh sách lớp thiếu trường, trường lạ', async () => {
    const e = await fieldErrorsOf(ImportStudentsDto, {
      students: [{ name: 'Trần Minh Khoa' }],
      extra: true,
    });
    expect(e.map((x) => x.field)).toEqual(
      expect.arrayContaining([
        'students[0].studentId',
        'students[0].email',
        'extra',
      ]),
    );
    expect(noEnglish(e)).toBe(true);
  });

  it('organizations: vai trò mời không hợp lệ', async () => {
    const e = await fieldErrorsOf(InviteDto, {
      emails: ['khoa.tm@hcmus.edu.vn'],
      role: 'OWNER',
    });
    expect(e[0]).toMatchObject({ field: 'role' });
    expect(noEnglish(e)).toBe(true);
  });

  it('subjects: thêm quá 100 quiz một lần', async () => {
    const ids = Array.from(
      { length: 101 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    const e = await fieldErrorsOf(AddSubjectQuizzesDto, { quizIds: ids });
    expect(e[0].message).toBe('Mỗi lần thêm tối đa 100 quiz.');
  });
});

/** Truy vấn lý do chặn xoá trong giao dịch ẩn danh, mặc định không có lý do nào (SCRUM-368). */
const noBlockers = () => ({
  liveSession: { count: jest.fn().mockResolvedValue(0) },
  assignment: { count: jest.fn().mockResolvedValue(0) },
  paperExam: { count: jest.fn().mockResolvedValue(0) },
  // Khoá dòng tài khoản, trả đường dẫn ảnh đại diện (RB-64).
  $queryRaw: jest.fn().mockResolvedValue([]),
});

describe('AccountsPrismaRepository.anonymize (RB-102)', () => {
  it('xoá lượt tự chơi và đánh giá sao của tài khoản trong cùng giao dịch', async () => {
    const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
    const many = () => ({ updateMany: jest.fn(), deleteMany: jest.fn() });
    const tx = {
      ...noBlockers(),
      account: { update: jest.fn() },
      orgMember: { ...many(), findMany: jest.fn().mockResolvedValue([]) },
      classroom: many(),
      classMember: many(),
      organization: many(),
      assignmentRecipient: many(),
      liveParticipant: many(),
      quiz: many(),
      notification: many(),
      quizPlay: many(),
      quizRating: many(),
      ltiUserLink: many(),
      ltiResourceLinkMember: many(),
      ltiPlatform: many(),
      ltiToolKey: many(),
    };
    const repo = new AccountsPrismaRepository({
      db: {
        $transaction: (fn: (t: typeof tx) => Promise<void>) => fn(tx),
      },
    } as unknown as PrismaService);
    tx.$queryRaw.mockResolvedValue([
      { image: 'a/tu-chon.webp', provider: null },
    ]);
    await expect(
      repo.anonymize(ACCOUNT_ID, new Date('2026-12-02T08:00:00.000Z')),
    ).resolves.toEqual({ blockers: [], avatarPaths: ['a/tu-chon.webp'] });
    // Ảnh đại diện là dữ liệu cá nhân (RB-64).
    expect(tx.account.update.mock.calls[0][0].data).toMatchObject({
      avatarChoice: 'NONE',
      avatarPreset: null,
      avatarImagePath: null,
      providerAvatarPath: null,
    });
    // Admin xoá tài khoản thì không còn giữ vai trò trong nhóm (RB-143).
    const at = new Date('2026-12-02T08:00:00.000Z');
    expect(tx.classMember.updateMany).toHaveBeenCalledWith({
      where: { accountId: ACCOUNT_ID, role: 'ADMIN', removedAt: null },
      data: { role: 'MEMBER', roleSetAt: at, removedAt: at, removal: 'LEFT' },
    });
    expect(tx.quizPlay.deleteMany).toHaveBeenCalledWith({
      where: { accountId: ACCOUNT_ID },
    });
    expect(tx.quizRating.deleteMany).toHaveBeenCalledWith({
      where: { accountId: ACCOUNT_ID },
    });
    // Ghép với LMS (ADR-0013): xoá để LMS không mở lại vào tài khoản đã xoá, không gửi điểm.
    expect(tx.ltiUserLink.deleteMany).toHaveBeenCalledWith({
      where: { accountId: ACCOUNT_ID },
    });
    expect(tx.ltiPlatform.deleteMany).toHaveBeenCalledWith({
      where: { ownerId: ACCOUNT_ID },
    });
    expect(tx.ltiToolKey.deleteMany).toHaveBeenCalledWith({
      where: { ownerId: ACCOUNT_ID },
    });
    expect(tx.ltiResourceLinkMember.deleteMany).toHaveBeenCalledWith({
      where: { accountId: ACCOUNT_ID },
    });
  });
});

describe('AccountsPrismaRepository.anonymize kiểm lại lý do chặn (SCRUM-368)', () => {
  it('live hay bài giao mở sau lần kiểm đầu: trả lý do chặn, không ẩn danh gì trong giao dịch', async () => {
    const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';
    const many = () => ({ updateMany: jest.fn(), deleteMany: jest.fn() });
    const tx = {
      ...noBlockers(),
      account: { update: jest.fn() },
      orgMember: { ...many(), findMany: jest.fn().mockResolvedValue([]) },
      classroom: many(),
      classMember: many(),
      organization: many(),
      assignmentRecipient: many(),
      liveParticipant: many(),
      quiz: many(),
      notification: many(),
      quizPlay: many(),
      quizRating: many(),
      ltiUserLink: many(),
      ltiResourceLinkMember: many(),
      ltiPlatform: many(),
      ltiToolKey: many(),
    };
    tx.liveSession.count.mockResolvedValue(1);
    tx.assignment.count.mockResolvedValue(1);
    const repo = new AccountsPrismaRepository({
      db: {
        $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      },
    } as unknown as PrismaService);

    await expect(
      repo.anonymize(ACCOUNT_ID, new Date('2026-12-21T08:00:00.000Z')),
    ).resolves.toEqual({
      blockers: ['LIVE_RUNNING', 'ASSIGNMENT_OPEN'],
      avatarPaths: [],
    });
    // Kiểm bằng chính giao dịch ẩn danh, không phải kết nối ngoài.
    expect(tx.liveSession.count).toHaveBeenCalledWith({
      where: { ownerId: ACCOUNT_ID, status: { in: ['WAITING', 'RUNNING'] } },
    });
    expect(tx.account.update).not.toHaveBeenCalled();
    expect(tx.orgMember.updateMany).not.toHaveBeenCalled();
    expect(tx.quiz.updateMany).not.toHaveBeenCalled();
  });
});

describe('AccountsPrismaRepository chặn xoá quản trị viên (SCRUM-288)', () => {
  const ACCOUNT_ID = '22222222-2222-4222-8222-222222222222';
  const fakeDb = () => ({
    orgMember: { findMany: jest.fn().mockResolvedValue([]) },
    liveSession: { count: jest.fn().mockResolvedValue(0) },
    assignment: { count: jest.fn().mockResolvedValue(0) },
    paperExam: { count: jest.fn().mockResolvedValue(0) },
  });

  it('đếm thành viên khác JOINED, INACTIVE, PENDING; bỏ lời mời đã từ chối và tài khoản đã xoá', async () => {
    const db = fakeDb();
    db.orgMember.findMany.mockResolvedValue([{ id: 'm-admin' }]);
    const repo = new AccountsPrismaRepository({
      db,
    } as unknown as PrismaService);
    await expect(repo.findDeletionBlockers(ACCOUNT_ID)).resolves.toEqual([
      'ORG_ADMIN_WITH_MEMBERS',
    ]);
    const where = db.orgMember.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({
      accountId: ACCOUNT_ID,
      role: 'ADMIN',
      status: 'JOINED',
    });
    const others = where.org.members.some;
    // Lời mời PENDING hay người chờ kích hoạt INACTIVE vẫn là thành viên còn lại; lời mời DECLINED thì không.
    expect(others).toMatchObject({
      accountId: { not: ACCOUNT_ID },
      status: { not: 'DECLINED' },
      account: { is: { deletedAt: null } },
    });
  });

  it('khi xoá, dòng ADMIN JOINED của tài khoản chuyển DECLINED trong cùng giao dịch', async () => {
    const at = new Date('2026-12-05T08:00:00.000Z');
    const many = () => ({ updateMany: jest.fn(), deleteMany: jest.fn() });
    const tx = {
      ...noBlockers(),
      account: { update: jest.fn() },
      orgMember: { ...many(), findMany: jest.fn().mockResolvedValue([]) },
      classroom: many(),
      classMember: many(),
      organization: many(),
      assignmentRecipient: many(),
      liveParticipant: many(),
      quiz: many(),
      notification: many(),
      quizPlay: many(),
      quizRating: many(),
      ltiUserLink: many(),
      ltiResourceLinkMember: many(),
      ltiPlatform: many(),
      ltiToolKey: many(),
    };
    const repo = new AccountsPrismaRepository({
      db: { $transaction: (fn: (t: typeof tx) => Promise<void>) => fn(tx) },
    } as unknown as PrismaService);
    await repo.anonymize(ACCOUNT_ID, at);
    expect(tx.orgMember.updateMany).toHaveBeenCalledWith({
      where: { accountId: ACCOUNT_ID, role: 'ADMIN', status: 'JOINED' },
      data: { status: 'DECLINED', respondedAt: at },
    });
    // Lớp của chủ đã xoá chuyển lưu trữ, không xoá; tên không gian cá nhân ẩn danh theo (RB-122, RB-124).
    expect(tx.classroom.updateMany).toHaveBeenCalledWith({
      where: { ownerId: ACCOUNT_ID, archivedAt: null },
      data: { archivedAt: at },
    });
    expect(tx.organization.updateMany).toHaveBeenCalledWith({
      where: { ownerId: ACCOUNT_ID },
      data: { name: DELETED_ACCOUNT_NAME },
    });
  });
});

describe('AccountsPrismaRepository: ảnh đại diện (SCRUM-442)', () => {
  const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
  const row = (image: string | null, provider: string | null) => ({
    image,
    provider,
  });

  it('saveAvatar khoá dòng rồi trả đúng ảnh bị thay', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([row('a/cu.webp', 'a/g.webp')]),
      account: {
        update: jest.fn().mockResolvedValue({
          avatarImagePath: 'a/moi.webp',
          providerAvatarPath: 'a/g.webp',
        }),
      },
    };
    const repo = new AccountsPrismaRepository({
      db: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
    } as unknown as PrismaService);
    await expect(
      repo.saveAvatar(ACCOUNT_ID, { avatarImagePath: 'a/moi.webp' }),
    ).resolves.toMatchObject({ replacedPaths: ['a/cu.webp'] });
    expect(tx.$queryRaw.mock.calls[0][0].join('?')).toContain('FOR UPDATE');

    // Tài khoản đã xoá: không ghi gì.
    tx.account.update.mockClear();
    tx.$queryRaw.mockResolvedValue([]);
    await expect(
      repo.saveAvatar(ACCOUNT_ID, { avatarImagePath: 'a/x.webp' }),
    ).resolves.toBeNull();
    expect(tx.account.update).not.toHaveBeenCalled();
  });
});
