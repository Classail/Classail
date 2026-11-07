import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { AccountsPolicy } from './accounts.policy';
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
  type InvitationRecord,
} from './accounts.repository';
import { AccountsService } from './accounts.service';

// Mẫu unit test cho service: repository và Supabase là đối tượng giả (jest.fn), không cần database hay mạng.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const HCMUS = '44444444-4444-4444-8444-444444444444';
const HA: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'TEACHER' }],
};
const ADMIN: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'vinh.lq@hcmus.edu.vn',
  name: 'Lê Quang Vinh',
  activeOrgId: HCMUS,
  memberships: [{ orgId: HCMUS, role: 'ADMIN' }],
};
const NOW = new Date('2026-11-07T08:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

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
  invitedById: ADMIN.id,
  invitedAt: new Date(NOW.getTime() - DAY),
  expiresAt: new Date(NOW.getTime() + 6 * DAY),
  respondedAt: null,
  activationTokenHash: null,
  org: { name: 'Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM' },
  invitedBy: { name: ADMIN.name },
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<AccountsRepository> = {
    findProfile: jest.fn(),
    updateName: jest.fn(),
    setActiveOrg: jest.fn(),
    listInvitations: jest.fn(),
  };
  const supabase = { isConfigured: true, isEmailConfirmed: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AccountsService,
      AccountsPolicy,
      { provide: ACCOUNTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: SupabaseAdminService, useValue: supabase },
    ],
  }).compile();
  return {
    service: moduleRef.get(AccountsService),
    policy: moduleRef.get(AccountsPolicy),
    repo,
    supabase,
  };
}

describe('AccountsService', () => {
  describe('policy (uỷ cho common/access/org-access.ts)', () => {
    it('tài khoản quản trị tổ chức chỉ có giao diện admin (RB-43)', async () => {
      const { policy } = await setup();
      expect(policy.modes(ADMIN)).toEqual(['admin']);
      expect(policy.canTeachClasses(ADMIN)).toBe(false);
    });

    it('Giảng viên trong tổ chức soạn quiz và mở Lớp, Giao bài (RB-46)', async () => {
      const { policy } = await setup();
      expect(policy.modes(HA)).toEqual(['teacher']);
      expect(policy.canTeachClasses(HA)).toBe(true);
    });
  });

  describe('getMe', () => {
    it.todo('trả ACCOUNT_NOT_FOUND khi không có hồ sơ');
    it.todo('memberships chỉ gồm tổ chức JOINED, kèm tên tổ chức (RB-31)');
    it.todo('tính modes và canTeachClasses theo vai trò (RB-43, RB-46)');
    it.todo('emailVerified lấy từ Supabase; Supabase chưa cấu hình thì false');
  });

  describe('updateMe', () => {
    it.todo('ghi tên đã trim rồi trả MeResponse mới (BR-TEA-01)');
    it.todo('tài khoản quản trị cũng đổi được tên của mình (RB-43)');
  });

  describe('setActiveOrganization', () => {
    it.todo('chỉ chọn được tổ chức đã tham gia (RB-31)');
    it.todo(
      'tổ chức chưa tham gia hoặc chỉ có lời mời trả ORGANIZATION_NOT_FOUND',
    );
    it.todo('chọn lại tổ chức đang chọn vẫn thành công (idempotent)');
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

    it.todo(
      'chỉ trả lời mời PENDING hoặc INACTIVE, không trả JOINED, DECLINED (BR-ORG-04, kiểm tra ở repository)',
    );
  });
});
