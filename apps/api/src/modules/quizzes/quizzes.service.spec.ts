import { Logger, VersioningType } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import sharp from 'sharp';
import type { AnyQuestionInput, QuizIssue } from '@classail/contracts';
import {
  QUESTION_TYPES,
  QUESTION_IMPORT_COLUMNS,
  QUESTION_IMAGE_MAX_BYTES,
  QUIZ_COVER_MAX_BYTES,
  QUIZ_MAX_QUESTIONS,
} from '@classail/contracts';
import { Workbook } from 'exceljs';
import { QUESTION_IMPORT_LIMITS } from '@classail/contracts';
import { ProblemDetailsFilter } from '../../common/errors/problem-details.filter';
import { R2StorageService } from '../../infrastructure/r2/r2-storage.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { QuizImportController } from './quiz-import.controller';
import { QuestionImportParser } from './quiz-import.parser';
import { QuizImportService } from './quiz-import.service';
import { QuizzesController } from './quizzes.controller';
import { createValidationPipe } from '../../common/http/validation-pipe';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SaveQuizDto, type UploadedCoverFile } from './quizzes.dto';
import { QuizzesPolicy } from './quizzes.policy';
import {
  nextPublicSlug,
  publicSlugOf,
  QuizzesPrismaRepository,
} from './quizzes.prisma-repository';
import {
  QUIZZES_REPOSITORY,
  type QuizWithQuestions,
  type QuizzesRepository,
} from './quizzes.repository';
import { toQuizSummary, validateQuestionInput } from './quizzes.mapper';
import { QuizzesService } from './quizzes.service';
import { QuestionImageStore } from '../question-images/question-images.image-store';
import { QuestionImagesService } from '../question-images/question-images.service';
import { QUIZ_MODERATOR, QuizModeratorError } from './quiz-moderator';
import {
  BucketQuizCoverImageStore,
  QUIZ_COVER_IMAGE_STORE,
} from './quiz-cover.image-store';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), không cần database.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: null,
  memberships: [],
};
const OTHER: AuthUser = {
  ...HA,
  kind: 'REGULAR',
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
  publicHiddenAt: null,
  coverImagePath: null,
  slug: null,
  createdAt: NOW,
  updatedAt: NOW,
  questions: [],
  ...patch,
});

const question = (
  patch: Partial<QuizWithQuestions['questions'][number]> = {},
): QuizWithQuestions['questions'][number] => ({
  id: '44444444-4444-4444-8444-444444444444',
  quizId: quiz().id,
  position: 0,
  type: 'SINGLE_CHOICE',
  details: null,
  media: null,
  text: 'Độ phức tạp tìm kiếm trên cây AVL?',
  options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
  correctIndex: 1,
  explanation: null,
  ...patch,
});
const ADMIN: AuthUser = {
  ...HA,
  kind: 'ORG_ADMIN',
  memberships: [
    { orgId: '55555555-5555-4555-8555-555555555555', role: 'ADMIN' },
  ],
};

const IMAGE_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const IMAGE_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const signedQuestionImage = (imageId: string) => ({
  url: `https://storage.test/question-images/tep-${imageId.slice(0, 4)}.webp?token=t`,
  urlExpiresAt: '2026-11-07T12:00:00.000Z',
  width: 1600,
  height: 900,
});

