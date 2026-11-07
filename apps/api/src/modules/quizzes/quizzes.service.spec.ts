import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { QuizzesPolicy } from './quizzes.policy';
import {
  QUIZZES_REPOSITORY,
  type QuizWithQuestions,
  type QuizzesRepository,
} from './quizzes.repository';
import { QuizzesService } from './quizzes.service';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const HA: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: null,
  memberships: [],
};
const OTHER: AuthUser = {
  ...HA,
  id: '22222222-2222-4222-8222-222222222222',
};
const NOW = new Date('2026-11-07T08:00:00.000Z');

const quiz = (patch: Partial<QuizWithQuestions> = {}): QuizWithQuestions => ({
  id: '33333333-3333-4333-8333-333333333333',
  ownerId: HA.id,
  title: 'Cây AVL và cây đỏ-đen',
  description: '',
  status: 'PUBLISHED',
  visibility: 'PRIVATE',
  plays: 0,
  version: 1,
  revisionOfId: null,
  publishedAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  questions: [],
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<Pick<QuizzesRepository, 'listByOwner' | 'findById'>> =
    { listByOwner: jest.fn(), findById: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      QuizzesService,
      QuizzesPolicy,
      { provide: QUIZZES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return { service: moduleRef.get(QuizzesService), repo };
}

describe('QuizzesService', () => {
  describe('list (mẫu đã làm)', () => {
    it('chỉ lấy quiz của người gọi, mặc định mới sửa trước', async () => {
      const { service, repo } = await setup();
      repo.listByOwner.mockResolvedValue({ items: [], total: 0 });
      await service.list(HA, {});
      expect(repo.listByOwner).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: HA.id,
          skip: 0,
          take: 20,
          orderBy: { updatedAt: 'desc' },
        }),
      );
    });
  });

  describe('get (mẫu đã làm)', () => {
    it('trả 404 khi không có quiz', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(service.get(HA, quiz().id)).rejects.toMatchObject({
        code: 'QUIZ_NOT_FOUND',
      });
    });

    it('chặn người không phải chủ sở hữu (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(service.get(OTHER, quiz().id)).rejects.toBeInstanceOf(
        AppError,
      );
    });
  });

  describe('create', () => {
    it.todo('tạo quiz nháp riêng tư có một câu trống');
    it.todo('chặn tài khoản quản trị tổ chức (RB-43)');
  });

  describe('save', () => {
    it.todo('chỉ sửa được quiz DRAFT');
    it.todo('trả VERSION_CONFLICT khi version cũ');
  });

  describe('validate và publish', () => {
    it.todo(
      'báo lỗi câu thiếu nội dung, thiếu lựa chọn, chưa chọn đáp án (RB-01, RB-02)',
    );
    it.todo('không xuất bản quiz còn lỗi (QUIZ_INVALID)');
    it.todo(
      'xuất bản đặt publishedAt theo giờ máy chủ và visibility theo yêu cầu',
    );
  });

  describe('visibility và duplicate', () => {
    it.todo('chỉ công khai quiz đã xuất bản (RB-45)');
    it.todo('nhân bản quiz công khai của người khác thành nháp riêng tư');
    it.todo('không nhân bản quiz riêng tư của người khác');
  });

  describe('revision', () => {
    it.todo('tạo bản sửa chỉ cho quiz đã xuất bản, có rồi thì trả bản cũ');
    it.todo('xuất bản bản sửa chép nội dung vào quiz gốc (RB-04)');
  });

  describe('remove', () => {
    it.todo('không xoá quiz đã có hoạt động (QUIZ_HAS_ACTIVITIES)');
  });
});
