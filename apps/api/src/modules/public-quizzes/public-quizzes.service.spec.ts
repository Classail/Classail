import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PublicQuizzesPolicy } from './public-quizzes.policy';
import {
  PUBLIC_QUIZZES_REPOSITORY,
  type PublicQuizWithQuestions,
  type PublicQuizzesRepository,
} from './public-quizzes.repository';
import { PublicQuizzesService } from './public-quizzes.service';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const QUAN_TRI: AuthUser = {
  id: '44444444-4444-4444-8444-444444444444',
  email: 'quantri@hcmus.edu.vn',
  name: 'Quản trị HCMUS',
  activeOrgId: '55555555-5555-4555-8555-555555555555',
  memberships: [
    { orgId: '55555555-5555-4555-8555-555555555555', role: 'ADMIN' },
  ],
};
const NOW = new Date('2026-11-07T08:00:00.000Z');

const publicQuiz = (
  patch: Partial<PublicQuizWithQuestions> = {},
): PublicQuizWithQuestions => ({
  id: '33333333-3333-4333-8333-333333333333',
  ownerId: '11111111-1111-4111-8111-111111111111',
  owner: { name: 'Nguyễn Thu Hà' },
  title: 'Cây AVL và cây đỏ-đen',
  description: 'Ôn tập CSC10004',
  status: 'PUBLISHED',
  visibility: 'PUBLIC',
  plays: 12,
  version: 1,
  revisionOfId: null,
  publishedAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  questions: [],
  ...patch,
});

async function setup() {
  const repo: jest.Mocked<PublicQuizzesRepository> = {
    listPublic: jest.fn(),
    findById: jest.fn(),
    incrementPlays: jest.fn(),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      PublicQuizzesService,
      PublicQuizzesPolicy,
      { provide: PUBLIC_QUIZZES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return { service: moduleRef.get(PublicQuizzesService), repo };
}

describe('PublicQuizzesService', () => {
  describe('khung dựng sẵn', () => {
    it('trả QUIZ_NOT_PUBLIC khi không có quiz (cùng mã với quiz riêng tư)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(service.get(publicQuiz().id)).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLIC',
      });
    });

    it('chặn tài khoản quản trị tổ chức tự chơi (RB-43)', async () => {
      const { service, repo } = await setup();
      await expect(
        service.answerPractice(QUAN_TRI, publicQuiz().id, {
          questionIndex: 0,
          choice: 1,
        }),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
      expect(repo.findById).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it.todo('chỉ lấy quiz PUBLISHED và PUBLIC (RB-45)');
    it.todo('mặc định sắp nhiều lượt chơi trước (-plays)');
    it.todo('tìm theo tên quiz hoặc tên tác giả (BR-GST-06)');
    it.todo('chỉ có tên tác giả, không có email (RB-45)');
  });

  describe('get', () => {
    it.todo('trả QUIZ_NOT_PUBLIC với quiz riêng tư hoặc nháp (RB-45)');
    it.todo('câu hỏi không có correctIndex (RB-16)');
  });

  describe('answerPractice', () => {
    it.todo('khách (user undefined) tự chơi được');
    it.todo('trả correct và correctIndex của đúng câu được hỏi');
    it.todo(
      'questionIndex vượt số câu thì VALIDATION_FAILED (field questionIndex)',
    );
    it.todo('trả QUIZ_NOT_PUBLIC khi quiz vừa tắt công khai');
    it.todo('không ghi gì vào database: không lượt làm, không tăng plays');
  });

  describe('recordPlay', () => {
    it.todo('tăng plays thêm 1 qua repo.incrementPlays (RB-45)');
    it.todo('trả QUIZ_NOT_PUBLIC với quiz không công khai');
    it.todo('chặn tài khoản quản trị tổ chức (REGULAR_ACCOUNT_ONLY, RB-43)');
  });
});
