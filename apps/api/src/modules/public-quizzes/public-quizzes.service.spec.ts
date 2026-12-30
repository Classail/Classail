import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { Prisma, type Question } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PublicQuizzesPolicy } from './public-quizzes.policy';
import {
  foldVietnamese,
  PublicQuizzesPrismaRepository,
} from './public-quizzes.prisma-repository';
import {
  PUBLIC_QUIZZES_REPOSITORY,
  type PublicQuizListItem,
  type PublicQuizWithQuestions,
  type PublicQuizzesRepository,
} from './public-quizzes.repository';
import { PublicQuizzesService } from './public-quizzes.service';
import { QuestionImagesService } from '../question-images/question-images.service';
import { QUIZ_COVER_IMAGE_STORE } from '../quizzes/quiz-cover.image-store';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Kiểm tra quyền, điều kiện quiz và dữ liệu truyền xuống repository.

const QUAN_TRI: AuthUser = {
  kind: 'ORG_ADMIN',
  id: '44444444-4444-4444-8444-444444444444',
  email: 'quantri@hcmus.edu.vn',
  name: 'Quản trị HCMUS',
  activeOrgId: '55555555-5555-4555-8555-555555555555',
  memberships: [
    { orgId: '55555555-5555-4555-8555-555555555555', role: 'ADMIN' },
  ],
};
const REGULAR_USER: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Nhật Minh',
  activeOrgId: null,
  memberships: [],
};
const NOW = new Date('2026-11-07T08:00:00.000Z');
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_QUIZ_ID = '44444444-4444-4444-8444-444444444444';

const question = (patch: Partial<Question> = {}): Question => ({
  id: '22222222-2222-4222-8222-222222222222',
  quizId: QUIZ_ID,
  position: 0,
  type: 'SINGLE_CHOICE',
  details: null,
  media: null,
  text: 'Chiều cao của cây AVL có n nút là?',
  options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
  correctIndex: 1,
  explanation: null,
  ...patch,
});

const publicQuizListItem = (
  patch: Partial<PublicQuizListItem> = {},
): PublicQuizListItem => ({
  id: QUIZ_ID,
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
  publicHiddenAt: null,
  coverImagePath: null,
  slug: null,
  createdAt: NOW,
  updatedAt: NOW,
  _count: { questions: 2 },
  ...patch,
});

const publicQuiz = (
  patch: Partial<PublicQuizWithQuestions> = {},
): PublicQuizWithQuestions => ({
  id: '33333333-3333-4333-8333-333333333333',
  ownerId: '11111111-1111-4111-8111-111111111111',
  owner: { name: 'Nguyễn Thu Hà', suspendedAt: null },
  title: 'Cây AVL và cây đỏ-đen',
  description: 'Ôn tập CSC10004',
  status: 'PUBLISHED',
  visibility: 'PUBLIC',
  plays: 12,
  version: 1,
  revisionOfId: null,
  publishedAt: NOW,
  publicHiddenAt: null,
  coverImagePath: null,
  slug: null,
  createdAt: NOW,
  updatedAt: NOW,
  questions: [],
  ...patch,
});

const signedImage = (imageId: string) => ({
  url: `https://kho.test/${imageId.replace('anh', 'tep')}.webp?chu-ky=1`,
  urlExpiresAt: new Date(NOW.getTime() + 4 * 3_600_000).toISOString(),
  width: 1600,
  height: 900,
});

async function setup() {
  const repo: jest.Mocked<PublicQuizzesRepository> = {
    listPublic: jest.fn(),
    findById: jest.fn(),
    findBySlug: jest.fn(),
    incrementPlays: jest.fn(),
    recordAccountPlay: jest.fn(),
    createReport: jest.fn(),
    ratingStats: jest.fn().mockResolvedValue(new Map()),
    findRating: jest.fn().mockResolvedValue(null),
    upsertRating: jest.fn(),
    deleteRating: jest.fn(),
    hasCompletedPlay: jest.fn(),
  };
  // Kho ảnh bìa giả (RB-101).
  const covers = {
    put: jest.fn(),
    signedUrl: jest.fn(),
    signedUrls: jest.fn().mockResolvedValue(new Map()),
    copy: jest.fn(),
    remove: jest.fn(),
  };
  // Ảnh trong câu hỏi (RB-155): tệp khác imageId như kho thật.
  const images = {
    resolve: jest.fn(
      async (ids: readonly string[]) =>
        new Map(ids.map((id) => [id, signedImage(id)])),
    ),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      PublicQuizzesService,
      PublicQuizzesPolicy,
      { provide: PUBLIC_QUIZZES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: ConfigService, useValue: { get: jest.fn() } },
      { provide: QUIZ_COVER_IMAGE_STORE, useValue: covers },
      { provide: QuestionImagesService, useValue: images },
    ],
  }).compile();
  return { service: moduleRef.get(PublicQuizzesService), repo, covers, images };
}