async function setup() {
  const repo: jest.Mocked<QuizzesRepository> = {
    listByOwner: jest.fn(),
    findById: jest.fn(),
    createDraft: jest.fn(),
    saveDraft: jest.fn(),
    setVisibility: jest.fn(),
    publish: jest.fn(),
    findRevisionOf: jest.fn(),
    countActivities: jest.fn(),
    countOpenActivities: jest.fn().mockResolvedValue(0),
    applyRevision: jest.fn(),
    delete: jest.fn(),
    latestModeration: jest.fn().mockResolvedValue(null),
    recordModeration: jest.fn(),
    applyModerationResult: jest.fn().mockResolvedValue(true),
    withdrawPendingModerations: jest.fn(),
    logModerationCall: jest.fn().mockResolvedValue(undefined),
    setCoverImagePath: jest.fn(),
    ratingStats: jest.fn().mockResolvedValue(new Map()),
  };
  // Kho ảnh bìa giả (RB-101).
  const covers = {
    put: jest.fn(),
    signedUrl: jest.fn(),
    signedUrls: jest.fn().mockResolvedValue(new Map()),
    copy: jest.fn(),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  // AI kiểm duyệt giả: mặc định an toàn; từng test đổi kết quả (RB-99).
  const moderator: { configured: boolean; check: jest.Mock } = {
    configured: true,
    check: jest.fn().mockResolvedValue({
      verdict: 'SAFE',
      categories: [],
      reason: '',
      model: 'gemini-test',
      units: 120,
      costUsd: 0.0001,
      inputTokens: 100,
      outputTokens: 20,
      latencyMs: 640,
    }),
  };
  // Ảnh câu hỏi giả (RB-155): ký được mọi ảnh.
  const images = {
    resolve: jest.fn(
      async (ids: string[]) =>
        new Map(ids.map((id) => [id, signedQuestionImage(id)])),
    ),
    upload: jest.fn(),
  };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      { provide: EventEmitter2, useValue: events },
      QuizzesService,
      QuizzesPolicy,
      { provide: QUIZZES_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: QUIZ_MODERATOR, useValue: moderator },
      { provide: QUIZ_COVER_IMAGE_STORE, useValue: covers },
      { provide: QuestionImagesService, useValue: images },
    ],
  }).compile();
  return {
    service: moduleRef.get(QuizzesService),
    images,
    repo,
    moderator,
    events,
    covers,
  };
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

    it('trả cờ hasRevision đúng theo sự tồn tại của bản sửa nháp trong danh sách (RB-04)', async () => {
      const { service, repo } = await setup();
      repo.listByOwner.mockResolvedValue({
        items: [
          {
            ...quiz({
              id: '11111111-2222-4333-8444-555555555555',
              title: 'Quiz đang có bản sửa',
            }),
            _count: { questions: 5, assignments: 2, liveSessions: 1 },
            revision: { id: '66666666-6666-4666-8666-666666666666' },
            moderations: [],
          },
          {
            ...quiz({
              id: '22222222-3333-4444-8555-666666666666',
              title: 'Quiz không có bản sửa',
            }),
            _count: { questions: 10, assignments: 0, liveSessions: 0 },
            revision: null,
            moderations: [],
          },
        ],
        total: 2,
      });

      const result = await service.list(HA, {});

      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toMatchObject({
        id: '11111111-2222-4333-8444-555555555555',
        hasRevision: true,
        questionCount: 5,
        runs: 3,
      });
      expect(result.data[1]).toMatchObject({
        id: '22222222-3333-4444-8555-666666666666',
        hasRevision: false,
        questionCount: 10,
        runs: 0,
      });
      expect(result.meta.total).toBe(2);
    });
  });

  describe('toQuizSummary: cờ hasRevision (T-01, RB-04)', () => {
    it('chuyển item có revision thành hasRevision: true', () => {
      const summary = toQuizSummary({
        ...quiz(),
        _count: { questions: 3, assignments: 1, liveSessions: 2 },
        revision: { id: '66666666-6666-4666-8666-666666666666' },
        moderations: [],
      });
      expect(summary.hasRevision).toBe(true);
      expect(summary.runs).toBe(3);
      expect(summary.questionCount).toBe(3);
    });

    it('chuyển item không có revision thành hasRevision: false', () => {
      const summary = toQuizSummary({
        ...quiz(),
        _count: { questions: 4, assignments: 0, liveSessions: 0 },
        revision: null,
        moderations: [],
      });
      expect(summary.hasRevision).toBe(false);
      expect(summary.runs).toBe(0);
      expect(summary.questionCount).toBe(4);
    });
  });

  describe('toQuizSummary: lý do bị từ chối công khai (RB-99)', () => {
    const item = (
      visibility: 'PRIVATE' | 'PUBLIC' | 'PENDING_REVIEW',
      moderations: {
        status: 'REJECTED' | 'APPROVED';
        decisionReason: string | null;
      }[],
    ) => ({
      ...quiz({ visibility }),
      _count: { questions: 3, assignments: 0, liveSessions: 0 },
      revision: null,
      moderations,
    });

    it('quiz Riêng tư mà lần kiểm gần nhất bị từ chối thì có lý do', () => {
      expect(
        toQuizSummary(
          item('PRIVATE', [
            { status: 'REJECTED', decisionReason: 'Câu 2 sai kiến thức.' },
          ]),
        ).rejectedReason,
      ).toBe('Câu 2 sai kiến thức.');
    });

    it('chưa kiểm, đã duyệt, hay đã bật Công khai lại thì null', () => {
      expect(toQuizSummary(item('PRIVATE', [])).rejectedReason).toBeNull();
      expect(
        toQuizSummary(
          item('PUBLIC', [{ status: 'APPROVED', decisionReason: null }]),
        ).rejectedReason,
      ).toBeNull();
      expect(
        toQuizSummary(
          item('PENDING_REVIEW', [
            { status: 'REJECTED', decisionReason: 'Cũ' },
          ]),
        ).rejectedReason,
      ).toBeNull();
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
    it('tài khoản ngoài tổ chức tạo nháp riêng tư có một câu trống (RB-01, RB-46)', async () => {
      const { service, repo } = await setup();
      repo.createDraft.mockResolvedValue(
        quiz({
          title: 'Quiz chưa đặt tên',
          status: 'DRAFT',
          publishedAt: null,
          questions: [
            {
              id: '44444444-4444-4444-8444-444444444444',
              quizId: quiz().id,
              position: 0,
              type: 'SINGLE_CHOICE',
              details: null,
              media: null,
              text: '',
              options: ['', '', '', ''],
              correctIndex: null,
              explanation: null,
            },
          ],
        }),
      );

      const result = await service.create(HA);

      expect(repo.createDraft).toHaveBeenCalledWith(HA.id, {
        title: 'Quiz chưa đặt tên',
        description: '',
        questions: [
          {
            type: 'SINGLE_CHOICE',
            details: null,
            media: null,
            text: '',
            options: ['', '', '', ''],
            correctIndex: null,
          },
        ],
      });
      expect(result).toEqual({
        id: quiz().id,
        title: 'Quiz chưa đặt tên',
        description: '',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        plays: 0,
        version: 1,
        revisionOfId: null,
        questions: [
          {
            id: '44444444-4444-4444-8444-444444444444',
            type: 'SINGLE_CHOICE',
            text: '',
            options: ['', '', '', ''],
            correctIndex: null,
            explanation: null,
          },
        ],
        publishedAt: null,
        updatedAt: NOW.toISOString(),
        moderation: null,
        coverImageUrl: null,
        coverImageUrlExpiresAt: null,
        openActivityCount: 0,
      });
    });
    it('chặn tài khoản quản trị tổ chức trước khi ghi dữ liệu (RB-43)', async () => {
      const { service, repo } = await setup();
      repo.createDraft.mockResolvedValue(
        quiz({ status: 'DRAFT', publishedAt: null }),
      );
      const admin: AuthUser = {
        ...HA,
        kind: 'ORG_ADMIN',
        memberships: [
          { orgId: '55555555-5555-4555-8555-555555555555', role: 'ADMIN' },
        ],
      };

      await expect(service.create(admin)).rejects.toMatchObject({
        code: 'REGULAR_ACCOUNT_ONLY',
      });
      expect(repo.createDraft).not.toHaveBeenCalled();
    });
  });

  describe('save', () => {
    const draft: SaveQuizDto = {
      title: '',
      description: '',
      version: 3,
      questions: [
        {
          text: 'Câu thứ hai lên đầu',
          options: ['', '', '', ''],
          correctIndex: null,
        },
        { text: '', options: ['', '', '', ''], correctIndex: null },
      ],
    };
    it('lưu nháp chưa đầy đủ và giữ thứ tự câu (RB-01)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT', version: 3 }));
      repo.saveDraft.mockResolvedValue(
        quiz({ status: 'DRAFT', title: '', version: 4 }),
      );
      const result = await service.save(HA, quiz().id, draft);
      expect(repo.saveDraft).toHaveBeenCalledWith(quiz().id, 3, {
        title: '',
        description: '',
        questions: draft.questions.map((q) => ({
          ...q,
          type: 'SINGLE_CHOICE',
          details: null,
          media: null,
        })),
      });
      expect(result).toMatchObject({ status: 'DRAFT', title: '', version: 4 });
    });
    it('chỉ sửa được quiz DRAFT (RB-04)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(service.save(HA, quiz().id, draft)).rejects.toMatchObject({
        code: 'VERSION_CONFLICT',
      });
      expect(repo.saveDraft).not.toHaveBeenCalled();
    });
    it('trả VERSION_CONFLICT khi version cũ hoặc quiz vừa được xuất bản', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT', version: 3 }));
      repo.saveDraft.mockResolvedValue(null);
      await expect(service.save(HA, quiz().id, draft)).rejects.toMatchObject({
        code: 'VERSION_CONFLICT',
      });
    });
    it('chặn người khác trước khi lưu (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(service.save(OTHER, quiz().id, draft)).rejects.toMatchObject(
        { code: 'NOT_OWNER' },
      );
      expect(repo.saveDraft).not.toHaveBeenCalled();
    });

    it('lưu bản sửa theo revisionId với đúng CAS version và giữ liên kết revisionOfId (RB-04)', async () => {
      const { service, repo } = await setup();
      const revisionId = '66666666-6666-4666-8666-666666666666';
      const rootId = quiz().id;
      const revisionDraft: SaveQuizDto = {
        title: 'Bản sửa CSC10004',
        description: 'Mô tả bản sửa',
        version: 1,
        questions: [
          {
            text: 'Câu hỏi mới trong bản sửa?',
            options: ['A', 'B', 'C', 'D'],
            correctIndex: 0,
          },
        ],
      };
      repo.findById.mockResolvedValue(
        quiz({
          id: revisionId,
          status: 'DRAFT',
          revisionOfId: rootId,
          version: 1,
        }),
      );
      repo.saveDraft.mockResolvedValue(
        quiz({
          id: revisionId,
          status: 'DRAFT',
          revisionOfId: rootId,
          version: 2,
          title: revisionDraft.title,
          description: revisionDraft.description,
          questions: [
            question({
              quizId: revisionId,
              text: revisionDraft.questions[0].text,
              options:
                'options' in revisionDraft.questions[0]
                  ? revisionDraft.questions[0].options
                  : [],
              correctIndex:
                'correctIndex' in revisionDraft.questions[0]
                  ? revisionDraft.questions[0].correctIndex
                  : null,
            }),
          ],
        }),
      );

      const result = await service.save(HA, revisionId, revisionDraft);

      expect(repo.saveDraft).toHaveBeenCalledWith(revisionId, 1, {
        title: revisionDraft.title,
        description: revisionDraft.description,
        questions: revisionDraft.questions.map((q) => ({
          ...q,
          type: 'SINGLE_CHOICE',
          details: null,
          media: null,
        })),
      });
      expect(result).toMatchObject({
        id: revisionId,
        status: 'DRAFT',
        revisionOfId: rootId,
        version: 2,
        title: 'Bản sửa CSC10004',
      });
    });

    it('từ chối lưu bản sửa khi version bị cũ (stale version) với VERSION_CONFLICT', async () => {
      const { service, repo } = await setup();
      const revisionId = '66666666-6666-4666-8666-666666666666';
      const rootId = quiz().id;
      repo.findById.mockResolvedValue(
        quiz({
          id: revisionId,
          status: 'DRAFT',
          revisionOfId: rootId,
          version: 2,
        }),
      );
      repo.saveDraft.mockResolvedValue(null);

      await expect(
        service.save(HA, revisionId, {
          title: 'Bản sửa cũ',
          description: '',
          version: 1,
          questions: [],
        }),
      ).rejects.toMatchObject({
        code: 'VERSION_CONFLICT',
      });
      expect(repo.saveDraft).toHaveBeenCalledWith(
        revisionId,
        1,
        expect.objectContaining({ title: 'Bản sửa cũ' }),
      );
    });
  });

  describe('validate và publish', () => {
    it('báo lỗi câu thiếu nội dung, thiếu lựa chọn, chưa chọn đáp án (RB-01, RB-02)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({
          title: ' \n ',
          questions: [
            question({
              text: ' \t ',
              options: ['A', ' ', 'C', 'D'],
              correctIndex: null,
            }),
          ],
        }),
      );
      await expect(service.validate(HA, quiz().id)).resolves.toEqual({
        valid: false,
        issues: [
          { questionIndex: null, field: 'title', message: 'Quiz chưa có tên.' },
          {
            questionIndex: 0,
            field: 'text',
            message: 'Thiếu nội dung câu hỏi.',
          },
          {
            questionIndex: 0,
            field: 'options',
            message: 'Mỗi câu có đúng 4 lựa chọn không trống.',
          },
          {
            questionIndex: 0,
            field: 'correctIndex',
            message: 'Chọn một đáp án đúng từ 0 đến 3.',
          },
        ],
      });
    });
    it.each([0, 101])(
      'không xuất bản được bộ có %i câu (RB-01)',
      async (count) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(
          quiz({ questions: Array.from({ length: count }, () => question()) }),
        );
        await expect(service.validate(HA, quiz().id)).resolves.toMatchObject({
          valid: false,
          issues: [{ questionIndex: null, field: 'questions' }],
        });
      },
    );
    it.each([1, 100])(
      'chấp nhận %i câu hợp lệ ở hai biên (RB-01)',
      async (count) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(
          quiz({ questions: Array.from({ length: count }, () => question()) }),
        );
        await expect(service.validate(HA, quiz().id)).resolves.toEqual({
          valid: true,
          issues: [],
        });
      },
    );
    it.each([-1, 4, 1.5, Number.NaN])(
      'từ chối correctIndex %s (RB-02)',
      async (correctIndex) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(
          quiz({ questions: [question({ correctIndex })] }),
        );
        await expect(service.validate(HA, quiz().id)).resolves.toMatchObject({
          valid: false,
          issues: [{ questionIndex: 0, field: 'correctIndex' }],
        });
      },
    );
    it.each([0, 3])(
      'chấp nhận correctIndex %i ở hai biên (RB-02)',
      async (correctIndex) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(
          quiz({ questions: [question({ correctIndex })] }),
        );
        await expect(service.validate(HA, quiz().id)).resolves.toEqual({
          valid: true,
          issues: [],
        });
      },
    );
    it.each([
      ['A', 'B', 'C'],
      ['A', 'B', 'C', 'D', 'E'],
    ])('phát hiện số lựa chọn sai %j', async (...options) => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({ questions: [question({ options })] }),
      );
      await expect(service.validate(HA, quiz().id)).resolves.toMatchObject({
        valid: false,
        issues: [{ field: 'options', questionIndex: 0 }],
      });
    });
    it('chặn người khác kiểm tra nội dung riêng tư (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(service.validate(OTHER, quiz().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
    });
    it('không xuất bản quiz còn lỗi, trả đường dẫn trường cần sửa (QUIZ_INVALID)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({
          status: 'DRAFT',
          title: ' ',
          questions: [
            question({
              text: '',
              options: ['', 'B', 'C', 'D'],
              correctIndex: null,
            }),
          ],
        }),
      );
      await expect(
        service.publish(HA, quiz().id, { visibility: 'PUBLIC' }),
      ).rejects.toMatchObject({
        code: 'QUIZ_INVALID',
        status: 422,
        fieldErrors: [
          { field: 'title', message: 'Quiz chưa có tên.' },
          { field: 'questions[0].text', message: 'Thiếu nội dung câu hỏi.' },
          {
            field: 'questions[0].options',
            message: 'Mỗi câu có đúng 4 lựa chọn không trống.',
          },
          {
            field: 'questions[0].correctIndex',
            message: 'Chọn một đáp án đúng từ 0 đến 3.',
          },
        ],
      });
      expect(repo.publish).not.toHaveBeenCalled();
    });
    it.each(['PUBLIC', 'PRIVATE'] as const)(
      'xuất bản đặt giờ máy chủ, visibility %s và trả bản đã lưu',
      async (visibility) => {
        const { service, repo } = await setup();
        repo.findById
          .mockResolvedValueOnce(
            quiz({
              status: 'DRAFT',
              version: 3,
              questions: [question()],
              publishedAt: null,
            }),
          )
          .mockResolvedValueOnce(
            quiz({
              visibility,
              version: 4,
              publishedAt: NOW,
              questions: [question()],
            }),
          );
        if (visibility === 'PUBLIC')
          repo.findById.mockResolvedValueOnce(
            quiz({
              visibility,
              version: 4,
              publishedAt: NOW,
              questions: [question()],
            }),
          );
        await expect(
          service.publish(HA, quiz().id, { visibility }),
        ).resolves.toMatchObject({
          id: quiz().id,
          status: 'PUBLISHED',
          visibility,
          version: 4,
          publishedAt: NOW.toISOString(),
        });
        // Luôn xuất bản riêng tư trước; công khai đi qua kiểm duyệt AI (RB-99).
        expect(repo.publish).toHaveBeenCalledWith(quiz().id, 'PRIVATE', NOW);
        if (visibility === 'PUBLIC')
          expect(repo.applyModerationResult).toHaveBeenCalledWith(
            expect.objectContaining({
              quizId: quiz().id,
              expected: { version: 4, visibility: 'PUBLIC', updatedAt: NOW },
              visibility: 'PUBLIC',
            }),
          );
        else expect(repo.applyModerationResult).not.toHaveBeenCalled();
        expect(repo.setVisibility).not.toHaveBeenCalled();
      },
    );
    it.each([0, 101])(
      'publish chặn %i câu và chỉ đúng trường questions',
      async (count) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(
          quiz({
            status: 'DRAFT',
            questions: Array.from({ length: count }, () => question()),
          }),
        );
        await expect(
          service.publish(HA, quiz().id, { visibility: 'PRIVATE' }),
        ).rejects.toMatchObject({
          code: 'QUIZ_INVALID',
          fieldErrors: [
            {
              field: 'questions',
              message: 'Quiz phải có từ 1 đến 100 câu hỏi.',
            },
          ],
        });
        expect(repo.publish).not.toHaveBeenCalled();
      },
    );
    it('không dùng endpoint publish thường cho bản sửa', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({
          status: 'DRAFT',
          revisionOfId: '66666666-6666-4666-8666-666666666666',
          questions: [question()],
        }),
      );
      await expect(
        service.publish(HA, quiz().id, { visibility: 'PUBLIC' }),
      ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
      expect(repo.publish).not.toHaveBeenCalled();
    });
    it.each(['PUBLIC', 'PENDING_REVIEW', 'PRIVATE'] as const)(
      'xuất bản lại quiz đã xuất bản (%s) thì VERSION_CONFLICT, không về riêng tư, không tăng version (SCRUM-287)',
      async (visibility) => {
        const { service, repo, moderator } = await setup();
        repo.findById.mockResolvedValue(
          quiz({ visibility, version: 7, questions: [question()] }),
        );
        for (const target of ['PRIVATE', 'PUBLIC'] as const)
          await expect(
            service.publish(HA, quiz().id, { visibility: target }),
          ).rejects.toMatchObject({ code: 'VERSION_CONFLICT', status: 409 });
        expect(repo.publish).not.toHaveBeenCalled();
        expect(repo.setVisibility).not.toHaveBeenCalled();
        expect(moderator.check).not.toHaveBeenCalled();
      },
    );
    it('chặn người khác xuất bản quiz (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({ status: 'DRAFT', questions: [question()] }),
      );
      await expect(
        service.publish(OTHER, quiz().id, { visibility: 'PUBLIC' }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.publish).not.toHaveBeenCalled();
    });
    it('publish không tìm thấy quiz thì 404', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(
        service.publish(HA, quiz().id, { visibility: 'PRIVATE' }),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_FOUND' });
      expect(repo.publish).not.toHaveBeenCalled();
    });
    it('publish giữ lỗi trạng thái từ repository khi quiz đổi sau lần đọc', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({ status: 'DRAFT', questions: [question()] }),
      );
      repo.publish.mockRejectedValue(
        new AppError('VERSION_CONFLICT', 'Quiz đã thay đổi trạng thái.'),
      );
      await expect(
        service.publish(HA, quiz().id, { visibility: 'PRIVATE' }),
      ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
      expect(repo.findById).toHaveBeenCalledTimes(1);
    });
  });

  describe('kiểm duyệt khi công khai (F53, RB-99)', () => {
    const suspicious = {
      verdict: 'SUSPICIOUS' as const,
      categories: ['HATE' as const],
      reason: 'Câu 2 xúc phạm một nhóm người.',
      model: 'gemini-test',
      units: 150,
      costUsd: 0.0002,
      inputTokens: 120,
      outputTokens: 30,
      latencyMs: 700,
    };

    it('AI kết luận an toàn: công khai ngay, ghi AUTO_APPROVED và nhật ký chi phí', async () => {
      const { service, repo, moderator } = await setup();
      repo.findById
        .mockResolvedValueOnce(quiz({ version: 5, questions: [question()] }))
        .mockResolvedValueOnce(quiz({ visibility: 'PUBLIC' }));
      await service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' });
      expect(moderator.check).toHaveBeenCalledWith({
        title: quiz().title,
        description: '',
        questions: [
          {
            text: question().text,
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
          },
        ],
      });
      expect(repo.applyModerationResult).toHaveBeenCalledWith({
        quizId: quiz().id,
        expected: { version: 5, visibility: 'PRIVATE', updatedAt: NOW },
        visibility: 'PUBLIC',
        moderation: expect.objectContaining({
          quizId: quiz().id,
          quizVersion: 5,
          trigger: 'MAKE_PUBLIC',
          verdict: 'SAFE',
          status: 'AUTO_APPROVED',
          checkedAt: NOW,
        }),
      });
      expect(repo.setVisibility).not.toHaveBeenCalled();
      expect(repo.recordModeration).not.toHaveBeenCalled();
      // Lượt gọi ghi chủ quiz, token và thời gian phản hồi (RB-119).
      expect(repo.logModerationCall).toHaveBeenCalledWith({
        model: 'gemini-test',
        units: 120,
        costUsd: 0.0001,
        ok: true,
        errorCode: null,
        accountId: HA.id,
        inputTokens: 100,
        outputTokens: 20,
        latencyMs: 640,
      });
    });

    it('AI nghi ngờ: quiz ở PENDING_REVIEW, lần kiểm PENDING kèm nhóm và lý do', async () => {
      const { service, repo, moderator } = await setup();
      moderator.check.mockResolvedValue(suspicious);
      repo.findById
        .mockResolvedValueOnce(quiz())
        .mockResolvedValueOnce(quiz({ visibility: 'PENDING_REVIEW' }));
      repo.latestModeration.mockResolvedValue({
        id: 'm1',
        quizId: quiz().id,
        quizVersion: 1,
        trigger: 'MAKE_PUBLIC',
        verdict: 'SUSPICIOUS',
        categories: ['HATE'],
        aiReason: suspicious.reason,
        aiModel: 'gemini-test',
        checkedAt: NOW,
        status: 'PENDING',
        decidedById: null,
        decidedAt: null,
        decisionReason: null,
        createdAt: NOW,
      });
      const detail = await service.updateVisibility(HA, quiz().id, {
        visibility: 'PUBLIC',
      });
      expect(repo.applyModerationResult).toHaveBeenCalledWith(
        expect.objectContaining({
          visibility: 'PENDING_REVIEW',
          moderation: expect.objectContaining({
            verdict: 'SUSPICIOUS',
            categories: ['HATE'],
            aiReason: suspicious.reason,
            status: 'PENDING',
          }),
        }),
      );
      // Chủ quiz thấy trạng thái, không thấy lý do của AI.
      expect(detail.visibility).toBe('PENDING_REVIEW');
      expect(detail.moderation).toEqual({
        status: 'PENDING',
        trigger: 'MAKE_PUBLIC',
        checkedAt: NOW.toISOString(),
        rejectedReason: null,
        decidedAt: null,
      });
    });

    it.each([
      ['AI lỗi', new QuizModeratorError('API_ERROR', '503', 'gemini-test')],
      ['chưa cấu hình AI', new QuizModeratorError('NOT_CONFIGURED', 'x')],
      ['lỗi lạ', new Error('timeout')],
    ])('%s: quiz chờ người duyệt, verdict ERROR', async (_label, error) => {
      const { service, repo, moderator } = await setup();
      moderator.check.mockRejectedValue(error);
      repo.findById
        .mockResolvedValueOnce(quiz())
        .mockResolvedValueOnce(quiz({ visibility: 'PENDING_REVIEW' }));
      await service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' });
      expect(repo.applyModerationResult).toHaveBeenCalledWith(
        expect.objectContaining({
          visibility: 'PENDING_REVIEW',
          moderation: expect.objectContaining({
            verdict: 'ERROR',
            status: 'PENDING',
          }),
        }),
      );
    });

    it('AI lỗi: nhật ký chi phí ghi lượt lỗi kèm chủ quiz và chi phí đã tốn; chưa cấu hình thì không ghi (RB-119)', async () => {
      const { service, repo, moderator } = await setup();
      moderator.check.mockRejectedValueOnce(
        new QuizModeratorError('INVALID_OUTPUT', 'x', 'gemini-test', {
          units: 90,
          costUsd: 0.00005,
          inputTokens: 80,
          outputTokens: 10,
          latencyMs: 512,
        }),
      );
      repo.findById
        .mockResolvedValueOnce(quiz())
        .mockResolvedValueOnce(quiz({ visibility: 'PENDING_REVIEW' }));
      await service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' });
      expect(repo.logModerationCall).toHaveBeenCalledWith({
        model: 'gemini-test',
        units: 90,
        costUsd: 0.00005,
        ok: false,
        errorCode: 'INVALID_OUTPUT',
        accountId: HA.id,
        inputTokens: 80,
        outputTokens: 10,
        latencyMs: 512,
      });

      repo.logModerationCall.mockClear();
      moderator.check.mockRejectedValueOnce(
        new QuizModeratorError('NOT_CONFIGURED', 'x'),
      );
      repo.findById
        .mockResolvedValueOnce(quiz())
        .mockResolvedValueOnce(quiz({ visibility: 'PENDING_REVIEW' }));
      await service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' });
      expect(repo.logModerationCall).not.toHaveBeenCalled();
    });

    it('đang PUBLIC hay PENDING_REVIEW mà bật lại thì không gọi AI', async () => {
      const { service, repo, moderator } = await setup();
      for (const visibility of ['PUBLIC', 'PENDING_REVIEW'] as const) {
        repo.findById.mockResolvedValue(quiz({ visibility }));
        await service.updateVisibility(HA, quiz().id, {
          visibility: 'PUBLIC',
        });
      }
      expect(moderator.check).not.toHaveBeenCalled();
      expect(repo.setVisibility).not.toHaveBeenCalled();
      expect(repo.applyModerationResult).not.toHaveBeenCalled();
    });

    it.each([
      ['chủ quiz sửa nội dung', { version: 6 }],
      ['chủ quiz tắt Công khai', { updatedAt: new Date(NOW.getTime() + 1) }],
      ['quản trị nền tảng ẩn', { publicHiddenAt: NOW }],
    ])(
      '%s trong lúc AI chạy: bỏ kết quả, không bật Công khai, không lỗi, không ghi nhật ký (SCRUM-287)',
      async (_label, patch) => {
        const { service, repo, events } = await setup();
        repo.findById
          .mockResolvedValueOnce(quiz({ version: 5, questions: [question()] }))
          .mockResolvedValueOnce(quiz({ version: 5, ...patch }));
        repo.applyModerationResult.mockResolvedValue(false);
        const detail = await service.updateVisibility(HA, quiz().id, {
          visibility: 'PUBLIC',
        });
        expect(repo.applyModerationResult).toHaveBeenCalledWith(
          expect.objectContaining({
            expected: { version: 5, visibility: 'PRIVATE', updatedAt: NOW },
          }),
        );
        expect(repo.setVisibility).not.toHaveBeenCalled();
        expect(repo.recordModeration).not.toHaveBeenCalled();
        expect(events.emit).not.toHaveBeenCalled();
        expect(detail.visibility).toBe('PRIVATE');
      },
    );

    it('quiz bị quản trị nền tảng ẩn thì QUIZ_PUBLIC_BLOCKED, không gọi AI (RB-68)', async () => {
      const { service, repo, moderator } = await setup();
      repo.findById.mockResolvedValue(quiz({ publicHiddenAt: NOW }));
      await expect(
        service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' }),
      ).rejects.toMatchObject({ code: 'QUIZ_PUBLIC_BLOCKED' });
      expect(moderator.check).not.toHaveBeenCalled();
    });

    it('tắt Công khai khi đang chờ duyệt: về PRIVATE, lần kiểm PENDING chuyển WITHDRAWN', async () => {
      const { service, repo } = await setup();
      repo.findById
        .mockResolvedValueOnce(quiz({ visibility: 'PENDING_REVIEW' }))
        .mockResolvedValueOnce(quiz());
      await service.updateVisibility(HA, quiz().id, { visibility: 'PRIVATE' });
      expect(repo.withdrawPendingModerations).toHaveBeenCalledWith(quiz().id);
      expect(repo.setVisibility).toHaveBeenCalledWith(quiz().id, 'PRIVATE');
    });

    it('bản sửa của quiz đang công khai bị nghi ngờ: vào hàng chờ nhưng quiz vẫn công khai (AI không tự ẩn)', async () => {
      const { service, repo, moderator } = await setup();
      moderator.check.mockResolvedValue(suspicious);
      const revisionId = '66666666-6666-4666-8666-666666666666';
      repo.findById
        .mockResolvedValueOnce(quiz({ visibility: 'PUBLIC' }))
        .mockResolvedValueOnce(
          quiz({ visibility: 'PUBLIC', version: 9, questions: [question()] }),
        );
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: revisionId,
          revisionOfId: quiz().id,
          status: 'DRAFT',
          questions: [question()],
        }),
      );
      const detail = await service.publishRevision(HA, quiz().id);
      expect(repo.setVisibility).not.toHaveBeenCalled();
      expect(repo.recordModeration).toHaveBeenCalledWith(
        expect.objectContaining({
          trigger: 'REVISION',
          quizVersion: 9,
          status: 'PENDING',
        }),
      );
      expect(detail.visibility).toBe('PUBLIC');
    });

    it('bản sửa của quiz riêng tư không gọi AI', async () => {
      const { service, repo, moderator } = await setup();
      repo.findById.mockResolvedValue(quiz({ questions: [question()] }));
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          revisionOfId: quiz().id,
          status: 'DRAFT',
          questions: [question()],
        }),
      );
      await service.publishRevision(HA, quiz().id);
      expect(moderator.check).not.toHaveBeenCalled();
    });
  });

  describe('visibility và duplicate', () => {
    it('chỉ công khai quiz đã xuất bản (RB-45)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(
        service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' }),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLISHED' });
      expect(repo.setVisibility).not.toHaveBeenCalled();
    });
    it.each(['PUBLIC', 'PRIVATE'] as const)(
      'chủ sở hữu đổi visibility thành %s',
      async (visibility) => {
        const { service, repo } = await setup();
        repo.findById
          .mockResolvedValueOnce(quiz())
          .mockResolvedValueOnce(quiz({ visibility }));
        await expect(
          service.updateVisibility(HA, quiz().id, { visibility }),
        ).resolves.toMatchObject({ visibility });
        if (visibility === 'PUBLIC')
          expect(repo.applyModerationResult).toHaveBeenCalledWith(
            expect.objectContaining({ quizId: quiz().id, visibility }),
          );
        else
          expect(repo.setVisibility).toHaveBeenCalledWith(
            quiz().id,
            visibility,
          );
      },
    );
    it('cho phép giữ nháp riêng tư', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(
        service.updateVisibility(HA, quiz().id, { visibility: 'PRIVATE' }),
      ).resolves.toMatchObject({ status: 'DRAFT', visibility: 'PRIVATE' });
    });
    it('chặn người khác thay visibility (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(
        service.updateVisibility(OTHER, quiz().id, { visibility: 'PUBLIC' }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.setVisibility).not.toHaveBeenCalled();
    });
    it('nhân bản quiz công khai của người khác thành nháp riêng tư độc lập (RB-45)', async () => {
      const { service, repo } = await setup();
      const source = quiz({
        visibility: 'PUBLIC',
        plays: 12,
        questions: [question()],
      });
      repo.findById.mockResolvedValue(source);
      repo.createDraft.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          ownerId: OTHER.id,
          title: 'Cây AVL và cây đỏ-đen (bản sao)',
          status: 'DRAFT',
          visibility: 'PRIVATE',
          plays: 0,
          publishedAt: null,
        }),
      );
      await expect(
        service.duplicate(OTHER, source.id, {}),
      ).resolves.toMatchObject({
        title: 'Cây AVL và cây đỏ-đen (bản sao)',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        plays: 0,
        revisionOfId: null,
        publishedAt: null,
      });
      expect(repo.createDraft).toHaveBeenCalledWith(OTHER.id, {
        title: 'Cây AVL và cây đỏ-đen (bản sao)',
        description: '',
        questions: [
          {
            type: 'SINGLE_CHOICE',
            details: null,
            media: null,
            text: 'Độ phức tạp tìm kiếm trên cây AVL?',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
            correctIndex: 1,
            explanation: null,
          },
        ],
      });
      const copied = repo.createDraft.mock.calls[0][1];
      copied.questions[0].options[0] = 'Nội dung bản sao';
      expect(source.questions[0].options[0]).toBe('O(1)');
    });
    it.each([
      { status: 'PUBLISHED', visibility: 'PRIVATE' },
      { status: 'DRAFT', visibility: 'PUBLIC' },
    ] as const)(
      'không nhân bản quiz người khác với trạng thái %j',
      async (patch) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(quiz(patch));
        await expect(
          service.duplicate(OTHER, quiz().id, {}),
        ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
        expect(repo.createDraft).not.toHaveBeenCalled();
      },
    );
    it('chủ sở hữu nhân bản nháp riêng tư với tên tự chọn', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      repo.createDraft.mockResolvedValue(
        quiz({ status: 'DRAFT', title: 'Ôn tập CSC10004' }),
      );
      await expect(
        service.duplicate(HA, quiz().id, { title: 'Ôn tập CSC10004' }),
      ).resolves.toMatchObject({ title: 'Ôn tập CSC10004', status: 'DRAFT' });
      expect(repo.createDraft).toHaveBeenCalledWith(HA.id, {
        title: 'Ôn tập CSC10004',
        description: '',
        questions: [],
      });
    });
    it.each(['', '   ', '\t\n'])(
      'tên bản sao %j (rỗng hay chỉ khoảng trắng) thì dùng tên mặc định',
      async (title) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
        repo.createDraft.mockResolvedValue(
          quiz({ status: 'DRAFT', title: 'Cây AVL và cây đỏ-đen (bản sao)' }),
        );
        await service.duplicate(HA, quiz().id, { title });
        expect(repo.createDraft).toHaveBeenCalledWith(HA.id, {
          title: 'Cây AVL và cây đỏ-đen (bản sao)',
          description: '',
          questions: [],
        });
      },
    );
    it('tên bản sao được bỏ khoảng trắng hai đầu', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      repo.createDraft.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await service.duplicate(HA, quiz().id, { title: '  Ôn tập CSC10004  ' });
      expect(repo.createDraft).toHaveBeenCalledWith(
        HA.id,
        expect.objectContaining({ title: 'Ôn tập CSC10004' }),
      );
    });
    it('không nhân bản quiz không tồn tại', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(service.duplicate(HA, quiz().id, {})).rejects.toMatchObject({
        code: 'QUIZ_NOT_FOUND',
      });
      expect(repo.createDraft).not.toHaveBeenCalled();
    });
    it('chặn quản trị nhân bản kể cả quiz công khai (RB-43)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ visibility: 'PUBLIC' }));
      await expect(
        service.duplicate(ADMIN, quiz().id, {}),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
      expect(repo.createDraft).not.toHaveBeenCalled();
    });
    it('chủ sở hữu nhân bản quiz PUBLISHED/PRIVATE giữ mô tả, thứ tự nhiều câu và đặt lại trạng thái nháp (BR-TEA-02, RB-45)', async () => {
      const { service, repo } = await setup();
      const q1 = question({
        id: '44444444-4444-4444-8444-444444444441',
        position: 0,
        text: 'Độ phức tạp tìm kiếm trên cây AVL?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        correctIndex: 1,
      });
      const q2 = question({
        id: '44444444-4444-4444-8444-444444444442',
        position: 1,
        text: 'Tính chất nút gốc của cây đỏ-đen?',
        options: ['Luôn đỏ', 'Tùy chiều cao', 'Không có màu', 'Luôn đen'],
        correctIndex: 3,
      });
      const source = quiz({
        description: 'Cấu trúc dữ liệu và giải thuật — CSC10004',
        status: 'PUBLISHED',
        visibility: 'PRIVATE',
        plays: 19,
        version: 4,
        questions: [q1, q2],
      });
      const clonedQuizId = '66666666-6666-4666-8666-666666666666';
      repo.findById.mockResolvedValue(source);
      repo.createDraft.mockResolvedValue(
        quiz({
          id: clonedQuizId,
          ownerId: HA.id,
          title: 'Cây AVL và cây đỏ-đen (bản sao)',
          description: source.description,
          status: 'DRAFT',
          visibility: 'PRIVATE',
          plays: 0,
          version: 1,
          revisionOfId: null,
          publishedAt: null,
          questions: [
            {
              ...q1,
              id: '77777777-7777-4777-8777-777777777771',
              quizId: clonedQuizId,
              options: [...q1.options],
            },
            {
              ...q2,
              id: '77777777-7777-4777-8777-777777777772',
              quizId: clonedQuizId,
              options: [...q2.options],
            },
          ],
        }),
      );

      const result = await service.duplicate(HA, source.id, {});

      expect(repo.createDraft).toHaveBeenCalledTimes(1);
      expect(repo.createDraft.mock.calls[0]).toHaveLength(2);
      expect(repo.createDraft).toHaveBeenCalledWith(HA.id, {
        title: 'Cây AVL và cây đỏ-đen (bản sao)',
        description: 'Cấu trúc dữ liệu và giải thuật — CSC10004',
        questions: [
          {
            type: 'SINGLE_CHOICE',
            details: null,
            media: null,
            text: 'Độ phức tạp tìm kiếm trên cây AVL?',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
            correctIndex: 1,
            explanation: null,
          },
          {
            type: 'SINGLE_CHOICE',
            details: null,
            media: null,
            text: 'Tính chất nút gốc của cây đỏ-đen?',
            options: ['Luôn đỏ', 'Tùy chiều cao', 'Không có màu', 'Luôn đen'],
            correctIndex: 3,
            explanation: null,
          },
        ],
      });
      expect(result).toEqual({
        id: clonedQuizId,
        title: 'Cây AVL và cây đỏ-đen (bản sao)',
        description: 'Cấu trúc dữ liệu và giải thuật — CSC10004',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        plays: 0,
        version: 1,
        revisionOfId: null,
        publishedAt: null,
        updatedAt: NOW.toISOString(),
        coverImageUrl: null,
        coverImageUrlExpiresAt: null,
        openActivityCount: 0,
        questions: [
          {
            id: '77777777-7777-4777-8777-777777777771',
            type: 'SINGLE_CHOICE',
            text: 'Độ phức tạp tìm kiếm trên cây AVL?',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
            correctIndex: 1,
            explanation: null,
          },
          {
            id: '77777777-7777-4777-8777-777777777772',
            type: 'SINGLE_CHOICE',
            text: 'Tính chất nút gốc của cây đỏ-đen?',
            options: ['Luôn đỏ', 'Tùy chiều cao', 'Không có màu', 'Luôn đen'],
            correctIndex: 3,
            explanation: null,
          },
        ],
        moderation: null,
      });
      const copied = repo.createDraft.mock.calls[0][1];
      copied.questions[0].options[1] = 'Đã sửa câu 1';
      copied.questions[1].options[3] = 'Đã sửa câu 2';
      expect(source.plays).toBe(19);
      expect(source.version).toBe(4);
      expect(source.questions[0].options[1]).toBe('O(log n)');
      expect(source.questions[1].options[3]).toBe('Luôn đen');
    });
    it('chủ sở hữu nhân bản được bản sửa của chính mình thành nháp gốc độc lập, người khác bị từ chối 404 (BR-TEA-02, RB-19)', async () => {
      const { service, repo } = await setup();
      const revisionSource = quiz({
        id: '66666666-6666-4666-8666-666666666666',
        ownerId: HA.id,
        title: 'Cây AVL — bản đang sửa',
        description: 'Bản nháp sửa nội dung CSC10004',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        revisionOfId: quiz().id,
        publishedAt: null,
        questions: [
          question({ quizId: '66666666-6666-4666-8666-666666666666' }),
        ],
      });
      repo.findById.mockResolvedValue(revisionSource);
      repo.createDraft.mockResolvedValue(
        quiz({
          id: '77777777-7777-4777-8777-777777777777',
          ownerId: HA.id,
          title: 'Cây AVL — bản đang sửa (bản sao)',
          description: revisionSource.description,
          status: 'DRAFT',
          visibility: 'PRIVATE',
          revisionOfId: null,
          publishedAt: null,
          questions: [
            question({
              id: '88888888-8888-4888-8888-888888888888',
              quizId: '77777777-7777-4777-8777-777777777777',
            }),
          ],
        }),
      );

      await expect(
        service.duplicate(HA, revisionSource.id, {}),
      ).resolves.toMatchObject({
        id: '77777777-7777-4777-8777-777777777777',
        title: 'Cây AVL — bản đang sửa (bản sao)',
        status: 'DRAFT',
        visibility: 'PRIVATE',
        revisionOfId: null,
      });
      expect(repo.createDraft).toHaveBeenCalledTimes(1);
      expect(repo.createDraft.mock.calls[0]).toHaveLength(2);

      await expect(
        service.duplicate(OTHER, revisionSource.id, {}),
      ).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLIC',
        status: 404,
      });
      expect(repo.createDraft).toHaveBeenCalledTimes(1);
    });
  });

  describe('revision', () => {
    it('lấy bản sửa hiện có của chủ sở hữu', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          revisionOfId: quiz().id,
          status: 'DRAFT',
          publishedAt: null,
        }),
      );
      await expect(service.getRevision(HA, quiz().id)).resolves.toMatchObject({
        id: '66666666-6666-4666-8666-666666666666',
        revisionOfId: quiz().id,
        status: 'DRAFT',
      });
      expect(repo.findRevisionOf).toHaveBeenCalledWith(quiz().id);
    });
    it('không có bản sửa thì REVISION_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(null);
      await expect(service.getRevision(HA, quiz().id)).rejects.toMatchObject({
        code: 'REVISION_NOT_FOUND',
      });
    });
    it('chặn người khác đọc bản sửa trước khi truy vấn (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(service.getRevision(OTHER, quiz().id)).rejects.toMatchObject(
        { code: 'NOT_OWNER' },
      );
      expect(repo.findRevisionOf).not.toHaveBeenCalled();
    });
    it('chỉ tạo bản sửa cho quiz đã xuất bản', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(service.createRevision(HA, quiz().id)).rejects.toMatchObject(
        { code: 'QUIZ_NOT_PUBLISHED' },
      );
      expect(repo.createDraft).not.toHaveBeenCalled();
    });
    it('đã có bản sửa thì trả bản cũ kể cả còn thiếu nội dung', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          status: 'DRAFT',
          title: '',
          revisionOfId: quiz().id,
        }),
      );
      await expect(
        service.createRevision(HA, quiz().id),
      ).resolves.toMatchObject({
        id: '66666666-6666-4666-8666-666666666666',
        title: '',
        revisionOfId: quiz().id,
      });
      expect(repo.createDraft).not.toHaveBeenCalled();
    });
    it('tạo bản sửa nháp riêng tư từ nội dung hiện hành với câu độc lập (RB-04)', async () => {
      const { service, repo } = await setup();
      const source = quiz({
        plays: 9,
        visibility: 'PUBLIC',
        questions: [question()],
      });
      repo.findById.mockResolvedValue(source);
      repo.findRevisionOf.mockResolvedValue(null);
      repo.createDraft.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          status: 'DRAFT',
          revisionOfId: source.id,
          publishedAt: null,
        }),
      );
      await expect(
        service.createRevision(HA, source.id),
      ).resolves.toMatchObject({
        status: 'DRAFT',
        visibility: 'PRIVATE',
        plays: 0,
        revisionOfId: source.id,
        publishedAt: null,
      });
      expect(repo.createDraft).toHaveBeenCalledWith(
        HA.id,
        {
          title: 'Cây AVL và cây đỏ-đen',
          description: '',
          questions: [
            {
              type: 'SINGLE_CHOICE',
              details: null,
              media: null,
              text: 'Độ phức tạp tìm kiếm trên cây AVL?',
              options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
              correctIndex: 1,
              explanation: null,
            },
          ],
        },
        source.id,
      );
      repo.createDraft.mock.calls[0][1].questions[0].options[0] = 'Bản sửa';
      expect(source.questions[0].options[0]).toBe('O(1)');
    });
    it('chặn người khác tạo bản sửa (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(
        service.createRevision(OTHER, quiz().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.findRevisionOf).not.toHaveBeenCalled();
      expect(repo.createDraft).not.toHaveBeenCalled();
    });
    it('xuất bản bản sửa trả quiz gốc, nội dung mới và giữ visibility/plays (RB-04)', async () => {
      const { service, repo, events } = await setup();
      const revisionId = '66666666-6666-4666-8666-666666666666';
      repo.findById
        .mockResolvedValueOnce(
          quiz({ version: 7, visibility: 'PUBLIC', plays: 18 }),
        )
        .mockResolvedValueOnce(
          quiz({
            version: 8,
            visibility: 'PUBLIC',
            plays: 18,
            title: 'Ôn tập CSC10004',
            questions: [question()],
            publishedAt: NOW,
          }),
        );
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: revisionId,
          revisionOfId: quiz().id,
          status: 'DRAFT',
          title: 'Ôn tập CSC10004',
          questions: [question()],
        }),
      );
      await expect(
        service.publishRevision(HA, quiz().id),
      ).resolves.toMatchObject({
        id: quiz().id,
        title: 'Ôn tập CSC10004',
        status: 'PUBLISHED',
        version: 8,
        visibility: 'PUBLIC',
        plays: 18,
        revisionOfId: null,
        publishedAt: NOW.toISOString(),
      });
      expect(repo.applyRevision).toHaveBeenCalledWith(
        revisionId,
        quiz().id,
        NOW,
      );
      expect(repo.findRevisionOf).toHaveBeenCalledWith(quiz().id);
      expect(repo.publish).not.toHaveBeenCalled();
      expect(repo.setVisibility).not.toHaveBeenCalled();
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'quiz.publish',
        targetId: quiz().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('không xuất bản bản sửa còn lỗi và chỉ đúng câu thứ hai', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          revisionOfId: quiz().id,
          status: 'DRAFT',
          questions: [question(), question({ correctIndex: null })],
        }),
      );
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({
        code: 'QUIZ_INVALID',
        fieldErrors: [
          {
            field: 'questions[1].correctIndex',
            message: 'Chọn một đáp án đúng từ 0 đến 3.',
          },
        ],
      });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it('publishRevision yêu cầu quiz gốc đã xuất bản', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLISHED' });
      expect(repo.findRevisionOf).not.toHaveBeenCalled();
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it('publishRevision không tìm thấy quiz gốc thì QUIZ_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(null);
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_FOUND' });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it('publishRevision chưa có bản sửa thì REVISION_NOT_FOUND', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(null);
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({ code: 'REVISION_NOT_FOUND' });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it('chặn người khác xuất bản bản sửa của quiz gốc', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(
        service.publishRevision(OTHER, quiz().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.findRevisionOf).not.toHaveBeenCalled();
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it('kiểm tra cả chủ sở hữu của bản sửa trước khi áp dụng', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          status: 'DRAFT',
          ownerId: OTHER.id,
          revisionOfId: quiz().id,
          questions: [question()],
        }),
      );
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it.each([
      { status: 'PUBLISHED' as const, revisionOfId: quiz().id },
      { status: 'DRAFT' as const, revisionOfId: null },
      {
        status: 'DRAFT' as const,
        revisionOfId: '77777777-7777-4777-8777-777777777777',
      },
    ])('không áp dụng bản sửa sai trạng thái/quan hệ %j', async (patch) => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          questions: [question()],
          ...patch,
        }),
      );
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
    it('giữ lỗi apply khi revision biến mất sau lần đọc', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: '66666666-6666-4666-8666-666666666666',
          status: 'DRAFT',
          revisionOfId: quiz().id,
          questions: [question()],
        }),
      );
      repo.applyRevision.mockRejectedValue(
        new AppError('REVISION_NOT_FOUND', 'Bản sửa không còn tồn tại.'),
      );
      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({ code: 'REVISION_NOT_FOUND' });
      expect(repo.findById).toHaveBeenCalledTimes(1);
    });

    it('xuất bản bản sửa sau khi lưu nháp lấy đúng nội dung mới nhất đã lưu của bản sửa', async () => {
      const { service, repo } = await setup();
      const rootId = quiz().id;
      const revisionId = '66666666-6666-4666-8666-666666666666';
      const rootBefore = quiz({
        id: rootId,
        version: 3,
        visibility: 'PUBLIC',
        plays: 5,
        title: 'Cây AVL và cây đỏ-đen',
      });
      const savedRevision = quiz({
        id: revisionId,
        revisionOfId: rootId,
        status: 'DRAFT',
        version: 2,
        title: 'Cây AVL và cây đỏ-đen (bản cập nhật)',
        description: 'Đã bổ sung câu hỏi mới',
        questions: [
          question({
            id: '77777777-7777-4777-8777-777777777777',
            quizId: revisionId,
            text: 'Cây đỏ-đen có chiều cao tối đa bao nhiêu?',
            options: ['O(1)', '2 log(n+1)', 'O(n)', 'O(n²)'],
            correctIndex: 1,
          }),
        ],
      });
      const rootAfter = quiz({
        id: rootId,
        version: 4,
        visibility: 'PUBLIC',
        plays: 5,
        title: 'Cây AVL và cây đỏ-đen (bản cập nhật)',
        description: 'Đã bổ sung câu hỏi mới',
        questions: savedRevision.questions.map((q) => ({
          ...q,
          quizId: rootId,
        })),
        publishedAt: NOW,
      });

      repo.findById
        .mockResolvedValueOnce(rootBefore)
        .mockResolvedValueOnce(rootAfter);
      repo.findRevisionOf.mockResolvedValue(savedRevision);

      const result = await service.publishRevision(HA, rootId);

      expect(repo.findRevisionOf).toHaveBeenCalledWith(rootId);
      expect(repo.applyRevision).toHaveBeenCalledWith(revisionId, rootId, NOW);
      expect(repo.findById).toHaveBeenLastCalledWith(rootId);
      expect(result).toMatchObject({
        id: rootId,
        title: 'Cây AVL và cây đỏ-đen (bản cập nhật)',
        description: 'Đã bổ sung câu hỏi mới',
        status: 'PUBLISHED',
        version: 4,
        visibility: 'PUBLIC',
        plays: 5,
        revisionOfId: null,
        publishedAt: NOW.toISOString(),
      });
    });

    it('từ chối xuất bản nếu bản sửa sau khi lưu có nội dung không hợp lệ (QUIZ_INVALID)', async () => {
      const { service, repo } = await setup();
      const rootId = quiz().id;
      const revisionId = '66666666-6666-4666-8666-666666666666';
      repo.findById.mockResolvedValue(quiz({ id: rootId }));
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: revisionId,
          revisionOfId: rootId,
          status: 'DRAFT',
          title: '   ',
          questions: [question({ text: '', correctIndex: null })],
        }),
      );

      await expect(service.publishRevision(HA, rootId)).rejects.toMatchObject({
        code: 'QUIZ_INVALID',
        fieldErrors: expect.arrayContaining([
          expect.objectContaining({ field: 'title' }),
          expect.objectContaining({ field: 'questions[0].text' }),
          expect.objectContaining({ field: 'questions[0].correctIndex' }),
        ]),
      });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });

    it('chặn xuất bản khi quiz mục tiêu chính là một bản sửa (revisionOfId khác null)', async () => {
      const { service, repo } = await setup();
      const revisionAsTargetId = '66666666-6666-4666-8666-666666666666';
      repo.findById.mockResolvedValue(
        quiz({
          id: revisionAsTargetId,
          status: 'PUBLISHED',
          revisionOfId: '77777777-7777-4777-8777-777777777777',
        }),
      );

      await expect(
        service.publishRevision(HA, revisionAsTargetId),
      ).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLISHED',
      });
      expect(repo.findRevisionOf).not.toHaveBeenCalled();
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });

    it('chặn áp dụng khi revision có id trùng quiz gốc (VERSION_CONFLICT)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.findRevisionOf.mockResolvedValue(
        quiz({
          id: quiz().id,
          status: 'DRAFT',
          revisionOfId: quiz().id,
          questions: [question()],
        }),
      );

      await expect(
        service.publishRevision(HA, quiz().id),
      ).rejects.toMatchObject({
        code: 'VERSION_CONFLICT',
      });
      expect(repo.applyRevision).not.toHaveBeenCalled();
    });
  });

  describe('giới hạn tài khoản quản trị (RB-43)', () => {
    const actions: [string, (service: QuizzesService) => Promise<unknown>][] = [
      [
        'save',
        (service) =>
          service.save(ADMIN, quiz().id, {
            title: '',
            description: '',
            questions: [],
            version: 1,
          }),
      ],
      ['validate', (service) => service.validate(ADMIN, quiz().id)],
      [
        'publish',
        (service) =>
          service.publish(ADMIN, quiz().id, { visibility: 'PUBLIC' }),
      ],
      [
        'visibility',
        (service) =>
          service.updateVisibility(ADMIN, quiz().id, { visibility: 'PUBLIC' }),
      ],
      ['remove', (service) => service.remove(ADMIN, quiz().id)],
      ['getRevision', (service) => service.getRevision(ADMIN, quiz().id)],
      ['createRevision', (service) => service.createRevision(ADMIN, quiz().id)],
      [
        'publishRevision',
        (service) => service.publishRevision(ADMIN, quiz().id),
      ],
    ];
    it.each(actions)(
      'chặn quản trị gọi %s dù trùng ownerId',
      async (_name, invoke) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
        await expect(invoke(service)).rejects.toMatchObject({
          code: 'REGULAR_ACCOUNT_ONLY',
        });
        expect(repo.saveDraft).not.toHaveBeenCalled();
        expect(repo.setVisibility).not.toHaveBeenCalled();
        expect(repo.delete).not.toHaveBeenCalled();
        expect(repo.createDraft).not.toHaveBeenCalled();
      },
    );
  });

  describe('remove', () => {
    it.each([1, 2])(
      'không xoá quiz có %i hoạt động (QUIZ_HAS_ACTIVITIES)',
      async (count) => {
        const { service, repo } = await setup();
        repo.findById.mockResolvedValue(quiz());
        repo.countActivities.mockResolvedValue(count);
        await expect(service.remove(HA, quiz().id)).rejects.toMatchObject({
          code: 'QUIZ_HAS_ACTIVITIES',
        });
        expect(repo.delete).not.toHaveBeenCalled();
      },
    );
    it('xoá quiz chưa có hoạt động', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.countActivities.mockResolvedValue(0);
      await expect(service.remove(HA, quiz().id)).resolves.toBeUndefined();
      expect(repo.delete).toHaveBeenCalledWith(quiz().id);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'quiz.delete',
        targetId: quiz().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('giữ lỗi khi hoạt động được tạo đồng thời lúc xoá', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      repo.countActivities.mockResolvedValue(0);
      repo.delete.mockRejectedValue(
        new AppError('QUIZ_HAS_ACTIVITIES', 'Quiz đã có hoạt động.'),
      );
      await expect(service.remove(HA, quiz().id)).rejects.toMatchObject({
        code: 'QUIZ_HAS_ACTIVITIES',
      });
    });
    it('chặn người khác xoá trước khi đếm hoạt động (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(quiz());
      await expect(service.remove(OTHER, quiz().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      expect(repo.countActivities).not.toHaveBeenCalled();
      expect(repo.delete).not.toHaveBeenCalled();
    });
  });
});

