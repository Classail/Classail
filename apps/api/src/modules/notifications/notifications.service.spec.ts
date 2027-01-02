import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import type { Notification } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { NotificationsPolicy } from './notifications.policy';
import {
  NOTIFICATIONS_REPOSITORY,
  type NotificationsRepository,
} from './notifications.repository';
import { NotificationsService } from './notifications.service';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const MINH: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Minh',
  activeOrgId: null,
  memberships: [],
};
const OTHER: AuthUser = {
  ...MINH,
  kind: 'REGULAR',
  id: '22222222-2222-4222-8222-222222222222',
};
const NOW = new Date('2026-11-07T08:00:00.000Z');

const notification = (patch: Partial<Notification> = {}): Notification => ({
  id: '33333333-3333-4333-8333-333333333333',
  accountId: MINH.id,
  kind: 'SYSTEM',
  title: 'Bài đã đóng: Ôn tập C++ cơ bản',
  text: 'Kết quả của bạn đã được công bố.',
  memberId: null,
  readAt: null,
  createdAt: NOW,
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<NotificationsRepository> = {
    listByAccount: jest.fn(),
    findById: jest.fn(),
    setReadAt: jest.fn(),
    markAllRead: jest.fn(),
    localesOf: jest.fn().mockResolvedValue(new Map()),
    createMany: jest.fn(),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      NotificationsService,
      NotificationsPolicy,
      { provide: NOTIFICATIONS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return { service: moduleRef.get(NotificationsService), repo };
}

describe('NotificationsService', () => {
  describe('list', () => {
    it('chỉ lấy thông báo của người gọi, mới nhất trước (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.listByAccount.mockResolvedValue({
        items: [notification()],
        total: 1,
      });
      const res = await service.list(MINH, {});
      expect(repo.listByAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: MINH.id,
          orderBy: { createdAt: 'desc' },
        }),
      );
      expect(res.data).toHaveLength(1);
      expect(res.meta.total).toBe(1);
    });

    it('unread=true chỉ lấy thông báo chưa đọc', async () => {
      const { service, repo } = await setup();
      repo.listByAccount.mockResolvedValue({ items: [], total: 0 });
      await service.list(MINH, { unread: true });
      expect(repo.listByAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: MINH.id,
          unread: true,
        }),
      );
    });

    it('unread=true trả đúng số thông báo chưa đọc qua meta.total (số chưa đọc theo N-01)', async () => {
      const { service, repo } = await setup();
      repo.listByAccount.mockResolvedValue({
        items: [notification({ readAt: null })],
        total: 5,
      });
      const res = await service.list(MINH, { unread: true });
      expect(res.meta.total).toBe(5);
    });

    it('phân trang mặc định trang 1, 20 dòng', async () => {
      const { service, repo } = await setup();
      repo.listByAccount.mockResolvedValue({ items: [], total: 0 });
      await service.list(MINH, {});
      expect(repo.listByAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
        }),
      );
    });
  });

  describe('update', () => {
    it('trả NOT_FOUND khi không có thông báo (mẫu đã làm)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(
        service.update(MINH, notification().id, { read: true }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('chặn người không phải người nhận (NOT_OWNER, RB-19, mẫu đã làm)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(notification());
      const call = service.update(OTHER, notification().id, { read: true });
      await expect(call).rejects.toBeInstanceOf(AppError);
      await expect(call).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.setReadAt).not.toHaveBeenCalled();
    });

    it('read=true đặt readAt theo giờ máy chủ', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(notification({ readAt: null }));
      repo.setReadAt.mockResolvedValue(notification({ readAt: NOW }));
      const res = await service.update(MINH, notification().id, { read: true });
      expect(repo.setReadAt).toHaveBeenCalledWith(notification().id, NOW);
      expect(res.read).toBe(true);
    });

    it('đã đọc rồi thì giữ readAt cũ (gọi lặp ra cùng kết quả)', async () => {
      const { service, repo } = await setup();
      const existingReadAt = new Date('2026-11-01T00:00:00Z');
      repo.findById.mockResolvedValue(notification({ readAt: existingReadAt }));
      const res = await service.update(MINH, notification().id, { read: true });
      expect(repo.setReadAt).not.toHaveBeenCalled();
      expect(res.read).toBe(true);
    });

    it('read=false đặt readAt null', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(notification({ readAt: NOW }));
      repo.setReadAt.mockResolvedValue(notification({ readAt: null }));
      const res = await service.update(MINH, notification().id, {
        read: false,
      });
      expect(repo.setReadAt).toHaveBeenCalledWith(notification().id, null);
      expect(res.read).toBe(false);
    });
  });

  describe('markAllRead', () => {
    it('chỉ đánh dấu thông báo chưa đọc của người gọi, theo giờ máy chủ', async () => {
      const { service, repo } = await setup();
      repo.markAllRead.mockResolvedValue(3);
      await service.markAllRead(MINH);
      expect(repo.markAllRead).toHaveBeenCalledWith(MINH.id, NOW);
    });

    it('gọi lặp không lỗi', async () => {
      const { service, repo } = await setup();
      repo.markAllRead.mockResolvedValue(0);
      await expect(service.markAllRead(MINH)).resolves.not.toThrow();
    });
  });

  describe('onInvitationCreated', () => {
    it('TH1 tạo thông báo INVITE có memberId, nội dung theo vai trò (BR-ORG-04)', async () => {
      const { service, repo } = await setup();
      repo.createMany.mockResolvedValue(1);
      await service.onInvitationCreated({
        memberId: 'm-123',
        orgId: 'org-1',
        orgName: 'HCMUS',
        role: 'TEACHER',
        accountId: MINH.id,
        invitedByName: 'Lê Quang Vinh',
        email: MINH.email,
        activationToken: null,
      });
      expect(repo.createMany).toHaveBeenCalledWith([
        {
          accountId: MINH.id,
          kind: 'INVITE',
          title: 'Lời mời vào HCMUS',
          text: 'Lê Quang Vinh mời bạn tham gia với vai trò Giảng viên. Lời mời hết hạn sau 7 ngày.',
          memberId: 'm-123',
        },
      ]);
    });

    it('TH2 (accountId null) không tạo thông báo', async () => {
      const { service, repo } = await setup();
      await service.onInvitationCreated({
        memberId: 'm-456',
        orgId: 'org-1',
        orgName: 'HCMUS',
        role: 'LEARNER',
        accountId: null,
        invitedByName: 'Lê Quang Vinh',
        email: 'newuser@example.com',
        activationToken: 'token-abc',
      });
      expect(repo.createMany).not.toHaveBeenCalled();
    });
  });

  describe('onAssignmentClosed', () => {
    it('tạo một thông báo SYSTEM "Bài đã đóng: …" cho mỗi người được giao', async () => {
      const { service, repo } = await setup();
      repo.createMany.mockResolvedValue(2);
      await service.onAssignmentClosed({
        assignmentId: 'a-1',
        title: 'Bài kiểm tra số 1',
        recipientIds: ['user-1', 'user-2'],
      });
      expect(repo.createMany).toHaveBeenCalledWith([
        {
          accountId: 'user-1',
          kind: 'SYSTEM',
          title: 'Bài đã đóng: Bài kiểm tra số 1',
          text: 'Kết quả của bạn đã được công bố.',
          memberId: null,
        },
        {
          accountId: 'user-2',
          kind: 'SYSTEM',
          title: 'Bài đã đóng: Bài kiểm tra số 1',
          text: 'Kết quả của bạn đã được công bố.',
          memberId: null,
        },
      ]);
    });

    it('không có người được giao thì không gọi repository', async () => {
      const { service, repo } = await setup();
      await service.onAssignmentClosed({
        assignmentId: 'a-2',
        title: 'Bài kiểm tra rỗng',
        recipientIds: [],
      });
      expect(repo.createMany).not.toHaveBeenCalled();
    });
  });

  describe('onClassMemberAdded (RB-56, RB-95)', () => {
    it('báo mỗi sinh viên đã có tài khoản được thêm vào lớp, không gửi email', async () => {
      const { service, repo } = await setup();
      repo.createMany.mockResolvedValue(2);
      await service.onClassMemberAdded({
        recipientIds: ['user-1', 'user-2'],
        classId: 'c-1',
        className: 'CSC10004 · Nhóm 2',
        orgName: 'Trường Đại học Khoa học Tự nhiên',
        teacherName: 'Nguyễn Thu Hà',
      });
      expect(repo.createMany).toHaveBeenCalledWith(
        ['user-1', 'user-2'].map((accountId) => ({
          accountId,
          kind: 'SYSTEM',
          title: 'Bạn được thêm vào lớp CSC10004 · Nhóm 2',
          text: 'Giảng viên Nguyễn Thu Hà đã thêm bạn vào lớp CSC10004 · Nhóm 2 thuộc Trường Đại học Khoa học Tự nhiên.',
          memberId: null,
        })),
      );
    });

    it('danh sách rỗng thì không gọi repository', async () => {
      const { service, repo } = await setup();
      await service.onClassMemberAdded({
        recipientIds: [],
        classId: 'c-1',
        className: 'CSC10004 · Nhóm 2',
        orgName: 'HCMUS',
        teacherName: 'Nguyễn Thu Hà',
      });
      expect(repo.createMany).not.toHaveBeenCalled();
    });
  });

  describe('onClassAdminSet (RB-142)', () => {
    it('báo người vừa được đặt làm Admin', async () => {
      const { service, repo } = await setup();
      repo.createMany.mockResolvedValue(1);
      await service.onClassAdminSet({
        accountId: 'user-1',
        classId: 'c-1',
        className: 'CSC10004 · Nhóm 2',
        ownerName: 'Nguyễn Thu Hà',
      });
      expect(repo.createMany).toHaveBeenCalledWith([
        {
          accountId: 'user-1',
          kind: 'SYSTEM',
          title: 'Bạn là Admin của nhóm CSC10004 · Nhóm 2',
          text: 'Nguyễn Thu Hà đã đặt bạn làm Admin. Bạn giao bài, mở live và quản lý thành viên được ngay, nhưng không làm bài của nhóm này nữa.',
          memberId: null,
        },
      ]);
    });
  });

  describe('onEssayAiBudgetReached (RB-81, SCRUM-182)', () => {
    it('báo chủ bài AI dừng vì chạm hạn mức của bài hoặc của tháng', async () => {
      const { service, repo } = await setup();
      repo.createMany.mockResolvedValue(1);
      await service.onEssayAiBudgetReached({
        accountId: 'gv-1',
        examId: 'e-1',
        examTitle: 'Giữa kỳ CSC10004',
        scope: 'EXAM',
      });
      expect(repo.createMany).toHaveBeenCalledWith([
        expect.objectContaining({
          accountId: 'gv-1',
          kind: 'SYSTEM',
          title: 'AI dừng gợi ý: Giữa kỳ CSC10004',
          text: expect.stringContaining('hạn mức chi phí của bài'),
          memberId: null,
        }),
      ]);
      await service.onEssayAiBudgetReached({
        accountId: 'gv-1',
        examId: 'e-1',
        examTitle: 'Giữa kỳ CSC10004',
        scope: 'MONTH',
      });
      expect(repo.createMany).toHaveBeenLastCalledWith([
        expect.objectContaining({
          text: expect.stringContaining('hạn mức chi phí AI của tháng'),
        }),
      ]);
    });
  });

  describe('theo ngôn ngữ người nhận (Account.locale)', () => {
    it('mỗi người nhận một thông báo đúng ngôn ngữ của mình; không rõ thì tiếng Việt', async () => {
      const { service, repo } = await setup();
      repo.localesOf.mockResolvedValue(
        new Map([
          ['sv-en', 'EN'],
          ['sv-vi', 'VI'],
        ]),
      );
      await service.onAssignmentClosed({
        assignmentId: 'a-1',
        title: 'Bài kiểm tra số 1',
        recipientIds: ['sv-en', 'sv-vi', 'sv-khong-ro'],
      });
      expect(repo.localesOf).toHaveBeenCalledWith([
        'sv-en',
        'sv-vi',
        'sv-khong-ro',
      ]);
      expect(repo.createMany).toHaveBeenCalledWith([
        expect.objectContaining({
          accountId: 'sv-en',
          title: 'Assignment closed: Bài kiểm tra số 1',
          text: 'Your results have been released.',
        }),
        expect.objectContaining({
          accountId: 'sv-vi',
          title: 'Bài đã đóng: Bài kiểm tra số 1',
        }),
        expect.objectContaining({
          accountId: 'sv-khong-ro',
          title: 'Bài đã đóng: Bài kiểm tra số 1',
        }),
      ]);
    });

    it('lời mời, thêm vào lớp, AI dừng gợi ý viết tiếng Anh cho người chọn English', async () => {
      const { service, repo } = await setup();
      repo.localesOf.mockResolvedValue(new Map([['gv-en', 'EN']]));
      await service.onInvitationCreated({
        memberId: 'm-1',
        orgId: 'o-1',
        orgName: 'HCMUS',
        email: 'ha.nt@hcmus.edu.vn',
        role: 'TEACHER',
        accountId: 'gv-en',
        invitedByName: 'Lê Quang Vinh',
        activationToken: null,
      });
      await service.onClassMemberAdded({
        recipientIds: ['gv-en'],
        classId: 'c-1',
        className: 'CSC10004 · Nhóm 2',
        orgName: 'HCMUS',
        teacherName: 'Nguyễn Thu Hà',
      });
      await service.onEssayAiBudgetReached({
        accountId: 'gv-en',
        examId: 'e-1',
        examTitle: 'Giữa kỳ CSC10004',
        scope: 'MONTH',
      });
      const created = repo.createMany.mock.calls.map(([rows]) => rows[0]);
      expect(created).toEqual([
        expect.objectContaining({
          kind: 'INVITE',
          title: 'Invitation to HCMUS',
          text: 'Lê Quang Vinh invited you to join as Teacher. The invitation expires in 7 days.',
          memberId: 'm-1',
        }),
        expect.objectContaining({
          title: 'You were added to class CSC10004 · Nhóm 2',
          text: 'Teacher Nguyễn Thu Hà added you to class CSC10004 · Nhóm 2 at HCMUS.',
        }),
        expect.objectContaining({
          title: 'AI suggestions stopped: Giữa kỳ CSC10004',
          text: expect.stringContaining(
            'The monthly AI cost limit was reached.',
          ),
        }),
      ]);
    });
  });
});