/** Prisma giả để kiểm tra truy vấn repository dựng ra; không chứng minh Postgres thật lọc đúng. */
function setupRepo() {
  const findMany = jest.fn();
  const count = jest.fn();
  const findUnique = jest.fn();
  const executeRaw = jest.fn();
  const createReport = jest.fn();
  const queryRaw = jest.fn();
  const db = {
    quiz: { findMany, count, findUnique },
    $executeRaw: executeRaw,
    $queryRaw: queryRaw,
    quizReport: { create: createReport },
  };
  const repo = new PublicQuizzesPrismaRepository({
    db,
  } as unknown as PrismaService);
  return {
    repo,
    findMany,
    count,
    findUnique,
    executeRaw,
    queryRaw,
    createReport,
  };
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
    it('mặc định sắp nhiều lượt chơi trước (-plays)', async () => {
      const { service, repo } = await setup();
      repo.listPublic.mockResolvedValue({ items: [], total: 0 });
      await service.list({});
      expect(repo.listPublic).toHaveBeenCalledWith({
        q: undefined,
        skip: 0,
        take: 20,
        orderBy: { plays: 'desc' },
      });
    });

    it('tìm theo tên quiz hoặc tên tác giả: chuyển q cho repository (BR-GST-06)', async () => {
      const { service, repo } = await setup();
      repo.listPublic.mockResolvedValue({ items: [], total: 0 });
      await service.list({ q: 'Nguyễn Thu Hà' });
      expect(repo.listPublic.mock.calls[0][0].q).toBe('Nguyễn Thu Hà');
    });

    it('bỏ khoảng trắng hai đầu của q; chỉ có khoảng trắng thì như không tìm', async () => {
      const { service, repo } = await setup();
      repo.listPublic.mockResolvedValue({ items: [], total: 0 });
      await service.list({ q: '  cây AVL  ' });
      await service.list({ q: '   ' });
      expect(repo.listPublic.mock.calls[0][0].q).toBe('cây AVL');
      expect(repo.listPublic.mock.calls[1][0].q).toBeUndefined();
    });

    it('foldVietnamese bỏ dấu và hạ chữ thường để tìm không phân biệt dấu', () => {
      expect(foldVietnamese('Cây AVL và cây ĐỎ-đen')).toBe(
        'cay avl va cay do-den',
      );
      expect(foldVietnamese('Lương Hải Yến')).toBe('luong hai yen');
      // Chữ tổ hợp (NFD, gõ trên macOS) cho cùng kết quả với chữ dựng sẵn.
      expect(foldVietnamese('Ữ'.normalize('NFD'))).toBe('u');
    });

    it('phân trang bằng page và pageSize', async () => {
      const { service, repo } = await setup();
      repo.listPublic.mockResolvedValue({ items: [], total: 0 });
      const result = await service.list({ page: 3, pageSize: 5 });
      expect(repo.listPublic.mock.calls[0][0]).toMatchObject({
        skip: 10,
        take: 5,
      });
      expect(result.meta).toEqual({ page: 3, pageSize: 5, total: 0 });
    });

    it('nhận sort updatedAt và title, trường lạ quay về -plays', async () => {
      const { service, repo } = await setup();
      repo.listPublic.mockResolvedValue({ items: [], total: 0 });
      await service.list({ sort: 'title' });
      await service.list({ sort: '-updatedAt' });
      await service.list({ sort: 'status' });
      expect(repo.listPublic.mock.calls[0][0].orderBy).toEqual({
        title: 'asc',
      });
      expect(repo.listPublic.mock.calls[1][0].orderBy).toEqual({
        updatedAt: 'desc',
      });
      expect(repo.listPublic.mock.calls[2][0].orderBy).toEqual({
        plays: 'desc',
      });
    });

    it('chỉ có tên tác giả, không có email (RB-45)', async () => {
      const { service, repo } = await setup();
      const item = publicQuizListItem({ plays: 128 });
      repo.listPublic.mockResolvedValue({ items: [item], total: 1 });
      const result = await service.list({});
      expect(result.data[0]).toEqual({
        id: item.id,
        slug: null,
        title: item.title,
        description: item.description,
        authorName: 'Nguyễn Thu Hà',
        questionCount: 2,
        plays: 128,
        updatedAt: NOW.toISOString(),
        coverImageUrl: null,
        coverImageUrlExpiresAt: null,
        ratingAverage: null,
        ratingCount: 0,
      });
      expect(result.data[0]).not.toHaveProperty('email');
      expect(result.data[0]).not.toHaveProperty('owner');
    });
  });

  describe('get', () => {
    it.each([
      ['riêng tư', { visibility: 'PRIVATE' as const }],
      ['nháp', { status: 'DRAFT' as const }],
      [
        'nháp nhưng bật công khai',
        { status: 'DRAFT' as const, visibility: 'PUBLIC' as const },
      ],
      [
        'của tác giả bị quản trị nền tảng khoá (RB-118)',
        { owner: { name: 'Nguyễn Thu Hà', suspendedAt: NOW } },
      ],
    ])('trả QUIZ_NOT_PUBLIC với quiz %s (RB-45)', async (_label, patch) => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz(patch));
      await expect(service.get(QUIZ_ID)).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLIC',
      });
    });

    it('câu hỏi không có correctIndex (RB-16)', async () => {
      const { service, repo } = await setup();
      const first = question({ position: 0 });
      const second = question({
        id: '22222222-2222-4222-8222-222222222223',
        position: 1,
        text: 'Cây đỏ-đen có bao nhiêu màu?',
        options: ['1', '2', '3', '4'],
        correctIndex: 3,
      });
      repo.findById.mockResolvedValue(
        publicQuiz({ questions: [first, second] }),
      );
      const detail = await service.get(QUIZ_ID);
      expect(detail.authorName).toBe('Nguyễn Thu Hà');
      expect(detail.questionCount).toBe(2);
      expect(detail.questions).toEqual([
        { index: 0, text: first.text, options: first.options },
        { index: 1, text: second.text, options: second.options },
      ]);
      for (const item of detail.questions) {
        expect(item).not.toHaveProperty('correctIndex');
      }
    });

    it('không lộ email tác giả (RB-45)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz());
      const detail = await service.get(QUIZ_ID);
      expect(detail).not.toHaveProperty('email');
      expect(detail).not.toHaveProperty('owner');
    });
  });

  describe('answerPractice', () => {
    const twoQuestionQuiz = () =>
      publicQuiz({
        questions: [
          question({ position: 0, correctIndex: 1 }),
          question({
            id: '22222222-2222-4222-8222-222222222223',
            position: 1,
            text: 'Cây đỏ-đen có bao nhiêu màu?',
            options: ['1', '2', '3', '4'],
            correctIndex: 3,
          }),
        ],
      });

    it('khách (user undefined) tự chơi được', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(twoQuestionQuiz());
      await expect(
        service.answerPractice(undefined, QUIZ_ID, {
          questionIndex: 0,
          choice: 1,
        }),
      ).resolves.toEqual({
        correct: true,
        grade: 'CORRECT',
        correctIndex: 1,
        correctAnswer: { choice: 1 },
        explanation: null,
      });
    });

    it('tài khoản thường tự chơi được, chọn sai vẫn trả correctIndex của câu hỏi', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(twoQuestionQuiz());
      await expect(
        service.answerPractice(REGULAR_USER, QUIZ_ID, {
          questionIndex: 1,
          choice: 0,
        }),
      ).resolves.toEqual({
        correct: false,
        grade: 'WRONG',
        correctIndex: 3,
        correctAnswer: { choice: 3 },
        explanation: null,
      });
    });

    it('chỉ trả correctIndex của đúng câu được hỏi', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(twoQuestionQuiz());
      await expect(
        service.answerPractice(undefined, QUIZ_ID, {
          questionIndex: 1,
          choice: 3,
        }),
      ).resolves.toEqual({
        correct: true,
        grade: 'CORRECT',
        correctIndex: 3,
        correctAnswer: { choice: 3 },
        explanation: null,
      });
    });

    it('questionIndex vượt số câu thì VALIDATION_FAILED kèm field questionIndex', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(twoQuestionQuiz());
      const error = await service
        .answerPractice(undefined, QUIZ_ID, { questionIndex: 2, choice: 0 })
        .catch((e: unknown) => e);
      expect(error).toMatchObject({ code: 'VALIDATION_FAILED' });
      expect((error as { fieldErrors: unknown }).fieldErrors).toEqual([
        { field: 'questionIndex', message: expect.any(String) },
      ]);
    });

    it('questionIndex âm cũng VALIDATION_FAILED', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(twoQuestionQuiz());
      await expect(
        service.answerPractice(undefined, QUIZ_ID, {
          questionIndex: -1,
          choice: 0,
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('trả QUIZ_NOT_PUBLIC khi quiz vừa tắt công khai', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        publicQuiz({ visibility: 'PRIVATE', questions: [question()] }),
      );
      await expect(
        service.answerPractice(undefined, QUIZ_ID, {
          questionIndex: 0,
          choice: 1,
        }),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
    });

    it('không ghi gì vào database: không lượt làm, không tăng plays', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(twoQuestionQuiz());
      await service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 0,
        choice: 1,
      });
      expect(repo.findById).toHaveBeenCalledTimes(1);
      expect(repo.incrementPlays).not.toHaveBeenCalled();
      expect(repo.listPublic).not.toHaveBeenCalled();
    });

    it('quiz PUBLISHED/PUBLIC thiếu đáp án thì QUIZ_INVALID, không chấm bừa', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        publicQuiz({ questions: [question({ correctIndex: null })] }),
      );
      await expect(
        service.answerPractice(undefined, QUIZ_ID, {
          questionIndex: 0,
          choice: 1,
        }),
      ).rejects.toMatchObject({ code: 'QUIZ_INVALID' });
      expect(repo.incrementPlays).not.toHaveBeenCalled();
    });
  });

  describe('recordPlay', () => {
    it('khách chơi xong thì tăng plays thêm 1 qua repo.incrementPlays (RB-45)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz());
      await expect(service.recordPlay(undefined, QUIZ_ID)).resolves.toBe(
        undefined,
      );
      expect(repo.findById).toHaveBeenCalledTimes(1);
      expect(repo.incrementPlays).toHaveBeenCalledTimes(1);
      expect(repo.incrementPlays).toHaveBeenCalledWith(QUIZ_ID);
    });

    it('tài khoản thường cũng ghi được lượt chơi', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz());
      await service.recordPlay(REGULAR_USER, QUIZ_ID);
      expect(repo.incrementPlays).toHaveBeenCalledWith(QUIZ_ID);
    });

    it('trả QUIZ_NOT_PUBLIC với quiz không công khai, không tăng plays', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz({ visibility: 'PRIVATE' }));
      await expect(
        service.recordPlay(undefined, QUIZ_ID),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
      expect(repo.incrementPlays).not.toHaveBeenCalled();
    });

    it('tác giả bị khoá (RB-118) thì không tự chơi, không ghi lượt', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        publicQuiz({ owner: { name: 'Nguyễn Thu Hà', suspendedAt: NOW } }),
      );
      await expect(
        service.recordPlay(undefined, QUIZ_ID),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
      expect(repo.incrementPlays).not.toHaveBeenCalled();
    });

    it('quiz còn nháp cũng không ghi lượt', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz({ status: 'DRAFT' }));
      await expect(
        service.recordPlay(undefined, QUIZ_ID),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
      expect(repo.incrementPlays).not.toHaveBeenCalled();
    });

    it('chặn tài khoản quản trị tổ chức (REGULAR_ACCOUNT_ONLY, RB-43)', async () => {
      const { service, repo } = await setup();
      await expect(service.recordPlay(QUAN_TRI, QUIZ_ID)).rejects.toMatchObject(
        { code: 'REGULAR_ACCOUNT_ONLY' },
      );
      expect(repo.findById).not.toHaveBeenCalled();
      expect(repo.incrementPlays).not.toHaveBeenCalled();
    });

    it('không nuốt lỗi ghi tại write boundary: quiz vừa tắt công khai hoặc bị xoá thì reject QUIZ_NOT_PUBLIC', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz());
      repo.incrementPlays.mockRejectedValue(
        new AppError('QUIZ_NOT_PUBLIC', 'Quiz không còn công khai.'),
      );
      await expect(
        service.recordPlay(undefined, QUIZ_ID),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
      expect(repo.incrementPlays).toHaveBeenCalledWith(QUIZ_ID);
    });
  });

  // PRISMA GIẢ: kiểm tra repository dựng đúng truy vấn. Không chứng minh Postgres thật lọc/sắp xếp
  // hay chống mất lượt đồng thời; phần đó cần xác minh trên database dev (chưa chạy ở lượt này).
  describe('PublicQuizzesPrismaRepository: truy vấn', () => {
    it('listPublic có q: lọc bằng SQL không phân biệt dấu ở tên, mô tả, tác giả, giữ thứ tự id (BR-GST-06)', async () => {
      const { repo, findMany, count, queryRaw } = setupRepo();
      const first = publicQuizListItem({ id: QUIZ_ID });
      const second = publicQuizListItem({ id: OTHER_QUIZ_ID });
      queryRaw
        .mockResolvedValueOnce([{ id: OTHER_QUIZ_ID }, { id: QUIZ_ID }])
        .mockResolvedValueOnce([{ total: 7 }]);
      findMany.mockResolvedValue([first, second]);
      const result = await repo.listPublic({
        q: 'Cây ĐỎ_đen%',
        skip: 20,
        take: 10,
        orderBy: { plays: 'desc' },
      });
      // Thứ tự theo SQL (OTHER trước), không theo thứ tự findMany trả về.
      expect(result.items.map((x) => x.id)).toEqual([OTHER_QUIZ_ID, QUIZ_ID]);
      expect(result.total).toBe(7);
      expect(count).not.toHaveBeenCalled();
      expect(findMany).toHaveBeenCalledWith({
        where: { id: { in: [OTHER_QUIZ_ID, QUIZ_ID] } },
        include: {
          owner: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      });
      const sql = JSON.stringify(queryRaw.mock.calls[0]);
      // Từ khoá đã bỏ dấu, hạ chữ thường; "_" và "%" được thoát để không thành ký tự đại diện của LIKE.
      expect(sql).toContain('%cay do\\\\_den\\\\%%');
      expect(sql).toContain('q.description');
      expect(sql).toContain('a.name');
      expect(sql).toContain('q.plays DESC, q.id ASC');
      expect(sql).toContain('PUBLISHED');
      expect(sql).toContain('public_hidden_at IS NULL');
      // Tác giả bị khoá thì quiz thôi hiện (RB-118).
      expect(sql).toContain('a.suspended_at IS NULL');
    });

    it('listPublic có q mà không quiz nào khớp thì không nạp thêm', async () => {
      const { repo, findMany, queryRaw } = setupRepo();
      queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: 0 }]);
      await expect(
        repo.listPublic({ q: 'xyz', skip: 0, take: 20, orderBy: {} }),
      ).resolves.toEqual({ items: [], total: 0 });
      expect(findMany).not.toHaveBeenCalled();
    });

    it('listPublic không có q: chỉ quiz PUBLISHED/PUBLIC chưa ẩn, tác giả không bị khoá, thêm id vào thứ tự để phân trang ổn định', async () => {
      const { repo, findMany, count, queryRaw } = setupRepo();
      findMany.mockResolvedValue([]);
      count.mockResolvedValue(0);
      await repo.listPublic({
        skip: 20,
        take: 10,
        orderBy: { plays: 'desc' },
      });
      const where = {
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        publicHiddenAt: null,
        owner: { suspendedAt: null },
      };
      expect(findMany).toHaveBeenCalledWith({
        where,
        orderBy: [{ plays: 'desc' }, { id: 'asc' }],
        skip: 20,
        take: 10,
        include: {
          owner: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      });
      expect(count).toHaveBeenCalledWith({ where });
      expect(queryRaw).not.toHaveBeenCalled();
    });

    it('findById lấy tên tác giả, thời điểm tác giả bị khoá và câu hỏi đã sắp theo position', async () => {
      const { repo, findUnique } = setupRepo();
      findUnique.mockResolvedValue(null);
      await expect(repo.findById(QUIZ_ID)).resolves.toBeNull();
      expect(findUnique).toHaveBeenCalledWith({
        where: { id: QUIZ_ID },
        include: {
          owner: { select: { name: true, suspendedAt: true } },
          questions: { orderBy: { position: 'asc' } },
        },
      });
    });

    it('incrementPlays là một câu UPDATE nguyên tử có điều kiện PUBLISHED/PUBLIC, tham số hoá, không đụng updated_at', async () => {
      const { repo, executeRaw } = setupRepo();
      executeRaw.mockResolvedValue(1);
      await expect(repo.incrementPlays(QUIZ_ID)).resolves.toBeUndefined();
      expect(executeRaw).toHaveBeenCalledTimes(1);
      const [sqlParts, ...values] = executeRaw.mock.calls[0] as [
        TemplateStringsArray,
        ...unknown[],
      ];
      const sql = sqlParts.join('?');
      expect(sql).toContain('UPDATE quizzes');
      expect(sql).toContain('SET plays = plays + 1');
      expect(sql).toContain('WHERE id = ?::uuid');
      expect(sql).toContain("status = 'PUBLISHED'");
      expect(sql).toContain("visibility = 'PUBLIC'");
      expect(sql).toContain('public_hidden_at IS NULL');
      expect(sql).toContain('a.suspended_at IS NULL');
      expect(sql).not.toContain(QUIZ_ID);
      expect(sql.toLowerCase()).not.toContain('updated_at');
      expect(values).toEqual([QUIZ_ID]);
    });

    it('incrementPlays 0 dòng (quiz bị xoá hoặc vừa tắt công khai giữa đọc và ghi) thì QUIZ_NOT_PUBLIC', async () => {
      const { repo, executeRaw } = setupRepo();
      executeRaw.mockResolvedValue(0);
      await expect(repo.incrementPlays(QUIZ_ID)).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLIC',
      });
      expect(executeRaw).toHaveBeenCalledTimes(1);
    });
  });
});