// Adapter Prisma giả: kiểm tra dịch lỗi, không chứng minh race hoặc FK trên Postgres thật.
describe('QuizzesPrismaRepository.createDraft: nhân bản ảnh (RB-157, TC-08)', () => {
  const draftOf = (...medias: object[]) => ({
    title: 'Ôn tập CSC10004',
    description: '',
    questions: medias.map((media) => ({
      type: 'SINGLE_CHOICE' as const,
      text: 'Cây nào là AVL?',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      details: null,
      media,
    })),
  });
  const file = (id: string) => ({
    id,
    path: `tep-${id.slice(0, 4)}.webp`,
    width: 1600,
    height: 900,
  });
  type CreateArgs = {
    data: {
      questions: {
        create: {
          media: {
            image?: { imageId: string; alt: string };
            optionImages?: ({ imageId: string; alt: string } | null)[];
          };
        }[];
      };
    };
  };
  function setupTx(rows: ReturnType<typeof file>[]) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue(rows),
      quiz: {
        create: jest.fn<Promise<QuizWithQuestions>, [CreateArgs]>(async () =>
          quiz({ id: 'ban-sao' }),
        ),
      },
      questionImage: { createMany: jest.fn() },
    };
    const db = {
      quiz: { create: jest.fn() },
      $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    };
    const repo = new QuizzesPrismaRepository({
      db,
    } as unknown as PrismaService);
    return { repo, tx, db };
  }

  it('một ảnh dùng ở nhiều câu thành một bản ghi mới, dùng chung tệp; quiz và ảnh trong một giao dịch', async () => {
    const { repo, tx, db } = setupTx([file(IMAGE_A), file(IMAGE_B)]);
    await repo.createDraft(
      HA.id,
      draftOf(
        { image: { imageId: IMAGE_A, alt: 'Đề' } },
        {
          image: { imageId: IMAGE_A, alt: 'Đề lần hai' },
          optionImages: [null, { imageId: IMAGE_B, alt: '' }, null, null],
        },
      ),
    );
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.quiz.create).not.toHaveBeenCalled();
    const [one, two] =
      tx.quiz.create.mock.calls[0][0].data.questions.create.map((q) => q.media);
    const newA = one.image?.imageId;
    const newB = two.optionImages?.[1]?.imageId;
    expect(one).toEqual({ image: { imageId: newA, alt: 'Đề' } });
    expect(two).toEqual({
      image: { imageId: newA, alt: 'Đề lần hai' },
      optionImages: [null, { imageId: newB, alt: '' }, null, null],
    });
    expect(new Set([newA, newB, IMAGE_A, IMAGE_B]).size).toBe(4);
    expect(tx.questionImage.createMany).toHaveBeenCalledWith({
      data: [
        { ...file(IMAGE_A), id: newA, quizId: 'ban-sao' },
        { ...file(IMAGE_B), id: newB, quizId: 'ban-sao' },
      ],
    });
  });

  it('ảnh nguồn không còn dòng: bỏ đúng ảnh đó, ghi log, vẫn tạo quiz', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const { repo, tx } = setupTx([file(IMAGE_B)]);
    await repo.createDraft(
      HA.id,
      draftOf(
        { image: { imageId: IMAGE_A, alt: 'Đề' } },
        {
          image: { imageId: IMAGE_A, alt: '' },
          optionImages: [{ imageId: IMAGE_B, alt: 'B' }, null, null, null],
        },
      ),
    );
    const [one, two] =
      tx.quiz.create.mock.calls[0][0].data.questions.create.map((q) => q.media);
    expect(one).toBe(Prisma.DbNull);
    expect(two).toEqual({
      optionImages: [
        { imageId: expect.any(String), alt: 'B' },
        null,
        null,
        null,
      ],
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(IMAGE_A));
    warn.mockRestore();
  });

  it('không có ảnh hay là bản sửa: tạo như cũ, giữ nguyên imageId', async () => {
    const { repo, db } = setupTx([]);
    await repo.createDraft(HA.id, draftOf());
    const content = draftOf({ image: { imageId: IMAGE_A, alt: 'Đề' } });
    await repo.createDraft(HA.id, content, quiz().id);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(
      db.quiz.create.mock.calls[1][0].data.questions.create[0].media,
    ).toEqual(content.questions[0].media);
  });
});

