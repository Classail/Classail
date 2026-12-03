import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { EVENTS } from '../../common/events';
import { createValidationPipe } from '../../common/http/validation-pipe';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlatformDecisionDto } from './platform-admin.dto';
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
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'ops@hcmus.edu.vn',
  name: 'Vận hành HCMUS',
  activeOrgId: null,
  memberships: [],
  isPlatformAdmin: true,
};
const ORG_ADMIN: AuthUser = {
  ...OPS,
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
    hide: jest.fn(),
    unhide: jest.fn(),
    dismissReports: jest.fn().mockResolvedValue(2),
  };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      PlatformAdminService,
      { provide: PLATFORM_ADMIN_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  return { service: moduleRef.get(PlatformAdminService), repo, events };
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
});