// SCRUM-283: tự chơi không lộ thứ tự đúng của câu Sắp xếp và chấm được mọi dạng câu (RB-16, RB-45).
describe('PublicQuizzesService dạng câu khác Một đáp án (SCRUM-283)', () => {
  const ORDERING_ITEMS = ['Tiền xử lý', 'Biên dịch', 'Hợp dịch', 'Liên kết'];
  const MATCHING_LEFT = ['Ngăn xếp', 'Hàng đợi', 'Hàng đợi ưu tiên'];
  const MATCHING_RIGHT = ['LIFO', 'FIFO', 'Heap'];
  const mixedQuiz = () =>
    publicQuiz({
      questions: [
        question({
          id: '22222222-2222-4222-8222-2222222222a0',
          position: 0,
          type: 'ORDERING',
          text: 'Sắp xếp các bước dịch chương trình C (CSC10002).',
          options: ORDERING_ITEMS,
          correctIndex: null,
          details: {},
        }),
        question({
          id: '22222222-2222-4222-8222-2222222222a1',
          position: 1,
          type: 'MATCHING',
          text: 'Ghép cấu trúc dữ liệu với đặc điểm.',
          options: MATCHING_LEFT,
          correctIndex: null,
          details: { rights: MATCHING_RIGHT },
        }),
        question({
          id: '22222222-2222-4222-8222-2222222222a2',
          position: 2,
          type: 'TRUE_FALSE',
          text: 'Cây AVL luôn cân bằng hoàn hảo.',
          options: [],
          correctIndex: null,
          details: { correct: false },
        }),
        question({
          id: '22222222-2222-4222-8222-2222222222a3',
          position: 3,
          type: 'MULTIPLE_CHOICE',
          text: 'Cấu trúc nào là cây tìm kiếm cân bằng?',
          options: ['AVL', 'Danh sách liên kết', 'Đỏ-đen', 'Mảng'],
          correctIndex: null,
          details: { correctIndexes: [0, 2] },
        }),
        question({
          id: '22222222-2222-4222-8222-2222222222a4',
          position: 4,
          type: 'FILL_IN',
          text: 'Độ phức tạp tìm kiếm trên cây AVL?',
          options: [],
          correctIndex: null,
          details: {
            acceptedAnswers: ['O(log n)'],
            caseSensitive: false,
            ignoreDiacritics: false,
            ignoreWhitespace: true,
            numeric: false,
          },
        }),
        question({
          id: '22222222-2222-4222-8222-2222222222a5',
          position: 5,
          type: 'POLL',
          text: 'Bạn thấy chương này thế nào?',
          options: ['Dễ', 'Vừa', 'Khó'],
          correctIndex: null,
          details: null,
        }),
      ],
    });

  it('get: câu Sắp xếp gửi các mục đã trộn, không gửi options theo thứ tự đúng (RB-16)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    const detail = await service.get(QUIZ_ID);
    const ordering = detail.questions[0] as unknown as Record<string, unknown>;
    expect(ordering).toMatchObject({ index: 0, type: 'ORDERING' });
    expect(ordering).not.toHaveProperty('options');
    expect([...(ordering.items as string[])].sort()).toEqual(
      [...ORDERING_ITEMS].sort(),
    );
    expect(ordering.items).not.toEqual(ORDERING_ITEMS);
  });

  it('get: không câu nào mang đáp án; Ghép cặp trộn vế phải', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    const detail = await service.get(QUIZ_ID);
    const [, matching, trueFalse, multiple, fillIn, poll] =
      detail.questions as unknown as Record<string, unknown>[];
    expect(matching).toMatchObject({ type: 'MATCHING', left: MATCHING_LEFT });
    expect(matching).not.toHaveProperty('pairs');
    expect(matching.right).not.toEqual(MATCHING_RIGHT);
    expect(trueFalse).toEqual({
      index: 2,
      type: 'TRUE_FALSE',
      text: 'Cây AVL luôn cân bằng hoàn hảo.',
    });
    expect(multiple).not.toHaveProperty('correctIndexes');
    expect(fillIn).toEqual({
      index: 4,
      type: 'FILL_IN',
      text: 'Độ phức tạp tìm kiếm trên cây AVL?',
      numeric: false,
    });
    expect(poll).toMatchObject({ type: 'POLL', options: ['Dễ', 'Vừa', 'Khó'] });
    for (const item of detail.questions) {
      expect(JSON.stringify(item)).not.toMatch(
        /correct|acceptedAnswers|displayOrder|rightOrder|rights/,
      );
    }
  });

  it('get: thứ tự trộn giữ nguyên giữa các lần tải để chấm khớp màn hình', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    const first = await service.get(QUIZ_ID);
    const second = await service.get(QUIZ_ID);
    expect(second.questions).toEqual(first.questions);
  });

  it('answerPractice: chấm câu Sắp xếp theo vị trí trên màn hình, trả đáp án đúng cùng hệ vị trí', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    const shown = (await service.get(QUIZ_ID)).questions[0] as unknown as {
      items: string[];
    };
    const order = ORDERING_ITEMS.map((item) => shown.items.indexOf(item));
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 0,
        response: { order },
      }),
    ).resolves.toEqual({
      correct: true,
      grade: 'CORRECT',
      correctIndex: null,
      correctAnswer: { order },
      explanation: null,
    });
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 0,
        response: { order: [...order].reverse() },
      }),
    ).resolves.toMatchObject({
      correct: false,
      grade: 'WRONG',
      correctAnswer: { order },
    });
  });

  it('answerPractice: chấm Ghép cặp, Đúng/Sai, Nhiều đáp án, Điền, không báo QUIZ_INVALID', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    const shown = (await service.get(QUIZ_ID)).questions[1] as unknown as {
      right: string[];
    };
    const matches = MATCHING_RIGHT.map((right) => shown.right.indexOf(right));
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 1,
        response: { matches },
      }),
    ).resolves.toMatchObject({ correct: true, correctAnswer: { matches } });
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 2,
        choice: 1,
      }),
    ).resolves.toMatchObject({
      correct: true,
      grade: 'CORRECT',
      correctIndex: 1,
      correctAnswer: { choice: 1 },
    });
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 3,
        response: { choices: [0] },
      }),
    ).resolves.toMatchObject({
      correct: false,
      grade: 'WRONG',
      correctIndex: null,
      correctAnswer: { choices: [0, 2] },
    });
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 4,
        response: { text: 'o(log  n)' },
      }),
    ).resolves.toMatchObject({
      correct: true,
      correctAnswer: { acceptedAnswers: ['O(log n)'] },
    });
  });

  it('answerPractice: câu thăm dò không chấm, không có đáp án đúng', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 5,
        choice: 2,
      }),
    ).resolves.toEqual({
      correct: false,
      grade: 'UNGRADED',
      correctIndex: null,
      correctAnswer: null,
      explanation: null,
    });
  });

  it('answerPractice: câu trả lời sai cấu trúc hoặc thiếu thì VALIDATION_FAILED, không lộ đáp án', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(mixedQuiz());
    const wrongShape = await service
      .answerPractice(undefined, QUIZ_ID, {
        questionIndex: 0,
        response: { order: [0, 0, 1, 2] },
      })
      .catch((e: unknown) => e);
    expect(wrongShape).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect((wrongShape as { fieldErrors: unknown }).fieldErrors).toEqual([
      { field: 'response', message: expect.any(String) },
    ]);
    await expect(
      service.answerPractice(undefined, QUIZ_ID, { questionIndex: 0 }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(
      service.answerPractice(undefined, QUIZ_ID, {
        questionIndex: 3,
        choice: 0,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});

describe('PublicQuizzesService.report', () => {
  it.each([
    null,
    publicQuiz({ status: 'DRAFT' }),
    publicQuiz({ visibility: 'PRIVATE' }),
    publicQuiz({ visibility: 'PENDING_REVIEW' }),
    publicQuiz({ publicHiddenAt: NOW }),
  ])('quiz không công khai hoặc bị ẩn trả QUIZ_NOT_PUBLIC', async (quiz) => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(quiz);
    await expect(
      service.report(QUAN_TRI, QUIZ_ID, { reason: 'SPAM' }),
    ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
    expect(repo.createReport).not.toHaveBeenCalled();
  });

  it('chủ quiz tự báo cáo bị chặn trước khi ghi', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    await expect(
      service.report(REGULAR_USER, QUIZ_ID, { reason: 'SPAM' }),
    ).rejects.toMatchObject({ code: 'QUIZ_REPORT_OWN' });
    expect(repo.createReport).not.toHaveBeenCalled();
  });

  it('báo cáo lặp trả QUIZ_ALREADY_REPORTED', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    repo.createReport.mockResolvedValue(null);
    await expect(
      service.report(QUAN_TRI, QUIZ_ID, { reason: 'SPAM' }),
    ).rejects.toMatchObject({ code: 'QUIZ_ALREADY_REPORTED' });
  });

  it.each([undefined, '  Nội dung sai  '])(
    'ADMIN tổ chức báo cáo được, chuẩn hoá note và dùng clock',
    async (note) => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(publicQuiz());
      repo.createReport.mockResolvedValue({
        id: 'report',
        quizId: QUIZ_ID,
        reporterId: QUAN_TRI.id,
        reason: 'INCORRECT',
        note: note?.trim() ?? '',
        createdAt: NOW,
        resolvedAt: null,
      });
      await expect(
        service.report(QUAN_TRI, QUIZ_ID, { reason: 'INCORRECT', note }),
      ).resolves.toEqual({ reportedAt: NOW.toISOString() });
      expect(repo.createReport).toHaveBeenCalledWith({
        quizId: QUIZ_ID,
        reporterId: QUAN_TRI.id,
        reason: 'INCORRECT',
        note: note?.trim() ?? '',
        createdAt: NOW,
      });
    },
  );
});

describe('PublicQuizzesPrismaRepository.createReport', () => {
  const data = {
    quizId: QUIZ_ID,
    reporterId: QUAN_TRI.id,
    reason: 'SPAM' as const,
    note: '',
    createdAt: NOW,
  };
  it('lưu trực tiếp, để unique constraint xử lý cạnh tranh', async () => {
    const { repo, createReport, findUnique } = setupRepo();
    const saved = { ...data, id: 'report', resolvedAt: null };
    createReport.mockResolvedValue(saved);
    await expect(repo.createReport(data)).resolves.toEqual(saved);
    expect(createReport).toHaveBeenCalledWith({ data });
    expect(findUnique).not.toHaveBeenCalled();
  });
  it('chỉ P2002 trở thành null', async () => {
    const { repo, createReport } = setupRepo();
    createReport.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(repo.createReport(data)).resolves.toBeNull();
    const failure = new Error('DB unavailable');
    createReport.mockRejectedValue(failure);
    await expect(repo.createReport(data)).rejects.toBe(failure);
  });
});

describe('PublicQuizzesService đánh giá sao (RB-102)', () => {
  const OWNER_ID = '11111111-1111-4111-8111-111111111111';
  const PLAYER: AuthUser = {
    ...REGULAR_USER,
    kind: 'REGULAR',
    id: '66666666-6666-4666-8666-666666666666',
    email: 'lan.pham@hcmus.edu.vn',
    name: 'Phạm Ngọc Lan',
  };
  const OWNER: AuthUser = { ...REGULAR_USER, id: OWNER_ID };
  const rating = (stars: number) => ({
    id: '77777777-7777-4777-8777-777777777777',
    quizId: QUIZ_ID,
    accountId: PLAYER.id,
    stars,
    createdAt: NOW,
    updatedAt: NOW,
  });

  it('recordPlay: có tài khoản đăng nhập thì ghi quiz_plays (recordAccountPlay) với clock.now(); khách chỉ tăng plays', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    await service.recordPlay(PLAYER, QUIZ_ID);
    expect(repo.incrementPlays).toHaveBeenCalledWith(QUIZ_ID);
    expect(repo.recordAccountPlay).toHaveBeenCalledWith({
      quizId: QUIZ_ID,
      accountId: PLAYER.id,
      at: NOW,
    });
    repo.recordAccountPlay.mockClear();
    await service.recordPlay(undefined, QUIZ_ID);
    expect(repo.recordAccountPlay).not.toHaveBeenCalled();
  });

  it('rate: chủ quiz thì QUIZ_RATING_NOT_ALLOWED, không ghi', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz({ ownerId: OWNER_ID }));
    repo.hasCompletedPlay.mockResolvedValue(true);
    await expect(
      service.rate(OWNER, QUIZ_ID, { stars: 5 }),
    ).rejects.toMatchObject({
      code: 'QUIZ_RATING_NOT_ALLOWED',
      message: 'Không thể đánh giá quiz của chính bạn.',
    });
    expect(repo.upsertRating).not.toHaveBeenCalled();
  });

  it('rate: chưa tự chơi xong quiz thì QUIZ_RATING_NOT_ALLOWED', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    repo.hasCompletedPlay.mockResolvedValue(false);
    await expect(
      service.rate(PLAYER, QUIZ_ID, { stars: 4 }),
    ).rejects.toMatchObject({
      code: 'QUIZ_RATING_NOT_ALLOWED',
      message: 'Hãy chơi hết quiz trước khi đánh giá.',
    });
    expect(repo.hasCompletedPlay).toHaveBeenCalledWith(QUIZ_ID, PLAYER.id);
    expect(repo.upsertRating).not.toHaveBeenCalled();
  });

  it('rate: tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    await expect(
      service.rate(QUAN_TRI, QUIZ_ID, { stars: 4 }),
    ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    await expect(service.removeRating(QUAN_TRI, QUIZ_ID)).rejects.toMatchObject(
      { code: 'REGULAR_ACCOUNT_ONLY' },
    );
    expect(repo.upsertRating).not.toHaveBeenCalled();
    expect(repo.deleteRating).not.toHaveBeenCalled();
  });

  it('rate: quiz riêng tư, chờ duyệt, nháp hoặc bị ẩn thì QUIZ_NOT_PUBLIC', async () => {
    const { service, repo } = await setup();
    repo.hasCompletedPlay.mockResolvedValue(true);
    for (const patch of [
      { visibility: 'PRIVATE' as const },
      { visibility: 'PENDING_REVIEW' as const },
      { status: 'DRAFT' as const },
      { publicHiddenAt: NOW },
    ]) {
      repo.findById.mockResolvedValue(publicQuiz(patch));
      await expect(
        service.rate(PLAYER, QUIZ_ID, { stars: 3 }),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
    }
    repo.findById.mockResolvedValue(null);
    await expect(
      service.rate(PLAYER, QUIZ_ID, { stars: 3 }),
    ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
    expect(repo.upsertRating).not.toHaveBeenCalled();
  });

  it('rate: gửi lại thì thay số sao, thời điểm theo clock.now()', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    repo.hasCompletedPlay.mockResolvedValue(true);
    repo.upsertRating
      .mockResolvedValueOnce(rating(4))
      .mockResolvedValueOnce(rating(2));
    await service.rate(PLAYER, QUIZ_ID, { stars: 4 });
    const second = await service.rate(PLAYER, QUIZ_ID, { stars: 2 });
    expect(repo.upsertRating).toHaveBeenNthCalledWith(2, {
      quizId: QUIZ_ID,
      accountId: PLAYER.id,
      stars: 2,
      at: NOW,
    });
    expect(second.myRating).toBe(2);
  });

  it('rate: trả myRating và ratingAverage làm tròn 1 chữ số; dưới 3 lượt thì ratingAverage null', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(publicQuiz());
    repo.hasCompletedPlay.mockResolvedValue(true);
    repo.upsertRating.mockResolvedValue(rating(5));
    repo.ratingStats.mockResolvedValueOnce(
      new Map([[QUIZ_ID, { average: 4.5652, count: 23 }]]),
    );
    await expect(service.rate(PLAYER, QUIZ_ID, { stars: 5 })).resolves.toEqual({
      myRating: 5,
      ratingAverage: 4.6,
      ratingCount: 23,
    });
    expect(repo.ratingStats).toHaveBeenCalledWith([QUIZ_ID]);

    repo.ratingStats.mockResolvedValueOnce(
      new Map([[QUIZ_ID, { average: 5, count: 2 }]]),
    );
    await expect(service.rate(PLAYER, QUIZ_ID, { stars: 5 })).resolves.toEqual({
      myRating: 5,
      ratingAverage: null,
      ratingCount: 2,
    });
  });

  it('removeRating: gỡ được cả khi quiz đã bị ẩn; chưa có đánh giá vẫn trả myRating null', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(
      publicQuiz({ visibility: 'PRIVATE', publicHiddenAt: NOW }),
    );
    repo.deleteRating.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    repo.ratingStats.mockResolvedValue(
      new Map([[QUIZ_ID, { average: 3.25, count: 4 }]]),
    );
    await expect(service.removeRating(PLAYER, QUIZ_ID)).resolves.toEqual({
      myRating: null,
      ratingAverage: 3.3,
      ratingCount: 4,
    });
    expect(repo.deleteRating).toHaveBeenCalledWith(QUIZ_ID, PLAYER.id);
    await expect(service.removeRating(PLAYER, QUIZ_ID)).resolves.toMatchObject({
      myRating: null,
    });

    repo.findById.mockResolvedValue(null);
    await expect(service.removeRating(PLAYER, QUIZ_ID)).rejects.toMatchObject({
      code: 'QUIZ_NOT_PUBLIC',
    });
  });

  it('list, get: trả ratingAverage, ratingCount; get có token thì kèm myRating, khách thì null', async () => {
    const { service, repo } = await setup();
    repo.listPublic.mockResolvedValue({
      items: [publicQuizListItem(), publicQuizListItem({ id: OTHER_QUIZ_ID })],
      total: 2,
    });
    repo.ratingStats.mockResolvedValueOnce(
      new Map([[QUIZ_ID, { average: 4.04, count: 5 }]]),
    );
    const page = await service.list({});
    expect(repo.ratingStats).toHaveBeenCalledWith([QUIZ_ID, OTHER_QUIZ_ID]);
    expect(page.data[0]).toMatchObject({ ratingAverage: 4, ratingCount: 5 });
    expect(page.data[1]).toMatchObject({ ratingAverage: null, ratingCount: 0 });

    repo.findById.mockResolvedValue(publicQuiz());
    repo.ratingStats.mockResolvedValue(
      new Map([[QUIZ_ID, { average: 4.04, count: 5 }]]),
    );
    repo.findRating.mockResolvedValue(rating(3));
    await expect(service.get(QUIZ_ID, PLAYER)).resolves.toMatchObject({
      ratingAverage: 4,
      ratingCount: 5,
      myRating: 3,
    });
    expect(repo.findRating).toHaveBeenCalledWith(QUIZ_ID, PLAYER.id);
    repo.findRating.mockClear();
    await expect(service.get(QUIZ_ID)).resolves.toMatchObject({
      myRating: null,
    });
    expect(repo.findRating).not.toHaveBeenCalled();
  });

  it('repository: ratingStats gom một câu GROUP BY; danh sách rỗng thì không truy vấn', async () => {
    const groupBy = jest
      .fn()
      .mockResolvedValue([
        { quizId: QUIZ_ID, _avg: { stars: 4.5 }, _count: { _all: 2 } },
      ]);
    const repo = new PublicQuizzesPrismaRepository({
      db: { quizRating: { groupBy } },
    } as unknown as PrismaService);
    await expect(repo.ratingStats([])).resolves.toEqual(new Map());
    expect(groupBy).not.toHaveBeenCalled();
    await expect(repo.ratingStats([QUIZ_ID, QUIZ_ID])).resolves.toEqual(
      new Map([[QUIZ_ID, { average: 4.5, count: 2 }]]),
    );
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { quizId: { in: [QUIZ_ID] } } }),
    );
  });

  it('repository: upsert theo unique quiz_id + account_id cho lượt chơi và đánh giá', async () => {
    const playUpsert = jest.fn().mockResolvedValue({});
    const ratingUpsert = jest.fn().mockResolvedValue(rating(4));
    const deleteMany = jest.fn().mockResolvedValue({ count: 0 });
    const repo = new PublicQuizzesPrismaRepository({
      db: {
        quizPlay: { upsert: playUpsert },
        quizRating: { upsert: ratingUpsert, deleteMany },
      },
    } as unknown as PrismaService);
    await repo.recordAccountPlay({
      quizId: QUIZ_ID,
      accountId: PLAYER.id,
      at: NOW,
    });
    expect(playUpsert).toHaveBeenCalledWith({
      where: { quizId_accountId: { quizId: QUIZ_ID, accountId: PLAYER.id } },
      create: { quizId: QUIZ_ID, accountId: PLAYER.id, completedAt: NOW },
      update: { completedAt: NOW },
    });
    await repo.upsertRating({
      quizId: QUIZ_ID,
      accountId: PLAYER.id,
      stars: 4,
      at: NOW,
    });
    expect(ratingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { quizId_accountId: { quizId: QUIZ_ID, accountId: PLAYER.id } },
        update: { stars: 4, updatedAt: NOW },
      }),
    );
    await expect(repo.deleteRating(QUIZ_ID, PLAYER.id)).resolves.toBe(false);
  });
});

