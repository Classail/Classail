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
  id: '11111111-1111-4111-8111-111111111111',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Minh',
  activeOrgId: null,
  memberships: [],
};
const OTHER: AuthUser = {
  ...MINH,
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
    it.todo('chỉ lấy thông báo của người gọi, mới nhất trước (RB-19)');
    it.todo('unread=true chỉ lấy thông báo chưa đọc');
    it.todo('phân trang mặc định trang 1, 20 dòng');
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

    it.todo('read=true đặt readAt theo giờ máy chủ');
    it.todo('đã đọc rồi thì giữ readAt cũ (gọi lặp ra cùng kết quả)');
    it.todo('read=false đặt readAt null');
  });

  describe('markAllRead', () => {
    it.todo('chỉ đánh dấu thông báo chưa đọc của người gọi, theo giờ máy chủ');
    it.todo('gọi lặp không lỗi');
  });

  describe('onInvitationCreated', () => {
    it.todo(
      'TH1 tạo thông báo INVITE có memberId, nội dung theo vai trò (BR-ORG-04)',
    );
    it.todo('TH2 (accountId null) không tạo thông báo');
  });

  describe('onAssignmentClosed', () => {
    it.todo(
      'tạo một thông báo SYSTEM "Bài đã đóng: …" cho mỗi người được giao',
    );
    it.todo('không có người được giao thì không gọi repository');
  });
});
