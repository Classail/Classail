import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { assertTransition, canTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { MAIL_SERVICE } from '../../infrastructure/mail/mail.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { isInvitationExpired } from './organizations.mapper';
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

// Mẫu unit test cho service: repository, email, Supabase, sự kiện là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong. Dữ liệu mẫu: HCMUS.

const ORG_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_ORG_ID = '55555555-5555-4555-8555-555555555555';
const NOW = new Date('2026-11-07T08:00:00.000Z');

const YEN: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'yen.lh@hcmus.edu.vn',
  name: 'Lương Hải Yến',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'ADMIN' }],
};
const MINH: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Minh',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};

async function setup() {
  const repo: jest.Mocked<
    Pick<
      OrganizationsRepository,
      | 'findById'
      | 'findMember'
      | 'findMembersByEmails'
      | 'findAccountsByEmails'
      | 'upsertInvitation'
    >
  > = {
    findById: jest.fn(),
    findMember: jest.fn(),
    findMembersByEmails: jest.fn(),
    findAccountsByEmails: jest.fn(),
    upsertInvitation: jest.fn(),
  };
  const mail = { send: jest.fn() };
  const supabase = { createUser: jest.fn(), setPassword: jest.fn() };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      OrganizationsService,
      OrganizationsPolicy,
      { provide: ORGANIZATIONS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      {
        provide: ConfigService,
        useValue: { get: () => 'http://localhost:3000' },
      },
      { provide: MAIL_SERVICE, useValue: mail },
      { provide: SupabaseAdminService, useValue: supabase },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  return {
    service: moduleRef.get(OrganizationsService),
    policy: moduleRef.get(OrganizationsPolicy),
    repo,
    mail,
    supabase,
    events,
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

    it('chặn chấp nhận khi chưa kích hoạt hoặc đã từ chối, và mọi chuyển từ JOINED', () => {
      expect(canTransition(MEMBER_TRANSITIONS, 'INACTIVE', 'JOINED')).toBe(
        false,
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

  describe('create', () => {
    it.todo(
      'tạo tổ chức, dòng ADMIN JOINED cho người gọi và đặt activeOrgId (BR-ORG-01)',
    );
    it.todo(
      'chặn tài khoản đã soạn quiz, dạy hoặc học (ACCOUNT_IN_USE, RB-44)',
    );
    it.todo('cho tài khoản quản trị của tổ chức khác đăng ký thêm');
    it.todo('domain rỗng thành null, có giá trị thì chữ thường');
    it.todo('trả ACCOUNT_NOT_FOUND khi không có dòng accounts');
  });

  describe('get và update', () => {
    it.todo(
      'chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY)',
    );
    it.todo('trả ORGANIZATION_NOT_FOUND khi không có tổ chức');
    it.todo('memberCount chỉ đếm thành viên JOINED');
    it.todo(
      'chỉ ghi trường có trong dto; domain null hoặc rỗng thì xoá tên miền',
    );
  });

  describe('listMembers', () => {
    it.todo('gồm mọi trạng thái, lọc role, status, q (BR-ORG-03)');
    it.todo('mặc định sắp invitedAt giảm dần, sort lạ thì dùng mặc định');
    it.todo(
      'đánh dấu expired cho PENDING, INACTIVE quá hạn theo clock.now() (RB-32)',
    );
  });

  describe('changeMemberRole', () => {
    it.todo(
      'đổi giữa Giảng viên và Người học, kể cả lời mời chưa trả lời (RB-44)',
    );
    it.todo('không đổi vai trò của dòng ADMIN (ROLE_CHANGE_NOT_ALLOWED)');
    it.todo('trả MEMBER_NOT_FOUND khi dòng thuộc tổ chức khác');
    it.todo('cùng vai trò thì trả nguyên, không ghi');
  });

  describe('removeMember', () => {
    it.todo(
      'không loại quản trị viên đã tham gia cuối cùng (LAST_ADMIN, RB-44)',
    );
    it.todo('quản trị viên tự loại mình được khi còn quản trị viên khác');
    it.todo('xoá dòng, bỏ activeOrgId, giữ quiz, lớp, kết quả (RB-34)');
    it.todo('trả MEMBER_NOT_FOUND khi dòng thuộc tổ chức khác');
  });

  describe('previewInvitations và invite', () => {
    it.todo(
      'phân loại INVALID, SKIP, BUSY, ADMIN, TH1, TH2 theo thứ tự nhập (BR-ORG-02)',
    );
    it.todo('email trùng trong cùng yêu cầu thì lần sau là SKIP');
    it.todo('SKIP khi đã JOINED hoặc lời mời PENDING, INACTIVE còn hạn');
    it.todo('mời lại email DECLINED hoặc lời mời đã hết hạn (RB-32)');
    it.todo(
      'không mời Quản trị cho tài khoản đã dạy, học hoặc soạn quiz (BUSY, RB-44)',
    );
    it.todo(
      'không mời Giảng viên hay Người học cho tài khoản quản trị (ADMIN, RB-44)',
    );
    it.todo('xem trước không ghi gì, không gọi Supabase, không phát sự kiện');
    it.todo(
      'TH1: dòng PENDING hạn 7 ngày, không tạo tài khoản, phát invitationCreated có accountId (RB-32)',
    );
    it.todo(
      'TH2: tạo người dùng Auth không mật khẩu, dòng INACTIVE, chỉ lưu hashToken, sự kiện có token gốc',
    );
    it.todo(
      'TH2: dùng lại tài khoản chưa kích hoạt, không gọi createUser lần nữa',
    );
    it.todo('sent đếm TH1 và TH2, skipped là phần còn lại');
  });

  describe('resendInvitation', () => {
    it.todo('gửi lại PENDING và gia hạn 7 ngày tính từ clock.now() (RB-32)');
    it.todo('INACTIVE nhận token mới, liên kết cũ hết hiệu lực');
    it.todo('mời lại DECLINED thành PENDING');
    it.todo(
      'không gửi lại cho thành viên đã JOINED (INVITATION_ALREADY_ANSWERED)',
    );
    it.todo(
      'kiểm tra lại xung đột vai trò khi mời lại (ACCOUNT_IN_USE, RB-44)',
    );
    it.todo('phát invitationCreated để gửi lại email và thông báo');
  });

  describe('getInvitation, acceptInvitation, declineInvitation', () => {
    it.todo('trả INVITATION_NOT_FOUND khi không có lời mời');
    it.todo('chỉ người nhận xem, chấp nhận, từ chối (NOT_OWNER)');
    it.todo('chấp nhận: JOINED, respondedAt, đặt activeOrgId nếu còn trống');
    it.todo('chấp nhận lặp khi đã JOINED trả lại lời mời, không lỗi');
    it.todo('chấp nhận lời mời hết hạn trả INVITATION_EXPIRED (RB-32)');
    it.todo('chấp nhận lời mời đã từ chối trả INVITATION_ALREADY_ANSWERED');
    it.todo(
      'chấp nhận bị chặn khi tài khoản nay xung đột vai trò (ACCOUNT_IN_USE, RB-44)',
    );
    it.todo('từ chối: DECLINED, không đổi gì ở tài khoản (RB-33)');
    it.todo('từ chối khi đã JOINED trả INVITATION_ALREADY_ANSWERED');
    it.todo('từ chối lời mời hết hạn trả INVITATION_EXPIRED');
  });

  describe('getActivation và activate', () => {
    it.todo(
      'tìm bằng hashToken(token); sai hoặc đã dùng thì INVITATION_NOT_FOUND',
    );
    it.todo('GET trả expired true thay vì lỗi khi liên kết quá hạn');
    it.todo(
      'POST đặt mật khẩu qua Supabase, đổi tên, INACTIVE → PENDING, xoá token (BR-ORG-04)',
    );
    it.todo('POST với liên kết hết hạn trả ACTIVATION_EXPIRED (RB-33)');
    it.todo('POST không tự tham gia tổ chức: trả lời mời PENDING để mở I-01');
  });

  describe('onInvitationCreated', () => {
    it.todo(
      'gửi email mời (TH1) hoặc kích hoạt (TH2) với liên kết từ WEB_ORIGIN',
    );
  });
});