describe('QuizzesPrismaRepository.createDraft: lỗi khi tạo bản sửa', () => {
  const content = { title: 'Ôn tập CSC10004', description: '', questions: [] };
  const foreignKeyError = (constraint = 'quizzes_revision_of_id_fkey') =>
    new Prisma.PrismaClientKnownRequestError('Vi phạm khoá ngoại.', {
      code: 'P2003',
      clientVersion: '7.10.1',
      meta: {
        modelName: 'Quiz',
        driverAdapterError: {
          cause: {
            kind: 'ForeignKeyConstraintViolation',
            originalCode: '23503',
            constraint: { index: constraint },
          },
        },
      },
    });
  function setupAdapter() {
    const create = jest.fn();
    const findUnique = jest.fn();
    const repo = new QuizzesPrismaRepository({
      db: { quiz: { create, findUnique } },
    } as unknown as PrismaService);
    return { repo, create, findUnique };
  }
  it('quiz gốc bị xoá trước INSERT bản sửa thì trả QUIZ_NOT_FOUND/404', async () => {
    const { repo, create, findUnique } = setupAdapter();
    create.mockRejectedValue(foreignKeyError());
    findUnique.mockResolvedValue(null);
    await expect(
      repo.createDraft(HA.id, content, quiz().id),
    ).rejects.toMatchObject({
      code: 'QUIZ_NOT_FOUND',
      status: 404,
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: quiz().id },
      select: { id: true },
    });
  });
  it('giữ nguyên lỗi FK nếu quiz gốc vẫn tồn tại', async () => {
    const { repo, create, findUnique } = setupAdapter();
    const error = foreignKeyError();
    create.mockRejectedValue(error);
    findUnique.mockResolvedValue({ id: quiz().id });
    await expect(repo.createDraft(HA.id, content, quiz().id)).rejects.toBe(
      error,
    );
  });
  it('không dịch FK owner thành lỗi quiz dù quiz gốc đã bị xoá', async () => {
    const { repo, create, findUnique } = setupAdapter();
    const error = foreignKeyError('quizzes_owner_id_fkey');
    create.mockRejectedValue(error);
    findUnique.mockResolvedValue(null);
    await expect(repo.createDraft(HA.id, content, quiz().id)).rejects.toBe(
      error,
    );
    expect(findUnique).not.toHaveBeenCalled();
  });
  it('không dịch lỗi FK khi tạo nháp thường không có revisionOfId', async () => {
    const { repo, create, findUnique } = setupAdapter();
    const error = foreignKeyError('quizzes_owner_id_fkey');
    create.mockRejectedValue(error);
    await expect(repo.createDraft(HA.id, content)).rejects.toBe(error);
    expect(findUnique).not.toHaveBeenCalled();
  });
  it('vẫn phục hồi P2002 bằng bản sửa đã được tab khác tạo', async () => {
    const { repo, create, findUnique } = setupAdapter();
    create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Bản sửa đã tồn tại.', {
        code: 'P2002',
        clientVersion: '7.10.1',
      }),
    );
    const existing = quiz({
      id: '66666666-6666-4666-8666-666666666666',
      status: 'DRAFT',
      revisionOfId: quiz().id,
    });
    findUnique.mockResolvedValue(existing);
    await expect(repo.createDraft(HA.id, content, quiz().id)).resolves.toBe(
      existing,
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { revisionOfId: quiz().id },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
  });
  it('giữ nguyên lỗi khác dù quiz gốc không còn', async () => {
    const { repo, create, findUnique } = setupAdapter();
    const error = new Error('Kết nối bị ngắt.');
    create.mockRejectedValue(error);
    findUnique.mockResolvedValue(null);
    await expect(repo.createDraft(HA.id, content, quiz().id)).rejects.toBe(
      error,
    );
    expect(findUnique).not.toHaveBeenCalled();
  });
});

// Kiểm tra lệnh ghi qua adapter giả; không thực thi predicate trên Postgres thật.
describe('QuizzesPrismaRepository.publish', () => {
  function setupAdapter() {
    const updateMany = jest.fn();
    const findUnique = jest.fn();
    const quizDb = {
      updateMany,
      findUnique,
      findMany: jest.fn().mockResolvedValue([]),
    };
    const tx = { quiz: quizDb, $executeRaw: jest.fn() };
    const repo = new QuizzesPrismaRepository({
      db: {
        quiz: quizDb,
        $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
      },
    } as unknown as PrismaService);
    return { repo, updateMany, findUnique };
  }
  it('chuyển đúng nháp gốc sang PUBLISHED, ghi visibility/giờ và tăng version', async () => {
    const { repo, updateMany, findUnique } = setupAdapter();
    findUnique.mockResolvedValue({ title: 'Cây AVL', slug: null });
    updateMany.mockResolvedValue({ count: 1 });
    await expect(
      repo.publish(quiz().id, 'PUBLIC', NOW),
    ).resolves.toBeUndefined();
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: quiz().id,
        status: 'DRAFT',
        revisionOfId: null,
      },
      data: {
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        slug: 'cay-avl',
        publishedAt: NOW,
        updatedAt: NOW,
        version: { increment: 1 },
      },
    });
  });
  it('quiz biến mất trước ghi trả QUIZ_NOT_FOUND', async () => {
    const { repo, updateMany, findUnique } = setupAdapter();
    updateMany.mockResolvedValue({ count: 0 });
    findUnique.mockResolvedValue(null);
    await expect(repo.publish(quiz().id, 'PRIVATE', NOW)).rejects.toMatchObject(
      { code: 'QUIZ_NOT_FOUND' },
    );
  });
  it('không ghi được do trạng thái hoặc bản sửa thì VERSION_CONFLICT', async () => {
    const { repo, updateMany, findUnique } = setupAdapter();
    updateMany.mockResolvedValue({ count: 0 });
    findUnique.mockResolvedValue({ id: quiz().id });
    await expect(repo.publish(quiz().id, 'PRIVATE', NOW)).rejects.toMatchObject(
      { code: 'VERSION_CONFLICT' },
    );
  });
});

// Ghi kết quả AI kiểm duyệt có điều kiện (SCRUM-287); mock không chứng minh hoàn tác trên Postgres thật.
describe('QuizzesPrismaRepository.applyModerationResult', () => {
  function setupTx() {
    const tx = {
      $executeRaw: jest.fn(),
      quiz: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ title: 'Cây AVL', slug: null }),
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      quizModeration: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn(),
      },
    };
    const repo = new QuizzesPrismaRepository({
      db: { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) },
    } as unknown as PrismaService);
    return { repo, tx };
  }
  const moderation = {
    quizId: quiz().id,
    quizVersion: 5,
    trigger: 'MAKE_PUBLIC' as const,
    verdict: 'SAFE' as const,
    categories: [],
    aiReason: '',
    aiModel: 'gemini-test',
    checkedAt: NOW,
    status: 'AUTO_APPROVED' as const,
  };
  const input = {
    quizId: quiz().id,
    expected: { version: 5, visibility: 'PRIVATE' as const, updatedAt: NOW },
    visibility: 'PUBLIC' as const,
    moderation,
  };

  it('chỉ đặt visibility khi quiz còn đúng version, visibility, updatedAt, chưa bị ẩn; rồi ghi lần kiểm', async () => {
    const { repo, tx } = setupTx();
    await expect(repo.applyModerationResult(input)).resolves.toBe(true);
    expect(tx.quiz.updateMany).toHaveBeenCalledWith({
      where: {
        id: quiz().id,
        version: 5,
        visibility: 'PRIVATE',
        updatedAt: NOW,
        status: 'PUBLISHED',
        revisionOfId: null,
        publicHiddenAt: null,
      },
      data: { visibility: 'PUBLIC', slug: 'cay-avl' },
    });
    expect(tx.quizModeration.updateMany).toHaveBeenCalledWith({
      where: { quizId: quiz().id, status: 'PENDING' },
      data: { status: 'WITHDRAWN' },
    });
    expect(tx.quizModeration.create).toHaveBeenCalledWith({ data: moderation });
  });

  it('quiz đã đổi trong lúc AI chạy thì trả false, không ghi lần kiểm', async () => {
    const { repo, tx } = setupTx();
    tx.quiz.updateMany.mockResolvedValue({ count: 0 });
    await expect(repo.applyModerationResult(input)).resolves.toBe(false);
    expect(tx.quizModeration.updateMany).not.toHaveBeenCalled();
    expect(tx.quizModeration.create).not.toHaveBeenCalled();
  });
});

// Chỉ kiểm tra các thao tác cùng transaction callback và lỗi; mock không chứng minh rollback DB.
describe('QuizzesPrismaRepository.applyRevision', () => {
  const revisionId = '66666666-6666-4666-8666-666666666666';
  function setupAdapter() {
    const revision = quiz({
      id: revisionId,
      revisionOfId: quiz().id,
      status: 'DRAFT',
      title: 'Ôn tập CSC10004',
      description: 'Cấu trúc dữ liệu',
      questions: [
        question({ position: 0 }),
        question({ position: 1, text: 'Câu thứ hai', correctIndex: 3 }),
      ],
    });
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(0),
      quiz: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(revision),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      question: {
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    const transaction = jest.fn(
      async (operation: (client: typeof tx) => Promise<void>) => operation(tx),
    );
    const repo = new QuizzesPrismaRepository({
      db: { $transaction: transaction },
    } as unknown as PrismaService);
    return { repo, tx, transaction, revision };
  }
  it('thay nội dung/câu theo thứ tự, tăng version rồi xoá revision trong một transaction', async () => {
    const { repo, tx, transaction, revision } = setupAdapter();
    await expect(
      repo.applyRevision(revisionId, quiz().id, NOW),
    ).resolves.toBeUndefined();
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.quiz.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: revisionId, status: 'DRAFT', revisionOfId: quiz().id },
      data: { updatedAt: NOW },
    });
    expect(tx.quiz.findUnique).toHaveBeenCalledWith({
      where: { id: revisionId },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
    expect(tx.quiz.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        id: quiz().id,
        status: 'PUBLISHED',
        revisionOfId: null,
        ownerId: HA.id,
      },
      data: {
        title: 'Ôn tập CSC10004',
        description: 'Cấu trúc dữ liệu',
        publishedAt: NOW,
        updatedAt: NOW,
        version: { increment: 1 },
      },
    });
    expect(tx.question.deleteMany).toHaveBeenCalledWith({
      where: { quizId: quiz().id },
    });
    expect(tx.question.createMany).toHaveBeenCalledWith({
      data: [
        {
          quizId: quiz().id,
          position: 0,
          type: 'SINGLE_CHOICE',
          details: Prisma.DbNull,
          media: Prisma.DbNull,
          text: 'Độ phức tạp tìm kiếm trên cây AVL?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
          correctIndex: 1,
          explanation: null,
        },
        {
          quizId: quiz().id,
          position: 1,
          type: 'SINGLE_CHOICE',
          details: Prisma.DbNull,
          media: Prisma.DbNull,
          text: 'Câu thứ hai',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
          correctIndex: 3,
          explanation: null,
        },
      ],
    });
    expect(tx.quiz.deleteMany).toHaveBeenCalledWith({
      where: { id: revisionId, status: 'DRAFT', revisionOfId: quiz().id },
    });
    tx.question.createMany.mock.calls[0][0].data[0].options[0] =
      'Thay đổi bản chép';
    expect(revision.questions[0].options[0]).toBe('O(1)');
  });
  it('revision bị xoá trước transaction thì REVISION_NOT_FOUND và không ghi quiz gốc', async () => {
    const { repo, tx } = setupAdapter();
    tx.quiz.updateMany.mockResolvedValueOnce({ count: 0 });
    tx.quiz.findUnique.mockResolvedValue(null);
    await expect(
      repo.applyRevision(revisionId, quiz().id, NOW),
    ).rejects.toMatchObject({ code: 'REVISION_NOT_FOUND' });
    expect(tx.quiz.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.question.deleteMany).not.toHaveBeenCalled();
    expect(tx.quiz.deleteMany).not.toHaveBeenCalled();
  });
  it('revision sai quan hệ/trạng thái trả VERSION_CONFLICT trước khi thay câu', async () => {
    const { repo, tx } = setupAdapter();
    tx.quiz.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      repo.applyRevision(revisionId, quiz().id, NOW),
    ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(tx.question.deleteMany).not.toHaveBeenCalled();
  });
  it.each([
    { target: null, code: 'QUIZ_NOT_FOUND' },
    { target: quiz({ status: 'DRAFT' }), code: 'QUIZ_NOT_PUBLISHED' },
    { target: quiz({ revisionOfId: revisionId }), code: 'QUIZ_NOT_PUBLISHED' },
    { target: quiz({ ownerId: OTHER.id }), code: 'VERSION_CONFLICT' },
  ])(
    'target không dùng được thì $code, chưa thay câu hoặc xoá revision',
    async ({ target, code }) => {
      const { repo, tx, revision } = setupAdapter();
      tx.quiz.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      tx.quiz.findUnique
        .mockResolvedValueOnce(revision)
        .mockResolvedValueOnce(target);
      await expect(
        repo.applyRevision(revisionId, quiz().id, NOW),
      ).rejects.toMatchObject({ code });
      expect(tx.question.deleteMany).not.toHaveBeenCalled();
      expect(tx.quiz.deleteMany).not.toHaveBeenCalled();
    },
  );
  it('tạo câu lỗi thì transaction reject, không xoá revision hay nuốt lỗi', async () => {
    const { repo, tx } = setupAdapter();
    const error = new Error('Không ghi được câu hỏi.');
    tx.question.createMany.mockRejectedValue(error);
    await expect(repo.applyRevision(revisionId, quiz().id, NOW)).rejects.toBe(
      error,
    );
    expect(tx.quiz.deleteMany).not.toHaveBeenCalled();
  });
  it('xoá revision không thành công thì transaction reject', async () => {
    const { repo, tx } = setupAdapter();
    tx.quiz.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      repo.applyRevision(revisionId, quiz().id, NOW),
    ).rejects.toMatchObject({ code: 'REVISION_NOT_FOUND' });
  });
  it('revision biến mất ngay sau khi khoá thì ném REVISION_NOT_FOUND và không update gốc', async () => {
    const { repo, tx } = setupAdapter();
    tx.quiz.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.quiz.findUnique.mockResolvedValueOnce(null);

    await expect(
      repo.applyRevision(revisionId, quiz().id, NOW),
    ).rejects.toMatchObject({ code: 'REVISION_NOT_FOUND' });
    expect(tx.quiz.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.question.deleteMany).not.toHaveBeenCalled();
    expect(tx.quiz.deleteMany).not.toHaveBeenCalled();
  });
});

