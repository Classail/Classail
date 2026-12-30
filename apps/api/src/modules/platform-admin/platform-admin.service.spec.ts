import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { EVENTS } from '../../common/events';
import { createValidationPipe } from '../../common/http/validation-pipe';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QuestionImagesService } from '../question-images/question-images.service';
import { AuditLogQueryDto, PlatformDecisionDto } from './platform-admin.dto';
import { PlatformAdminPrismaRepository } from './platform-admin.prisma-repository';
import {
  PLATFORM_ADMIN_REPOSITORY,
  type ModerationWithQuiz,
  type PlatformAdminRepository,
  type PlatformQuizRecord,
} from './platform-admin.repository';
import { PlatformAdminService } from './platform-admin.service';

// F52: quản trị nền tảng (RB-98). Repository giả, không cần database.

const NOW = new Date('2026-11-23T09:00:00.000Z');
const OPS: AuthUser = {
  kind: 'REGULAR',
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'ops@hcmus.edu.vn',
  name: 'Vận hành HCMUS',
  activeOrgId: null,
  memberships: [],
  isPlatformAdmin: true,
};
const ORG_ADMIN: AuthUser = {
  ...OPS,
  kind: 'ORG_ADMIN',
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  isPlatformAdmin: false,
  memberships: [
    { orgId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', role: 'ADMIN' },
  ],
};
const OWNER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const QUIZ_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const MOD_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

const baseQuiz = {
  id: QUIZ_ID,
  ownerId: OWNER_ID,
  title: 'Ôn tập CSC10004',
  description: '',
  status: 'PUBLISHED' as const,
  visibility: 'PENDING_REVIEW' as const,
  plays: 0,
  version: 4,
  revisionOfId: null,
  publishedAt: NOW,
  publicHiddenAt: null,
  coverImagePath: null,
  slug: null,
  createdAt: NOW,
  updatedAt: NOW,
};

/** Quiz kèm ngôn ngữ của chủ quiz, như findModeration trả về. */
const modQuiz = { ...baseQuiz, owner: { locale: 'VI' as const } };

const moderation = (
  patch: Partial<ModerationWithQuiz> = {},
): ModerationWithQuiz => ({
  id: MOD_ID,
  quizId: QUIZ_ID,
  quizVersion: 4,
  trigger: 'MAKE_PUBLIC',
  verdict: 'SUSPICIOUS',
  categories: ['HATE'],
  aiReason: 'Câu 2 xúc phạm một nhóm người.',
  aiModel: 'gemini-test',
  checkedAt: NOW,
  status: 'PENDING',
  decidedById: null,
  decidedAt: null,
  decisionReason: null,
  createdAt: NOW,
  quiz: modQuiz,
  ...patch,
});

const record = (
  patch: Partial<PlatformQuizRecord> = {},
): PlatformQuizRecord => ({
  ...baseQuiz,
  owner: { id: OWNER_ID, name: 'Nguyễn Thu Hà', locale: 'VI' },
  questions: [],
  moderations: [],
  reports: [],
  ...patch,
});

const signedImage = (id: string) => ({
  url: `https://kho.test/question-images/${id.slice(0, 4)}.webp?token=t`,
  urlExpiresAt: '2026-11-23T13:00:00.000Z',
  width: 1600,
  height: 900,
});

async function setup() {
  const repo: jest.Mocked<PlatformAdminRepository> = {
    listPendingModerations: jest
      .fn()
      .mockResolvedValue({ items: [], total: 0 }),
    listReportQueue: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    findQuiz: jest.fn().mockResolvedValue(record()),
    findModeration: jest.fn().mockResolvedValue(moderation()),
    approve: jest.fn(),
    reject: jest.fn(),
    hide: jest.fn().mockResolvedValue(true),
    unhide: jest.fn().mockResolvedValue(true),
    dismissReports: jest.fn().mockResolvedValue(2),
    listAuditLogs: jest.fn().mockResolvedValue({ items: [], total: 0 }),
  };
  const events = { emit: jest.fn() };
  const images = {
    resolve: jest.fn(
      async (ids: string[]) => new Map(ids.map((id) => [id, signedImage(id)])),
    ),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      PlatformAdminService,
      { provide: PLATFORM_ADMIN_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
      { provide: QuestionImagesService, useValue: images },
    ],
  }).compile();
  return { service: moduleRef.get(PlatformAdminService), repo, events, images };
}