describe('PublicQuizzesService ảnh bìa (RB-101)', () => {
  const PATH = `${QUIZ_ID}/bia.webp`;
  const EXPIRES = new Date('2026-11-07T09:00:00.000Z');
  const signed = {
    url: `https://storage.test/${PATH}?token=t`,
    expiresAt: EXPIRES,
  };

  it('list, get: quiz có ảnh bìa thì trả URL ký và giờ hết hạn; kho ảnh lỗi ở list thì thẻ không có ảnh', async () => {
    const { service, repo, covers } = await setup();
    repo.listPublic.mockResolvedValue({
      items: [
        publicQuizListItem({ coverImagePath: PATH }),
        publicQuizListItem({ id: OTHER_QUIZ_ID }),
      ],
      total: 2,
    });
    covers.signedUrls.mockResolvedValueOnce(new Map([[PATH, signed]]));
    const page = await service.list({});
    expect(covers.signedUrls).toHaveBeenCalledWith([PATH]);
    expect(page.data[0]).toMatchObject({
      coverImageUrl: signed.url,
      coverImageUrlExpiresAt: EXPIRES.toISOString(),
    });
    expect(page.data[1]).toMatchObject({
      coverImageUrl: null,
      coverImageUrlExpiresAt: null,
    });
    // Không lộ đường dẫn trong bucket.
    expect(page.data[0]).not.toHaveProperty('coverImagePath');

    covers.signedUrls.mockResolvedValueOnce(new Map());
    const degraded = await service.list({});
    expect(degraded.data.map((d) => d.coverImageUrl)).toEqual([null, null]);

    repo.findById.mockResolvedValue(publicQuiz({ coverImagePath: PATH }));
    covers.signedUrls.mockResolvedValueOnce(new Map([[PATH, signed]]));
    await expect(service.get(QUIZ_ID)).resolves.toMatchObject({
      coverImageUrl: signed.url,
      coverImageUrlExpiresAt: EXPIRES.toISOString(),
    });
    repo.findById.mockResolvedValue(publicQuiz());
    await expect(service.get(QUIZ_ID)).resolves.toMatchObject({
      coverImageUrl: null,
    });
  });

  it('get: quiz riêng tư có ảnh bìa thì QUIZ_NOT_PUBLIC, không ký ảnh', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(
      publicQuiz({ visibility: 'PRIVATE', coverImagePath: PATH }),
    );
    await expect(service.get(QUIZ_ID)).rejects.toMatchObject({
      code: 'QUIZ_NOT_PUBLIC',
    });
    expect(covers.signedUrls).not.toHaveBeenCalled();
    expect(covers.signedUrl).not.toHaveBeenCalled();
  });
});