describe('Soạn tám dạng câu hỏi', () => {
  const inputs: AnyQuestionInput[] = [
    {
      type: 'SINGLE_CHOICE',
      text: 'CSC10004 FIFO?',
      options: ['Hàng đợi', 'Ngăn xếp', 'Cây', 'Mảng'],
      correctIndex: 0,
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Cấu trúc tuyến tính?',
      options: ['Mảng', 'Cây', 'Hàng đợi', 'Đồ thị'],
      correctIndexes: [0, 2],
    },
    { type: 'TRUE_FALSE', text: 'Ngăn xếp là LIFO?', correct: true },
    {
      type: 'FILL_IN',
      text: 'Kết quả 1/2?',
      acceptedAnswers: ['0,5'],
      numeric: true,
      caseSensitive: false,
      ignoreDiacritics: false,
      ignoreWhitespace: false,
    },
    { type: 'ORDERING', text: 'Thứ tự?', items: ['Đọc', 'Xử lý', 'Ghi'] },
    {
      type: 'MATCHING',
      text: 'Ghép?',
      pairs: [
        { left: 'Mảng', right: 'A' },
        { left: 'Cây', right: 'B' },
        { left: 'Đồ thị', right: 'C' },
      ],
    },
    {
      type: 'POLL',
      text: 'Bạn thích môn nào?',
      options: ['CSC10004', 'CSC10002'],
    },
    { type: 'OPEN_ENDED', text: 'Góp ý môn CSC10004?', maxLength: 500 },
  ];
  const rowOf = (q: AnyQuestionInput, position = 0) => {
    // Dựng dữ liệu lưu DB độc lập với mapper đang được kiểm tra.
    const { type = 'SINGLE_CHOICE', text } = q;
    const details =
      type === 'MULTIPLE_CHOICE'
        ? { correctIndexes: 'correctIndexes' in q ? q.correctIndexes : [] }
        : type === 'TRUE_FALSE'
          ? { correct: 'correct' in q ? q.correct : null }
          : type === 'FILL_IN'
            ? { ...q }
            : type === 'MATCHING'
              ? { rights: 'pairs' in q ? q.pairs.map((p) => p.right) : [] }
              : type === 'OPEN_ENDED'
                ? { maxLength: 'maxLength' in q ? q.maxLength : 500 }
                : null;
    return question({
      type,
      text,
      position,
      options:
        'options' in q
          ? q.options
          : 'items' in q
            ? q.items
            : 'pairs' in q
              ? q.pairs.map((p) => p.left)
              : [],
      correctIndex: 'correctIndex' in q ? q.correctIndex : null,
      details: details as Prisma.JsonValue,
    });
  };
  it.each(inputs.map((q) => [q.type, q] as const))(
    'xuất bản câu %s hợp lệ',
    async (_type, input) => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({ status: 'DRAFT', questions: [rowOf(input)] }),
      );
      expect(await service.validate(HA, quiz().id)).toEqual({
        valid: true,
        issues: [],
      });
      await service.publish(HA, quiz().id, { visibility: 'PRIVATE' });
      expect(repo.publish).toHaveBeenCalled();
    },
  );
  it.each([
    { ...inputs[1], correctIndexes: [] },
    { ...inputs[1], correctIndexes: [0, 0] },
    { ...inputs[2], correct: null },
    { ...inputs[3], acceptedAnswers: ['ba mươi'] },
    { ...inputs[4], items: ['A', 'B'] },
    { ...inputs[5], pairs: [{ left: 'A', right: 'B' }] },
    { ...inputs[6], options: ['A'] },
    { ...inputs[7], maxLength: 2001 },
  ] as AnyQuestionInput[])('chặn câu sai %j trước xuất bản', async (input) => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(
      quiz({ status: 'DRAFT', questions: [rowOf(input)] }),
    );
    expect((await service.validate(HA, quiz().id)).valid).toBe(false);
    await expect(
      service.publish(HA, quiz().id, { visibility: 'PRIVATE' }),
    ).rejects.toMatchObject({ code: 'QUIZ_INVALID' });
    expect(repo.publish).not.toHaveBeenCalled();
  });
  it('lưu, đọc, nhân bản và tạo bản sửa giữ type/details', async () => {
    const { service, repo } = await setup();
    const rows = inputs.map(rowOf);
    const draft = quiz({ status: 'DRAFT', questions: rows });
    repo.findById.mockResolvedValue(draft);
    repo.saveDraft.mockResolvedValue(draft);
    const saved = await service.save(HA, draft.id, {
      title: draft.title,
      description: '',
      questions: inputs,
      version: 1,
    });
    expect(saved.questions.map((q) => q.type)).toEqual(
      inputs.map((q) => q.type),
    );
    expect(
      repo.saveDraft.mock.calls[0][2].questions.map((q) => q.type),
    ).toEqual(inputs.map((q) => q.type));
    repo.createDraft.mockResolvedValue(draft);
    await service.duplicate(HA, draft.id, {});
    expect(
      repo.createDraft.mock.calls[0][1].questions.map((q) => q.type),
    ).toEqual(inputs.map((q) => q.type));
    repo.findById.mockResolvedValue({ ...draft, status: 'PUBLISHED' });
    repo.findRevisionOf.mockResolvedValue(null);
    await service.createRevision(HA, draft.id);
    expect(repo.createDraft.mock.calls[1][1].questions).toEqual(
      repo.createDraft.mock.calls[0][1].questions,
    );
  });
});