describe('NotificationsService.onActivityRegraded (RB-104)', () => {
  it('tạo một thông báo SYSTEM "Điểm đã được cập nhật" cho mỗi người trong recipientIds theo ngôn ngữ, không ghi đáp án hay điểm', async () => {
    const { service, repo } = await setup();
    repo.localesOf.mockResolvedValue(
      new Map([
        [MINH.id, 'VI'],
        [OTHER.id, 'EN'],
      ]),
    );
    await service.onActivityRegraded({
      type: 'ASSIGNMENT',
      activityId: 'assign-1',
      title: 'CSC10004 · Cây AVL',
      recipientIds: [MINH.id, OTHER.id, MINH.id],
    });
    expect(repo.localesOf).toHaveBeenCalledWith([MINH.id, OTHER.id]);
    expect(repo.createMany).toHaveBeenCalledWith([
      {
        accountId: MINH.id,
        kind: 'SYSTEM',
        title: 'Điểm đã được cập nhật: CSC10004 · Cây AVL',
        text: 'Giảng viên đã chấm lại bài, điểm của bạn đã tăng.',
        memberId: null,
      },
      {
        accountId: OTHER.id,
        kind: 'SYSTEM',
        title: 'Score updated: CSC10004 · Cây AVL',
        text: 'Your teacher regraded the activity and your score increased.',
        memberId: null,
      },
    ]);
  });

  it('recipientIds rỗng thì không gọi repo.createMany', async () => {
    const { service, repo } = await setup();
    await service.onActivityRegraded({
      type: 'LIVE',
      activityId: 'live-1',
      title: 'CSC10004 · Live',
      recipientIds: [],
    });
    expect(repo.localesOf).not.toHaveBeenCalled();
    expect(repo.createMany).not.toHaveBeenCalled();
  });
});