describe('PlatformAdminService (F52, RB-98)', () => {
  it('quản trị tổ chức và tài khoản thường không thấy hai hàng chờ (Q15)', async () => {
    const { service, repo } = await setup();
    for (const call of [
      () => service.moderationQueue(ORG_ADMIN, {}),
      () => service.reportQueue(ORG_ADMIN, {}),
      () => service.getQuiz(ORG_ADMIN, QUIZ_ID),
      () => service.approve(ORG_ADMIN, MOD_ID),
      () => service.reject(ORG_ADMIN, MOD_ID, { reason: 'x' }),
      () => service.hide(ORG_ADMIN, QUIZ_ID, { reason: 'x' }),
      () => service.unhide(ORG_ADMIN, QUIZ_ID),
      () => service.dismissReports(ORG_ADMIN, QUIZ_ID),
    ])
      await expect(call()).rejects.toMatchObject({
        code: 'PLATFORM_ADMIN_ONLY',
      });
    expect(repo.listPendingModerations).not.toHaveBeenCalled();
    expect(repo.findModeration).not.toHaveBeenCalled();
  });

  it('hàng chờ duyệt phân trang và trả lý do của AI', async () => {
    const { service, repo } = await setup();
    repo.listPendingModerations.mockResolvedValue({
      items: [
        {
          ...moderation(),
          quiz: {
            ...baseQuiz,
            owner: { name: 'Nguyễn Thu Hà' },
            _count: { questions: 5 },
          },
        },
      ],
      total: 1,
    });
    const page = await service.moderationQueue(OPS, { page: 1, pageSize: 10 });
    expect(repo.listPendingModerations).toHaveBeenCalledWith(0, 10);
    expect(page.data[0]).toMatchObject({
      moderationId: MOD_ID,
      ownerName: 'Nguyễn Thu Hà',
      categories: ['HATE'],
      aiReason: 'Câu 2 xúc phạm một nhóm người.',
      questionCount: 5,
    });
  });

  it('hàng báo cáo gộp số báo cáo theo lý do', async () => {
    const { service, repo } = await setup();
    repo.listReportQueue.mockResolvedValue({
      items: [
        {
          quiz: { ...baseQuiz, owner: { name: 'Nguyễn Thu Hà' } },
          reports: [
            { reason: 'SPAM', createdAt: NOW },
            { reason: 'SPAM', createdAt: NOW },
            { reason: 'INAPPROPRIATE', createdAt: NOW },
          ],
        },
      ],
      total: 1,
    });
    const page = await service.reportQueue(OPS, {});
    expect(page.data[0]).toMatchObject({
      openReports: 3,
      reasons: { SPAM: 2, INAPPROPRIATE: 1 },
      hidden: false,
    });
  });

  it('duyệt lần kiểm MAKE_PUBLIC: quiz sang PUBLIC, báo chủ quiz, ghi nhật ký', async () => {
    const { service, repo, events } = await setup();
    await service.approve(OPS, MOD_ID);
    expect(repo.approve).toHaveBeenCalledWith(
      expect.objectContaining({
        moderationId: MOD_ID,
        quizId: QUIZ_ID,
        quizVersion: 4,
        publish: true,
        adminId: OPS.id,
        at: NOW,
        notice: expect.objectContaining({ accountId: OWNER_ID }),
      }),
    );
    expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
      actorId: OPS.id,
      action: 'quiz.moderation_approve',
      targetId: QUIZ_ID,
      orgId: null,
    });
  });

  it('duyệt lần kiểm REVISION: quiz đang công khai, không đổi visibility', async () => {
    const { service, repo } = await setup();
    repo.findModeration.mockResolvedValue(
      moderation({
        trigger: 'REVISION',
        quiz: { ...modQuiz, visibility: 'PUBLIC' },
      }),
    );
    await service.approve(OPS, MOD_ID);
    expect(repo.approve).toHaveBeenCalledWith(
      expect.objectContaining({ publish: false }),
    );
  });

  it('nội dung đã đổi hay chủ quiz đã tắt Công khai thì MODERATION_OUTDATED', async () => {
    const { service, repo } = await setup();
    repo.findModeration.mockResolvedValueOnce(
      moderation({ quiz: { ...modQuiz, version: 5 } }),
    );
    await expect(service.approve(OPS, MOD_ID)).rejects.toMatchObject({
      code: 'MODERATION_OUTDATED',
    });
    repo.findModeration.mockResolvedValueOnce(
      moderation({ quiz: { ...modQuiz, visibility: 'PRIVATE' } }),
    );
    await expect(service.approve(OPS, MOD_ID)).rejects.toMatchObject({
      code: 'MODERATION_OUTDATED',
    });
    expect(repo.approve).not.toHaveBeenCalled();
  });

  it('lần kiểm đã quyết định thì MODERATION_ALREADY_DECIDED, không có thì MODERATION_NOT_FOUND', async () => {
    const { service, repo } = await setup();
    repo.findModeration.mockResolvedValueOnce(
      moderation({ status: 'APPROVED' }),
    );
    await expect(
      service.reject(OPS, MOD_ID, { reason: 'Thù ghét' }),
    ).rejects.toMatchObject({ code: 'MODERATION_ALREADY_DECIDED' });
    repo.findModeration.mockResolvedValueOnce(null);
    await expect(service.approve(OPS, MOD_ID)).rejects.toMatchObject({
      code: 'MODERATION_NOT_FOUND',
    });
  });

  it('hai quản trị quyết định cùng lúc: lỗi ghi có điều kiện từ repository đi thẳng ra, không ghi nhật ký', async () => {
    const { service, repo, events } = await setup();
    repo.approve.mockRejectedValue(
      new AppError('MODERATION_ALREADY_DECIDED', 'Đã xử lý.'),
    );
    await expect(service.approve(OPS, MOD_ID)).rejects.toMatchObject({
      code: 'MODERATION_ALREADY_DECIDED',
    });
    repo.hide.mockRejectedValue(new AppError('VERSION_CONFLICT', 'Đã ẩn.'));
    await expect(
      service.hide(OPS, QUIZ_ID, { reason: 'Spam quảng cáo' }),
    ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('từ chối: quiz về riêng tư, chủ quiz nhận lý do (AC-38)', async () => {
    const { service, repo } = await setup();
    await service.reject(OPS, MOD_ID, {
      reason: 'Câu 2 có nội dung thù ghét.',
    });
    expect(repo.reject).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'Câu 2 có nội dung thù ghét.',
        notice: expect.objectContaining({
          accountId: OWNER_ID,
          text: expect.stringContaining('Câu 2 có nội dung thù ghét.'),
        }),
      }),
    );
  });

  it('thông báo gửi chủ quiz theo ngôn ngữ của chủ quiz; lý do giữ nguyên văn', async () => {
    const { service, repo } = await setup();
    const reason = 'Câu 2 có nội dung thù ghét.';
    await service.reject(OPS, MOD_ID, { reason });
    expect(repo.reject).toHaveBeenLastCalledWith(
      expect.objectContaining({
        notice: {
          accountId: OWNER_ID,
          title: 'Quiz chưa được công khai',
          text: `Quiz "Ôn tập CSC10004" chưa được công khai. Lý do: ${reason}`,
        },
      }),
    );

    const en = { ...modQuiz, owner: { locale: 'EN' as const } };
    repo.findModeration.mockResolvedValue(moderation({ quiz: en }));
    await service.reject(OPS, MOD_ID, { reason });
    expect(repo.reject).toHaveBeenLastCalledWith(
      expect.objectContaining({
        notice: {
          accountId: OWNER_ID,
          title: 'Quiz not made public',
          text: `Quiz "Ôn tập CSC10004" was not made public. Reason: ${reason}`,
        },
      }),
    );
    await service.approve(OPS, MOD_ID);
    expect(repo.approve).toHaveBeenLastCalledWith(
      expect.objectContaining({
        notice: expect.objectContaining({ title: 'Quiz approved' }),
      }),
    );

    repo.findQuiz.mockResolvedValue(
      record({ owner: { id: OWNER_ID, name: 'Nguyễn Thu Hà', locale: 'EN' } }),
    );
    await service.hide(OPS, QUIZ_ID, { reason: 'Spam quảng cáo' });
    expect(repo.hide).toHaveBeenLastCalledWith(
      expect.objectContaining({
        notice: expect.objectContaining({
          title: 'Quiz hidden from public pages',
          text: expect.stringMatching(/Reason: Spam quảng cáo$/),
        }),
      }),
    );
    repo.findQuiz.mockResolvedValue(
      record({
        publicHiddenAt: NOW,
        owner: { id: OWNER_ID, name: 'Nguyễn Thu Hà', locale: 'EN' },
      }),
    );
    await service.unhide(OPS, QUIZ_ID);
    expect(repo.unhide).toHaveBeenLastCalledWith(
      expect.objectContaining({
        notice: expect.objectContaining({ title: 'Quiz unhidden' }),
      }),
    );
  });

  it('ẩn quiz: ghi nhật ký quiz.public_hide; đã ẩn thì không ghi lại', async () => {
    const { service, repo, events } = await setup();
    await service.hide(OPS, QUIZ_ID, { reason: 'Spam quảng cáo' });
    expect(repo.hide).toHaveBeenCalledWith(
      expect.objectContaining({ quizId: QUIZ_ID, at: NOW }),
    );
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({ action: 'quiz.public_hide' }),
    );
    repo.hide.mockClear();
    repo.findQuiz.mockResolvedValue(record({ publicHiddenAt: NOW }));
    await service.hide(OPS, QUIZ_ID, { reason: 'Spam quảng cáo' });
    expect(repo.hide).not.toHaveBeenCalled();
  });

  it('ẩn, bỏ ẩn ghi một dòng lịch sử kiểm duyệt: người làm, giờ, lý do, phiên bản quiz (RB-68)', async () => {
    const { service, repo } = await setup();
    await service.hide(OPS, QUIZ_ID, { reason: 'Spam quảng cáo' });
    expect(repo.hide).toHaveBeenCalledWith(
      expect.objectContaining({
        quizId: QUIZ_ID,
        quizVersion: 4,
        adminId: OPS.id,
        reason: 'Spam quảng cáo',
        at: NOW,
      }),
    );
    repo.findQuiz.mockResolvedValue(record({ publicHiddenAt: NOW }));
    await service.unhide(OPS, QUIZ_ID);
    expect(repo.unhide).toHaveBeenCalledWith(
      expect.objectContaining({
        quizId: QUIZ_ID,
        quizVersion: 4,
        adminId: OPS.id,
        at: NOW,
      }),
    );
  });

  it('bỏ ẩn chỉ khi đang ẩn; bỏ qua báo cáo ghi nhật ký khi có báo cáo', async () => {
    const { service, repo, events } = await setup();
    await service.unhide(OPS, QUIZ_ID);
    expect(repo.unhide).not.toHaveBeenCalled();
    repo.findQuiz.mockResolvedValue(record({ publicHiddenAt: NOW }));
    await service.unhide(OPS, QUIZ_ID);
    expect(repo.unhide).toHaveBeenCalled();
    await service.dismissReports(OPS, QUIZ_ID);
    expect(repo.dismissReports).toHaveBeenCalledWith(QUIZ_ID, NOW);
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.auditAction,
      expect.objectContaining({ action: 'quiz.reports_dismiss' }),
    );
  });

  it('mọi thao tác trả PlatformQuizView kèm ảnh có imageId và URL ký, ký một lượt mỗi lần; câu không ảnh giữ dạng cũ (SCRUM-178)', async () => {
    const { service, repo, images } = await setup();
    const [first, second] = [
      '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    ];
    const media = {
      image: { imageId: first, alt: 'Đề bài' },
      optionImages: [null, { imageId: second, alt: '' }, null, null],
    };
    const row = {
      id: 'q-1',
      quizId: QUIZ_ID,
      position: 0,
      type: 'SINGLE_CHOICE' as const,
      text: 'Cây nào là cây AVL?',
      options: ['Cây A', '', 'Cây C', 'Cây D'],
      correctIndex: 1,
      details: null,
      explanation: null,
      media,
    };
    repo.findQuiz.mockResolvedValue(
      record({ questions: [row, { ...row, id: 'q-2', media: null }] }),
    );
    const views = [
      await service.getQuiz(OPS, QUIZ_ID),
      await service.approve(OPS, MOD_ID),
      await service.reject(OPS, MOD_ID, { reason: 'x' }),
      await service.hide(OPS, QUIZ_ID, { reason: 'x' }),
      await service.unhide(OPS, QUIZ_ID),
      await service.dismissReports(OPS, QUIZ_ID),
    ];
    for (const { questions } of views) {
      expect(questions[0]).toMatchObject({
        image: { ...media.image, ...signedImage(first) },
        optionImages: [
          null,
          { imageId: second, alt: '', ...signedImage(second) },
          null,
          null,
        ],
      });
      expect(questions[1]).not.toHaveProperty('image');
      expect(questions[1]).not.toHaveProperty('optionImages');
    }
    expect(images.resolve.mock.calls).toEqual(
      views.map(() => [[first, second]]),
    );
  });

  describe('hai quản trị cùng thao tác (SCRUM-287)', () => {
    it('duyệt gửi kèm phiên bản nội dung đã kiểm để repository ghi có điều kiện', async () => {
      const { service, repo } = await setup();
      await service.approve(OPS, MOD_ID);
      expect(repo.approve).toHaveBeenCalledWith(
        expect.objectContaining({ quizVersion: 4, publish: true }),
      );
    });

    it.each(['MODERATION_ALREADY_DECIDED', 'MODERATION_OUTDATED'] as const)(
      'repository báo %s lúc ghi thì trả 409, không ghi nhật ký thao tác',
      async (code) => {
        const { service, repo, events } = await setup();
        repo.approve.mockRejectedValue(new AppError(code, 'x'));
        await expect(service.approve(OPS, MOD_ID)).rejects.toMatchObject({
          code,
          status: 409,
        });
        repo.reject.mockRejectedValue(
          new AppError('MODERATION_ALREADY_DECIDED', 'x'),
        );
        await expect(
          service.reject(OPS, MOD_ID, { reason: 'Thù ghét' }),
        ).rejects.toMatchObject({ code: 'MODERATION_ALREADY_DECIDED' });
        expect(events.emit).not.toHaveBeenCalled();
      },
    );

    it('quản trị khác vừa ẩn trong lúc xử lý: không ghi nhật ký lần hai', async () => {
      const { service, repo, events } = await setup();
      repo.hide.mockResolvedValue(false);
      await service.hide(OPS, QUIZ_ID, { reason: 'Spam quảng cáo' });
      expect(repo.hide).toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('quản trị khác vừa bỏ ẩn trong lúc xử lý: không ghi nhật ký lần hai', async () => {
      const { service, repo, events } = await setup();
      repo.findQuiz.mockResolvedValue(record({ publicHiddenAt: NOW }));
      repo.unhide.mockResolvedValue(false);
      await service.unhide(OPS, QUIZ_ID);
      expect(repo.unhide).toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  it('quiz không tồn tại thì QUIZ_NOT_FOUND', async () => {
    const { service, repo } = await setup();
    repo.findQuiz.mockResolvedValue(null);
    await expect(service.getQuiz(OPS, QUIZ_ID)).rejects.toMatchObject({
      code: 'QUIZ_NOT_FOUND',
    });
  });

  it('lý do từ chối, ẩn không được trống, tối đa 500 ký tự, báo lỗi tiếng Việt', async () => {
    const pipe = createValidationPipe();
    const run = (reason: unknown) =>
      pipe.transform(
        { reason },
        { type: 'body', metatype: PlatformDecisionDto },
      );
    await expect(run('   ')).rejects.toBeDefined();
    await expect(run('a'.repeat(501))).rejects.toBeDefined();
    await expect(run('  Spam  ')).resolves.toMatchObject({ reason: 'Spam' });
  });

  describe('auditLogs (RB-69)', () => {
    const ORG_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const row = {
      id: '99999999-9999-4999-8999-999999999999',
      actorId: OPS.id,
      action: 'org.member_remove',
      targetId: OWNER_ID,
      orgId: ORG_ID,
      at: NOW,
    };

    it('quản trị tổ chức và tài khoản thường nhận PLATFORM_ADMIN_ONLY', async () => {
      const { service, repo } = await setup();
      for (const user of [ORG_ADMIN, { ...ORG_ADMIN, memberships: [] }])
        await expect(service.auditLogs(user, {})).rejects.toMatchObject({
          code: 'PLATFORM_ADMIN_ONLY',
        });
      expect(repo.listAuditLogs).not.toHaveBeenCalled();
    });

    it('chuyển bộ lọc hành động, tổ chức, khoảng thời gian và phân trang xuống repository', async () => {
      const { service, repo } = await setup();
      await service.auditLogs(OPS, {
        action: 'org.member_remove',
        orgId: ORG_ID,
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-04T00:00:00.000Z',
        page: 3,
        pageSize: 10,
      });
      expect(repo.listAuditLogs).toHaveBeenCalledWith({
        action: 'org.member_remove',
        orgId: ORG_ID,
        from: new Date('2026-12-01T00:00:00.000Z'),
        to: new Date('2026-12-04T00:00:00.000Z'),
        skip: 20,
        take: 10,
      });
    });

    it('không lọc gì thì chỉ phân trang mặc định', async () => {
      const { service, repo } = await setup();
      await service.auditLogs(OPS, {});
      expect(repo.listAuditLogs).toHaveBeenCalledWith({
        action: undefined,
        orgId: undefined,
        from: undefined,
        to: undefined,
        skip: 0,
        take: 20,
      });
    });

    it('from không trước to thì VALIDATION_FAILED, không đọc database', async () => {
      const { service, repo } = await setup();
      await expect(
        service.auditLogs(OPS, {
          from: '2026-12-04T00:00:00.000Z',
          to: '2026-12-01T00:00:00.000Z',
        }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
        fieldErrors: [expect.objectContaining({ field: 'to' })],
      });
      expect(repo.listAuditLogs).not.toHaveBeenCalled();
    });

    it('mỗi dòng chỉ có id, hành động, thời điểm; không có email, tên (RB-69)', async () => {
      const { service, repo } = await setup();
      repo.listAuditLogs.mockResolvedValue({ items: [row], total: 41 });
      const res = await service.auditLogs(OPS, { page: 2 });
      expect(res.meta).toEqual({ page: 2, pageSize: 20, total: 41 });
      expect(res.data).toEqual([
        {
          id: row.id,
          actorId: OPS.id,
          action: 'org.member_remove',
          targetId: OWNER_ID,
          orgId: ORG_ID,
          at: NOW.toISOString(),
        },
      ]);
      expect(Object.keys(res.data[0]).sort()).toEqual(
        ['action', 'actorId', 'at', 'id', 'orgId', 'targetId'].sort(),
      );
    });

    it('DTO chặn hành động lạ, id tổ chức sai và thời điểm sai định dạng', async () => {
      const pipe = createValidationPipe();
      const run = (query: Record<string, unknown>) =>
        pipe.transform(query, { type: 'query', metatype: AuditLogQueryDto });
      await expect(run({ action: 'drop.table' })).rejects.toBeDefined();
      await expect(run({ orgId: 'khong-phai-uuid' })).rejects.toBeDefined();
      await expect(run({ from: 'hôm qua' })).rejects.toBeDefined();
      await expect(
        run({ action: 'quiz.public_hide', orgId: ORG_ID, page: '2' }),
      ).resolves.toMatchObject({ action: 'quiz.public_hide', page: 2 });
    });
  });
});

// Lệnh ghi có điều kiện qua giao dịch giả (SCRUM-287); mock không chứng minh hoàn tác trên Postgres thật.
describe('PlatformAdminPrismaRepository: ghi có điều kiện', () => {
  function setupTx() {
    const tx = {
      quizModeration: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
      },
      $executeRaw: jest.fn(),
      quiz: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ title: 'Cây AVL', slug: null }),
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
      },
      quizReport: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      notification: { create: jest.fn() },
    };
    const db = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
      quizReport: { groupBy: jest.fn() },
      quiz: { findMany: jest.fn().mockResolvedValue([]) },
    };
    return {
      repo: new PlatformAdminPrismaRepository({
        db,
      } as unknown as PrismaService),
      tx,
      db,
    };
  }
  const notice = { accountId: OWNER_ID, title: 't', text: 'x' };
  const approveInput = {
    moderationId: MOD_ID,
    quizId: QUIZ_ID,
    quizVersion: 4,
    publish: true,
    adminId: OPS.id,
    at: NOW,
    notice,
  };

  it('duyệt chỉ chốt lần kiểm còn PENDING và quiz còn chờ duyệt, đúng phiên bản, chưa bị ẩn', async () => {
    const { repo, tx } = setupTx();
    await repo.approve(approveInput);
    expect(tx.quizModeration.updateMany).toHaveBeenCalledWith({
      where: { id: MOD_ID, status: 'PENDING' },
      data: { status: 'APPROVED', decidedById: OPS.id, decidedAt: NOW },
    });
    expect(tx.quiz.updateMany).toHaveBeenCalledWith({
      where: {
        id: QUIZ_ID,
        visibility: 'PENDING_REVIEW',
        version: 4,
        publicHiddenAt: null,
      },
      data: { visibility: 'PUBLIC', slug: 'cay-avl' },
    });
    expect(tx.notification.create).toHaveBeenCalled();
  });

  it('quản trị khác vừa quyết định: duyệt ném MODERATION_ALREADY_DECIDED, không đổi quiz, không báo chủ quiz', async () => {
    const { repo, tx } = setupTx();
    tx.quizModeration.updateMany.mockResolvedValue({ count: 0 });
    await expect(repo.approve(approveInput)).rejects.toMatchObject({
      code: 'MODERATION_ALREADY_DECIDED',
    });
    expect(tx.quiz.updateMany).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  it('quiz vừa đổi trước khi ghi: duyệt ném MODERATION_OUTDATED, không báo chủ quiz', async () => {
    const { repo, tx } = setupTx();
    tx.quiz.updateMany.mockResolvedValue({ count: 0 });
    await expect(repo.approve(approveInput)).rejects.toMatchObject({
      code: 'MODERATION_OUTDATED',
    });
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  it('duyệt REVISION không đổi quiz', async () => {
    const { repo, tx } = setupTx();
    await repo.approve({ ...approveInput, publish: false });
    expect(tx.quiz.updateMany).not.toHaveBeenCalled();
    expect(tx.notification.create).toHaveBeenCalled();
  });

  it('quản trị khác vừa quyết định: từ chối ném MODERATION_ALREADY_DECIDED, quiz giữ nguyên', async () => {
    const { repo, tx } = setupTx();
    tx.quizModeration.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repo.reject({
        moderationId: MOD_ID,
        quizId: QUIZ_ID,
        reason: 'Thù ghét',
        adminId: OPS.id,
        at: NOW,
        notice,
      }),
    ).rejects.toMatchObject({ code: 'MODERATION_ALREADY_DECIDED' });
    expect(tx.quizModeration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: MOD_ID, status: 'PENDING' } }),
    );
    expect(tx.quiz.update).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  it('ẩn chỉ ghi khi quiz chưa bị ẩn; đã bị ẩn thì trả false, không thêm lịch sử, không báo chủ quiz', async () => {
    const { repo, tx } = setupTx();
    const input = {
      quizId: QUIZ_ID,
      quizVersion: 4,
      adminId: OPS.id,
      reason: 'Spam quảng cáo',
      at: NOW,
      notice,
    };
    await expect(repo.hide(input)).resolves.toBe(true);
    expect(tx.quiz.updateMany).toHaveBeenCalledWith({
      where: { id: QUIZ_ID, publicHiddenAt: null },
      data: { publicHiddenAt: NOW, visibility: 'PRIVATE' },
    });
    tx.quizModeration.create.mockClear();
    tx.notification.create.mockClear();
    tx.quiz.updateMany.mockResolvedValue({ count: 0 });
    await expect(repo.hide(input)).resolves.toBe(false);
    expect(tx.quizModeration.create).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  it('bỏ ẩn chỉ ghi khi quiz còn bị ẩn; không còn thì trả false, không thêm lịch sử', async () => {
    const { repo, tx } = setupTx();
    const input = {
      quizId: QUIZ_ID,
      quizVersion: 4,
      adminId: OPS.id,
      at: NOW,
      notice,
    };
    await expect(repo.unhide(input)).resolves.toBe(true);
    expect(tx.quiz.updateMany).toHaveBeenCalledWith({
      where: { id: QUIZ_ID, publicHiddenAt: { not: null } },
      data: { publicHiddenAt: null },
    });
    tx.quizModeration.create.mockClear();
    tx.quiz.updateMany.mockResolvedValue({ count: 0 });
    await expect(repo.unhide(input)).resolves.toBe(false);
    expect(tx.quizModeration.create).not.toHaveBeenCalled();
    expect(tx.notification.create).toHaveBeenCalledTimes(1);
  });

  it('hàng báo cáo gom, xếp và cắt trang ở database; tổng là số quiz khác nhau', async () => {
    const { db, repo } = setupTx();
    const other = '0e000000-0000-4000-8000-000000000002';
    db.quizReport.groupBy
      .mockResolvedValueOnce([
        { quizId: other, _count: { quizId: 3 }, _max: { createdAt: NOW } },
      ])
      .mockResolvedValueOnce([{ quizId: QUIZ_ID }, { quizId: other }]);
    db.quiz.findMany.mockResolvedValue([
      {
        ...baseQuiz,
        id: other,
        owner: { name: 'Nguyễn Thu Hà' },
        reports: [{ reason: 'SPAM', createdAt: NOW }],
      },
    ]);
    const res = await repo.listReportQueue(1, 1);
    expect(res.total).toBe(2);
    expect(res.items).toEqual([
      {
        quiz: expect.objectContaining({ id: other }),
        reports: [{ reason: 'SPAM', createdAt: NOW }],
      },
    ]);
    expect(db.quizReport.groupBy.mock.calls[0][0]).toMatchObject({
      by: ['quizId'],
      where: { resolvedAt: null },
      orderBy: [
        { _count: { quizId: 'desc' } },
        { _max: { createdAt: 'desc' } },
        { quizId: 'asc' },
      ],
      skip: 1,
      take: 1,
    });
    expect(db.quizReport.groupBy.mock.calls[1][0]).toEqual({
      by: ['quizId'],
      where: { resolvedAt: null },
    });
  });
});