describe('Nhập file tám dạng và DTO đa hình', () => {
  const parser = new QuestionImportParser();
  it.each(['json', 'csv', 'xlsx'] as const)(
    'mẫu %s parse lại đủ tám dạng',
    async (format) => {
      const result = await parser.parse(await parser.template(format), format);
      expect(result.issues).toEqual([]);
      expect(result.questions.map((q) => q.type)).toEqual(QUESTION_TYPES);
    },
  );
  it('CSV giữ BOM, dấu phẩy, nháy kép và xuống dòng; báo lỗi đúng dòng', async () => {
    const header = QUESTION_IMPORT_COLUMNS.join(',');
    const valid = 'SINGLE_CHOICE,"CSC10004, ""hàng đợi""\nFIFO?",A,B,C,D,,,A';
    const invalid = 'MULTIPLE_CHOICE,CSC10004,A,B,C,D,,,"A,A"';
    const result = await parser.parse(
      Buffer.from('\uFEFF' + header + '\r\n' + valid + '\r\n' + invalid),
      'csv',
    );
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].text).toBe('CSC10004, "hàng đợi"\nFIFO?');
    expect(result.issues).toEqual([
      expect.objectContaining({ row: 4, field: 'correctIndexes' }),
    ]);
    expect(
      (await parser.parse(Buffer.from(header + '\n"không đóng'), 'csv')).issues
        .length,
    ).toBeGreaterThan(0);
  });
  it.each([
    null,
    {},
    [null],
    [{ type: 'UNKNOWN', text: 'CSC10004' }],
    [{ type: 'FILL_IN', text: 'CSC10004', acceptedAnswers: [42] }],
  ])('JSON sai cấu trúc báo lỗi và không crash: %j', async (value) => {
    const result = await parser.parse(
      Buffer.from(JSON.stringify(value)),
      'json',
    );
    expect(result.issues.length).toBeGreaterThan(0);
  });
  it('quá giới hạn một quiz không trả câu nào và file lạ bị từ chối', async () => {
    const result = await parser.parse(
      Buffer.from(
        JSON.stringify(
          Array.from({ length: QUIZ_MAX_QUESTIONS + 1 }, () => ({
            type: 'POLL',
            text: 'CSC10004',
            options: ['A', 'B'],
          })),
        ),
      ),
      'json',
    );
    expect(result.questions).toEqual([]);
    expect(result.issues).toHaveLength(1);
    expect(parser.detectFormat('malware.exe', 'application/json')).toBeNull();
  });
  it('XLSX 150 dòng: dừng ngay khi quá 100 câu, không duyệt hết trang tính; file quá 2 MB vẫn bị chặn trước khi đọc', async () => {
    const xlsx = async (count: number, formulaAtRow?: number) => {
      const wb = new Workbook();
      const sheet = wb.addWorksheet('CSC10004');
      sheet.addRow([...QUESTION_IMPORT_COLUMNS]);
      for (let i = 1; i <= count; i++) {
        const row = sheet.addRow([
          'SINGLE_CHOICE',
          `CSC10004 câu ${i}`,
          'A',
          'B',
          'C',
          'D',
          '',
          '',
          'A',
        ]);
        // Ô công thức ở dòng sâu: nếu parser vẫn duyệt tới đó sẽ báo lỗi công thức thay vì lỗi quá số câu.
        if (formulaAtRow === row.number)
          row.getCell(2).value = { formula: '1+1', result: 2 };
      }
      return Buffer.from(await wb.xlsx.writeBuffer());
    };
    const over = await parser.parse(await xlsx(150, 120), 'xlsx');
    expect(over.questions).toEqual([]);
    expect(over.issues).toEqual([
      {
        row: 1,
        message: expect.stringContaining(
          `tối đa ${QUESTION_IMPORT_LIMITS.maxQuestions} câu`,
        ),
      },
    ]);
    const full = await parser.parse(
      await xlsx(QUESTION_IMPORT_LIMITS.maxQuestions),
      'xlsx',
    );
    expect(full.issues).toEqual([]);
    expect(full.questions).toHaveLength(QUESTION_IMPORT_LIMITS.maxQuestions);
    // Đường kiểm tra kích thước không đổi: quá 2 MB trả lỗi trước khi mở workbook.
    const huge = await parser.parse(
      Buffer.alloc(QUESTION_IMPORT_LIMITS.maxBytes + 1),
      'xlsx',
    );
    expect(huge.issues).toEqual([{ row: 1, message: 'File tối đa 2 MB.' }]);
  });
  it('XLSX có ô thừa ngoài các cột định nghĩa vẫn báo lỗi số cột', async () => {
    const wb = new Workbook();
    const sheet = wb.addWorksheet('CSC10004');
    sheet.addRow([...QUESTION_IMPORT_COLUMNS]);
    const row = sheet.addRow([
      'SINGLE_CHOICE',
      'CSC10004',
      'A',
      'B',
      'C',
      'D',
      '',
      '',
      'A',
    ]);
    row.getCell(QUESTION_IMPORT_COLUMNS.length + 3).value = 'thừa';
    const result = await parser.parse(
      Buffer.from(await wb.xlsx.writeBuffer()),
      'xlsx',
    );
    expect(result.questions).toEqual([]);
    expect(result.issues).toEqual([
      { row: 2, message: 'Số cột không khớp dòng tiêu đề.' },
    ]);
  });
  it('xem trước file 101 câu báo lỗi ngay vì một quiz tối đa 100 câu; 100 câu vẫn hợp lệ', async () => {
    const imports = new QuizImportService(
      parser,
      {} as QuizzesService,
      new QuizzesPolicy(),
    );
    const header = QUESTION_IMPORT_COLUMNS.join(',');
    const csv = (count: number) => {
      const buffer = Buffer.from(
        [
          header,
          ...Array.from(
            { length: count },
            (_, i) => `SINGLE_CHOICE,CSC10004 câu ${i + 1},A,B,C,D,,,A`,
          ),
        ].join('\n'),
      );
      return {
        buffer,
        size: buffer.length,
        mimetype: 'text/csv',
        originalname: 'CSC10004.csv',
      };
    };
    const over = await imports.preview(HA, csv(QUIZ_MAX_QUESTIONS + 1));
    expect(over.issues).toEqual([
      expect.objectContaining({
        row: 1,
        message: expect.stringContaining(`tối đa ${QUIZ_MAX_QUESTIONS} câu`),
      }),
    ]);
    const full = await imports.preview(HA, csv(QUIZ_MAX_QUESTIONS));
    expect(full.issues).toEqual([]);
    expect(full.questions).toHaveLength(QUIZ_MAX_QUESTIONS);
  });
  it('ValidationPipe giữ đủ trường của tám dạng và chặn sai kiểu', async () => {
    const samples = (await parser.parse(await parser.template('json'), 'json'))
      .questions;
    const pipe = createValidationPipe();
    const result = await pipe.transform(
      { title: 'CSC10004', description: '', version: 1, questions: samples },
      { type: 'body', metatype: SaveQuizDto },
    );
    expect(result.questions.map((q: { type: string }) => q.type)).toEqual(
      QUESTION_TYPES,
    );
    expect(result.questions[3].numeric).toBe(false);
    expect(result.questions[5].pairs).toHaveLength(3);
    await expect(
      pipe.transform(
        {
          title: 'CSC10004',
          description: '',
          version: 1,
          questions: [
            {
              type: 'FILL_IN',
              text: '',
              acceptedAnswers: [],
              numeric: 'false',
            },
          ],
        },
        { type: 'body', metatype: SaveQuizDto },
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(
      pipe.transform(
        {
          title: '',
          description: '',
          version: 1,
          questions: [{ type: 'OPEN_ENDED', text: '', maxLength: 2001 }],
        },
        { type: 'body', metatype: SaveQuizDto },
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
  it('nhập file có lỗi hoặc quá 100 câu không tạo quiz; nhập nối dùng version và giữ câu cũ', async () => {
    const quizzes = {
      create: jest.fn(),
      save: jest.fn(),
      get: jest.fn(),
      remove: jest.fn(),
    };
    const imports = new QuizImportService(
      parser,
      quizzes as unknown as QuizzesService,
      new QuizzesPolicy(),
    );
    const upload = (buffer: Buffer) => ({
      buffer,
      size: buffer.length,
      mimetype: 'application/json',
      originalname: 'CSC10004.json',
    });
    await expect(
      imports.importAsNewQuiz(HA, upload(Buffer.from('[null]')), undefined),
    ).rejects.toMatchObject({ code: 'QUIZ_INVALID' });
    const question = { type: 'POLL', text: 'CSC10004', options: ['A', 'B'] };
    await expect(
      imports.importAsNewQuiz(
        HA,
        upload(Buffer.from(JSON.stringify(Array(101).fill(question)))),
        undefined,
      ),
    ).rejects.toMatchObject({ code: 'QUIZ_INVALID' });
    expect(quizzes.create).not.toHaveBeenCalled();
    const current = {
      id: quiz().id,
      title: 'CSC10004',
      description: '',
      version: 5,
      status: 'DRAFT',
      questions: [question],
    };
    quizzes.get.mockResolvedValue(current);
    quizzes.save.mockResolvedValue(current);
    await imports.importIntoQuiz(
      HA,
      current.id,
      4,
      upload(await parser.template('json')),
    );
    expect(quizzes.save).toHaveBeenCalledWith(
      HA,
      current.id,
      expect.objectContaining({
        version: 4,
        questions: expect.arrayContaining([question]),
      }),
    );
    // Nhập nối: quiz đã có 95 câu, file 8 câu hợp lệ thì tổng 103 bị chặn, không lưu gì.
    quizzes.save.mockClear();
    quizzes.get.mockResolvedValue({
      ...current,
      questions: Array(QUIZ_MAX_QUESTIONS - 5).fill(question),
    });
    await expect(
      imports.importIntoQuiz(
        HA,
        current.id,
        4,
        upload(await parser.template('json')),
      ),
    ).rejects.toMatchObject({
      code: 'QUIZ_INVALID',
      message: `Một quiz tối đa ${QUIZ_MAX_QUESTIONS} câu.`,
    });
    expect(quizzes.save).not.toHaveBeenCalled();
  });
  it('nhập nối vào quiz mới tạo thay câu trống mặc định, không giữ câu trống', async () => {
    const quizzes = { save: jest.fn(), get: jest.fn() };
    const imports = new QuizImportService(
      parser,
      quizzes as unknown as QuizzesService,
      new QuizzesPolicy(),
    );
    const file = await parser.template('json');
    const upload = {
      buffer: file,
      size: file.length,
      mimetype: 'application/json',
      originalname: 'CSC10004.json',
    };
    const parsed = (await parser.parse(file, 'json')).questions;
    const blank = {
      id: 'q-blank',
      text: ' ',
      options: ['', '', '', ''],
      correctIndex: null,
    };
    const current = {
      id: quiz().id,
      title: 'Quiz chưa đặt tên',
      description: '',
      version: 1,
      status: 'DRAFT',
      questions: [blank],
    };
    quizzes.get.mockResolvedValue(current);
    quizzes.save.mockResolvedValue(current);
    await imports.importIntoQuiz(HA, current.id, 1, upload);
    expect(quizzes.save).toHaveBeenLastCalledWith(
      HA,
      current.id,
      expect.objectContaining({ version: 1, questions: parsed }),
    );

    const filled = { ...blank, text: 'CSC10004: hàng đợi là gì?' };
    quizzes.get.mockResolvedValue({ ...current, questions: [filled] });
    await imports.importIntoQuiz(HA, current.id, 1, upload);
    expect(quizzes.save).toHaveBeenLastCalledWith(
      HA,
      current.id,
      expect.objectContaining({ questions: [filled, ...parsed] }),
    );
  });
});

describe('Biên RB-02a..h và nhập file nguyên vẹn', () => {
  it('validator báo đúng trường cho giới hạn cứng và dữ liệu rỗng', async () => {
    const parser = new QuestionImportParser();
    const q = (await parser.parse(await parser.template('json'), 'json'))
      .questions;
    const invalid: [unknown, QuizIssue['field']][] = [
      [{ ...q[0], text: 'a'.repeat(501) }, 'text'],
      [{ ...q[0], options: ['a'.repeat(201), 'B', 'C', 'D'] }, 'options'],
      [{ ...q[0], correctIndex: 4 }, 'correctIndex'],
      [{ ...q[1], correctIndexes: [0.5] }, 'correctIndexes'],
      [{ ...q[3], acceptedAnswers: [] }, 'acceptedAnswers'],
      [
        { ...q[3], acceptedAnswers: Array(11).fill('CSC10004') },
        'acceptedAnswers',
      ],
      [{ ...q[3], acceptedAnswers: ['a'.repeat(101)] }, 'acceptedAnswers'],
      [{ ...q[4], items: Array(7).fill('CSC10004') }, 'items'],
      [{ ...q[4], items: ['A', '', 'C'] }, 'items'],
      [{ ...q[5], pairs: Array(7).fill({ left: 'A', right: 'B' }) }, 'pairs'],
      [
        {
          ...q[5],
          pairs: [
            { left: 'A', right: '' },
            { left: 'B', right: 'C' },
            { left: 'C', right: 'D' },
          ],
        },
        'pairs',
      ],
      [{ ...q[6], options: Array(7).fill('CSC10004') }, 'options'],
      [{ ...q[7], maxLength: 0 }, 'maxLength'],
      [{ ...q[7], maxLength: 1.5 }, 'maxLength'],
    ];
    for (const [input, field] of invalid)
      expect(validateQuestionInput(input, 3)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ questionIndex: 3, field }),
        ]),
      );
    await expect(
      createValidationPipe().transform(
        {
          title: '',
          description: '',
          version: 1,
          questions: [
            {
              type: 'SINGLE_CHOICE',
              text: '',
              options: ['', '', '', '', ''],
              correctIndex: null,
            },
          ],
        },
        { type: 'body', metatype: SaveQuizDto },
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
  it('save lỗi khi tạo quiz từ file thì dọn nháp mới tạo', async () => {
    const parser = new QuestionImportParser();
    const buffer = await parser.template('json');
    const failure = new Error('Lỗi ghi thử nghiệm');
    const quizzes = {
      create: jest.fn().mockResolvedValue({ id: quiz().id, version: 1 }),
      save: jest.fn().mockRejectedValue(failure),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    const imports = new QuizImportService(
      parser,
      quizzes as unknown as QuizzesService,
      new QuizzesPolicy(),
    );
    await expect(
      imports.importAsNewQuiz(
        HA,
        {
          buffer,
          size: buffer.length,
          mimetype: 'application/json',
          originalname: 'CSC10004.json',
        },
        undefined,
      ),
    ).rejects.toBe(failure);
    expect(quizzes.remove).toHaveBeenCalledWith(HA, quiz().id);
  });
});

describe('QuizzesService audit sau ghi thành công', () => {
  it('publish dùng quiz gốc làm target; lỗi repository không phát audit', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(
      quiz({ status: 'DRAFT', questions: [question()] }),
    );
    await service.publish(HA, quiz().id, { visibility: 'PRIVATE' });
    expect(events.emit).toHaveBeenCalledWith('audit.action', {
      actorId: HA.id,
      action: 'quiz.publish',
      targetId: quiz().id,
      orgId: null,
    });
    events.emit.mockClear();
    repo.publish.mockRejectedValue(new Error('rollback'));
    await expect(
      service.publish(HA, quiz().id, { visibility: 'PRIVATE' }),
    ).rejects.toThrow('rollback');
    expect(events.emit).not.toHaveBeenCalled();
  });
  it('visibility thay đổi mới phát audit, bật lại PUBLIC không tạo thêm', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(
      quiz({ status: 'PUBLISHED', visibility: 'PRIVATE' }),
    );
    await service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' });
    expect(events.emit).toHaveBeenCalledWith('audit.action', {
      actorId: HA.id,
      action: 'quiz.visibility_change',
      targetId: quiz().id,
      orgId: null,
    });
    events.emit.mockClear();
    repo.findById.mockResolvedValue(
      quiz({ status: 'PUBLISHED', visibility: 'PUBLIC' }),
    );
    await service.updateVisibility(HA, quiz().id, { visibility: 'PUBLIC' });
    expect(events.emit).not.toHaveBeenCalled();
  });
});

describe('QuizzesService ảnh bìa (RB-101)', () => {
  const OLD_PATH = `${quiz().id}/cu.webp`;
  const NEW_PATH = `${quiz().id}/moi.webp`;
  const EXPIRES = new Date('2026-11-07T09:00:00.000Z');
  const signed = (path: string) => ({
    url: `https://storage.test/${path}?token=t`,
    expiresAt: EXPIRES,
  });
  const file = (patch: Partial<UploadedCoverFile> = {}): UploadedCoverFile => ({
    buffer: Buffer.from('anh'),
    mimetype: 'image/png',
    size: 1024,
    ...patch,
  });

  it('putCover: không phải chủ quiz thì NOT_OWNER; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(quiz());
    await expect(
      service.putCover(OTHER, quiz().id, file()),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    await expect(
      service.putCover(ADMIN, quiz().id, file()),
    ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    await expect(service.removeCover(OTHER, quiz().id)).rejects.toMatchObject({
      code: 'NOT_OWNER',
    });
    expect(covers.put).not.toHaveBeenCalled();
    expect(repo.setCoverImagePath).not.toHaveBeenCalled();
  });

  it('putCover: bản sửa thì VERSION_CONFLICT, không gọi covers.put', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(
      quiz({
        status: 'DRAFT',
        revisionOfId: '99999999-9999-4999-8999-999999999999',
      }),
    );
    await expect(service.putCover(HA, quiz().id, file())).rejects.toMatchObject(
      { code: 'VERSION_CONFLICT' },
    );
    await expect(service.removeCover(HA, quiz().id)).rejects.toMatchObject({
      code: 'VERSION_CONFLICT',
    });
    expect(covers.put).not.toHaveBeenCalled();
  });

  it('putCover: thiếu tệp, sai MIME hoặc quá 2 MB thì QUIZ_COVER_INVALID', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(quiz());
    for (const bad of [
      undefined,
      file({ mimetype: 'image/gif' }),
      file({ size: 2 * 1024 * 1024 + 1 }),
    ])
      await expect(service.putCover(HA, quiz().id, bad)).rejects.toMatchObject({
        code: 'QUIZ_COVER_INVALID',
        message: 'Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB.',
      });
    expect(covers.put).not.toHaveBeenCalled();
  });

  it('putCover: sharp không đọc được ảnh thì QUIZ_COVER_INVALID; FILE_STORAGE_UNAVAILABLE ném lại nguyên', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(quiz());
    covers.put.mockRejectedValueOnce(
      new Error('Input buffer contains unsupported image format'),
    );
    await expect(service.putCover(HA, quiz().id, file())).rejects.toMatchObject(
      {
        code: 'QUIZ_COVER_INVALID',
        message: 'Không đọc được ảnh này.',
      },
    );
    const unavailable = new AppError(
      'FILE_STORAGE_UNAVAILABLE',
      'Kho ảnh lỗi.',
    );
    covers.put.mockRejectedValueOnce(unavailable);
    await expect(service.putCover(HA, quiz().id, file())).rejects.toBe(
      unavailable,
    );
    expect(repo.setCoverImagePath).not.toHaveBeenCalled();
  });

  it('putCover: lưu đường dẫn mới, xoá ảnh cũ sau khi ghi; không tăng version', async () => {
    const { service, repo, covers } = await setup();
    repo.findById
      .mockResolvedValueOnce(quiz({ coverImagePath: OLD_PATH }))
      .mockResolvedValue(quiz({ coverImagePath: NEW_PATH }));
    covers.put.mockResolvedValue(NEW_PATH);
    covers.signedUrl.mockResolvedValue(signed(NEW_PATH));
    repo.setCoverImagePath.mockImplementation(async () => {
      expect(covers.remove).not.toHaveBeenCalled();
      return quiz({ coverImagePath: NEW_PATH });
    });
    const image = file({ mimetype: 'image/jpeg' });

    const detail = await service.putCover(HA, quiz().id, image);

    expect(covers.put).toHaveBeenCalledWith(quiz().id, image.buffer);
    expect(repo.setCoverImagePath).toHaveBeenCalledWith(quiz().id, NEW_PATH);
    expect(covers.remove).toHaveBeenCalledWith([OLD_PATH]);
    expect(repo.saveDraft).not.toHaveBeenCalled();
    expect(detail).toMatchObject({
      version: 1,
      coverImageUrl: signed(NEW_PATH).url,
      coverImageUrlExpiresAt: EXPIRES.toISOString(),
    });
  });

  it('putCover: ghi database lỗi thì xoá ảnh vừa tải lên', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(quiz({ coverImagePath: OLD_PATH }));
    covers.put.mockResolvedValue(NEW_PATH);
    const failure = new Error('DB unavailable');
    repo.setCoverImagePath.mockRejectedValue(failure);
    await expect(service.putCover(HA, quiz().id, file())).rejects.toBe(failure);
    expect(covers.remove).toHaveBeenCalledTimes(1);
    expect(covers.remove).toHaveBeenCalledWith([NEW_PATH]);
  });

  it('putCover: quiz đang công khai hay bị ẩn vẫn đổi được, không gọi AI kiểm duyệt', async () => {
    const { service, repo, covers, moderator } = await setup();
    covers.put.mockResolvedValue(NEW_PATH);
    covers.signedUrl.mockResolvedValue(signed(NEW_PATH));
    for (const patch of [
      { visibility: 'PUBLIC' as const },
      { visibility: 'PRIVATE' as const, publicHiddenAt: NOW },
      { visibility: 'PENDING_REVIEW' as const },
      { status: 'DRAFT' as const, publishedAt: null },
    ]) {
      const updated = quiz({ ...patch, coverImagePath: NEW_PATH });
      repo.findById
        .mockResolvedValueOnce(quiz(patch))
        .mockResolvedValue(updated);
      repo.setCoverImagePath.mockResolvedValue(updated);
      await expect(
        service.putCover(HA, quiz().id, file()),
      ).resolves.toMatchObject({ coverImageUrl: signed(NEW_PATH).url });
    }
    expect(moderator.check).not.toHaveBeenCalled();
    expect(repo.setVisibility).not.toHaveBeenCalled();
  });

  it('removeCover: gỡ ảnh, trả coverImageUrl null; chưa có ảnh thì trả chi tiết không lỗi', async () => {
    const { service, repo, covers } = await setup();
    repo.findById
      .mockResolvedValueOnce(quiz({ coverImagePath: OLD_PATH }))
      .mockResolvedValue(quiz());
    repo.setCoverImagePath.mockResolvedValue(quiz());

    const detail = await service.removeCover(HA, quiz().id);

    expect(repo.setCoverImagePath).toHaveBeenCalledWith(quiz().id, null);
    expect(covers.remove).toHaveBeenCalledWith([OLD_PATH]);
    expect(detail).toMatchObject({
      coverImageUrl: null,
      coverImageUrlExpiresAt: null,
    });

    repo.setCoverImagePath.mockClear();
    covers.remove.mockClear();
    await expect(service.removeCover(HA, quiz().id)).resolves.toMatchObject({
      coverImageUrl: null,
    });
    expect(repo.setCoverImagePath).not.toHaveBeenCalled();
    expect(covers.remove).not.toHaveBeenCalled();
  });

  it('get, list: có ảnh bìa thì trả URL ký và giờ hết hạn; kho ảnh lỗi ở list thì thẻ không có ảnh', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(quiz({ coverImagePath: OLD_PATH }));
    covers.signedUrl.mockResolvedValue(signed(OLD_PATH));
    await expect(service.get(HA, quiz().id)).resolves.toMatchObject({
      coverImageUrl: signed(OLD_PATH).url,
      coverImageUrlExpiresAt: EXPIRES.toISOString(),
    });
    expect(covers.signedUrl).toHaveBeenCalledWith(OLD_PATH);

    const item = (id: string, coverImagePath: string | null) => ({
      ...quiz({ id, coverImagePath }),
      _count: { questions: 1, assignments: 0, liveSessions: 0 },
      revision: null,
      moderations: [],
    });
    repo.listByOwner.mockResolvedValue({
      items: [
        item('11111111-2222-4333-8444-555555555555', OLD_PATH),
        item('22222222-3333-4444-8555-666666666666', null),
      ],
      total: 2,
    });
    covers.signedUrls.mockResolvedValueOnce(
      new Map([[OLD_PATH, signed(OLD_PATH)]]),
    );
    const page = await service.list(HA, {});
    expect(covers.signedUrls).toHaveBeenCalledWith([OLD_PATH]);
    expect(page.data[0]).toMatchObject({
      coverImageUrl: signed(OLD_PATH).url,
      coverImageUrlExpiresAt: EXPIRES.toISOString(),
    });
    expect(page.data[1]).toMatchObject({ coverImageUrl: null });

    // Kho ảnh lỗi: signedUrls trả Map rỗng, thẻ không có ảnh, danh sách vẫn trả.
    covers.signedUrls.mockResolvedValueOnce(new Map());
    const degraded = await service.list(HA, {});
    expect(degraded.data.map((d) => d.coverImageUrl)).toEqual([null, null]);
  });

  it('get, getRevision: bản sửa dùng ảnh bìa của quiz gốc; ký lỗi ở chi tiết thì URL null', async () => {
    const { service, repo, covers } = await setup();
    const original = quiz({ coverImagePath: OLD_PATH });
    const revision = quiz({
      id: '77777777-7777-4777-8777-777777777777',
      status: 'DRAFT',
      revisionOfId: original.id,
    });
    repo.findById.mockImplementation(async (id) =>
      id === original.id ? original : revision,
    );
    repo.findRevisionOf.mockResolvedValue(revision);
    covers.signedUrl.mockResolvedValue(signed(OLD_PATH));
    await expect(service.get(HA, revision.id)).resolves.toMatchObject({
      coverImageUrl: signed(OLD_PATH).url,
    });
    await expect(service.getRevision(HA, original.id)).resolves.toMatchObject({
      id: revision.id,
      coverImageUrl: signed(OLD_PATH).url,
    });
    covers.signedUrl.mockRejectedValue(
      new AppError('FILE_STORAGE_UNAVAILABLE', 'Kho ảnh lỗi.'),
    );
    await expect(service.get(HA, original.id)).resolves.toMatchObject({
      coverImageUrl: null,
    });
  });

  it('duplicate: chép ảnh bìa sang bản sao; chép lỗi thì bản sao không có ảnh, nhân bản vẫn thành công', async () => {
    const { service, repo, covers } = await setup();
    const COPY_ID = '88888888-8888-4888-8888-888888888888';
    const COPY_PATH = `${COPY_ID}/sao.webp`;
    repo.findById.mockResolvedValue(
      quiz({ visibility: 'PUBLIC', coverImagePath: OLD_PATH }),
    );
    repo.createDraft.mockResolvedValue(
      quiz({ id: COPY_ID, ownerId: OTHER.id, status: 'DRAFT' }),
    );
    covers.copy.mockResolvedValue(COPY_PATH);
    repo.setCoverImagePath.mockResolvedValue(
      quiz({
        id: COPY_ID,
        ownerId: OTHER.id,
        status: 'DRAFT',
        coverImagePath: COPY_PATH,
      }),
    );
    covers.signedUrl.mockResolvedValue(signed(COPY_PATH));

    await expect(
      service.duplicate(OTHER, quiz().id, {}),
    ).resolves.toMatchObject({
      id: COPY_ID,
      coverImageUrl: signed(COPY_PATH).url,
    });
    expect(covers.copy).toHaveBeenCalledWith(OLD_PATH, COPY_ID);
    expect(repo.setCoverImagePath).toHaveBeenCalledWith(COPY_ID, COPY_PATH);

    repo.setCoverImagePath.mockClear();
    covers.copy.mockRejectedValue(
      new AppError('FILE_STORAGE_UNAVAILABLE', 'Kho ảnh lỗi.'),
    );
    await expect(
      service.duplicate(OTHER, quiz().id, {}),
    ).resolves.toMatchObject({ id: COPY_ID, coverImageUrl: null });
    expect(repo.setCoverImagePath).not.toHaveBeenCalled();
  });

  it('remove: xoá quiz thì xoá ảnh bìa trong bucket', async () => {
    const { service, repo, covers } = await setup();
    repo.findById.mockResolvedValue(quiz({ coverImagePath: OLD_PATH }));
    repo.countActivities.mockResolvedValue(0);
    repo.delete.mockImplementation(async () => {
      expect(covers.remove).not.toHaveBeenCalled();
    });
    await service.remove(HA, quiz().id);
    expect(covers.remove).toHaveBeenCalledWith([OLD_PATH]);

    // Quiz có hoạt động không xoá được thì giữ ảnh.
    covers.remove.mockClear();
    repo.countActivities.mockResolvedValue(1);
    await expect(service.remove(HA, quiz().id)).rejects.toMatchObject({
      code: 'QUIZ_HAS_ACTIVITIES',
    });
    expect(covers.remove).not.toHaveBeenCalled();
  });

  it('setCoverImagePath (repository): đổi cột cover_image_path, không tăng version', async () => {
    const update = jest
      .fn()
      .mockResolvedValue(quiz({ coverImagePath: NEW_PATH }));
    const repo = new QuizzesPrismaRepository({
      db: { quiz: { update } },
    } as unknown as PrismaService);
    await repo.setCoverImagePath(quiz().id, NEW_PATH);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: quiz().id },
        data: { coverImagePath: NEW_PATH },
      }),
    );
  });
});

describe('QuizzesService.list đánh giá sao (RB-102)', () => {
  it('trả ratingCount và ratingAverage làm tròn 1 chữ số; dưới 3 lượt thì ratingAverage null', async () => {
    const { service, repo } = await setup();
    const ids = [
      '11111111-2222-4333-8444-555555555555',
      '22222222-3333-4444-8555-666666666666',
      '33333333-4444-4555-8666-777777777777',
    ];
    repo.listByOwner.mockResolvedValue({
      items: ids.map((id) => ({
        ...quiz({ id }),
        _count: { questions: 1, assignments: 0, liveSessions: 0 },
        revision: null,
        moderations: [],
      })),
      total: 3,
    });
    repo.ratingStats.mockResolvedValue(
      new Map([
        [ids[0], { average: 4.25, count: 8 }],
        [ids[1], { average: 5, count: 2 }],
      ]),
    );
    const page = await service.list(HA, {});
    expect(repo.ratingStats).toHaveBeenCalledWith(ids);
    expect(page.data.map((d) => [d.ratingAverage, d.ratingCount])).toEqual([
      [4.3, 8],
      [null, 2],
      [null, 0],
    ]);
  });

  it('ratingStats (repository): một câu GROUP BY theo quiz_id', async () => {
    const groupBy = jest
      .fn()
      .mockResolvedValue([
        { quizId: quiz().id, _avg: { stars: 3 }, _count: { _all: 4 } },
      ]);
    const repo = new QuizzesPrismaRepository({
      db: { quizRating: { groupBy } },
    } as unknown as PrismaService);
    await expect(repo.ratingStats([])).resolves.toEqual(new Map());
    await expect(repo.ratingStats([quiz().id])).resolves.toEqual(
      new Map([[quiz().id, { average: 3, count: 4 }]]),
    );
    expect(groupBy).toHaveBeenCalledTimes(1);
  });
});

describe('QuizzesService giải thích đáp án (RB-103)', () => {
  it.todo(
    'save: lưu explanation đã trim từng câu; chuỗi rỗng hoặc thiếu lưu null',
  );
  it.todo('get: chủ quiz nhận explanation của từng câu');
  it.todo(
    'duplicate, createRevision, publishRevision: giải thích đi theo câu sang bản sao, bản sửa và quiz gốc',
  );
  it.todo(
    'giải thích không làm đổi kết quả validate và không gửi tới AI kiểm duyệt',
  );
});