describe('PublicQuizzesService giải thích đáp án (RB-103)', () => {
  it.todo(
    'answerPractice: trả explanation của đúng câu vừa chấm; câu không có giải thích thì null',
  );
  it.todo('get: câu hỏi gửi cho người chơi không có explanation (RB-16)');
});

describe('Mở trang tự chơi theo slug (RB-152)', () => {
  it('slug tìm theo slug, id của link cũ tìm theo id; cả hai trả slug để web đổi địa chỉ', async () => {
    const { service, repo } = await setup();
    const quiz = publicQuiz({ slug: 'cay-avl' });
    repo.findBySlug.mockResolvedValue(quiz);
    repo.findById.mockResolvedValue(quiz);
    await expect(service.get('cay-avl')).resolves.toMatchObject({
      id: QUIZ_ID,
      slug: 'cay-avl',
    });
    expect(repo.findById).not.toHaveBeenCalled();
    await expect(service.get(QUIZ_ID)).resolves.toMatchObject({
      slug: 'cay-avl',
    });
    expect(repo.findById).toHaveBeenCalledWith(QUIZ_ID);
  });

  it('quiz đã tắt Công khai: slug báo như quiz không tồn tại', async () => {
    const { service, repo } = await setup();
    repo.findBySlug.mockResolvedValue(
      publicQuiz({ slug: 'cay-avl', visibility: 'PRIVATE' }),
    );
    await expect(service.get('cay-avl')).rejects.toMatchObject({
      code: 'QUIZ_NOT_PUBLIC',
    });
  });

  it.each(['', 'Cây AVL', 'cay_avl', '-cay-', 'a\u0000b', 'a'.repeat(81)])(
    'chuỗi không đúng dạng (%j) thì QUIZ_NOT_PUBLIC, không hỏi database',
    async (ref) => {
      const { service, repo } = await setup();
      await expect(service.get(ref)).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLIC',
      });
      expect(repo.findBySlug).not.toHaveBeenCalled();
      expect(repo.findById).not.toHaveBeenCalled();
    },
  );
});