describe('QuizzesService.get số hoạt động đang mở (RB-45)', () => {
  const ORIGINAL_ID = '66666666-6666-4666-8666-666666666666';

  it('trả openActivityCount = bài giao OPEN + live chưa ENDED của quiz', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(quiz());
    repo.countOpenActivities.mockResolvedValue(2);

    const result = await service.get(HA, quiz().id);

    expect(repo.countOpenActivities).toHaveBeenCalledWith(quiz().id);
    expect(result.openActivityCount).toBe(2);
  });

  it('bản sửa đếm theo quiz gốc vì hoạt động gắn với quiz gốc', async () => {
    const { service, repo } = await setup();
    const revision = quiz({
      id: '77777777-7777-4777-8777-777777777777',
      status: 'DRAFT',
      revisionOfId: ORIGINAL_ID,
    });
    repo.findById.mockResolvedValue(revision);
    repo.countOpenActivities.mockResolvedValue(1);

    const result = await service.get(HA, revision.id);

    expect(repo.countOpenActivities).toHaveBeenCalledTimes(1);
    expect(repo.countOpenActivities).toHaveBeenCalledWith(ORIGINAL_ID);
    expect(result.openActivityCount).toBe(1);
  });

  it('quiz chưa có hoạt động nào thì openActivityCount 0', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(quiz());
    repo.countOpenActivities.mockResolvedValue(0);

    await expect(service.get(HA, quiz().id)).resolves.toMatchObject({
      openActivityCount: 0,
    });
  });

  it('không phải chủ quiz thì không đếm hoạt động (RB-19)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(quiz());

    await expect(service.get(OTHER, quiz().id)).rejects.toBeInstanceOf(
      AppError,
    );
    expect(repo.countOpenActivities).not.toHaveBeenCalled();
  });
});

// Adapter giả lọc dữ liệu trong bộ nhớ theo đúng điều kiện where mà repository gửi; không chạy trên Postgres thật.
describe('QuizzesPrismaRepository.countOpenActivities (RB-45)', () => {
  const QUIZ_ID = quiz().id;
  const OTHER_QUIZ_ID = '88888888-8888-4888-8888-888888888888';
  type Row = { quizId: string; status: string };
  type StatusFilter = string | { not: string };
  type Where = { quizId: string; status: StatusFilter };

  const matches = (row: Row, where: Where) =>
    row.quizId === where.quizId &&
    (typeof where.status === 'string'
      ? row.status === where.status
      : row.status !== where.status.not);

  function setupAdapter(assignments: Row[], liveSessions: Row[]) {
    const assignmentCount = jest.fn(
      async ({ where }: { where: Where }) =>
        assignments.filter((row) => matches(row, where)).length,
    );
    const liveSessionCount = jest.fn(
      async ({ where }: { where: Where }) =>
        liveSessions.filter((row) => matches(row, where)).length,
    );
    const repo = new QuizzesPrismaRepository({
      db: {
        assignment: { count: assignmentCount },
        liveSession: { count: liveSessionCount },
      },
    } as unknown as PrismaService);
    return { repo, assignmentCount, liveSessionCount };
  }

  it('đếm bài giao OPEN và phiên live đang chờ (WAITING) hoặc đang chạy (RUNNING)', async () => {
    const { repo, assignmentCount, liveSessionCount } = setupAdapter(
      [
        { quizId: QUIZ_ID, status: 'OPEN' },
        { quizId: QUIZ_ID, status: 'CLOSED' },
        { quizId: OTHER_QUIZ_ID, status: 'OPEN' },
      ],
      [
        { quizId: QUIZ_ID, status: 'WAITING' },
        { quizId: QUIZ_ID, status: 'RUNNING' },
        { quizId: QUIZ_ID, status: 'ENDED' },
        { quizId: OTHER_QUIZ_ID, status: 'RUNNING' },
      ],
    );

    await expect(repo.countOpenActivities(QUIZ_ID)).resolves.toBe(3);
    expect(assignmentCount).toHaveBeenCalledWith({
      where: { quizId: QUIZ_ID, status: 'OPEN' },
    });
    expect(liveSessionCount).toHaveBeenCalledWith({
      where: { quizId: QUIZ_ID, status: { not: 'ENDED' } },
    });
  });

  it('chỉ có bài giao OPEN thì đếm bài giao', async () => {
    const { repo } = setupAdapter([{ quizId: QUIZ_ID, status: 'OPEN' }], []);
    await expect(repo.countOpenActivities(QUIZ_ID)).resolves.toBe(1);
  });

  it('mọi bài giao đã đóng và mọi phiên live đã kết thúc thì 0', async () => {
    const { repo } = setupAdapter(
      [
        { quizId: QUIZ_ID, status: 'CLOSED' },
        { quizId: QUIZ_ID, status: 'CLOSED' },
      ],
      [{ quizId: QUIZ_ID, status: 'ENDED' }],
    );
    await expect(repo.countOpenActivities(QUIZ_ID)).resolves.toBe(0);
  });

  it('quiz chưa có hoạt động nào thì 0', async () => {
    const { repo } = setupAdapter(
      [{ quizId: OTHER_QUIZ_ID, status: 'OPEN' }],
      [{ quizId: OTHER_QUIZ_ID, status: 'WAITING' }],
    );
    await expect(repo.countOpenActivities(QUIZ_ID)).resolves.toBe(0);
  });
});

/** Chèn các đoạn COM (FF FE) ngay sau SOI của JPEG để tạo ảnh JPEG hợp lệ đúng kích thước byte mong muốn. */
function padJpegToExactSize(jpeg: Buffer, targetBytes: number): Buffer {
  const segments: Buffer[] = [jpeg.subarray(0, 2)];
  let remaining = targetBytes - jpeg.length;
  while (remaining > 0) {
    const payloadLength =
      remaining <= 65537 ? remaining - 4 : Math.min(65533, remaining - 8);
    const header = Buffer.from([
      0xff,
      0xfe,
      ((payloadLength + 2) >> 8) & 0xff,
      (payloadLength + 2) & 0xff,
    ]);
    segments.push(header, Buffer.alloc(payloadLength));
    remaining -= 4 + payloadLength;
  }
  segments.push(jpeg.subarray(2));
  const padded = Buffer.concat(segments);
  expect(padded.length).toBe(targetBytes);
  return padded;
}

function makeSampleImage() {
  return sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 24, g: 120, b: 192 },
    },
  });
}

describe('BucketQuizCoverImageStore định dạng ảnh thật (RB-101)', () => {
  function setupStore() {
    const bucket = {
      upload: jest.fn().mockResolvedValue({ error: null }),
      createSignedUrl: jest.fn().mockResolvedValue({
        data: { signedUrl: 'https://storage.test/cover.webp?token=t' },
        error: null,
      }),
      createSignedUrls: jest.fn().mockResolvedValue({ data: [], error: null }),
      copy: jest.fn().mockResolvedValue({ error: null }),
      remove: jest.fn().mockResolvedValue({ error: null }),
    };
    const supabase = {
      bucket: jest.fn().mockReturnValue(bucket),
    } as unknown as SupabaseAdminService;
    const r2 = { isConfigured: false } as unknown as R2StorageService;
    const clock = { now: () => NOW } as ClockService;
    const store = new BucketQuizCoverImageStore(supabase, r2, clock);
    return { store, bucket };
  }

  it('nhận JPEG, PNG, WebP thật và lưu dưới dạng WebP vào kho ảnh', async () => {
    const { store, bucket } = setupStore();
    const samples = [
      await makeSampleImage().jpeg().toBuffer(),
      await makeSampleImage().png().toBuffer(),
      await makeSampleImage().webp().toBuffer(),
    ];

    for (const sample of samples) {
      bucket.upload.mockClear();
      const path = await store.put(quiz().id, sample);
      expect(path).toMatch(new RegExp(`^${quiz().id}/.+\\.webp$`));
      expect(bucket.upload).toHaveBeenCalledTimes(1);
      const uploaded = bucket.upload.mock.calls[0][1] as Buffer;
      expect((await sharp(uploaded).metadata()).format).toBe('webp');
    }
  });

  it('từ chối GIF, SVG và TIFF bằng QUIZ_COVER_INVALID, không tải lên kho ảnh', async () => {
    const { store, bucket } = setupStore();
    const gif = await makeSampleImage().gif().toBuffer();
    const tiff = await makeSampleImage().tiff().toBuffer();
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#0055aa"/></svg>',
    );
    const svgXml = Buffer.from(
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#0055aa"/></svg>',
    );

    for (const bad of [gif, svg, svgXml, tiff]) {
      await expect(store.put(quiz().id, bad)).rejects.toMatchObject({
        status: 422,
        code: 'QUIZ_COVER_INVALID',
        detail: 'Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB.',
      });
    }
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it('tệp PDF đổi đuôi hoặc PNG cụt byte ném lỗi không phải AppError để service báo không đọc được ảnh', async () => {
    const { store, bucket } = setupStore();
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const truncatedPng = (await makeSampleImage().png().toBuffer()).subarray(
      0,
      24,
    );

    for (const broken of [pdf, truncatedPng]) {
      let caught: unknown;
      try {
        await store.put(quiz().id, broken);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(AppError);
    }
    expect(bucket.upload).not.toHaveBeenCalled();
  });
});

describe('HTTP multipart ảnh bìa và nhập câu hỏi (RB-61, RB-101, AC-40)', () => {
  async function withUploadApp(
    run: (ctx: {
      api: string;
      repo: jest.Mocked<QuizzesRepository>;
      bucket: {
        upload: jest.Mock;
        createSignedUrl: jest.Mock;
        remove: jest.Mock;
      };
      questionImages: { create: jest.Mock };
    }) => Promise<void>,
  ) {
    const repo: jest.Mocked<QuizzesRepository> = {
      listByOwner: jest.fn(),
      findById: jest.fn(),
      createDraft: jest.fn(),
      saveDraft: jest.fn(),
      setVisibility: jest.fn(),
      publish: jest.fn(),
      findRevisionOf: jest.fn(),
      countActivities: jest.fn(),
      countOpenActivities: jest.fn().mockResolvedValue(0),
      applyRevision: jest.fn(),
      delete: jest.fn(),
      latestModeration: jest.fn().mockResolvedValue(null),
      recordModeration: jest.fn(),
      applyModerationResult: jest.fn().mockResolvedValue(true),
      withdrawPendingModerations: jest.fn(),
      logModerationCall: jest.fn().mockResolvedValue(undefined),
      setCoverImagePath: jest.fn(),
      ratingStats: jest.fn().mockResolvedValue(new Map()),
    };
    const bucket = {
      upload: jest.fn().mockResolvedValue({ error: null }),
      createSignedUrl: jest.fn().mockResolvedValue({
        data: { signedUrl: 'https://storage.test/cover.webp?token=t' },
        error: null,
      }),
      createSignedUrls: jest.fn().mockResolvedValue({ data: [], error: null }),
      copy: jest.fn().mockResolvedValue({ error: null }),
      remove: jest.fn().mockResolvedValue({ error: null }),
    };
    const supabase = {
      bucket: jest.fn().mockReturnValue(bucket),
    } as unknown as SupabaseAdminService;
    const r2 = { isConfigured: false } as unknown as R2StorageService;
    const clock = { now: () => NOW } as ClockService;
    const coverStore = new BucketQuizCoverImageStore(supabase, r2, clock);
    const questionImages = {
      create: jest.fn().mockResolvedValue({ id: IMAGE_A }),
      findFiles: jest.fn().mockResolvedValue(new Map()),
      deleteUnused: jest
        .fn()
        .mockResolvedValue({ deleted: 0, orphanPaths: [] }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [QuizImportController, QuizzesController],
      providers: [
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        QuizzesService,
        QuizzesPolicy,
        QuizImportService,
        QuestionImportParser,
        { provide: QUIZZES_REPOSITORY, useValue: repo },
        { provide: ClockService, useValue: clock },
        {
          provide: QUIZ_MODERATOR,
          useValue: { configured: false, check: jest.fn() },
        },
        { provide: QUIZ_COVER_IMAGE_STORE, useValue: coverStore },
        {
          provide: QuestionImagesService,
          useValue: new QuestionImagesService(
            questionImages,
            new QuestionImageStore(supabase, r2, clock),
            clock,
          ),
        },
      ],
    }).compile();

    const app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(createValidationPipe());
    app.use(
      (
        req: Request & { user?: AuthUser },
        _res: Response,
        next: NextFunction,
      ) => {
        req.user = HA;
        next();
      },
    );
    await app.listen(0, '127.0.0.1');
    try {
      await run({
        api: `${await app.getUrl()}/api/v1`,
        repo,
        bucket,
        questionImages,
      });
    } finally {
      await app.close();
    }
  }

  async function sendMultipart(
    url: string,
    method: 'PUT' | 'POST',
    form: FormData,
  ) {
    const res = await fetch(url, { method, body: form });
    return {
      status: res.status,
      contentType: res.headers.get('content-type') ?? '',
      body: (await res.json()) as Record<string, unknown>,
    };
  }

  it('PUT /quizzes/:id/cover: ảnh 3 MB và 2 MB + 1 byte trả 422 QUIZ_COVER_INVALID bằng tiếng Việt', async () => {
    await withUploadApp(async ({ api, repo, bucket }) => {
      repo.findById.mockResolvedValue(quiz());
      const basePng = await makeSampleImage().png().toBuffer();

      for (const size of [3 * 1024 * 1024, QUIZ_COVER_MAX_BYTES + 1]) {
        const oversized = Buffer.concat([
          basePng,
          Buffer.alloc(size - basePng.length),
        ]);
        const form = new FormData();
        form.append(
          'file',
          new Blob([oversized], { type: 'image/png' }),
          'cover.png',
        );
        const res = await sendMultipart(
          `${api}/quizzes/${quiz().id}/cover`,
          'PUT',
          form,
        );
        expect(res.status).toBe(422);
        expect(res.contentType).toContain('application/problem+json');
        expect(res.body).toMatchObject({
          status: 422,
          code: 'QUIZ_COVER_INVALID',
          detail: 'Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB.',
        });
      }
      expect(bucket.upload).not.toHaveBeenCalled();
    });
  });

  it('PUT /quizzes/:id/cover: ảnh JPEG hợp lệ đúng 2 MB được nhận và lưu WebP', async () => {
    await withUploadApp(async ({ api, repo, bucket }) => {
      let storedPath: string | null = null;
      repo.findById.mockImplementation(async () =>
        quiz({ coverImagePath: storedPath }),
      );
      repo.setCoverImagePath.mockImplementation(async (_id, path) => {
        storedPath = path;
        return quiz({ coverImagePath: path });
      });

      const exact2MbJpeg = padJpegToExactSize(
        await makeSampleImage().jpeg().toBuffer(),
        QUIZ_COVER_MAX_BYTES,
      );
      const form = new FormData();
      form.append(
        'file',
        new Blob([exact2MbJpeg], { type: 'image/jpeg' }),
        'cover.jpg',
      );
      const res = await sendMultipart(
        `${api}/quizzes/${quiz().id}/cover`,
        'PUT',
        form,
      );

      expect(res.status).toBe(200);
      expect(res.body.coverImageUrl).toBe(
        'https://storage.test/cover.webp?token=t',
      );
      expect(bucket.upload).toHaveBeenCalledTimes(1);
    });
  });

  it('PUT /quizzes/:id/cover: GIF hoặc SVG đổi tên cover.jpg (image/jpeg) bị từ chối bằng 422 QUIZ_COVER_INVALID; PDF báo không đọc được', async () => {
    await withUploadApp(async ({ api, repo, bucket }) => {
      repo.findById.mockResolvedValue(quiz());
      const gif = await makeSampleImage().gif().toBuffer();
      const svg = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#0055aa"/></svg>',
      );
      const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

      for (const spoofed of [gif, svg]) {
        const form = new FormData();
        form.append(
          'file',
          new Blob([spoofed], { type: 'image/jpeg' }),
          'cover.jpg',
        );
        const res = await sendMultipart(
          `${api}/quizzes/${quiz().id}/cover`,
          'PUT',
          form,
        );
        expect(res.status).toBe(422);
        expect(res.contentType).toContain('application/problem+json');
        expect(res.body).toMatchObject({
          status: 422,
          code: 'QUIZ_COVER_INVALID',
          detail: 'Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB.',
        });
      }

      const pdfForm = new FormData();
      pdfForm.append(
        'file',
        new Blob([pdf], { type: 'image/jpeg' }),
        'cover.jpg',
      );
      const pdfRes = await sendMultipart(
        `${api}/quizzes/${quiz().id}/cover`,
        'PUT',
        pdfForm,
      );
      expect(pdfRes.status).toBe(422);
      expect(pdfRes.body).toMatchObject({
        status: 422,
        code: 'QUIZ_COVER_INVALID',
        detail: 'Không đọc được ảnh này.',
      });

      expect(bucket.upload).not.toHaveBeenCalled();
      expect(repo.setCoverImagePath).not.toHaveBeenCalled();
    });
  });

  it('POST /quizzes/:id/images: nhận ảnh đúng 2 MB trả 201; quá cỡ, đổi đuôi, thiếu tệp trả 422 QUESTION_IMAGE_INVALID (RB-155)', async () => {
    await withUploadApp(async ({ api, repo, bucket, questionImages }) => {
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      const url = `${api}/quizzes/${quiz().id}/images`;
      const send = async (file?: Buffer) => {
        const form = new FormData();
        if (file)
          form.append(
            'file',
            new Blob([new Uint8Array(file)], { type: 'image/jpeg' }),
            'cau-3-dap-an-dung.jpg',
          );
        return sendMultipart(url, 'POST', form);
      };
      const jpeg = await makeSampleImage().jpeg().toBuffer();
      const saved = await send(
        padJpegToExactSize(jpeg, QUESTION_IMAGE_MAX_BYTES),
      );
      expect(saved.status).toBe(201);
      expect(saved.body).toMatchObject({
        imageId: IMAGE_A,
        width: 16,
        height: 16,
        alt: '',
      });
      expect(JSON.stringify(saved.body)).not.toContain('dap-an');
      expect(questionImages.create).toHaveBeenCalledWith(
        quiz().id,
        expect.objectContaining({ width: 16, height: 16 }),
      );

      bucket.upload.mockClear();
      for (const bad of [
        padJpegToExactSize(jpeg, QUESTION_IMAGE_MAX_BYTES + 5),
        await makeSampleImage().gif().toBuffer(),
        undefined,
      ])
        expect(await send(bad)).toMatchObject({
          status: 422,
          body: {
            code: 'QUESTION_IMAGE_INVALID',
            detail: 'Ảnh câu hỏi phải là JPEG, PNG hoặc WebP, tối đa 2 MB.',
          },
        });
      expect(bucket.upload).not.toHaveBeenCalled();
      expect(questionImages.create).toHaveBeenCalledTimes(1);
    });
  });

  it('POST /quizzes/import/preview, /import và /:id/import: tệp > 2 MB trả 413 IMPORT_FILE_TOO_LARGE; đúng 2 MB vẫn đọc được', async () => {
    await withUploadApp(async ({ api }) => {
      const csvHeader = `${QUESTION_IMPORT_COLUMNS.join(',')}\n`;
      const csvRow = 'SINGLE_CHOICE,CSC10004 câu hỏi kiểm thử,A,B,C,D,,,A\n';
      const csv3Mb = Buffer.from(
        csvHeader + csvRow.repeat(Math.ceil((3 * 1024 * 1024) / csvRow.length)),
        'utf8',
      );
      const csv2MbPlus1 = Buffer.from(
        csvHeader +
          csvRow.repeat(
            Math.ceil((QUESTION_IMPORT_LIMITS.maxBytes + 1) / csvRow.length),
          ),
        'utf8',
      ).subarray(0, QUESTION_IMPORT_LIMITS.maxBytes + 1);

      // Preview 3 MB và 2 MB + 1 byte -> 413 IMPORT_FILE_TOO_LARGE
      for (const payload of [csv3Mb, csv2MbPlus1]) {
        const form = new FormData();
        form.append(
          'file',
          new Blob([payload], { type: 'text/csv' }),
          'CSC10004.csv',
        );
        const res = await sendMultipart(
          `${api}/quizzes/import/preview`,
          'POST',
          form,
        );
        expect(res.status).toBe(413);
        expect(res.contentType).toContain('application/problem+json');
        expect(res.body).toMatchObject({
          status: 413,
          code: 'IMPORT_FILE_TOO_LARGE',
          detail: 'File tối đa 2 MB.',
        });
      }

      // POST /quizzes/import với 3 MB -> 413 IMPORT_FILE_TOO_LARGE
      const newQuizForm = new FormData();
      newQuizForm.append(
        'file',
        new Blob([csv3Mb], { type: 'text/csv' }),
        'CSC10004.csv',
      );
      const newQuizRes = await sendMultipart(
        `${api}/quizzes/import`,
        'POST',
        newQuizForm,
      );
      expect(newQuizRes.status).toBe(413);
      expect(newQuizRes.body).toMatchObject({
        status: 413,
        code: 'IMPORT_FILE_TOO_LARGE',
        detail: 'File tối đa 2 MB.',
      });

      // POST /quizzes/:id/import gửi file trước version -> vẫn phải trả 413 IMPORT_FILE_TOO_LARGE, không bị ValidationPipe biến thành 400
      const appendForm = new FormData();
      appendForm.append(
        'file',
        new Blob([csv3Mb], { type: 'text/csv' }),
        'CSC10004.csv',
      );
      appendForm.append('version', '1');
      const appendRes = await sendMultipart(
        `${api}/quizzes/${quiz().id}/import`,
        'POST',
        appendForm,
      );
      expect(appendRes.status).toBe(413);
      expect(appendRes.body).toMatchObject({
        status: 413,
        code: 'IMPORT_FILE_TOO_LARGE',
        detail: 'File tối đa 2 MB.',
      });

      // Tệp JSON hợp lệ đúng 2 MB (2.097.152 byte) phải qua được biên giới hạn
      const jsonCore = JSON.stringify([
        {
          type: 'SINGLE_CHOICE',
          text: 'CSC10004: độ phức tạp tìm kiếm cây AVL?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
          correctIndex: 1,
        },
      ]);
      const exact2MbJson = Buffer.from(
        jsonCore +
          ' '.repeat(
            QUESTION_IMPORT_LIMITS.maxBytes -
              Buffer.byteLength(jsonCore, 'utf8'),
          ),
        'utf8',
      );
      expect(exact2MbJson.length).toBe(QUESTION_IMPORT_LIMITS.maxBytes);
      const exactForm = new FormData();
      exactForm.append(
        'file',
        new Blob([exact2MbJson], { type: 'application/json' }),
        'CSC10004.json',
      );
      const exactRes = await sendMultipart(
        `${api}/quizzes/import/preview`,
        'POST',
        exactForm,
      );
      expect(exactRes.status).toBe(200);
      expect(exactRes.body).toMatchObject({
        format: 'json',
        issues: [],
      });
      expect(exactRes.body.questions).toHaveLength(1);
    });
  });
});

describe('Địa chỉ trang tự chơi theo tên quiz (RB-152)', () => {
  it.each([
    ['Cây AVL và cây đỏ-đen', 'cay-avl-va-cay-do-den'],
    ['  CSC10004 · Ôn tập (đợt 2)!  ', 'csc10004-on-tap-dot-2'],
    ['Đồ thị: BFS & DFS', 'do-thi-bfs-dfs'],
    ['???', 'quiz'],
    [
      '33333333-3333-4333-8333-333333333333',
      'quiz-33333333-3333-4333-8333-333333333333',
    ],
    // Dài hơn 60 ký tự thì cắt ở ranh giới từ; một từ dài quá thì cắt giữa từ.
    [
      `${'cấu trúc '.repeat(10)}`,
      'cau-truc-cau-truc-cau-truc-cau-truc-cau-truc-cau-truc-cau',
    ],
    ['a'.repeat(90), 'a'.repeat(60)],
  ])('%s → %s', (title, slug) => expect(publicSlugOf(title)).toBe(slug));

  function setupTx(
    current: { title: string; slug: string | null } | null,
    taken: string[] = [],
  ) {
    const tx = {
      $executeRaw: jest.fn(),
      quiz: {
        findUnique: jest.fn().mockResolvedValue(current),
        findMany: jest.fn().mockResolvedValue(taken.map((slug) => ({ slug }))),
      },
    };
    return tx as unknown as Prisma.TransactionClient;
  }

  it('trùng tên thì lấy số trống nhỏ nhất, không nhầm với tên dài hơn có cùng đầu', async () => {
    const tx = setupTx({ title: 'Cây AVL', slug: null }, [
      'cay-avl',
      'cay-avl-2',
      'cay-avl-nang-cao',
    ]);
    await expect(nextPublicSlug(tx, 'q')).resolves.toEqual({
      slug: 'cay-avl-3',
    });
  });

  it('đã có địa chỉ thì giữ, kể cả khi tên đã đổi', async () => {
    const tx = setupTx({ title: 'Tên mới', slug: 'cay-avl' });
    await expect(nextPublicSlug(tx, 'q')).resolves.toEqual({});
    expect(tx.quiz.findMany).not.toHaveBeenCalled();
  });
});

describe('QuizzesService ảnh trong câu hỏi (RB-155 đến RB-157)', () => {
  const ROOT = quiz().id;
  const REVISION_ID = '66666666-6666-4666-8666-666666666666';
  const media = {
    image: { imageId: IMAGE_A, alt: 'Đề bài' },
    optionImages: [null, null, { imageId: IMAGE_B, alt: 'Cây C' }, null],
  };
  const row = question({ media, options: ['Cây A', 'Cây B', '', 'Cây D'] });
  const owned = {
    image: { ...media.image, ...signedQuestionImage(IMAGE_A) },
    optionImages: [
      null,
      null,
      { ...media.optionImages[2], ...signedQuestionImage(IMAGE_B) },
      null,
    ],
  };
  const file = { buffer: Buffer.from('x'), mimetype: 'image/png', size: 1 };

  describe('uploadImage (TC-03)', () => {
    it('chỉ chủ quiz, tài khoản thường, quiz còn nháp; sai thì không lưu ảnh', async () => {
      const { service, repo, images } = await setup();
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(
        service.uploadImage(OTHER, ROOT, file),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      await expect(
        service.uploadImage(ADMIN, ROOT, file),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
      repo.findById.mockResolvedValue(quiz({ status: 'PUBLISHED' }));
      await expect(service.uploadImage(HA, ROOT, file)).rejects.toMatchObject({
        code: 'VERSION_CONFLICT',
        status: 409,
      });
      expect(images.upload).not.toHaveBeenCalled();
    });

    it('ghi ảnh theo quiz gốc, không ghi gì vào quiz', async () => {
      const { service, repo, images } = await setup();
      const view = { ...owned.image, alt: '' };
      images.upload.mockResolvedValue(view);
      repo.findById.mockResolvedValue(quiz({ status: 'DRAFT' }));
      await expect(service.uploadImage(HA, ROOT, file)).resolves.toBe(view);
      repo.findById.mockResolvedValue(
        quiz({ id: REVISION_ID, status: 'DRAFT', revisionOfId: ROOT }),
      );
      await service.uploadImage(HA, REVISION_ID, file);
      expect(images.upload.mock.calls).toEqual([
        [ROOT, file],
        [ROOT, file],
      ]);
      expect(repo.saveDraft).not.toHaveBeenCalled();
    });
  });

  it('mọi thao tác trả QuizDetail đều kèm ảnh có imageId và URL ký', async () => {
    const { service, repo, covers } = await setup();
    const draft = quiz({ status: 'DRAFT', questions: [row] });
    const published = quiz({ questions: [row], coverImagePath: 'cu.webp' });
    const revision = quiz({
      id: REVISION_ID,
      status: 'DRAFT',
      revisionOfId: ROOT,
      questions: [row],
    });
    covers.signedUrl.mockResolvedValue({ url: 'bia', expiresAt: NOW });
    covers.put.mockResolvedValue('moi.webp');
    repo.saveDraft.mockResolvedValue(draft);
    repo.createDraft.mockResolvedValue(revision);

    repo.findById.mockResolvedValue(draft);
    const results = [
      await service.get(HA, ROOT),
      await service.save(HA, ROOT, {
        title: '',
        description: '',
        version: 1,
        questions: [],
      }),
      await service.publish(HA, ROOT, { visibility: 'PRIVATE' }),
      await service.updateVisibility(HA, ROOT, { visibility: 'PRIVATE' }),
    ];
    repo.findById.mockResolvedValue(published);
    results.push(await service.putCover(HA, ROOT, file));
    results.push(await service.removeCover(HA, ROOT));
    repo.findRevisionOf.mockResolvedValue(null);
    results.push(await service.createRevision(HA, ROOT));
    repo.findRevisionOf.mockResolvedValue(revision);
    results.push(await service.createRevision(HA, ROOT));
    results.push(await service.getRevision(HA, ROOT));
    results.push(await service.publishRevision(HA, ROOT));
    expect(results).toHaveLength(10);
    for (const result of results)
      expect(result.questions[0]).toMatchObject(owned);
  });

  it('kho ký lỗi: chi tiết quiz vẫn có imageId, alt (TC-13)', async () => {
    const { service, repo, images } = await setup();
    images.resolve.mockResolvedValue(new Map());
    repo.findById.mockResolvedValue(quiz({ questions: [row] }));
    const [first] = (await service.get(HA, ROOT)).questions;
    expect(first.image).toMatchObject(media.image);
    expect(first.optionImages?.[2]).toMatchObject(media.optionImages[2] ?? {});
  });

  it('câu không có ảnh: response không có thêm trường (TC-16)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(quiz({ questions: [question()] }));
    const [first] = (await service.get(HA, ROOT)).questions;
    expect(Object.keys(first).sort()).toEqual([
      'correctIndex',
      'explanation',
      'id',
      'options',
      'text',
      'type',
    ]);
  });

  it('save gửi lại nguyên câu của QuizDetail: chỉ lưu imageId, alt', async () => {
    const { service, repo } = await setup();
    const draft = quiz({ status: 'DRAFT', questions: [row] });
    repo.findById.mockResolvedValue(draft);
    repo.saveDraft.mockResolvedValue(draft);
    const { questions } = await service.get(HA, ROOT);
    await service.save(HA, ROOT, {
      title: '',
      description: '',
      version: 1,
      questions,
    });
    expect(repo.saveDraft.mock.calls[0][2].questions[0].media).toEqual(media);
  });

  it('tạo bản sửa và nhân bản đều đưa ảnh của câu xuống repository; chỉ bản sửa kèm quiz gốc (TC-07, TC-08)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(quiz({ questions: [row] }));
    repo.findRevisionOf.mockResolvedValue(null);
    repo.createDraft.mockResolvedValue(quiz({ status: 'DRAFT' }));
    await service.createRevision(HA, ROOT);
    await service.duplicate(HA, ROOT, {});
    const [revision, copy] = repo.createDraft.mock.calls;
    expect(revision[1].questions[0].media).toEqual(media);
    expect(revision[2]).toBe(ROOT);
    // createDraft không có revisionOfId tự tạo bản ghi ảnh mới (test ở describe createDraft: nhân bản ảnh).
    expect(copy[1].questions[0].media).toEqual(media);
    expect(copy).toHaveLength(2);
  });

  describe('điều kiện xuất bản (TC-06)', () => {
    it('lựa chọn trống chữ mà có ảnh thì xuất bản được', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(
        quiz({
          status: 'DRAFT',
          questions: [
            row,
            question({
              ...row,
              type: 'MULTIPLE_CHOICE',
              correctIndex: null,
              details: { correctIndexes: [0, 2] },
            }),
          ],
        }),
      );
      await expect(service.validate(HA, ROOT)).resolves.toEqual({
        valid: true,
        issues: [],
      });
      await service.publish(HA, ROOT, { visibility: 'PRIVATE' });
      expect(repo.publish).toHaveBeenCalled();
    });

    it('lựa chọn trống không có ảnh vẫn lỗi, kể cả khi câu và lựa chọn khác có ảnh', async () => {
      const { service, repo } = await setup();
      for (const bad of [
        question({ ...row, options: ['Cây A', '', '', 'Cây D'] }),
        question({
          media: { image: media.image },
          options: ['Cây A', 'Cây B', '', 'Cây D'],
        }),
      ]) {
        repo.findById.mockResolvedValue(
          quiz({ status: 'DRAFT', questions: [bad] }),
        );
        expect((await service.validate(HA, ROOT)).issues).toEqual([
          expect.objectContaining({ questionIndex: 0, field: 'options' }),
        ]);
      }
    });

    it('ảnh nằm trong chính câu được kiểm tra (tệp nhập) không giúp qua', () => {
      const input = {
        text: 'Cây nào là AVL?',
        options: ['A', 'B', '', 'D'],
        correctIndex: 0,
        optionImages: media.optionImages,
      };
      expect(validateQuestionInput(input, 0)).toHaveLength(1);
      expect(validateQuestionInput(input, 0, media)).toEqual([]);
    });
  });

  it('AI kiểm duyệt không nhận imageId hay mô tả ảnh (RB-99, TC-10)', async () => {
    const { service, repo, moderator } = await setup();
    repo.findById.mockResolvedValue(quiz({ questions: [row] }));
    await service.updateVisibility(HA, ROOT, { visibility: 'PUBLIC' });
    const sent = JSON.stringify(moderator.check.mock.calls);
    expect(sent).toContain('Cây A');
    expect(sent).not.toMatch(/imageId|Đề bài|Cây C/);
    expect(sent).not.toContain(IMAGE_A);
    expect(sent).not.toContain(IMAGE_B);
  });

  describe('nhập câu hỏi từ tệp (TC-09)', () => {
    const upload = (value: unknown) => {
      const buffer = Buffer.from(JSON.stringify(value));
      return {
        buffer,
        size: buffer.length,
        mimetype: 'application/json',
        originalname: 'CSC10004.json',
      };
    };
    const inFile = {
      text: 'Cây nào là AVL?',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
    };
    async function importInto(questions: QuizWithQuestions['questions']) {
      const { service, repo } = await setup();
      const draft = quiz({ status: 'DRAFT', questions });
      repo.findById.mockResolvedValue(draft);
      repo.saveDraft.mockResolvedValue(draft);
      const imports = new QuizImportService(
        new QuestionImportParser(),
        service,
        new QuizzesPolicy(),
      );
      await imports.importIntoQuiz(
        HA,
        ROOT,
        1,
        upload([
          { ...inFile, ...media },
          { ...inFile, media },
        ]),
      );
      return repo.saveDraft.mock.calls[0][2].questions;
    }

    it('bỏ image, optionImages trong tệp; câu đang có giữ ảnh, không lưu URL', async () => {
      const saved = await importInto([row]);
      expect(saved.map((q) => q.media)).toEqual([media, null, null]);
    });

    it('lựa chọn trống trong tệp vẫn báo lỗi dù tệp ghi ảnh cho lựa chọn đó', async () => {
      const preview = await new QuestionImportParser().parse(
        upload([{ ...inFile, ...media, options: ['A', 'B', '', 'D'] }]).buffer,
        'json',
      );
      expect(preview.questions).toEqual([]);
      expect(preview.issues).toEqual([
        expect.objectContaining({ row: 1, field: 'options' }),
      ]);
    });

    it('câu trống mặc định đã gắn ảnh không bị thay; chưa gắn thì vẫn thay', async () => {
      const blank = { text: '', options: ['', '', '', ''], correctIndex: null };
      expect(
        await importInto([
          question({ ...blank, media: { image: media.image } }),
        ]),
      ).toHaveLength(3);
      expect(await importInto([question(blank)])).toHaveLength(2);
    });
  });

  describe('SaveQuizDto (TC-05)', () => {
    const errorsOf = async (patch: object) => {
      const body = {
        title: '',
        description: '',
        version: 1,
        questions: [
          { text: '', options: ['', '', '', ''], correctIndex: null, ...patch },
        ],
      };
      try {
        const dto: SaveQuizDto = await createValidationPipe().transform(body, {
          type: 'body',
          metatype: SaveQuizDto,
        });
        return dto.questions[0];
      } catch (error) {
        expect(error).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
        return (error as AppError).fieldErrors?.map((e) => e.field);
      }
    };
    const ref = { imageId: IMAGE_A, alt: '' };
    const poll = { type: 'POLL', options: ['CSC10001', 'CSC10004'] };

    it.each([
      ['3 phần tử', { optionImages: [null, null, null] }, 'optionImages'],
      ['5 phần tử', { optionImages: Array(5).fill(null) }, 'optionImages'],
      [
        'sai dạng câu',
        { ...poll, optionImages: [ref, null, null, null] },
        'optionImages',
      ],
      ['không phải mảng', { optionImages: ref }, 'optionImages'],
      [
        'phần tử là chuỗi',
        { optionImages: [IMAGE_A, null, null, null] },
        'optionImages[0]',
      ],
      [
        'mảng lồng nhau',
        { optionImages: [[], null, null, null] },
        'optionImages',
      ],
      ['image là mảng', { image: [] }, 'image'],
      ['image là chuỗi', { image: IMAGE_A }, 'image'],
      ['thiếu alt', { image: { imageId: IMAGE_A } }, 'image.alt'],
      ['id sai dạng', { image: { imageId: 'x', alt: '' } }, 'image.imageId'],
      [
        'alt 201 ký tự',
        { image: { ...ref, alt: 'a'.repeat(201) } },
        'image.alt',
      ],
      [
        'alt lựa chọn 201 ký tự',
        { optionImages: [null, { ...ref, alt: 'a'.repeat(201) }, null, null] },
        'optionImages[1].alt',
      ],
      [
        'gửi kèm URL',
        { image: { ...ref, url: 'https://storage.test/a.webp' } },
        'image.url',
      ],
    ])('%s: 400 đúng trường', async (_label, patch, field) => {
      expect(await errorsOf(patch)).toContain(`questions[0].${field}`);
    });

    it('nhận alt 200 ký tự kèm khoảng trắng, phần tử null, và null ở mọi dạng câu', async () => {
      const alt = 'a'.repeat(200);
      expect(
        await errorsOf({
          image: { ...ref, alt: `  ${alt}  ` },
          optionImages: [null, ref, null, null],
        }),
      ).toMatchObject({
        image: { ...ref, alt },
        optionImages: [undefined, ref, undefined, undefined],
      });
      for (const type of QUESTION_TYPES)
        expect(
          await errorsOf({
            type,
            ...(type === 'POLL' ? poll : {}),
            image: type === 'POLL' ? ref : null,
            optionImages: null,
          }),
        ).toMatchObject({ type, optionImages: null });
    });
  });
});