describe('PublicQuizzesService ảnh trong câu hỏi (SCRUM-178, RB-155 đến RB-157)', () => {
  /** Lựa chọn C (đáp án đúng) chỉ có ảnh, để trống chữ. */
  const withImages = () =>
    question({
      options: ['Cây A', 'Cây B', '', 'Cây D'],
      correctIndex: 2,
      media: {
        image: { imageId: 'anh-0', alt: 'Bốn cây nhị phân' },
        optionImages: [
          null,
          { imageId: 'anh-0b', alt: '' },
          { imageId: 'anh-0c', alt: 'Cây cân bằng' },
          null,
        ],
      },
    });
  const essay = () =>
    question({
      id: '22222222-2222-4222-8222-222222222223',
      position: 1,
      type: 'TRUE_FALSE',
      options: [],
      correctIndex: null,
      details: { correct: true },
      media: { image: { imageId: 'anh-1', alt: '' } },
    });
  const plain = () =>
    question({ id: '22222222-2222-4222-8222-222222222224', position: 2 });

  it('get: đủ ảnh đúng vị trí, lấy một lượt cho cả quiz, không có imageId; câu không ảnh giữ dạng cũ (TC-11, TC-16)', async () => {
    const { service, repo, images } = await setup();
    repo.findById.mockResolvedValue(
      publicQuiz({ questions: [withImages(), essay(), plain()] }),
    );
    const detail = await service.get(QUIZ_ID);
    expect(detail.questions).toStrictEqual([
      {
        index: 0,
        text: 'Chiều cao của cây AVL có n nút là?',
        options: ['Cây A', 'Cây B', '', 'Cây D'],
        image: { ...signedImage('anh-0'), alt: 'Bốn cây nhị phân' },
        optionImages: [
          null,
          { ...signedImage('anh-0b'), alt: '' },
          { ...signedImage('anh-0c'), alt: 'Cây cân bằng' },
          null,
        ],
      },
      {
        index: 1,
        type: 'TRUE_FALSE',
        text: 'Chiều cao của cây AVL có n nút là?',
        image: { ...signedImage('anh-1'), alt: '' },
      },
      {
        index: 2,
        text: 'Chiều cao của cây AVL có n nút là?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      },
    ]);
    expect(images.resolve.mock.calls).toEqual([
      [['anh-0', 'anh-0b', 'anh-0c', 'anh-1']],
    ]);
    expect(JSON.stringify(detail)).not.toMatch(/imageId|anh-|correct/);
  });

  it('answerPractice: lựa chọn chỉ có ảnh vẫn chấm được, không lấy ảnh', async () => {
    const { service, repo, images } = await setup();
    repo.findById.mockResolvedValue(publicQuiz({ questions: [withImages()] }));
    const result = await service.answerPractice(undefined, QUIZ_ID, {
      questionIndex: 0,
      choice: 2,
    });
    expect(result).toMatchObject({ correct: true, correctIndex: 2 });
    expect(JSON.stringify(result)).not.toMatch(/image/i);
    expect(images.resolve).not.toHaveBeenCalled();
  });

  it('list: không lấy ảnh trong câu hỏi', async () => {
    const { service, repo, images } = await setup();
    repo.listPublic.mockResolvedValue({
      items: [publicQuizListItem()],
      total: 1,
    });
    await service.list({});
    expect(images.resolve).not.toHaveBeenCalled();
  });
});
