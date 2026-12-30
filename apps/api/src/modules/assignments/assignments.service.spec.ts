import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate, validateSync } from 'class-validator';
import type {
  AnyQuestionSnapshot,
  QuestionSnapshot,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { Prisma } from '../../generated/prisma/client';
import { EVENTS } from '../../common/events';
import { assertTransition, canTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import { QuestionImagesService } from '../question-images/question-images.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  scoreAnswers,
  toQuestionsForPlayer,
  toRecipientProgress,
} from './assignments.mapper';
import { SaveAnswerDto, UpdateAssignmentDto } from './assignments.dto';
import { AssignmentsPolicy } from './assignments.policy';
import { AssignmentsPrismaRepository } from './assignments.prisma-repository';
import {
  ASSIGNMENTS_REPOSITORY,
  type AssignmentRecord,
  type AssignmentWithProgress,
  type AttemptProgress,
  type AttemptWithAnswers,
  type AssignmentsRepository,
  type MyAssignmentItem,
} from './assignments.repository';
import {
  ASSIGNMENT_TRANSITIONS,
  ATTEMPT_TRANSITIONS,
  AssignmentsService,
} from './assignments.service';

// Mẫu unit test cho service: repository và events là đối tượng giả (jest.fn), policy thật, giờ cố định.
// Mỗi quy tắc nghiệp vụ quan trọng đều có unit test với repository giả.

const ORG = '00000000-0000-4000-8000-000000000001';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG,
  memberships: [{ orgId: ORG, role: 'TEACHER' }],
};
const MINH: AuthUser = {
  kind: 'REGULAR',
  id: '22222222-2222-4222-8222-222222222222',
  email: 'minh.tran@hcmus.edu.vn',
  name: 'Trần Minh',
  activeOrgId: ORG,
  memberships: [{ orgId: ORG, role: 'LEARNER' }],
};
const NOW = new Date('2026-11-07T08:00:00.000Z');

const SNAPSHOT: QuestionSnapshot[] = [
  {
    text: 'Cây AVL cân bằng theo tiêu chí nào?',
    options: [
      'Chiều cao hai cây con lệch nhau tối đa 1',
      'Số nút hai cây con bằng nhau',
      'Mọi lá cùng độ sâu',
      'Nút gốc luôn màu đen',
    ],
    correctIndex: 0,
  },
];

/** Kết quả đổi imageId thành URL của QuestionImagesService giả: mỗi ảnh một URL riêng để kiểm đúng vị trí. */
const resolvedImage = (id: string) => ({
  url: `https://anh.test/${id}.webp?token=ky`,
  urlExpiresAt: '2026-11-07T12:00:00.000Z',
  width: 1600,
  height: 900,
});

/** Thực thi `fn` và trả lỗi nó ném (undefined nếu không ném). */
function thrownBy(fn: () => void): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

async function setup() {
  const repo: jest.Mocked<AssignmentsRepository> = {
    findQuizForSnapshot: jest.fn(),
    findClassWithRoster: jest.fn(),
    create: jest.fn(),
    listByOwner: jest.fn(),
    findById: jest.fn(),
    findWithProgress: jest.fn(),
    closeWithAttempts: jest.fn(),
    listForRecipient: jest.fn(),
    findRecipient: jest.fn(),
    findAttemptOf: jest.fn(),
    startAttempt: jest.fn(),
    findAttemptById: jest.fn(),
    saveAnswerIfVersion: jest.fn(),
    setCurrentIndex: jest.fn(),
    submitIfInProgress: jest.fn(),
    updateSettings: jest.fn(),
    updateSnapshot: jest.fn(),
    listQuestionAnswers: jest.fn().mockResolvedValue([]),
    closeAttemptIfExpired: jest.fn(),
    recordViolation: jest.fn(),
  };
  // Gói của tổ chức (F69): mặc định cho tạo; test hạn mức đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
    requireAccountFeature: jest.fn().mockResolvedValue(undefined),
    assertCanCreate: jest.fn().mockResolvedValue(undefined),
    usageOf: jest.fn(),
  };
  const events = { emit: jest.fn() };
  const clock = { now: jest.fn(() => NOW) };
  const images = {
    resolve: jest.fn(
      async (ids: readonly string[]) =>
        new Map(ids.map((id) => [id, resolvedImage(id)])),
    ),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AssignmentsService,
      AssignmentsPolicy,
      { provide: ASSIGNMENTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: clock },
      { provide: EventEmitter2, useValue: events },
      { provide: PlansService, useValue: plans },
      { provide: QuestionImagesService, useValue: images },
    ],
  }).compile();
  return {
    service: moduleRef.get(AssignmentsService),
    plans,
    policy: moduleRef.get(AssignmentsPolicy),
    repo,
    events,
    clock,
    images,
  };
}

describe('AssignmentsService', () => {
  it('dựng được service với repository, events giả và policy thật', async () => {
    const { service } = await setup();
    expect(service).toBeInstanceOf(AssignmentsService);
  });

  describe('bảng trạng thái (mẫu đã làm)', () => {
    it('bài đã đóng không đóng lần nữa, chỉ mở lại (RB-12, RB-105)', () => {
      expect(canTransition(ASSIGNMENT_TRANSITIONS, 'OPEN', 'CLOSED')).toBe(
        true,
      );
      expect(canTransition(ASSIGNMENT_TRANSITIONS, 'CLOSED', 'OPEN')).toBe(
        true,
      );
      expect(
        thrownBy(() =>
          assertTransition(
            ASSIGNMENT_TRANSITIONS,
            'CLOSED',
            'CLOSED',
            'ASSIGNMENT_CLOSED',
          ),
        ),
      ).toMatchObject({ code: 'ASSIGNMENT_CLOSED' });
    });

    it('lượt đã nộp hay bị chốt không đổi trạng thái nữa (RB-14, RB-15)', () => {
      expect(
        canTransition(ATTEMPT_TRANSITIONS, 'IN_PROGRESS', 'AUTO_CLOSED'),
      ).toBe(true);
      expect(
        canTransition(ATTEMPT_TRANSITIONS, 'SUBMITTED', 'AUTO_CLOSED'),
      ).toBe(false);
      expect(
        canTransition(ATTEMPT_TRANSITIONS, 'AUTO_CLOSED', 'SUBMITTED'),
      ).toBe(false);
    });
  });

  describe('policy (mẫu đã làm)', () => {
    it('giao bài: mọi tài khoản thường, chặn tài khoản quản trị và chỗ chứa bị khoá (RB-43, RB-46, RB-116)', async () => {
      const { policy } = await setup();
      expect(() => policy.assertCanAssign(HA, ORG)).not.toThrow();
      expect(() => policy.assertCanAssign(MINH, ORG)).not.toThrow();
      expect(
        thrownBy(() =>
          policy.assertCanAssign({ ...HA, kind: 'ORG_ADMIN' }, ORG),
        ),
      ).toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
      expect(
        thrownBy(() =>
          policy.assertCanAssign(
            { ...HA, memberships: [], suspendedOrgIds: [ORG] },
            ORG,
          ),
        ),
      ).toMatchObject({ code: 'ORG_SUSPENDED' });
    });

    it('chỉ người làm xem được lượt của mình (RB-19)', async () => {
      const { policy } = await setup();
      expect(
        thrownBy(() => policy.assertAttemptOwner(HA, { accountId: MINH.id })),
      ).toMatchObject({ code: 'NOT_OWNER' });
    });
  });

  describe('mapper (mẫu đã làm)', () => {
    it('câu hỏi gửi người làm bài không có đáp án đúng (RB-16)', () => {
      const [q] = toQuestionsForPlayer(SNAPSHOT);
      expect(q).toEqual({
        index: 0,
        text: SNAPSHOT[0].text,
        options: SNAPSHOT[0].options,
      });
      expect(q).not.toHaveProperty('correctIndex');
    });

    it('đánh dấu người nhận chưa kích hoạt mà không tạo lượt hay điểm 0 (RB-59)', () => {
      const result = toRecipientProgress(
        {
          assignmentId: 'assignment',
          accountId: MINH.id,
          name: MINH.name,
          account: {
            memberships: [{ orgId: ORG, status: 'INACTIVE' }],
          },
        } as never,
        undefined,
        ORG,
      );

      expect(result).toEqual({
        accountId: MINH.id,
        name: MINH.name,
        status: 'NOT_STARTED',
        activated: false,
        answeredCount: 0,
        submittedAt: null,
      });
    });
  });

  describe('kết quả cá nhân và thời điểm công bố (BR-LRN-07, RB-16, RB-19)', () => {
    function personalAttempt(
      assignmentStatus: 'OPEN' | 'CLOSED',
      status: 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_CLOSED',
    ): NonNullable<
      Awaited<ReturnType<AssignmentsRepository['findAttemptById']>>
    > {
      return {
        deadlineAt: null,
        closeReason: null,
        violationCount: 0,
        id: 'personal-attempt',
        assignmentId: 'personal-assignment',
        accountId: MINH.id,
        status,
        currentIndex: 3,
        version: 4,
        startedAt: NOW,
        submittedAt: status === 'SUBMITTED' ? NOW : null,
        closedAt: assignmentStatus === 'CLOSED' ? NOW : null,
        answers: [0, 1, 2, 0].map((choice, questionIndex) => ({
          attemptId: 'personal-attempt',
          questionIndex,
          choice,
          response: null,
          updatedAt: NOW,
        })),
        assignment: {
          timeLimitMinutes: null,
          antiCheat: null,
          id: 'personal-assignment',
          ownerId: HA.id,
          quizId: 'quiz',
          classId: 'class',
          title: 'CSC10004 — bài cá nhân',
          status: assignmentStatus,
          openedAt: NOW,
          closedAt: assignmentStatus === 'CLOSED' ? NOW : null,
          classroom: { name: 'CSC10004', orgId: ORG },
          questions: [0, 1, 2, 3, 0].map((correctIndex, index) => ({
            ...SNAPSHOT[0],
            text: `CSC10004 câu ${index + 1}`,
            correctIndex,
          })) as Prisma.JsonValue,
        },
      };
    }

    it.each([
      ['OPEN', 'IN_PROGRESS'],
      ['OPEN', 'SUBMITTED'],
      ['CLOSED', 'SUBMITTED'],
      ['CLOSED', 'AUTO_CLOSED'],
    ] as const)(
      'màn làm bài %s/%s chỉ trả lựa chọn, không trả đáp án hay điểm',
      async (assignmentStatus, status) => {
        const { service, repo } = await setup();
        const attempt = personalAttempt(assignmentStatus, status);
        repo.findAttemptById.mockResolvedValue(attempt);
        const view = await service.getAttempt(MINH, attempt.id);
        expect(view.answers).toEqual([0, 1, 2, 0, null]);
        expect(view).toMatchObject({
          id: attempt.id,
          status,
          assignmentStatus,
        });
        expect(view.questions).toEqual(
          toQuestionsForPlayer(
            attempt.assignment.questions as unknown as QuestionSnapshot[],
          ),
        );
        expect(JSON.stringify(view)).not.toMatch(
          /"correctIndex"|"correctCount"|"score"|"points"/,
        );
      },
    );

    it.each(['IN_PROGRESS', 'SUBMITTED'] as const)(
      'lượt %s chưa được xem kết quả khi bài còn OPEN',
      async (status) => {
        const { service, repo } = await setup();
        const attempt = personalAttempt('OPEN', status);
        repo.findAttemptById.mockResolvedValue(attempt);
        await expect(service.getResult(MINH, attempt.id)).rejects.toMatchObject(
          { status: 409, code: 'RESULT_NOT_PUBLISHED' },
        );
      },
    );

    it.each(['SUBMITTED', 'AUTO_CLOSED'] as const)(
      'lượt %s được xem điểm và đáp án snapshot sau công bố, kể cả câu bỏ trống',
      async (status) => {
        const { service, repo } = await setup();
        const attempt = personalAttempt('CLOSED', status);
        repo.findAttemptById.mockResolvedValue(attempt);
        const result = await service.getResult(MINH, attempt.id);
        expect(result).toMatchObject({
          attemptId: attempt.id,
          title: attempt.assignment.title,
          status,
          score: 300,
          correctCount: 3,
          questionCount: 5,
          accuracy: 60,
        });
        expect(
          result.items.map(({ choice, correctIndex }) => [
            choice,
            correctIndex,
          ]),
        ).toEqual([
          [0, 0],
          [1, 1],
          [2, 2],
          [0, 3],
          [null, 0],
        ]);
      },
    );

    it.each([
      ['OPEN', HA],
      ['CLOSED', HA],
      ['OPEN', { ...MINH, id: 'other-learner', email: 'huy@hcmus.edu.vn' }],
      ['CLOSED', { ...MINH, id: 'other-learner', email: 'huy@hcmus.edu.vn' }],
    ] as const)(
      'bài %s: chủ bài và người học khác đều không được đọc lượt hay kết quả cá nhân',
      async (assignmentStatus, user) => {
        const { service, repo } = await setup();
        const attempt = personalAttempt(assignmentStatus, 'SUBMITTED');
        repo.findAttemptById.mockResolvedValue(attempt);
        for (const read of [
          service.getAttempt.bind(service),
          service.getResult.bind(service),
        ]) {
          await expect(read(user, attempt.id)).rejects.toMatchObject({
            status: 403,
            code: 'NOT_OWNER',
          });
        }
      },
    );

    it.each([
      ['OPEN', 'IN_PROGRESS', null],
      ['OPEN', 'SUBMITTED', null],
      ['CLOSED', 'SUBMITTED', 3],
      ['CLOSED', 'AUTO_CLOSED', 3],
      ['CLOSED', null, null],
    ] as const)(
      'thẻ của tôi %s/%s chỉ có số câu đúng sau công bố và có lượt',
      async (assignmentStatus, status, correctCount) => {
        const { service, repo } = await setup();
        const attempt = personalAttempt(
          assignmentStatus,
          status ?? 'SUBMITTED',
        );
        repo.listForRecipient.mockResolvedValue([
          {
            ...attempt.assignment,
            questionCount: 5,
            attempts: status ? [{ ...attempt, answeredCount: 4 }] : [],
          },
        ]);
        const [card] = await service.listMine(MINH);
        expect(repo.listForRecipient).toHaveBeenCalledWith(MINH.id);
        expect(card).toMatchObject({
          id: attempt.assignmentId,
          attemptId: status ? attempt.id : null,
          attemptStatus: status,
          answeredCount: status ? 4 : 0,
          correctCount,
          questionCount: 5,
        });
        expect(JSON.stringify(card)).not.toMatch(
          /"correctIndex"|"answers"|"points"/,
        );
      },
    );
  });

  it('create chụp quiz, roster và thời điểm theo clock', async () => {
    const { service, repo, events } = await setup();
    repo.findQuizForSnapshot.mockResolvedValue({
      id: 'quiz',
      ownerId: HA.id,
      title: 'Cấu trúc dữ liệu',
      status: 'PUBLISHED',
      questions: [
        {
          id: 'q',
          quizId: 'quiz',
          position: 0,
          type: 'SINGLE_CHOICE',
          details: null,
          media: null,
          text: SNAPSHOT[0].text,
          options: SNAPSHOT[0].options,
          correctIndex: 0,
          explanation: null,
        },
      ],
    });
    repo.findClassWithRoster.mockResolvedValue({
      id: 'class',
      orgId: ORG,
      ownerId: HA.id,
      name: 'CSC10004 · Nhóm 2',
      archivedAt: null,
      members: [{ accountId: MINH.id, account: { name: MINH.name } }],
    });
    repo.create.mockResolvedValue({
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: 'class',
      title: 'Cấu trúc dữ liệu',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
      recipients: [
        { assignmentId: 'assignment', accountId: MINH.id, name: MINH.name },
      ],
      attempts: [],
    } as never);
    await service.create(HA, { quizId: 'quiz', classId: 'class' });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        openedAt: NOW,
        recipients: [{ accountId: MINH.id, name: MINH.name }],
      }),
    );
    expect(events.emit).toHaveBeenCalledWith('audit.action', {
      actorId: HA.id,
      action: 'assignment.create',
      targetId: 'assignment',
      orgId: ORG,
    });
    expect(
      events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
    ).toHaveLength(1);
  });

  it('giao lớp khi gói của tổ chức chỉ đọc thì PLAN_READ_ONLY; giao bằng link không kiểm gói (RB-117)', async () => {
    const { service, repo, plans } = await setup();
    repo.findClassWithRoster.mockResolvedValue({
      id: 'class',
      orgId: ORG,
      ownerId: HA.id,
      name: 'CSC10004 · Nhóm 2',
      archivedAt: null,
      members: [],
    });
    plans.assertCanCreate.mockRejectedValueOnce(
      new AppError('PLAN_READ_ONLY', 'Gói dịch vụ của tổ chức đã hết hạn.'),
    );
    await expect(
      service.create(HA, { quizId: 'quiz', classId: 'class' }),
    ).rejects.toMatchObject({ code: 'PLAN_READ_ONLY' });
    expect(plans.assertCanCreate).toHaveBeenCalledWith(ORG, 'class', 0);
    expect(repo.create).not.toHaveBeenCalled();

    plans.assertCanCreate.mockClear();
    repo.findQuizForSnapshot.mockResolvedValue(null);
    await expect(
      service.create(HA, { quizId: 'quiz', classId: null }),
    ).rejects.toMatchObject({ code: 'QUIZ_NOT_FOUND' });
    expect(plans.assertCanCreate).not.toHaveBeenCalled();
  });

  it('bật chống gian lận cần tính năng của gói: lớp xét gói của lớp, link xét gói người giao; tắt hết thì không kiểm (RB-134)', async () => {
    const { service, repo, plans } = await setup();
    const off = {
      detectLeavePage: false,
      requireFullscreen: false,
      blockCopy: false,
      blurOnLeave: false,
      watermark: false,
      maxViolations: null,
    };
    const on = { ...off, blockCopy: true };
    const refused = new AppError(
      'PLAN_FEATURE_REQUIRED',
      'Cần gói Cá nhân Pro.',
    );
    plans.requireFeature.mockRejectedValue(refused);
    plans.requireAccountFeature.mockRejectedValue(refused);
    repo.findQuizForSnapshot.mockResolvedValue(null);
    repo.findClassWithRoster.mockResolvedValue({
      id: 'class',
      orgId: ORG,
      ownerId: HA.id,
      name: 'CSC10004 · Nhóm 2',
      archivedAt: null,
      members: [],
    });

    await expect(
      service.create(HA, { quizId: 'quiz', classId: 'class', antiCheat: on }),
    ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
    expect(plans.requireFeature).toHaveBeenCalledWith(ORG, 'ANTI_CHEAT');
    await expect(
      service.create(HA, { quizId: 'quiz', classId: null, antiCheat: on }),
    ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
    expect(plans.requireAccountFeature).toHaveBeenCalledWith(
      HA.id,
      'ANTI_CHEAT',
    );
    for (const antiCheat of [off, null])
      await expect(
        service.create(HA, { quizId: 'quiz', classId: 'class', antiCheat }),
      ).rejects.toMatchObject({ code: 'QUIZ_NOT_FOUND' });
  });

  it('create và get trả đúng lỗi tài nguyên, quyền và trạng thái', async () => {
    const { service, repo } = await setup();
    repo.findQuizForSnapshot.mockResolvedValue(null);
    await expect(
      service.create(HA, { quizId: 'quiz', classId: null }),
    ).rejects.toMatchObject({ code: 'QUIZ_NOT_FOUND' });
    repo.findWithProgress.mockResolvedValue(null);
    await expect(service.get(HA, 'assignment')).rejects.toMatchObject({
      code: 'ASSIGNMENT_NOT_FOUND',
    });
  });

  it('list truyền owner, phân trang và sort mặc định', async () => {
    const { service, repo } = await setup();
    repo.listByOwner.mockResolvedValue({ items: [], total: 0 });
    const result = await service.list(HA, {
      page: 1,
      pageSize: 20,
      q: undefined,
      sort: undefined,
      classId: undefined,
      status: undefined,
    });
    expect(result.meta.total).toBe(0);
    expect(repo.listByOwner).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: HA.id,
        skip: 0,
        take: 20,
        orderBy: { openedAt: 'desc' },
      }),
    );
  });

  it('chủ bài lớp đã mất vai trò Giảng viên vẫn theo dõi được (RB-46, AC-73)', async () => {
    const { service, repo } = await setup();
    repo.findWithProgress.mockResolvedValue({
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: 'class',
      title: 'Bài CSC',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
      recipients: [],
      attempts: [],
    } as never);
    const learner = {
      ...HA,
      memberships: [{ orgId: ORG, role: 'LEARNER' as const }],
    };
    await expect(service.get(learner, 'assignment')).resolves.toMatchObject({
      id: 'assignment',
    });
  });

  it('đóng bài lớp chặn khi chỗ chứa của lớp bị khoá (ORG_SUSPENDED, RB-116)', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue({
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: 'class',
      title: 'Bài CSC',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
    } as AssignmentRecord);
    const owner = { ...HA, memberships: [], suspendedOrgIds: [ORG] };
    await expect(service.close(owner, 'assignment')).rejects.toMatchObject({
      code: 'ORG_SUSPENDED',
    });
    expect(repo.closeWithAttempts).not.toHaveBeenCalled();
  });

  it('close emit sau khi repository đóng thành công', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue({
      timeLimitMinutes: null,
      antiCheat: null,
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    });
    repo.closeWithAttempts.mockResolvedValue({
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'CLOSED',
      openedAt: NOW,
      closedAt: NOW,
      classroom: null,
      recipients: [],
      attempts: [],
    } as never);
    await service.close(HA, 'assignment');
    expect(events.emit).toHaveBeenCalledWith(EVENTS.assignmentClosed, {
      assignmentId: 'assignment',
      title: 'Bài',
      recipientIds: [],
    });
    repo.closeWithAttempts.mockResolvedValue(null);
    await expect(service.close(HA, 'assignment')).rejects.toMatchObject({
      code: 'ASSIGNMENT_CLOSED',
    });
    expect(events.emit).toHaveBeenCalledWith('audit.action', {
      actorId: HA.id,
      action: 'assignment.close',
      targetId: 'assignment',
      orgId: null,
    });
    expect(
      events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
    ).toHaveLength(1);
  });

  it('listMine sắp lượt đang làm trước lượt chờ và bài đã đóng', async () => {
    const { service, repo } = await setup();
    const base = {
      ownerId: HA.id,
      quizId: 'quiz',
      title: 'Bài',
      questions: SNAPSHOT,
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    repo.listForRecipient.mockResolvedValue([
      {
        ...base,
        id: 'closed',
        classId: null,
        status: 'CLOSED',
        questionCount: 1,
        attempts: [],
      },
      {
        ...base,
        id: 'new',
        classId: null,
        status: 'OPEN',
        questionCount: 1,
        attempts: [],
      },
    ] as never);
    expect(
      (await service.listMine(MINH)).map((item: { id: string }) => item.id),
    ).toEqual(['new', 'closed']);
  });

  describe('getMine: thông tin bài trước khi bắt đầu (S-03, SCRUM-415)', () => {
    const link = (over: Partial<AssignmentRecord> = {}): AssignmentRecord =>
      ({
        id: 'link',
        ownerId: HA.id,
        quizId: 'quiz',
        title: 'Ôn tập C++ cơ bản',
        classId: null,
        classroom: null,
        tournamentRound: null,
        status: 'OPEN',
        questions: SNAPSHOT,
        openedAt: NOW,
        closedAt: null,
        timeLimitMinutes: 15,
        antiCheat: null,
        ...over,
      }) as unknown as AssignmentRecord;

    it('bài giao bằng link chưa bắt đầu: có tên, số câu, giới hạn giờ; không tạo lượt, không lộ đáp án', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(link());
      repo.findRecipient.mockResolvedValue(null);
      repo.findAttemptOf.mockResolvedValue(null);

      const view = await service.getMine(MINH, 'link');

      expect(view).toMatchObject({
        id: 'link',
        title: 'Ôn tập C++ cơ bản',
        className: null,
        status: 'OPEN',
        questionCount: 1,
        timeLimitMinutes: 15,
        attemptId: null,
        attemptStatus: null,
        answeredCount: 0,
        correctCount: null,
      });
      expect(JSON.stringify(view)).not.toMatch(/"correctIndex"|"questions"/);
      expect(repo.startAttempt).not.toHaveBeenCalled();
    });

    it('đã có lượt: trả lượt và số câu đã trả lời; bài còn mở thì chưa có số câu đúng (RB-16)', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(link());
      repo.findRecipient.mockResolvedValue({ accountId: MINH.id } as never);
      repo.findAttemptOf.mockResolvedValue({
        id: 'att',
        status: 'IN_PROGRESS',
        answers: [{ questionIndex: 0, choice: 0, response: null }],
      } as unknown as AttemptWithAnswers);

      await expect(service.getMine(MINH, 'link')).resolves.toMatchObject({
        attemptId: 'att',
        attemptStatus: 'IN_PROGRESS',
        answeredCount: 1,
        correctCount: null,
      });
    });

    it.each([
      ['không có bài', null, 'ASSIGNMENT_NOT_FOUND'],
      [
        'bài giao cho lớp khác',
        link({
          classId: 'lop-b',
          classroom: { name: 'CSC10004 Nhóm 2', orgId: ORG },
        }),
        'NOT_A_RECIPIENT',
      ],
      [
        'vòng giải đấu không có tên',
        link({ tournamentRound: { tournamentId: 'giai' } }),
        'NOT_A_TOURNAMENT_PLAYER',
      ],
    ])('%s: từ chối, không trả thông tin bài', async (_, found, code) => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(found);
      repo.findRecipient.mockResolvedValue(null);

      await expect(service.getMine(MINH, 'link')).rejects.toMatchObject({
        code,
      });
    });
  });

  it('listMine cho người vừa kích hoạt thấy bài đã chốt theo lớp (RB-59)', async () => {
    const { service, repo } = await setup();
    repo.listForRecipient.mockResolvedValue([
      {
        id: 'assignment',
        ownerId: HA.id,
        quizId: 'quiz',
        classId: 'class',
        title: 'Bài CSC',
        questions: SNAPSHOT,
        status: 'OPEN',
        openedAt: NOW,
        closedAt: null,
        classroom: { name: 'CSC10003 · Nhóm 1', orgId: ORG },
        attempts: [],
      },
    ] as never);

    const result = await service.listMine({ ...MINH, memberships: [] });

    expect(result[0]).toMatchObject({
      id: 'assignment',
      classId: 'class',
      className: 'CSC10003 · Nhóm 1',
      attemptId: null,
    });
  });

  it('startAttempt trả lượt cũ và link tạo lượt mới không lộ đáp án', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    } as AssignmentRecord;
    repo.findById.mockResolvedValue(assignment);
    repo.findRecipient.mockResolvedValue(null);
    repo.findAttemptOf.mockResolvedValue(null);
    repo.startAttempt.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
    } as never);
    const result = await service.startAttempt(MINH, 'assignment');
    expect(repo.startAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ addRecipient: true, startedAt: NOW }),
    );
    expect(result.questions[0]).not.toHaveProperty('correctIndex');
  });

  it('startAttempt trả lại đúng lượt cũ và không tạo lượt thứ hai (RB-11)', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    } as AssignmentRecord;
    const existingAttempt = {
      id: 'attempt-existing',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 3,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
    };
    repo.findById.mockResolvedValue(assignment);
    repo.findRecipient.mockResolvedValue(null);
    repo.findAttemptOf.mockResolvedValue(existingAttempt as never);

    const result = await service.startAttempt(MINH, 'assignment');

    expect(result.id).toBe(existingAttempt.id);
    expect(result.version).toBe(existingAttempt.version);
    expect(repo.startAttempt).not.toHaveBeenCalled();
  });

  it('không tạo lượt mới cho bài đã đóng (RB-12, RB-20)', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'CLOSED',
      openedAt: NOW,
      closedAt: NOW,
      classroom: null,
    } as AssignmentRecord;
    repo.findById.mockResolvedValue(assignment);
    repo.findRecipient.mockResolvedValue(null);
    repo.findAttemptOf.mockResolvedValue(null);
    repo.startAttempt.mockResolvedValue(null);

    await expect(
      service.startAttempt(MINH, 'assignment'),
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_CLOSED' });
    expect(repo.startAttempt).toHaveBeenCalled();
  });

  it('người vừa kích hoạt thấy bài lớp nhưng bài đã đóng không tạo lượt (RB-15, RB-59)', async () => {
    const { service, repo } = await setup();
    const pendingStudent = { ...MINH, memberships: [] };
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: 'class',
      title: 'Bài CSC',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'CLOSED',
      openedAt: NOW,
      closedAt: NOW,
      classroom: { name: 'CSC10003 · Nhóm 1', orgId: ORG },
    } as AssignmentRecord;
    repo.findById.mockResolvedValue(assignment);
    repo.findRecipient.mockResolvedValue({
      assignmentId: assignment.id,
      accountId: pendingStudent.id,
      name: pendingStudent.name,
      account: { memberships: [{ orgId: ORG, status: 'PENDING' }] },
    } as never);
    repo.findAttemptOf.mockResolvedValue(null);
    repo.startAttempt.mockResolvedValue(null);

    await expect(
      service.startAttempt(pendingStudent, assignment.id),
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_CLOSED' });
    expect(repo.startAttempt).toHaveBeenCalled();
  });

  it('bài theo lớp: tài khoản quản trị báo REGULAR_ACCOUNT_ONLY, tài khoản thường ngoài danh sách báo NOT_A_RECIPIENT (RB-22, RB-43)', async () => {
    const { service, repo } = await setup();
    const admin: AuthUser = {
      ...MINH,
      kind: 'ORG_ADMIN',
      id: '33333333-3333-4333-8333-333333333333',
      email: 'vinh.pq@hcmus.edu.vn',
      name: 'Phạm Quang Vinh',
      memberships: [{ orgId: ORG, role: 'ADMIN' }],
    };
    repo.findById.mockResolvedValue({
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: 'class',
      title: 'Bài CSC',
      questions: SNAPSHOT as unknown as Prisma.JsonValue,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: { name: 'CSC10003 · Nhóm 1', orgId: ORG },
    } as AssignmentRecord);
    repo.findRecipient.mockResolvedValue(null);
    repo.findAttemptOf.mockResolvedValue(null);

    await expect(
      service.startAttempt(admin, 'assignment'),
    ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    await expect(
      service.startAttempt(MINH, 'assignment'),
    ).rejects.toMatchObject({ code: 'NOT_A_RECIPIENT' });
    expect(repo.startAttempt).not.toHaveBeenCalled();
  });

  it('getAttempt, saveAnswer và updateAttempt giữ owner, version và clock', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    const attempt = {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
      assignment,
    };
    repo.findAttemptById.mockResolvedValue(attempt as never);
    repo.saveAnswerIfVersion.mockResolvedValue({ version: 2, savedAt: NOW });
    expect(await service.getAttempt(MINH, 'attempt')).toMatchObject({
      version: 1,
      answers: [null],
    });
    expect(
      await service.saveAnswer(MINH, 'attempt', 0, {
        choice: null,
        version: 1,
      }),
    ).toEqual({ version: 2, savedAt: NOW.toISOString() });
    await service.updateAttempt(MINH, 'attempt', { currentIndex: 0 });
    expect(repo.setCurrentIndex).toHaveBeenCalledWith('attempt', 0);
  });

  it('saveAnswer trả VERSION_CONFLICT khi repository không cập nhật được version', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    repo.findAttemptById.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
      assignment,
    } as never);
    repo.saveAnswerIfVersion.mockResolvedValue(null);
    await expect(
      service.saveAnswer(MINH, 'attempt', 0, { choice: 0, version: 1 }),
    ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('saveAnswer lưu sửa/bỏ chọn và getAttempt khôi phục đúng đáp án đã nhận (AC-04, RB-13)', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài CSC10004',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    const attempt = {
      id: 'attempt',
      assignmentId: assignment.id,
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
      assignment,
    };

    repo.findAttemptById.mockResolvedValueOnce(attempt as never);
    repo.saveAnswerIfVersion.mockResolvedValueOnce({
      version: 2,
      savedAt: NOW,
    });
    await service.saveAnswer(MINH, attempt.id, 0, { choice: 2, version: 1 });
    expect(repo.saveAnswerIfVersion).toHaveBeenCalledWith(
      attempt.id,
      0,
      2,
      1,
      NOW,
    );

    const savedChoice = {
      attemptId: attempt.id,
      questionIndex: 0,
      choice: 2,
      updatedAt: NOW,
    };
    repo.findAttemptById.mockResolvedValueOnce({
      ...attempt,
      version: 2,
      answers: [savedChoice],
    } as never);
    expect((await service.getAttempt(MINH, attempt.id)).answers).toEqual([2]);

    repo.findAttemptById.mockResolvedValueOnce({
      ...attempt,
      version: 2,
      answers: [savedChoice],
    } as never);
    repo.saveAnswerIfVersion.mockResolvedValueOnce({
      version: 3,
      savedAt: NOW,
    });
    await service.saveAnswer(MINH, attempt.id, 0, { choice: null, version: 2 });
    expect(repo.saveAnswerIfVersion).toHaveBeenLastCalledWith(
      attempt.id,
      0,
      null,
      2,
      NOW,
    );

    repo.findAttemptById.mockResolvedValueOnce({
      ...attempt,
      version: 3,
      answers: [{ ...savedChoice, choice: null }],
    } as never);
    expect((await service.getAttempt(MINH, attempt.id)).answers).toEqual([
      null,
    ]);
  });

  it.each([
    ['SUBMITTED', 'OPEN', 'ATTEMPT_SUBMITTED'],
    ['IN_PROGRESS', 'CLOSED', 'ASSIGNMENT_CLOSED'],
    ['AUTO_CLOSED', 'OPEN', 'ASSIGNMENT_CLOSED'],
  ] as const)(
    'saveAnswer báo %s/%s khi xung đột xảy ra trong lúc ghi (RB-20)',
    async (attemptStatus, assignmentStatus, code) => {
      const { service, repo } = await setup();
      const assignment = {
        id: 'assignment',
        ownerId: HA.id,
        quizId: 'quiz',
        classId: null,
        title: 'Bài CSC10004',
        questions: SNAPSHOT,
        status: 'OPEN' as const,
        openedAt: NOW,
        closedAt: null,
        classroom: null,
      };
      const attempt = {
        id: 'attempt',
        assignmentId: assignment.id,
        accountId: MINH.id,
        status: 'IN_PROGRESS' as const,
        currentIndex: 0,
        version: 1,
        startedAt: NOW,
        submittedAt: null,
        closedAt: null,
        answers: [],
        assignment,
      };
      repo.findAttemptById
        .mockResolvedValueOnce(attempt as never)
        .mockResolvedValueOnce({
          ...attempt,
          status: attemptStatus,
          assignment: { ...assignment, status: assignmentStatus },
        } as never);
      repo.saveAnswerIfVersion.mockResolvedValue(null);

      await expect(
        service.saveAnswer(MINH, attempt.id, 0, { choice: 1, version: 1 }),
      ).rejects.toMatchObject({ code });
      expect(repo.findAttemptById).toHaveBeenCalledTimes(2);
    },
  );

  describe('bỏ chọn và kiểm tra cấu trúc câu trả lời dạng mới (RB-13, RB-15)', () => {
    const MULTIPLE: AnyQuestionSnapshot = {
      type: 'MULTIPLE_CHOICE',
      text: 'CSC10004: cấu trúc nào là cây cân bằng?',
      options: ['AVL', 'Đỏ đen', 'Danh sách liên kết', 'Ngăn xếp'],
      correctIndexes: [0, 1],
    };
    const FILL: AnyQuestionSnapshot = {
      type: 'FILL_IN',
      text: 'Độ phức tạp tìm kiếm trên cây AVL?',
      acceptedAnswers: ['O(log n)'],
      caseSensitive: false,
      ignoreDiacritics: false,
      ignoreWhitespace: true,
      numeric: false,
    };
    function fixtures(status: 'OPEN' | 'CLOSED' = 'OPEN') {
      const assignment = {
        id: 'assignment',
        ownerId: HA.id,
        quizId: 'quiz',
        classId: null,
        title: 'Bài CSC10004',
        questions: [MULTIPLE, FILL] as unknown as Prisma.JsonValue,
        status,
        openedAt: NOW,
        closedAt: status === 'CLOSED' ? NOW : null,
        timeLimitMinutes: null,
        antiCheat: null,
        classroom: null,
      };
      const attempt = {
        id: 'attempt',
        assignmentId: assignment.id,
        accountId: MINH.id,
        status: 'IN_PROGRESS' as const,
        currentIndex: 0,
        version: 1,
        startedAt: NOW,
        submittedAt: null,
        closedAt: null,
        deadlineAt: null,
        closeReason: null,
        violationCount: 0,
        answers: [] as AttemptWithAnswers['answers'],
        assignment,
      };
      return { assignment, attempt };
    }

    it('DTO: response null (bỏ chọn) và response thiếu (giữ nguyên) đi tới service khác nhau', () => {
      const cleared = plainToInstance(SaveAnswerDto, {
        choice: null,
        response: null,
        version: 2,
      });
      expect(validateSync(cleared)).toEqual([]);
      expect(cleared.response).toBeNull();
      expect(cleared.choice).toBeNull();

      const legacy = plainToInstance(SaveAnswerDto, { choice: 2, version: 2 });
      expect(validateSync(legacy)).toEqual([]);
      expect(legacy.response).toBeUndefined();

      // Tài liệu cho phép gửi response mà không gửi choice (docs/backend/rest-api.md).
      const onlyResponse = plainToInstance(SaveAnswerDto, {
        response: { choices: [0, 1] },
        version: 2,
      });
      expect(validateSync(onlyResponse)).toEqual([]);
      expect(onlyResponse.choice).toBeUndefined();

      expect(
        validateSync(
          plainToInstance(SaveAnswerDto, { response: 'x', version: 2 }),
        ),
      ).not.toEqual([]);
    });

    it('bỏ chọn câu dạng mới: response null được chuyển tới repo, getAttempt trả null và đóng bài chấm BLANK', async () => {
      const { service, repo } = await setup();
      const { attempt } = fixtures();

      repo.findAttemptById.mockResolvedValueOnce(attempt);
      repo.saveAnswerIfVersion.mockResolvedValueOnce({
        version: 2,
        savedAt: NOW,
      });
      await service.saveAnswer(MINH, attempt.id, 0, {
        choice: null,
        response: { choices: [0, 1] },
        version: 1,
      });
      expect(repo.saveAnswerIfVersion).toHaveBeenLastCalledWith(
        attempt.id,
        0,
        null,
        1,
        NOW,
        { choices: [0, 1] },
      );

      const saved = {
        attemptId: attempt.id,
        questionIndex: 0,
        choice: null,
        response: { choices: [0, 1] } as unknown as Prisma.JsonValue,
        updatedAt: NOW,
      };
      repo.findAttemptById.mockResolvedValueOnce({
        ...attempt,
        version: 2,
        answers: [saved],
      });
      expect((await service.getAttempt(MINH, attempt.id)).answers).toEqual([
        { choices: [0, 1] },
        null,
      ]);

      // Web gửi { choice: null, response: null } khi bỏ chọn hết: phải tới repo với response = null (xoá),
      // không phải thiếu (giữ nguyên), nếu không câu trả lời cũ vẫn còn và bị chấm khi đóng bài.
      repo.findAttemptById.mockResolvedValueOnce({
        ...attempt,
        version: 2,
        answers: [saved],
      });
      repo.saveAnswerIfVersion.mockResolvedValueOnce({
        version: 3,
        savedAt: NOW,
      });
      await service.saveAnswer(MINH, attempt.id, 0, {
        choice: null,
        response: null,
        version: 2,
      });
      expect(repo.saveAnswerIfVersion).toHaveBeenLastCalledWith(
        attempt.id,
        0,
        null,
        2,
        NOW,
        null,
      );

      const clearedRow = { ...saved, response: null };
      repo.findAttemptById.mockResolvedValueOnce({
        ...attempt,
        version: 3,
        answers: [clearedRow],
      });
      expect((await service.getAttempt(MINH, attempt.id)).answers).toEqual([
        null,
        null,
      ]);

      const closedFixture = fixtures('CLOSED');
      repo.findAttemptById.mockResolvedValueOnce({
        ...closedFixture.attempt,
        status: 'AUTO_CLOSED',
        closedAt: NOW,
        version: 4,
        answers: [clearedRow],
      });
      const result = await service.getResult(MINH, attempt.id);
      expect(result).toMatchObject({ correctCount: 0, score: 0 });
      expect(result.items[0]).toMatchObject({ grade: 'BLANK', answer: null });
    });

    it('response thiếu thì repo không đụng cột response (câu trả lời cũ giữ nguyên)', async () => {
      const { service, repo } = await setup();
      const { attempt } = fixtures();
      repo.findAttemptById.mockResolvedValueOnce(attempt);
      repo.saveAnswerIfVersion.mockResolvedValueOnce({
        version: 2,
        savedAt: NOW,
      });
      await service.saveAnswer(MINH, attempt.id, 1, {
        response: { text: 'O(log n)' },
        version: 1,
      });
      // choice thiếu là bỏ chọn (null); response có giá trị thì ghi đè.
      expect(repo.saveAnswerIfVersion).toHaveBeenLastCalledWith(
        attempt.id,
        1,
        null,
        1,
        NOW,
        { text: 'O(log n)' },
      );
      expect(repo.saveAnswerIfVersion.mock.calls[0]).toHaveLength(6);

      repo.findAttemptById.mockResolvedValueOnce(attempt);
      repo.saveAnswerIfVersion.mockResolvedValueOnce({
        version: 3,
        savedAt: NOW,
      });
      await service.saveAnswer(MINH, attempt.id, 1, { version: 2 });
      // Không gửi response: repo không nhận tham số response (giữ nguyên cột đã lưu).
      expect(repo.saveAnswerIfVersion).toHaveBeenLastCalledWith(
        attempt.id,
        1,
        null,
        2,
        NOW,
      );
      expect(repo.saveAnswerIfVersion.mock.calls[1]).toHaveLength(5);
    });

    it.each([
      ['choices không phải mảng', 0, { choices: 5 }],
      ['choices trùng', 0, { choices: [1, 1] }],
      ['choices ngoài khoảng', 0, { choices: [4] }],
      ['text không phải chuỗi', 1, { text: 5 }],
      ['text quá dài', 1, { text: 'a'.repeat(1001) }],
      ['sai dạng câu', 1, { matches: 1 }],
      ['sai dạng câu', 0, { order: 'x' }],
      ['thừa khoá', 0, { choices: [0], text: 'x' }],
    ] as const)(
      'response lệch cấu trúc (%s) trả VALIDATION_FAILED, không lưu',
      async (_, questionIndex, response) => {
        const { service, repo } = await setup();
        const { attempt } = fixtures();
        repo.findAttemptById.mockResolvedValue(attempt);
        await expect(
          service.saveAnswer(MINH, attempt.id, questionIndex, {
            choice: null,
            response: response as never,
            version: 1,
          }),
        ).rejects.toMatchObject({
          code: 'VALIDATION_FAILED',
          fieldErrors: [{ field: 'response', message: expect.any(String) }],
        });
        expect(repo.saveAnswerIfVersion).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['chọn dở', 0, { choices: [1] }],
      ['bỏ chọn hết', 0, { choices: [] }],
      ['xoá chữ', 1, { text: '' }],
      ['đang gõ', 1, { text: 'O(log n)' }],
    ] as const)(
      'câu trả lời dở dang (%s) vẫn lưu được vì bài tự làm lưu dần (RB-13)',
      async (_, questionIndex, response) => {
        const { service, repo } = await setup();
        const { attempt } = fixtures();
        repo.findAttemptById.mockResolvedValue(attempt);
        repo.saveAnswerIfVersion.mockResolvedValue({
          version: 2,
          savedAt: NOW,
        });
        await expect(
          service.saveAnswer(MINH, attempt.id, questionIndex, {
            choice: null,
            response: response as SaveAnswerDto['response'],
            version: 1,
          }),
        ).resolves.toEqual({ version: 2, savedAt: NOW.toISOString() });
      },
    );

    it('dòng đã lệch trong database không làm kết quả 500: coi là chưa trả lời, chấm BLANK (SCRUM-282)', async () => {
      const { service, repo } = await setup();
      const { attempt } = fixtures('CLOSED');
      repo.findAttemptById.mockResolvedValue({
        ...attempt,
        status: 'SUBMITTED',
        submittedAt: NOW,
        answers: [
          {
            attemptId: attempt.id,
            questionIndex: 0,
            choice: null,
            response: { choices: 5 } as unknown as Prisma.JsonValue,
            updatedAt: NOW,
          },
          {
            attemptId: attempt.id,
            questionIndex: 1,
            choice: null,
            response: { text: 5 } as unknown as Prisma.JsonValue,
            updatedAt: NOW,
          },
        ],
      });
      const result = await service.getResult(MINH, attempt.id);
      expect(result.items.map((item) => 'grade' in item && item.grade)).toEqual(
        ['BLANK', 'BLANK'],
      );

      // Thẻ S-01 của bài đã đóng cũng chấm từ cùng dữ liệu: không ném, correctCount 0.
      repo.listForRecipient.mockResolvedValue([
        {
          timeLimitMinutes: null,
          antiCheat: null,
          id: attempt.assignmentId,
          title: attempt.assignment.title,
          classId: null,
          status: 'CLOSED',
          openedAt: NOW,
          classroom: null,
          questionCount: 2,
          questions: attempt.assignment.questions,
          attempts: [
            {
              id: attempt.id,
              status: 'SUBMITTED',
              answeredCount: 2,
              answers: [
                { questionIndex: 0, choice: null, response: { choices: 5 } },
                { questionIndex: 1, choice: null, response: { text: 5 } },
              ],
            },
          ],
        },
      ]);
      expect(await service.listMine(MINH)).toMatchObject([
        { correctCount: 0, answeredCount: 2 },
      ]);
    });
  });

  it('submit chuyển trạng thái, nộp lặp idempotent và result chỉ sau công bố', async () => {
    const { service, repo } = await setup();
    const open = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    const submitted = {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'SUBMITTED',
      currentIndex: 0,
      version: 2,
      startedAt: NOW,
      submittedAt: NOW,
      closedAt: null,
      answers: [],
      assignment: open,
    };
    repo.findAttemptById.mockResolvedValue({
      ...submitted,
      status: 'IN_PROGRESS',
      version: 1,
      submittedAt: null,
    } as never);
    repo.submitIfInProgress.mockResolvedValue(submitted as never);
    expect((await service.submit(MINH, 'attempt')).status).toBe('SUBMITTED');
    repo.findAttemptById.mockResolvedValue(submitted as never);
    await service.submit(MINH, 'attempt');
    expect(repo.submitIfInProgress).toHaveBeenCalledTimes(1);
    await expect(service.getResult(MINH, 'attempt')).rejects.toMatchObject({
      code: 'RESULT_NOT_PUBLISHED',
    });
  });

  it('submit cạnh tranh trả lại lượt đã nộp bởi thiết bị khác', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    const inProgress = {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [
        {
          attemptId: 'attempt',
          questionIndex: 0,
          choice: 0,
          updatedAt: NOW,
        },
      ],
      assignment,
    };
    const submitted = {
      ...inProgress,
      status: 'SUBMITTED',
      version: 2,
      submittedAt: NOW,
    };
    repo.findAttemptById
      .mockResolvedValueOnce(inProgress as never)
      .mockResolvedValueOnce(submitted as never);
    repo.submitIfInProgress.mockResolvedValue(null);

    const view = await service.submit(MINH, 'attempt');

    expect(view).toMatchObject({
      status: 'SUBMITTED',
      version: 2,
      submittedAt: NOW.toISOString(),
      answers: [0],
    });
    expect(view.questions[0]).not.toHaveProperty('correctIndex');
    expect(repo.submitIfInProgress).toHaveBeenCalledWith('attempt', NOW);
  });

  it('submit cạnh tranh với đóng bài trả ASSIGNMENT_CLOSED', async () => {
    const { service, repo } = await setup();
    const openAssignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    const closedAssignment = {
      ...openAssignment,
      status: 'CLOSED',
      closedAt: NOW,
    };
    const inProgress = {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
      assignment: openAssignment,
    };
    const autoClosed = {
      ...inProgress,
      status: 'AUTO_CLOSED',
      version: 2,
      closedAt: NOW,
      assignment: closedAssignment,
    };
    repo.findAttemptById
      .mockResolvedValueOnce(inProgress as never)
      .mockResolvedValueOnce(autoClosed as never);
    repo.submitIfInProgress.mockResolvedValue(null);

    await expect(service.submit(MINH, 'attempt')).rejects.toMatchObject({
      code: 'ASSIGNMENT_CLOSED',
    });
  });

  it('không cho sửa đáp án hoặc vị trí sau khi đã nộp', async () => {
    const { service, repo } = await setup();
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    repo.findAttemptById.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'SUBMITTED',
      currentIndex: 0,
      version: 2,
      startedAt: NOW,
      submittedAt: NOW,
      closedAt: null,
      answers: [],
      assignment,
    } as never);

    await expect(
      service.saveAnswer(MINH, 'attempt', 0, { choice: 0, version: 2 }),
    ).rejects.toMatchObject({ code: 'ATTEMPT_SUBMITTED' });
    await expect(
      service.updateAttempt(MINH, 'attempt', { currentIndex: 0 }),
    ).rejects.toMatchObject({ code: 'ATTEMPT_SUBMITTED' });
    expect(repo.saveAnswerIfVersion).not.toHaveBeenCalled();
    expect(repo.setCurrentIndex).not.toHaveBeenCalled();
  });
});

describe('AssignmentsPrismaRepository.saveAnswerIfVersion', () => {
  function setupAdapter() {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const upsert = jest.fn().mockResolvedValue(undefined);
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'assignment' }]),
      attempt: { updateMany },
      attemptAnswer: { upsert },
    };
    const transaction = jest.fn(
      async (operation: (client: typeof tx) => Promise<unknown>) =>
        operation(tx),
    );
    const repo = new AssignmentsPrismaRepository({
      db: { $transaction: transaction },
    } as unknown as PrismaService);
    return { repo, updateMany, upsert, transaction };
  }

  it('ghi có điều kiện version và cập nhật updatedAt trong cùng transaction (RB-13, NFR-03)', async () => {
    const { repo, updateMany, upsert, transaction } = setupAdapter();
    await expect(
      repo.saveAnswerIfVersion('attempt', 0, 2, 7, NOW),
    ).resolves.toEqual({ version: 8, savedAt: NOW });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'attempt',
        version: 7,
        status: 'IN_PROGRESS',
        assignment: { status: 'OPEN' },
      },
      data: { version: { increment: 1 } },
    });
    expect(upsert).toHaveBeenCalledWith({
      where: {
        attemptId_questionIndex: { attemptId: 'attempt', questionIndex: 0 },
      },
      update: { choice: 2, updatedAt: NOW },
      create: {
        attemptId: 'attempt',
        questionIndex: 0,
        choice: 2,
        updatedAt: NOW,
      },
    });
  });

  it('không upsert khi version cũ hoặc lượt đã đóng, trả null cho service phát hiện xung đột', async () => {
    const { repo, updateMany, upsert } = setupAdapter();
    updateMany.mockResolvedValue({ count: 0 });

    await expect(
      repo.saveAnswerIfVersion('attempt', 0, null, 7, NOW),
    ).resolves.toBeNull();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('response thiếu thì không đụng cột response; null thì ghi NULL (DbNull); có giá trị thì ghi đè (RB-13)', async () => {
    const { repo, upsert } = setupAdapter();

    await repo.saveAnswerIfVersion('attempt', 0, 1, 7, NOW);
    expect(upsert.mock.calls[0][0].update).toEqual({
      choice: 1,
      updatedAt: NOW,
    });

    await repo.saveAnswerIfVersion('attempt', 0, null, 8, NOW, {
      choices: [0, 1],
    });
    expect(upsert.mock.calls[1][0].update).toEqual({
      choice: null,
      updatedAt: NOW,
      response: { choices: [0, 1] },
    });

    // Bỏ chọn câu dạng mới: trước đây null bị coi là "không gửi" nên câu trả lời cũ vẫn nằm lại và bị chấm.
    await repo.saveAnswerIfVersion('attempt', 0, null, 9, NOW, null);
    expect(upsert.mock.calls[2][0].update).toEqual({
      choice: null,
      updatedAt: NOW,
      response: Prisma.DbNull,
    });
    expect(upsert.mock.calls[2][0].create).toEqual({
      attemptId: 'attempt',
      questionIndex: 0,
      choice: null,
      updatedAt: NOW,
      response: Prisma.DbNull,
    });
  });
});

describe('AssignmentsPrismaRepository: tải nhẹ danh sách và tiến độ', () => {
  const answeredWhere = {
    OR: [{ choice: { not: null } }, { response: { not: Prisma.AnyNull } }],
  };

  it('findWithProgress chỉ đếm câu đã trả lời bằng _count, không tải câu trả lời', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const repo = new AssignmentsPrismaRepository({
      db: { assignment: { findUnique } },
    } as unknown as PrismaService);
    await repo.findWithProgress('assignment');
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          attempts: {
            include: {
              _count: { select: { answers: { where: answeredWhere } } },
            },
          },
        }),
      }),
    );
    expect(JSON.stringify(findUnique.mock.calls[0][0])).not.toContain(
      '"answers":true',
    );
  });

  it('listForRecipient: không tải bản chụp cho mọi bài; bài CLOSED có lượt mới tải bản chụp và câu trả lời', async () => {
    const light = [
      {
        id: 'open',
        title: 'Bài đang mở',
        classId: null,
        status: 'OPEN',
        openedAt: NOW,
        classroom: null,
        timeLimitMinutes: null,
        antiCheat: null,
        attempts: [
          { id: 'att-open', status: 'IN_PROGRESS', _count: { answers: 2 } },
        ],
      },
      {
        id: 'closed',
        title: 'Bài đã đóng',
        classId: 'class',
        status: 'CLOSED',
        openedAt: NOW,
        classroom: { name: 'CSC10004', orgId: ORG },
        timeLimitMinutes: null,
        antiCheat: null,
        attempts: [
          { id: 'att-closed', status: 'SUBMITTED', _count: { answers: 1 } },
        ],
      },
      {
        id: 'closed-untouched',
        title: 'Bài đã đóng, chưa làm',
        classId: null,
        status: 'CLOSED',
        openedAt: NOW,
        classroom: null,
        timeLimitMinutes: null,
        antiCheat: null,
        attempts: [],
      },
    ];
    const graded = [
      {
        id: 'closed',
        questions: SNAPSHOT,
        attempts: [
          {
            id: 'att-closed',
            answers: [{ questionIndex: 0, choice: 0, response: null }],
          },
        ],
      },
    ];
    const findMany = jest
      .fn()
      .mockResolvedValueOnce(light)
      .mockResolvedValueOnce(graded);
    const queryRaw = jest.fn().mockResolvedValue([
      { id: 'open', questionCount: 3 },
      { id: 'closed', questionCount: 1 },
      { id: 'closed-untouched', questionCount: 2 },
    ]);
    const repo = new AssignmentsPrismaRepository({
      db: { assignment: { findMany }, $queryRaw: queryRaw },
    } as unknown as PrismaService);

    const items = await repo.listForRecipient(MINH.id);

    // Câu 1: select nhẹ, không có questions, lượt chỉ đếm.
    const first = findMany.mock.calls[0][0];
    expect(first.select.questions).toBeUndefined();
    expect(first.select.attempts).toEqual({
      where: { accountId: MINH.id },
      select: {
        id: true,
        status: true,
        _count: { select: { answers: { where: answeredWhere } } },
      },
    });
    // Câu 2: số câu đếm trong database.
    expect(queryRaw).toHaveBeenCalledTimes(1);
    // Câu 3: chỉ bài CLOSED có lượt của tôi.
    expect(findMany.mock.calls[1][0].where).toEqual({
      id: { in: ['closed'] },
    });
    expect(findMany.mock.calls[1][0].select.questions).toBe(true);

    expect(items).toEqual<MyAssignmentItem[]>([
      {
        timeLimitMinutes: null,
        antiCheat: null,
        id: 'open',
        title: 'Bài đang mở',
        classId: null,
        status: 'OPEN',
        openedAt: NOW,
        classroom: null,
        questionCount: 3,
        questions: null,
        attempts: [
          {
            id: 'att-open',
            status: 'IN_PROGRESS',
            answeredCount: 2,
            answers: null,
          },
        ],
      },
      {
        timeLimitMinutes: null,
        antiCheat: null,
        id: 'closed',
        title: 'Bài đã đóng',
        classId: 'class',
        status: 'CLOSED',
        openedAt: NOW,
        classroom: { name: 'CSC10004', orgId: ORG },
        questionCount: 1,
        questions: SNAPSHOT as unknown as Prisma.JsonValue,
        attempts: [
          {
            id: 'att-closed',
            status: 'SUBMITTED',
            answeredCount: 1,
            answers: [{ questionIndex: 0, choice: 0, response: null }],
          },
        ],
      },
      {
        timeLimitMinutes: null,
        antiCheat: null,
        id: 'closed-untouched',
        title: 'Bài đã đóng, chưa làm',
        classId: null,
        status: 'CLOSED',
        openedAt: NOW,
        classroom: null,
        questionCount: 2,
        questions: null,
        attempts: [],
      },
    ]);
  });

  it('listForRecipient không có bài thì không truy vấn thêm', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const queryRaw = jest.fn();
    const repo = new AssignmentsPrismaRepository({
      db: { assignment: { findMany }, $queryRaw: queryRaw },
    } as unknown as PrismaService);
    await expect(repo.listForRecipient(MINH.id)).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(queryRaw).not.toHaveBeenCalled();
  });
});

describe('listMine với dữ liệu tải nhẹ vẫn trả đúng số (S-01, RB-16)', () => {
  it('questionCount, answeredCount từ đếm; correctCount chỉ từ bài CLOSED có bản chụp và câu trả lời', async () => {
    const { service, repo } = await setup();
    const questions = [0, 1, 2, 3, 0].map((correctIndex, index) => ({
      ...SNAPSHOT[0],
      text: `CSC10004 câu ${index + 1}`,
      correctIndex,
    })) as unknown as Prisma.JsonValue;
    const base = {
      title: 'Bài CSC10004',
      classId: null,
      openedAt: NOW,
      classroom: null,
    };
    repo.listForRecipient.mockResolvedValue([
      {
        timeLimitMinutes: null,
        antiCheat: null,
        ...base,
        id: 'open',
        status: 'OPEN',
        questionCount: 5,
        questions: null,
        attempts: [
          { id: 'a1', status: 'IN_PROGRESS', answeredCount: 4, answers: null },
        ],
      },
      {
        timeLimitMinutes: null,
        antiCheat: null,
        ...base,
        id: 'closed',
        status: 'CLOSED',
        questionCount: 5,
        questions,
        attempts: [
          {
            id: 'a2',
            status: 'AUTO_CLOSED',
            answeredCount: 4,
            // 3 đúng, 1 sai, 1 trống (AC-07)
            answers: [0, 1, 2, 0].map((choice, questionIndex) => ({
              questionIndex,
              choice,
              response: null,
            })),
          },
        ],
      },
      {
        timeLimitMinutes: null,
        antiCheat: null,
        ...base,
        id: 'closed-untouched',
        status: 'CLOSED',
        questionCount: 5,
        questions: null,
        attempts: [],
      },
    ]);
    const cards = await service.listMine(MINH);
    expect(
      cards.map((c) => [
        c.id,
        c.questionCount,
        c.answeredCount,
        c.correctCount,
      ]),
    ).toEqual([
      ['open', 5, 4, null],
      ['closed', 5, 4, 3],
      ['closed-untouched', 5, 0, null],
    ]);
  });
});

describe('SCRUM-37: cạnh tranh đóng bài với lưu và nộp', () => {
  function fixtures() {
    const assignment = {
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Bài',
      questions: SNAPSHOT,
      status: 'OPEN' as const,
      openedAt: NOW,
      closedAt: null,
      classroom: null,
    };
    const attempt = {
      id: 'attempt',
      assignmentId: assignment.id,
      accountId: MINH.id,
      status: 'IN_PROGRESS' as const,
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
      assignment,
    };
    const autoClosed = {
      ...attempt,
      status: 'AUTO_CLOSED' as const,
      closedAt: NOW,
      assignment: { ...assignment, status: 'CLOSED' as const, closedAt: NOW },
    };
    const closed = {
      ...assignment,
      status: 'CLOSED' as const,
      closedAt: NOW,
      recipients: [],
      attempts: [autoClosed],
    };
    return { assignment, attempt, autoClosed, closed };
  }

  it('close thắng save thì không nhận đáp án sau mốc đóng', async () => {
    const { service, repo } = await setup();
    const { assignment, attempt, autoClosed, closed } = fixtures();
    let current = attempt as typeof attempt | typeof autoClosed;
    repo.findById.mockResolvedValue(assignment as never);
    repo.findAttemptById.mockImplementation(async () => current as never);
    repo.closeWithAttempts.mockImplementation(async () => {
      current = autoClosed;
      return closed as never;
    });
    repo.saveAnswerIfVersion.mockResolvedValue(null);

    const [closeResult, saveResult] = await Promise.allSettled([
      service.close(HA, assignment.id),
      service.saveAnswer(MINH, attempt.id, 0, { choice: 0, version: 1 }),
    ]);

    expect(closeResult.status).toBe('fulfilled');
    expect(saveResult).toMatchObject({
      status: 'rejected',
      reason: { code: 'ASSIGNMENT_CLOSED' },
    });
  });

  it('close thắng submit thì lượt đang làm thành AUTO_CLOSED', async () => {
    const { service, repo } = await setup();
    const { assignment, attempt, autoClosed, closed } = fixtures();
    let current = attempt as typeof attempt | typeof autoClosed;
    repo.findById.mockResolvedValue(assignment as never);
    repo.findAttemptById.mockImplementation(async () => current as never);
    repo.closeWithAttempts.mockImplementation(async () => {
      current = autoClosed;
      return closed as never;
    });
    repo.submitIfInProgress.mockResolvedValue(null);

    const [closeResult, submitResult] = await Promise.allSettled([
      service.close(HA, assignment.id),
      service.submit(MINH, attempt.id),
    ]);

    expect(closeResult.status).toBe('fulfilled');
    expect(submitResult).toMatchObject({
      status: 'rejected',
      reason: { code: 'ASSIGNMENT_CLOSED' },
    });
  });
});

describe('SCRUM-37: khóa transaction ghi', () => {
  function repositoryWithTransaction() {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'assignment' }]),
      attempt: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      attemptAnswer: { upsert: jest.fn().mockResolvedValue(undefined) },
    };
    const prisma = {
      db: {
        $transaction: jest.fn(
          async (callback: (client: typeof tx) => unknown) => callback(tx),
        ),
      },
    };
    return { repository: new AssignmentsPrismaRepository(prisma as never), tx };
  }

  it('save khóa assignment trước khi update attempt', async () => {
    const { repository, tx } = repositoryWithTransaction();
    await repository.saveAnswerIfVersion('attempt', 0, 1, 1, NOW);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.attempt.updateMany.mock.invocationCallOrder[0],
    );
  });

  it('submit khóa assignment trước khi update attempt', async () => {
    const { repository, tx } = repositoryWithTransaction();
    await repository.submitIfInProgress('attempt', NOW);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.attempt.updateMany.mock.invocationCallOrder[0],
    );
  });
});

describe('SCRUM-50: tiến độ lớp theo danh sách đã giao', () => {
  const assignmentId = 'assignment-csc10004';
  const questions = [0, 1, 2].map((index) => ({
    ...SNAPSHOT[0],
    text: `CSC10004 câu ${index + 1}`,
  }));
  const recipients = Array.from({ length: 30 }, (_, index) => ({
    assignmentId,
    accountId: `hcmus-${index}`,
    name: `Sinh viên HCMUS ${index + 1}`,
  }));
  function makeAttempt(
    index: number,
    status: AttemptProgress['status'],
  ): AttemptProgress {
    return {
      deadlineAt: null,
      closeReason: null,
      violationCount: 0,
      id: `attempt-${index}`,
      assignmentId,
      accountId: recipients[index].accountId,
      status,
      currentIndex: 1,
      version: 3,
      startedAt: NOW,
      submittedAt: status === 'SUBMITTED' ? NOW : null,
      closedAt: status === 'AUTO_CLOSED' ? NOW : null,
      // Ba câu, trả lời hai (câu 1 bỏ chọn): repo đếm bằng _count có where, không tải câu trả lời.
      _count: { answers: 2 },
    };
  }
  function fixture(
    overrides: Partial<AssignmentWithProgress> = {},
  ): AssignmentWithProgress {
    return {
      timeLimitMinutes: null,
      antiCheat: null,
      id: assignmentId,
      ownerId: HA.id,
      quizId: 'quiz-csc10004',
      classId: 'class-csc10004',
      title: 'CSC10004 · Bài giao',
      questions,
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
      recipients,
      attempts: Array.from({ length: 20 }, (_, index) =>
        makeAttempt(index, index < 15 ? 'SUBMITTED' : 'IN_PROGRESS'),
      ),
      ...overrides,
    };
  }

  it('AC-12: 15 nộp/5 đang làm/10 chưa bắt đầu → đóng bài có 20/30 = 66.67%', async () => {
    const { service, repo, events } = await setup();
    const open = fixture();
    repo.findWithProgress.mockResolvedValue(open);
    const before = await service.get(HA, assignmentId);
    expect(before).toMatchObject({
      recipientCount: 30,
      submittedCount: 15,
      completionRate: 50,
      questionCount: 3,
    });
    expect(
      before.recipients.filter((r) => r.status === 'SUBMITTED'),
    ).toHaveLength(15);
    expect(
      before.recipients.filter((r) => r.status === 'IN_PROGRESS'),
    ).toHaveLength(5);
    expect(
      before.recipients.filter((r) => r.status === 'NOT_STARTED'),
    ).toHaveLength(10);
    const closed = fixture({
      status: 'CLOSED',
      closedAt: NOW,
      attempts: open.attempts.map((a, index) =>
        index < 15 ? a : makeAttempt(index, 'AUTO_CLOSED'),
      ),
    });
    repo.findById.mockResolvedValue(open);
    repo.closeWithAttempts.mockResolvedValue(closed);
    const after = await service.close(HA, assignmentId);
    expect(after).toMatchObject({
      recipientCount: 30,
      submittedCount: 20,
      completionRate: 66.67,
    });
    expect(
      after.recipients.filter((r) => r.status === 'AUTO_CLOSED'),
    ).toHaveLength(5);
    expect(
      after.recipients.filter((r) => r.status === 'NOT_STARTED'),
    ).toHaveLength(10);
    expect(events.emit).toHaveBeenCalledWith(
      EVENTS.assignmentClosed,
      expect.objectContaining({
        recipientIds: recipients.slice(0, 20).map((r) => r.accountId),
      }),
    );
  });

  it.each(['NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'AUTO_CLOSED'] as const)(
    '%s có dữ liệu tiến độ nhưng không có trường điểm/đáp án',
    async (status) => {
      const { service, repo } = await setup();
      repo.findWithProgress.mockResolvedValue(
        fixture({
          recipients: [recipients[0]],
          status: status === 'AUTO_CLOSED' ? 'CLOSED' : 'OPEN',
          attempts: status === 'NOT_STARTED' ? [] : [makeAttempt(0, status)],
        }),
      );
      const result = await service.get(HA, assignmentId);
      expect(result.recipients[0]).toEqual({
        accountId: recipients[0].accountId,
        name: recipients[0].name,
        status,
        answeredCount: status === 'NOT_STARTED' ? 0 : 2,
        submittedAt:
          status === 'SUBMITTED' || status === 'AUTO_CLOSED'
            ? NOW.toISOString()
            : null,
      });
      expect(Object.keys(result.recipients[0]).sort()).toEqual([
        'accountId',
        'answeredCount',
        'name',
        'status',
        'submittedAt',
      ]);
      expect(repo.startAttempt).not.toHaveBeenCalled();
    },
  );

  it.each([
    [MINH, 'NOT_OWNER'],
    [{ ...HA, id: 'other-teacher' }, 'NOT_OWNER'],
  ] as const)('không phải chủ bài bị chặn ($id)', async (user, code) => {
    const { service, repo } = await setup();
    repo.findWithProgress.mockResolvedValue(fixture());
    await expect(service.get(user, assignmentId)).rejects.toMatchObject({
      code,
    });
  });

  it('danh sách rỗng trả 0%, không chia cho 0 hoặc tự sinh lượt', async () => {
    const { service, repo } = await setup();
    repo.findWithProgress.mockResolvedValue(
      fixture({ recipients: [], attempts: [] }),
    );
    const result = await service.get(HA, assignmentId);
    expect(result).toMatchObject({
      recipientCount: 0,
      submittedCount: 0,
      completionRate: 0,
      recipients: [],
    });
    expect(repo.startAttempt).not.toHaveBeenCalled();
  });

  it('đọc recipients đã chốt, không tải lại roster và tên tài khoản hiện tại', async () => {
    const { service, repo } = await setup();
    repo.findWithProgress.mockResolvedValue(
      fixture({
        recipients: [{ ...recipients[0], name: 'Tên HCMUS lúc giao' }],
        attempts: [],
      }),
    );
    const result = await service.get(HA, assignmentId);
    expect(result.recipients).toHaveLength(1);
    expect(result.recipients[0].name).toBe('Tên HCMUS lúc giao');
    expect(repo.findClassWithRoster).not.toHaveBeenCalled();
  });

  it('danh sách bài theo lớp truyền owner/classId và dùng số lượt chốt', async () => {
    const { service, repo } = await setup();
    repo.listByOwner.mockResolvedValue({
      items: [{ ...fixture(), _count: { recipients: 30, attempts: 20 } }],
      total: 1,
    });
    const result = await service.list(HA, { classId: 'class-csc10004' });
    expect(repo.listByOwner).toHaveBeenCalledWith(
      expect.objectContaining({ ownerId: HA.id, classId: 'class-csc10004' }),
    );
    expect(result.data[0]).toMatchObject({
      recipientCount: 30,
      submittedCount: 20,
    });
  });
});

describe('Adapter chấm bài tự làm (SCRUM-47)', () => {
  const questions: QuestionSnapshot[] = [0, 1, 2, 3, 0].map((correctIndex) => ({
    text: 'CSC10004: chọn đáp án đúng',
    options: ['A', 'B', 'C', 'D'],
    correctIndex,
  }));

  it('AC-07 giữ hợp đồng kết quả cũ: 300 điểm, 60%', () => {
    expect(scoreAnswers(questions, [0, 1, 2, 0, null])).toEqual({
      correctCount: 3,
      questionCount: 5,
      score: 300,
      accuracy: 60,
    });
  });

  it('đáp án thiếu không thu nhỏ mẫu số', () => {
    expect(scoreAnswers(questions, [0, 1])).toEqual({
      correctCount: 2,
      questionCount: 5,
      score: 200,
      accuracy: 40,
    });
  });
});

describe('AssignmentsPrismaRepository.findQuizForSnapshot (SCRUM-104)', () => {
  it('lấy quiz và câu hỏi trong một câu SQL (join) để không trộn hai phiên bản', async () => {
    const quiz = { id: 'quiz-1', title: 'A', questions: [] };
    const findUnique = jest.fn().mockResolvedValue(quiz);
    const repo = new AssignmentsPrismaRepository({
      db: { quiz: { findUnique } },
    } as unknown as PrismaService);

    await expect(repo.findQuizForSnapshot('quiz-1')).resolves.toBe(quiz);
    expect(findUnique).toHaveBeenCalledWith({
      relationLoadStrategy: 'join',
      where: { id: 'quiz-1' },
      select: {
        id: true,
        ownerId: true,
        title: true,
        status: true,
        questions: { orderBy: { position: 'asc' } },
      },
    });
  });
});

describe('AssignmentsService.update sửa cài đặt bài đã giao (RB-105)', () => {
  const assignmentId = 'assignment-csc10003';
  const CLASS_ID = 'class-csc10003';
  const HUY = 'hcmus-huy';
  const LAN = 'hcmus-lan';
  const NGOC = 'hcmus-ngoc';
  const KHOA: AuthUser = {
    kind: 'REGULAR',
    id: '33333333-3333-4333-8333-333333333333',
    email: 'khoa.le@hcmus.edu.vn',
    name: 'Lê Minh Khoa',
    activeOrgId: ORG,
    memberships: [{ orgId: ORG, role: 'TEACHER' }],
  };
  const questions = [0, 1].map((correctIndex, index) => ({
    ...SNAPSHOT[0],
    text: `CSC10003 câu ${index + 1}`,
    correctIndex,
  }));

  /** Lượt kèm cả câu trả lời (findAttemptById) lẫn số câu đã trả lời (_count, màn theo dõi). */
  function makeAttempt(
    accountId: string,
    status: AttemptWithAnswers['status'],
  ): AttemptWithAnswers & AttemptProgress {
    return {
      id: `attempt-${accountId}`,
      assignmentId,
      accountId,
      status,
      currentIndex: 1,
      version: 3,
      startedAt: NOW,
      submittedAt: status === 'SUBMITTED' ? NOW : null,
      closedAt: status === 'AUTO_CLOSED' ? NOW : null,
      deadlineAt: null,
      closeReason: null,
      violationCount: 0,
      _count: { answers: 2 },
      answers: [0, 0].map((choice, questionIndex) => ({
        attemptId: `attempt-${accountId}`,
        questionIndex,
        choice,
        response: null,
        updatedAt: NOW,
      })),
    };
  }

  /** Bài lớp CSC10003: Huy đã nộp, Lan bị chốt khi đóng, Ngọc chưa bắt đầu. */
  function progress(
    overrides: Partial<AssignmentWithProgress> = {},
  ): AssignmentWithProgress {
    return {
      id: assignmentId,
      ownerId: HA.id,
      quizId: 'quiz-csc10003',
      classId: CLASS_ID,
      title: 'CSC10003 · Ôn tập con trỏ',
      questions,
      status: 'CLOSED',
      openedAt: NOW,
      closedAt: NOW,
      timeLimitMinutes: null,
      antiCheat: null,
      classroom: { name: 'CSC10003 · Nhóm 1', orgId: ORG },
      recipients: [HUY, LAN, NGOC].map((accountId) => ({
        assignmentId,
        accountId,
        name: `Sinh viên ${accountId}`,
      })),
      attempts: [
        makeAttempt(HUY, 'SUBMITTED'),
        makeAttempt(LAN, 'AUTO_CLOSED'),
      ],
      ...overrides,
    };
  }

  function record(full: AssignmentWithProgress): AssignmentRecord {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { recipients, attempts, ...rest } = full;
    return rest;
  }

  function classroom(archivedAt: Date | null) {
    return {
      id: CLASS_ID,
      orgId: ORG,
      ownerId: HA.id,
      name: 'CSC10003 · Nhóm 1',
      archivedAt,
      members: [],
    };
  }

  function auditActions(events: { emit: jest.Mock }): string[] {
    return events.emit.mock.calls
      .filter(([name]) => name === EVENTS.auditAction)
      .map(([, event]) => event.action);
  }

  it('không có bài thì ASSIGNMENT_NOT_FOUND; không phải chủ bài thì NOT_OWNER (403)', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(null);
    await expect(
      service.update(HA, assignmentId, { title: 'CSC10003 · Tên mới' }),
    ).rejects.toMatchObject({ status: 404, code: 'ASSIGNMENT_NOT_FOUND' });

    repo.findById.mockResolvedValue(record(progress()));
    await expect(
      service.update(MINH, assignmentId, { status: 'OPEN' }),
    ).rejects.toMatchObject({ status: 403, code: 'NOT_OWNER' });
    for (const dto of [
      { title: 'CSC10003 · Tên mới' },
      { status: 'OPEN' as const },
    ])
      await expect(
        service.update(KHOA, assignmentId, dto),
      ).rejects.toMatchObject({
        status: 403,
        code: 'NOT_OWNER',
      });

    expect(repo.updateSettings).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('body không có title lẫn status thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(record(progress()));
    await expect(service.update(HA, assignmentId, {})).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Cần gửi ít nhất một thay đổi.',
    });
    expect(repo.updateSettings).not.toHaveBeenCalled();
  });

  it('DTO: title trim, 1 đến 120 ký tự; status chỉ nhận OPEN', async () => {
    const check = async (body: object) =>
      validate(plainToInstance(UpdateAssignmentDto, body));
    const trimmed = plainToInstance(UpdateAssignmentDto, {
      title: '  CSC10003 · Ôn tập  ',
    });
    expect(trimmed.title).toBe('CSC10003 · Ôn tập');
    expect(await check({ title: 'a'.repeat(120) })).toHaveLength(0);
    expect(await check({ title: 'a'.repeat(121) })).not.toHaveLength(0);
    expect(await check({ title: '   ' })).not.toHaveLength(0);
    expect(await check({ status: 'OPEN' })).toHaveLength(0);
    expect(await check({ status: 'CLOSED' })).not.toHaveLength(0);
  });

  it.each(['OPEN', 'CLOSED'] as const)(
    'đổi title ở bài %s; bản chụp câu hỏi, lớp, danh sách được giao và quiz gốc không đổi; ghi nhật ký assignment.update',
    async (status) => {
      const { service, repo, events } = await setup();
      const before = progress({
        status,
        closedAt: status === 'CLOSED' ? NOW : null,
      });
      repo.findById.mockResolvedValue(record(before));
      repo.updateSettings.mockResolvedValue({
        ...before,
        title: 'CSC10003 · Ôn tập con trỏ (lần 2)',
      });

      const detail = await service.update(HA, assignmentId, {
        title: 'CSC10003 · Ôn tập con trỏ (lần 2)',
      });

      expect(repo.updateSettings).toHaveBeenCalledWith(assignmentId, {
        title: 'CSC10003 · Ôn tập con trỏ (lần 2)',
        reopen: false,
      });
      expect(detail).toMatchObject({
        title: 'CSC10003 · Ôn tập con trỏ (lần 2)',
        status,
        classId: CLASS_ID,
        quizId: 'quiz-csc10003',
        questionCount: 2,
        recipientCount: 3,
      });
      // Không đọc hay sửa quiz gốc, không đổi lớp: chỉ ghi tên hoạt động.
      expect(repo.findQuizForSnapshot).not.toHaveBeenCalled();
      expect(repo.findClassWithRoster).not.toHaveBeenCalled();
      expect(repo.updateSnapshot).not.toHaveBeenCalled();
      expect(auditActions(events)).toEqual(['assignment.update']);
      expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
        actorId: HA.id,
        action: 'assignment.update',
        targetId: assignmentId,
        orgId: ORG,
      });
    },
  );

  it('title trùng tên hiện tại thì không ghi, không ghi nhật ký', async () => {
    const { service, repo, events } = await setup();
    const current = progress();
    repo.findById.mockResolvedValue(record(current));
    repo.findWithProgress.mockResolvedValue(current);
    await expect(
      service.update(HA, assignmentId, { title: current.title }),
    ).resolves.toMatchObject({ title: current.title });
    expect(repo.updateSettings).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('mở lại bài CLOSED: status OPEN, closedAt null, lượt SUBMITTED và AUTO_CLOSED giữ nguyên; ghi nhật ký assignment.reopen', async () => {
    const { service, repo, events } = await setup();
    const closed = progress();
    repo.findById.mockResolvedValue(record(closed));
    repo.findClassWithRoster.mockResolvedValue(classroom(null));
    repo.updateSettings.mockResolvedValue({
      ...closed,
      status: 'OPEN',
      closedAt: null,
    });

    const detail = await service.update(HA, assignmentId, { status: 'OPEN' });

    expect(repo.findClassWithRoster).toHaveBeenCalledWith(CLASS_ID);
    expect(repo.updateSettings).toHaveBeenCalledWith(assignmentId, {
      title: undefined,
      reopen: true,
    });
    expect(detail).toMatchObject({
      status: 'OPEN',
      closedAt: null,
      submittedCount: 2,
      recipientCount: 3,
    });
    expect(
      Object.fromEntries(detail.recipients.map((r) => [r.accountId, r.status])),
    ).toEqual({
      [HUY]: 'SUBMITTED',
      [LAN]: 'AUTO_CLOSED',
      [NGOC]: 'NOT_STARTED',
    });
    expect(auditActions(events)).toEqual(['assignment.reopen']);
    // Mở lại không công bố gì: không phát assignmentClosed.
    expect(events.emit).not.toHaveBeenCalledWith(
      EVENTS.assignmentClosed,
      expect.anything(),
    );
  });

  it('đổi tên và mở lại trong một yêu cầu ghi hai dòng nhật ký', async () => {
    const { service, repo, events } = await setup();
    const closed = progress();
    repo.findById.mockResolvedValue(record(closed));
    repo.findClassWithRoster.mockResolvedValue(classroom(null));
    repo.updateSettings.mockResolvedValue({
      ...closed,
      title: 'CSC10003 · Làm bù',
      status: 'OPEN',
      closedAt: null,
    });

    await service.update(HA, assignmentId, {
      title: 'CSC10003 · Làm bù',
      status: 'OPEN',
    });

    expect(repo.updateSettings).toHaveBeenCalledWith(assignmentId, {
      title: 'CSC10003 · Làm bù',
      reopen: true,
    });
    expect(auditActions(events)).toEqual([
      'assignment.update',
      'assignment.reopen',
    ]);
  });

  it('status OPEN với bài đang OPEN thì trả chi tiết, không ghi gì', async () => {
    const { service, repo, events } = await setup();
    const open = progress({ status: 'OPEN', closedAt: null });
    repo.findById.mockResolvedValue(record(open));
    repo.findWithProgress.mockResolvedValue(open);

    await expect(
      service.update(HA, assignmentId, { status: 'OPEN' }),
    ).resolves.toMatchObject({ id: assignmentId, status: 'OPEN' });
    expect(repo.updateSettings).not.toHaveBeenCalled();
    expect(repo.findClassWithRoster).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('mở lại bài giao cho lớp đã lưu trữ thì CLASS_ARCHIVED, không ghi cả tên đi kèm', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue(record(progress()));
    repo.findClassWithRoster.mockResolvedValue(classroom(NOW));

    for (const dto of [
      { status: 'OPEN' as const },
      { status: 'OPEN' as const, title: 'CSC10003 · Làm bù' },
    ])
      await expect(service.update(HA, assignmentId, dto)).rejects.toMatchObject(
        { status: 409, code: 'CLASS_ARCHIVED' },
      );
    expect(repo.updateSettings).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('lớp đã lưu trữ vẫn đổi tên được (chỉ chặn mở lại)', async () => {
    const { service, repo } = await setup();
    const closed = progress();
    repo.findById.mockResolvedValue(record(closed));
    repo.findClassWithRoster.mockResolvedValue(classroom(NOW));
    repo.updateSettings.mockResolvedValue({
      ...closed,
      title: 'CSC10003 · Lưu',
    });

    await expect(
      service.update(HA, assignmentId, { title: 'CSC10003 · Lưu' }),
    ).resolves.toMatchObject({ title: 'CSC10003 · Lưu', status: 'CLOSED' });
  });

  it('bài giao bằng link mở lại được, không cần kiểm tra lớp', async () => {
    const { service, repo } = await setup();
    const linked = progress({ classId: null, classroom: null });
    repo.findById.mockResolvedValue(record(linked));
    repo.updateSettings.mockResolvedValue({
      ...linked,
      status: 'OPEN',
      closedAt: null,
    });

    await expect(
      service.update(HA, assignmentId, { status: 'OPEN' }),
    ).resolves.toMatchObject({ status: 'OPEN' });
    expect(repo.findClassWithRoster).not.toHaveBeenCalled();
  });

  it('sau khi mở lại: getResult trả RESULT_NOT_PUBLISHED, listMine trả correctCount null; người chưa bắt đầu bắt đầu được; lượt đã chốt không làm tiếp', async () => {
    const { service, repo } = await setup();
    const reopened = progress({ status: 'OPEN', closedAt: null });
    const reopenedRecord = record(reopened);
    const learner = (id: string): AuthUser => ({ ...MINH, id });
    const attemptOf = (accountId: string) => {
      // progress() dựng lượt bằng makeAttempt nên có cả answers; kiểu AssignmentWithProgress chỉ khai báo tiến độ.
      const attempt = reopened.attempts.find(
        (a) => a.accountId === accountId,
      ) as (AttemptWithAnswers & AttemptProgress) | undefined;
      return attempt ? { ...attempt, assignment: reopenedRecord } : null;
    };
    repo.findById.mockResolvedValue(reopenedRecord);
    repo.findAttemptById.mockImplementation(
      async (attemptId) =>
        attemptOf(attemptId.replace('attempt-', '')) as never,
    );

    // Huy đã nộp: kết quả ẩn lại, không sửa được nữa.
    await expect(
      service.getResult(learner(HUY), `attempt-${HUY}`),
    ).rejects.toMatchObject({ status: 409, code: 'RESULT_NOT_PUBLISHED' });
    await expect(
      service.saveAnswer(learner(HUY), `attempt-${HUY}`, 0, {
        choice: 1,
        version: 3,
      }),
    ).rejects.toMatchObject({ code: 'ATTEMPT_SUBMITTED' });

    // Lan bị chốt khi đóng: bắt đầu lại chỉ trả lượt cũ (RB-11), không mở cho làm tiếp.
    repo.findRecipient.mockResolvedValue(reopened.recipients[1]);
    repo.findAttemptOf.mockResolvedValue(makeAttempt(LAN, 'AUTO_CLOSED'));
    await expect(
      service.startAttempt(learner(LAN), assignmentId),
    ).resolves.toMatchObject({ id: `attempt-${LAN}`, status: 'AUTO_CLOSED' });
    expect(repo.startAttempt).not.toHaveBeenCalled();
    await expect(
      service.submit(learner(LAN), `attempt-${LAN}`),
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_CLOSED' });

    // Ngọc chưa bắt đầu: bắt đầu được một lượt mới.
    repo.findRecipient.mockResolvedValue(reopened.recipients[2]);
    repo.findAttemptOf.mockResolvedValue(null);
    repo.startAttempt.mockResolvedValue(makeAttempt(NGOC, 'IN_PROGRESS'));
    await expect(
      service.startAttempt(learner(NGOC), assignmentId),
    ).resolves.toMatchObject({
      id: `attempt-${NGOC}`,
      status: 'IN_PROGRESS',
      assignmentStatus: 'OPEN',
    });
    expect(repo.startAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ assignmentId, accountId: NGOC }),
    );

    // Thẻ bài S-01: chưa công bố nên không có số câu đúng.
    repo.listForRecipient.mockResolvedValue([
      {
        ...reopenedRecord,
        questionCount: questions.length,
        attempts: [
          {
            id: reopened.attempts[0].id,
            status: reopened.attempts[0].status,
            answeredCount: 2,
            answers: null,
          },
        ],
      },
    ]);
    const [card] = await service.listMine(learner(HUY));
    expect(card).toMatchObject({
      status: 'OPEN',
      attemptStatus: 'SUBMITTED',
      correctCount: null,
    });
  });

  it('đóng lại sau khi mở lại thì công bố lại và báo người học như lần đóng đầu', async () => {
    const { service, repo, events } = await setup();
    const reopened = progress({ status: 'OPEN', closedAt: null });
    repo.findById.mockResolvedValue(record(reopened));
    repo.closeWithAttempts.mockResolvedValue(progress());

    await expect(service.close(HA, assignmentId)).resolves.toMatchObject({
      status: 'CLOSED',
    });
    expect(events.emit).toHaveBeenCalledWith(EVENTS.assignmentClosed, {
      assignmentId,
      title: reopened.title,
      recipientIds: [HUY, LAN],
    });

    const closedRecord = record(progress());
    repo.findAttemptById.mockResolvedValue({
      ...makeAttempt(HUY, 'SUBMITTED'),
      assignment: closedRecord,
    });
    await expect(
      service.getResult({ ...MINH, id: HUY }, `attempt-${HUY}`),
    ).resolves.toMatchObject({ status: 'SUBMITTED', correctCount: 1 });
  });

  it('repo.updateSettings trả null (yêu cầu mở lại khác vừa thắng) thì trả trạng thái hiện tại, không lỗi', async () => {
    const { service, repo, events } = await setup();
    const closed = progress();
    const reopenedByOther = progress({ status: 'OPEN', closedAt: null });
    repo.findById.mockResolvedValue(record(closed));
    repo.findClassWithRoster.mockResolvedValue(classroom(null));
    repo.updateSettings.mockResolvedValue(null);
    repo.findWithProgress.mockResolvedValue(reopenedByOther);

    await expect(
      service.update(HA, assignmentId, { status: 'OPEN' }),
    ).resolves.toMatchObject({ status: 'OPEN', closedAt: null });
    expect(repo.updateSettings).toHaveBeenCalledTimes(1);
    expect(auditActions(events)).toEqual([]);
  });

  it('thua cạnh tranh mở lại nhưng có title thì vẫn đổi tên, chỉ ghi nhật ký assignment.update', async () => {
    const { service, repo, events } = await setup();
    const closed = progress();
    repo.findById.mockResolvedValue(record(closed));
    repo.findClassWithRoster.mockResolvedValue(classroom(null));
    repo.updateSettings
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(
        progress({ status: 'OPEN', closedAt: null, title: 'CSC10003 · Bù' }),
      );

    await expect(
      service.update(HA, assignmentId, {
        status: 'OPEN',
        title: 'CSC10003 · Bù',
      }),
    ).resolves.toMatchObject({ status: 'OPEN', title: 'CSC10003 · Bù' });
    expect(repo.updateSettings).toHaveBeenNthCalledWith(2, assignmentId, {
      title: 'CSC10003 · Bù',
      reopen: false,
    });
    expect(auditActions(events)).toEqual(['assignment.update']);
  });
});

describe('AssignmentsPrismaRepository.updateSettings (RB-105)', () => {
  function setupAdapter(count = 1) {
    const updateMany = jest.fn().mockResolvedValue({ count });
    const findUnique = jest.fn().mockResolvedValue({ id: 'assignment' });
    const tx = { assignment: { updateMany, findUnique } };
    const transaction = jest.fn(
      async (operation: (client: typeof tx) => Promise<unknown>) =>
        operation(tx),
    );
    const repo = new AssignmentsPrismaRepository({
      db: { $transaction: transaction },
    } as unknown as PrismaService);
    return { repo, updateMany, findUnique };
  }

  it('mở lại chỉ khớp bài còn CLOSED: đặt OPEN, closedAt null, không đụng lượt làm, rồi đọc lại kèm tiến độ', async () => {
    const { repo, updateMany, findUnique } = setupAdapter();
    await expect(
      repo.updateSettings('assignment', { reopen: true }),
    ).resolves.toEqual({ id: 'assignment' });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'assignment', status: 'CLOSED' },
      data: { status: 'OPEN', closedAt: null },
    });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'assignment' },
        include: expect.objectContaining({
          attempts: { include: { _count: expect.anything() } },
        }),
      }),
    );
  });

  it('đổi tên không có điều kiện trạng thái', async () => {
    const { repo, updateMany } = setupAdapter();
    await repo.updateSettings('assignment', {
      title: 'CSC10003 · Tên mới',
      reopen: false,
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'assignment' },
      data: { title: 'CSC10003 · Tên mới' },
    });
  });

  it('bài không còn CLOSED (mở lại khác vừa thắng) thì trả null, không đọc lại', async () => {
    const { repo, findUnique } = setupAdapter(0);
    await expect(
      repo.updateSettings('assignment', {
        title: 'CSC10003 · Tên mới',
        reopen: true,
      }),
    ).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });
});

describe('AssignmentsService.addAcceptedAnswer thêm đáp án rồi chấm lại (RB-104)', () => {
  const assignmentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const fillIn = (
    patch: Partial<Extract<AnyQuestionSnapshot, { type: 'FILL_IN' }>> = {},
  ): Extract<AnyQuestionSnapshot, { type: 'FILL_IN' }> => ({
    type: 'FILL_IN',
    text: 'CSC10004: độ phức tạp tìm kiếm nhị phân?',
    acceptedAnswers: ['O(log n)'],
    caseSensitive: false,
    ignoreDiacritics: true,
    ignoreWhitespace: true,
    numeric: false,
    ...patch,
  });

  const recordOf = (
    questions: AnyQuestionSnapshot[],
    patch: Partial<AssignmentRecord> = {},
  ): AssignmentRecord => ({
    id: assignmentId,
    ownerId: HA.id,
    quizId: '33333333-3333-4333-8333-333333333333',
    classId: '44444444-4444-4444-8444-444444444444',
    title: 'CSC10004 · Bài tập cây AVL',
    status: 'CLOSED',
    questions: questions as unknown as AssignmentRecord['questions'],
    openedAt: NOW,
    closedAt: NOW,
    timeLimitMinutes: null,
    antiCheat: null,
    classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
    ...patch,
  });

  it('không có bài thì ASSIGNMENT_NOT_FOUND; không phải chủ bài thì NOT_OWNER', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValueOnce(null);
    await expect(
      service.addAcceptedAnswer(HA, assignmentId, 0, { answer: 'log n' }),
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_NOT_FOUND' });

    repo.findById.mockResolvedValue(recordOf([fillIn()]));
    await expect(
      service.addAcceptedAnswer(MINH, assignmentId, 0, { answer: 'log n' }),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });

    const otherTeacher: AuthUser = {
      ...HA,
      id: '99999999-9999-4999-8999-999999999999',
      email: 'huy.pq@hcmus.edu.vn',
    };
    await expect(
      service.addAcceptedAnswer(otherTeacher, assignmentId, 0, {
        answer: 'log n',
      }),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    expect(repo.updateSnapshot).not.toHaveBeenCalled();
  });

  it('questionIndex ngoài bản chụp thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(recordOf([fillIn()]));
    for (const badIndex of [-1, 1, 5]) {
      await expect(
        service.addAcceptedAnswer(HA, assignmentId, badIndex, {
          answer: 'log n',
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    }
    expect(repo.updateSnapshot).not.toHaveBeenCalled();
  });

  it('câu không phải FILL_IN thì QUESTION_NOT_FILL_IN', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(recordOf([...SNAPSHOT, fillIn()]));
    await expect(
      service.addAcceptedAnswer(HA, assignmentId, 0, { answer: 'A' }),
    ).rejects.toMatchObject({ code: 'QUESTION_NOT_FILL_IN' });
    expect(repo.updateSnapshot).not.toHaveBeenCalled();
  });

  it('đáp án trùng sau khi chuẩn hoá theo cách so của câu (hoa thường, dấu, khoảng trắng, số) thì ACCEPTED_ANSWER_EXISTS', async () => {
    const { service, repo } = await setup();
    const textQ = fillIn({
      acceptedAnswers: ['Cây cân bằng'],
      caseSensitive: false,
      ignoreDiacritics: true,
      ignoreWhitespace: true,
    });
    repo.findById.mockResolvedValueOnce(recordOf([textQ]));
    repo.updateSnapshot.mockImplementationOnce(async (_id, mutate) =>
      mutate([textQ]),
    );
    await expect(
      service.addAcceptedAnswer(HA, assignmentId, 0, {
        answer: '  cay   canbang ',
      }),
    ).rejects.toMatchObject({ code: 'ACCEPTED_ANSWER_EXISTS' });

    const numQ = fillIn({
      acceptedAnswers: ['0,5'],
      numeric: true,
    });
    repo.findById.mockResolvedValueOnce(recordOf([numQ]));
    repo.updateSnapshot.mockImplementationOnce(async (_id, mutate) =>
      mutate([numQ]),
    );
    await expect(
      service.addAcceptedAnswer(HA, assignmentId, 0, { answer: '0.50' }),
    ).rejects.toMatchObject({ code: 'ACCEPTED_ANSWER_EXISTS' });
  });

  it('đã đủ 10 đáp án hoặc câu numeric mà đáp án không phải số thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    const fullQ = fillIn({
      acceptedAnswers: Array.from({ length: 10 }, (_, i) => `ans-${i + 1}`),
    });
    repo.findById.mockResolvedValueOnce(recordOf([fullQ]));
    repo.updateSnapshot.mockImplementationOnce(async (_id, mutate) =>
      mutate([fullQ]),
    );
    await expect(
      service.addAcceptedAnswer(HA, assignmentId, 0, { answer: 'ans-11' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    const numQ = fillIn({ acceptedAnswers: ['42'], numeric: true });
    repo.findById.mockResolvedValueOnce(recordOf([numQ]));
    repo.updateSnapshot.mockImplementationOnce(async (_id, mutate) =>
      mutate([numQ]),
    );
    await expect(
      service.addAcceptedAnswer(HA, assignmentId, 0, {
        answer: 'bốn mươi hai',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('nối đáp án vào bản chụp qua repo.updateSnapshot, không xoá đáp án cũ, không đổi quiz gốc', async () => {
    const { service, repo } = await setup();
    const original = fillIn({ acceptedAnswers: ['O(log n)'] });
    const snapshot: AnyQuestionSnapshot[] = [...SNAPSHOT, original];
    repo.findById.mockResolvedValue(recordOf(snapshot));
    let persisted: AnyQuestionSnapshot[] = [];
    repo.updateSnapshot.mockImplementation(async (_id, mutate) => {
      persisted = mutate(snapshot);
      return persisted;
    });
    repo.listQuestionAnswers.mockResolvedValue([]);

    const result = await service.addAcceptedAnswer(HA, assignmentId, 1, {
      answer: '  log2(n)  ',
    });

    expect(result).toEqual({
      activityId: assignmentId,
      type: 'ASSIGNMENT',
      questionIndex: 1,
      acceptedAnswers: ['O(log n)', 'log2(n)'],
      changedCount: 0,
    });
    expect(original.acceptedAnswers).toEqual(['O(log n)']);
    expect((persisted[1] as typeof original).acceptedAnswers).toEqual([
      'O(log n)',
      'log2(n)',
    ]);
    expect(persisted[0]).toEqual(SNAPSHOT[0]);
  });

  it('changedCount đếm lượt đã chốt có câu này đổi từ WRONG sang CORRECT; getResult sau đó trả điểm mới', async () => {
    const { service, repo } = await setup();
    const q0 = fillIn({ acceptedAnswers: ['O(log n)'] });
    let savedSnapshot: AnyQuestionSnapshot[] = [q0];
    repo.findById.mockResolvedValue(recordOf(savedSnapshot));
    repo.updateSnapshot.mockImplementation(async (_id, mutate) => {
      savedSnapshot = mutate(savedSnapshot);
      return savedSnapshot;
    });
    repo.listQuestionAnswers.mockResolvedValue([
      // Đã đúng sẵn → không đếm
      {
        accountId: 'sv-da-dung',
        attemptStatus: 'SUBMITTED',
        choice: null,
        response: { text: 'O(log n)' },
      },
      // Đổi WRONG → CORRECT (SUBMITTED) → đếm
      {
        accountId: MINH.id,
        attemptStatus: 'SUBMITTED',
        choice: null,
        response: { text: 'log2(n)' },
      },
      // Đổi WRONG → CORRECT (AUTO_CLOSED) → đếm
      {
        accountId: 'sv-auto',
        attemptStatus: 'AUTO_CLOSED',
        choice: null,
        response: { text: 'LOG2(N)' },
      },
      // Đang làm dở IN_PROGRESS → không tính là lượt đã chốt
      {
        accountId: 'sv-dang-lam',
        attemptStatus: 'IN_PROGRESS',
        choice: null,
        response: { text: 'log2(n)' },
      },
      // Vẫn sai → không đếm
      {
        accountId: 'sv-sai',
        attemptStatus: 'SUBMITTED',
        choice: null,
        response: { text: 'O(n)' },
      },
    ]);

    const res = await service.addAcceptedAnswer(HA, assignmentId, 0, {
      answer: 'log2(n)',
    });
    expect(res.changedCount).toBe(2);

    // Kiểm tra getResult đọc từ bản chụp mới trả điểm 100 cho Trần Minh.
    repo.findAttemptById.mockResolvedValue({
      id: 'att-minh',
      assignmentId,
      accountId: MINH.id,
      status: 'SUBMITTED',
      closeReason: null,
      violationCount: 0,
      currentIndex: 0,
      version: 2,
      startedAt: NOW,
      submittedAt: NOW,
      closedAt: null,
      deadlineAt: null,
      answers: [
        {
          attemptId: 'att-minh',
          questionIndex: 0,
          choice: null,
          response: { text: 'log2(n)' },
          updatedAt: NOW,
        },
      ],
      assignment: recordOf(savedSnapshot),
    });
    const attemptResult = await service.getResult(MINH, 'att-minh');
    expect(attemptResult.score).toBe(100);
    expect(attemptResult.correctCount).toBe(1);
    expect(attemptResult.items[0]?.grade).toBe('CORRECT');
  });

  it('bài CLOSED: phát activityRegraded với tài khoản có điểm tăng; bài OPEN thì không phát', async () => {
    const { service, repo, events } = await setup();
    const q0 = fillIn({ acceptedAnswers: ['O(log n)'] });
    repo.updateSnapshot.mockImplementation(async (_id, mutate) => mutate([q0]));
    repo.listQuestionAnswers.mockResolvedValue([
      {
        accountId: MINH.id,
        attemptStatus: 'SUBMITTED',
        choice: null,
        response: { text: 'log n' },
      },
    ]);

    repo.findById.mockResolvedValueOnce(recordOf([q0], { status: 'CLOSED' }));
    await service.addAcceptedAnswer(HA, assignmentId, 0, { answer: 'log n' });
    expect(events.emit).toHaveBeenCalledWith(EVENTS.activityRegraded, {
      type: 'ASSIGNMENT',
      activityId: assignmentId,
      title: 'CSC10004 · Bài tập cây AVL',
      recipientIds: [MINH.id],
    });

    events.emit.mockClear();
    repo.findById.mockResolvedValueOnce(
      recordOf([q0], { status: 'OPEN', closedAt: null }),
    );
    const openRes = await service.addAcceptedAnswer(HA, assignmentId, 0, {
      answer: 'log n',
    });
    expect(openRes.changedCount).toBe(1);
    expect(events.emit).not.toHaveBeenCalledWith(
      EVENTS.activityRegraded,
      expect.anything(),
    );
  });

  it('ghi nhật ký assignment.regrade, không kèm đáp án', async () => {
    const { service, repo, events } = await setup();
    const q0 = fillIn({ acceptedAnswers: ['O(log n)'] });
    repo.findById.mockResolvedValue(recordOf([q0]));
    repo.updateSnapshot.mockImplementation(async (_id, mutate) => mutate([q0]));
    repo.listQuestionAnswers.mockResolvedValue([]);

    await service.addAcceptedAnswer(HA, assignmentId, 0, {
      answer: 'đáp-án-bí-mật',
    });

    const auditCalls = events.emit.mock.calls.filter(
      ([name]) => name === EVENTS.auditAction,
    );
    expect(auditCalls).toEqual([
      [
        EVENTS.auditAction,
        {
          actorId: HA.id,
          action: 'assignment.regrade',
          targetId: assignmentId,
          orgId: ORG,
        },
      ],
    ]);
    expect(JSON.stringify(auditCalls)).not.toContain('đáp-án-bí-mật');
  });
});

describe('AssignmentsPrismaRepository.updateSnapshot và listQuestionAnswers (RB-104)', () => {
  it('khoá dòng bài giao bằng SELECT FOR UPDATE, gọi mutate và ghi questions mới', async () => {
    const initial = [
      {
        type: 'FILL_IN' as const,
        text: 'CSC10004?',
        acceptedAnswers: ['O(log n)'],
        caseSensitive: false,
        ignoreDiacritics: false,
        ignoreWhitespace: true,
        numeric: false,
      },
    ];
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ questions: initial }]),
      assignment: { update: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      db: {
        $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
        attemptAnswer: { findMany: jest.fn().mockResolvedValue([]) },
      },
    };
    const repo = new AssignmentsPrismaRepository(
      prisma as unknown as PrismaService,
    );

    const updated = await repo.updateSnapshot('assign-1', (qs) => [
      {
        ...(qs[0] as (typeof initial)[0]),
        acceptedAnswers: ['O(log n)', 'log n'],
      },
    ]);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.assignment.update).toHaveBeenCalledWith({
      where: { id: 'assign-1' },
      data: { questions: updated },
    });
    expect(updated).toHaveLength(1);
  });

  it('không tìm thấy bài trong giao dịch thì ném ASSIGNMENT_NOT_FOUND, không ghi', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      assignment: { update: jest.fn() },
    };
    const repo = new AssignmentsPrismaRepository({
      db: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) },
    } as unknown as PrismaService);

    await expect(
      repo.updateSnapshot('missing', (qs) => qs),
    ).rejects.toMatchObject({ code: 'ASSIGNMENT_NOT_FOUND' });
    expect(tx.assignment.update).not.toHaveBeenCalled();
  });
});

describe('toAttemptResult giải thích đáp án (RB-103)', () => {
  it.todo(
    'mỗi item có explanation từ bản chụp; bản chụp cũ không có giải thích thì null',
  );
  it.todo('toAttemptView không có explanation (chưa công bố, RB-16)');
});

describe('SCRUM-282: bỏ chọn xoá câu trả lời, response sai hình không gây 500', () => {
  const MULTI_SNAPSHOT = [
    {
      type: 'MULTIPLE_CHOICE',
      text: 'CSC10004: cấu trúc nào là tuyến tính?',
      options: ['Mảng', 'Danh sách liên kết', 'Cây', 'Đồ thị'],
      correctIndexes: [0, 1],
    },
    {
      type: 'FILL_IN',
      text: 'CSC10004: độ phức tạp tìm kiếm nhị phân?',
      acceptedAnswers: ['O(log n)'],
      caseSensitive: false,
      ignoreDiacritics: false,
      ignoreWhitespace: true,
      numeric: false,
    },
    {
      type: 'MATCHING',
      text: 'CSC10004: ghép cấu trúc với thao tác',
      pairs: [
        { left: 'Ngăn xếp', right: 'LIFO' },
        { left: 'Hàng đợi', right: 'FIFO' },
        { left: 'Heap', right: 'Lấy nhỏ nhất' },
      ],
      rightOrder: [2, 0, 1],
    },
  ];

  function attemptWith(
    answers: {
      questionIndex: number;
      choice: number | null;
      response: unknown;
    }[],
    assignmentStatus: 'OPEN' | 'CLOSED' = 'OPEN',
    status: 'IN_PROGRESS' | 'SUBMITTED' = 'IN_PROGRESS',
  ) {
    return {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status,
      currentIndex: 0,
      version: 3,
      startedAt: NOW,
      submittedAt: status === 'SUBMITTED' ? NOW : null,
      closedAt: null,
      answers: answers.map((a) => ({
        attemptId: 'attempt',
        updatedAt: NOW,
        ...a,
      })),
      assignment: {
        id: 'assignment',
        ownerId: HA.id,
        quizId: 'quiz',
        classId: null,
        title: 'CSC10004 — bài nhiều dạng',
        questions: MULTI_SNAPSHOT,
        status: assignmentStatus,
        openedAt: NOW,
        closedAt: assignmentStatus === 'CLOSED' ? NOW : null,
        classroom: null,
      },
    };
  }

  it('bỏ chọn gửi response null tường minh thì repository nhận null để xoá đáp án cũ (RB-13)', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(
      attemptWith([
        { questionIndex: 0, choice: null, response: { choices: [0, 1] } },
      ]) as never,
    );
    repo.saveAnswerIfVersion.mockResolvedValue({ version: 4, savedAt: NOW });

    await service.saveAnswer(MINH, 'attempt', 0, {
      choice: null,
      response: null,
      version: 3,
    });
    expect(repo.saveAnswerIfVersion).toHaveBeenCalledWith(
      'attempt',
      0,
      null,
      3,
      NOW,
      null,
    );
  });

  it('không gửi response thì repository không đổi response', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(attemptWith([]) as never);
    repo.saveAnswerIfVersion.mockResolvedValue({ version: 4, savedAt: NOW });

    await service.saveAnswer(MINH, 'attempt', 0, { choice: null, version: 3 });
    expect(repo.saveAnswerIfVersion).toHaveBeenCalledWith(
      'attempt',
      0,
      null,
      3,
      NOW,
    );
  });

  it.each([
    ['choices là số', 0, { choices: 5 }],
    ['choices ngoài khoảng', 0, { choices: [4] }],
    ['sai dạng câu', 0, { text: 'Mảng' }],
    ['text là số', 1, { text: 5 }],
    ['matches thiếu vế', 2, { matches: [1] }],
    ['thừa khoá', 1, { text: 'O(n)', choice: 1 }],
  ])(
    'response sai hình (%s) bị từ chối VALIDATION_FAILED, không ghi',
    async (_, questionIndex, response) => {
      const { service, repo } = await setup();
      repo.findAttemptById.mockResolvedValue(attemptWith([]) as never);
      await expect(
        service.saveAnswer(MINH, 'attempt', questionIndex, {
          choice: null,
          response: response as never,
          version: 3,
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(repo.saveAnswerIfVersion).not.toHaveBeenCalled();
    },
  );

  it.each([
    [0, { choices: [] }],
    [1, { text: '' }],
    [2, { matches: [1, null, null] }],
  ])(
    'câu %i nhận câu trả lời đang làm dở %j',
    async (questionIndex, response) => {
      const { service, repo } = await setup();
      repo.findAttemptById.mockResolvedValue(attemptWith([]) as never);
      repo.saveAnswerIfVersion.mockResolvedValue({ version: 4, savedAt: NOW });
      await service.saveAnswer(MINH, 'attempt', questionIndex, {
        choice: null,
        response: response as never,
        version: 3,
      });
      expect(repo.saveAnswerIfVersion).toHaveBeenCalledWith(
        'attempt',
        questionIndex,
        null,
        3,
        NOW,
        response,
      );
    },
  );

  it('response sai hình đã lưu từ trước không làm hỏng màn làm bài, kết quả và danh sách bài của tôi', async () => {
    const { service, repo } = await setup();
    const answers = [
      { questionIndex: 0, choice: null, response: { choices: 5 } },
      { questionIndex: 1, choice: null, response: { text: null } },
      { questionIndex: 2, choice: null, response: 'hỏng' },
    ];
    repo.findAttemptById.mockResolvedValue(
      attemptWith(answers, 'CLOSED', 'SUBMITTED') as never,
    );

    const view = await service.getAttempt(MINH, 'attempt');
    expect(view.answers).toEqual([null, null, null]);

    const result = await service.getResult(MINH, 'attempt');
    expect(result).toMatchObject({ correctCount: 0, score: 0 });
    expect(
      result.items.map((item) => ('grade' in item ? item.grade : null)),
    ).toEqual(['BLANK', 'BLANK', 'BLANK']);

    repo.listForRecipient.mockResolvedValue([
      {
        id: 'assignment',
        title: 'CSC10004 — bài nhiều dạng',
        classId: null,
        classroom: null,
        status: 'CLOSED',
        questions: MULTI_SNAPSHOT,
        questionCount: MULTI_SNAPSHOT.length,
        openedAt: NOW,
        attempts: [
          {
            id: 'attempt',
            status: 'SUBMITTED',
            answeredCount: answers.length,
            answers,
          },
        ],
      },
    ] as never);
    await expect(service.listMine(MINH)).resolves.toMatchObject([
      { correctCount: 0 },
    ]);
  });
});

describe('SCRUM-282: AssignmentsPrismaRepository ghi response', () => {
  function setupAdapter() {
    const upsert = jest.fn().mockResolvedValue(undefined);
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'assignment' }]),
      attempt: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      attemptAnswer: { upsert },
    };
    const repo = new AssignmentsPrismaRepository({
      db: {
        $transaction: (operation: (client: typeof tx) => Promise<unknown>) =>
          operation(tx),
      },
    } as unknown as PrismaService);
    return { repo, upsert };
  }

  it('response null ghi SQL NULL (Prisma.DbNull) để xoá đáp án cũ', async () => {
    const { repo, upsert } = setupAdapter();
    await repo.saveAnswerIfVersion('attempt', 0, null, 7, NOW, null);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { choice: null, updatedAt: NOW, response: Prisma.DbNull },
        create: expect.objectContaining({ response: Prisma.DbNull }),
      }),
    );
  });

  it('response có giá trị thì ghi đè; không truyền response thì giữ nguyên cột', async () => {
    const { repo, upsert } = setupAdapter();
    await repo.saveAnswerIfVersion('attempt', 0, null, 7, NOW, {
      choices: [1],
    });
    expect(upsert.mock.calls[0][0].update).toEqual({
      choice: null,
      updatedAt: NOW,
      response: { choices: [1] },
    });

    await repo.saveAnswerIfVersion('attempt', 0, 2, 8, NOW);
    expect(upsert.mock.calls[1][0].update).toEqual({
      choice: 2,
      updatedAt: NOW,
    });
  });
});

describe('SCRUM-282: choice theo số lựa chọn của câu, không cố định 0..3', () => {
  const CHOICE_SNAPSHOT = [
    {
      type: 'POLL',
      text: 'CSC10004: bạn muốn ôn chủ đề nào?',
      options: ['Mảng', 'Danh sách', 'Ngăn xếp', 'Hàng đợi', 'Cây', 'Đồ thị'],
    },
    {
      type: 'TRUE_FALSE',
      text: 'CSC10004: cây AVL luôn cân bằng',
      correct: true,
    },
    SNAPSHOT[0],
    {
      type: 'FILL_IN',
      text: 'CSC10004: độ phức tạp tìm kiếm nhị phân?',
      acceptedAnswers: ['O(log n)'],
      caseSensitive: false,
      ignoreDiacritics: false,
      ignoreWhitespace: true,
      numeric: false,
    },
  ];

  function choiceAttempt() {
    return {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: null,
      closedAt: null,
      answers: [],
      assignment: {
        id: 'assignment',
        ownerId: HA.id,
        quizId: 'quiz',
        classId: null,
        title: 'CSC10004 — khảo sát',
        questions: CHOICE_SNAPSHOT,
        status: 'OPEN',
        openedAt: NOW,
        closedAt: null,
        classroom: null,
      },
    };
  }

  it('DTO nhận choice 5 (lựa chọn F của câu khảo sát), chặn số âm và số lẻ', async () => {
    const errors = (body: object) =>
      validate(plainToInstance(SaveAnswerDto, body));
    await expect(errors({ choice: 5, version: 1 })).resolves.toHaveLength(0);
    await expect(errors({ choice: null, version: 1 })).resolves.toHaveLength(0);
    await expect(errors({ choice: -1, version: 1 })).resolves.not.toHaveLength(
      0,
    );
    await expect(errors({ choice: 1.5, version: 1 })).resolves.not.toHaveLength(
      0,
    );
  });

  it.each([
    [0, 5],
    [1, 1],
    [2, 3],
  ])(
    'câu %i nhận choice %i trong số lựa chọn của câu',
    async (index, choice) => {
      const { service, repo } = await setup();
      repo.findAttemptById.mockResolvedValue(choiceAttempt() as never);
      repo.saveAnswerIfVersion.mockResolvedValue({ version: 2, savedAt: NOW });
      await service.saveAnswer(MINH, 'attempt', index, { choice, version: 1 });
      expect(repo.saveAnswerIfVersion).toHaveBeenCalledWith(
        'attempt',
        index,
        choice,
        1,
        NOW,
      );
    },
  );

  it.each([
    ['khảo sát 6 lựa chọn', 0, 6],
    ['Đúng/Sai', 1, 2],
    ['một đáp án 4 lựa chọn', 2, 4],
    ['câu điền không có lựa chọn', 3, 0],
  ])(
    '%s: choice vượt số lựa chọn bị VALIDATION_FAILED, không ghi',
    async (_, index, choice) => {
      const { service, repo } = await setup();
      repo.findAttemptById.mockResolvedValue(choiceAttempt() as never);
      await expect(
        service.saveAnswer(MINH, 'attempt', index, { choice, version: 1 }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(repo.saveAnswerIfVersion).not.toHaveBeenCalled();
    },
  );
});

describe('Giới hạn thời gian bài tự làm (RB-109)', () => {
  const DEADLINE = new Date(NOW.getTime() + 10 * 60_000);
  const timedAssignment = {
    id: 'assignment',
    ownerId: HA.id,
    quizId: 'quiz',
    classId: null,
    title: 'Bài có giờ',
    questions: SNAPSHOT as unknown as Prisma.JsonValue,
    status: 'OPEN' as const,
    openedAt: NOW,
    closedAt: null,
    timeLimitMinutes: 10,
    classroom: null,
  };

  it('giao bài với timeLimitMinutes 10 thì bài lưu 10', async () => {
    const { service, repo } = await setup();
    repo.findQuizForSnapshot.mockResolvedValue({
      id: 'quiz',
      ownerId: HA.id,
      title: 'Bài có giờ',
      status: 'PUBLISHED',
      questions: [],
    } as never);
    repo.create.mockResolvedValue({
      ...timedAssignment,
      recipients: [],
      attempts: [],
      classroom: null,
    } as never);
    await service.create(HA, {
      quizId: 'quiz',
      classId: null,
      timeLimitMinutes: 10,
    });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ timeLimitMinutes: 10 }),
    );
  });
  it.todo(
    'timeLimitMinutes ngoài 1 đến 300 hay không nguyên thì VALIDATION_FAILED',
  );
  it('bắt đầu lượt của bài 10 phút thì deadlineAt = startedAt + 10 phút', async () => {
    const { service, repo } = await setup();
    repo.findById.mockResolvedValue(timedAssignment as never);
    repo.findRecipient.mockResolvedValue({} as never);
    repo.findAttemptOf.mockResolvedValue(null);
    repo.startAttempt.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      deadlineAt: DEADLINE,
      submittedAt: null,
      closedAt: null,
      closeReason: null,
      answers: [],
    } as never);
    const view = await service.startAttempt(MINH, 'assignment');
    expect(repo.startAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        startedAt: NOW,
        deadlineAt: DEADLINE,
      }),
    );
    expect(view).toMatchObject({
      deadlineAt: DEADLINE.toISOString(),
      serverTime: NOW.toISOString(),
    });
  });

  it('AttemptView trả deadlineAt và serverTime theo giờ máy chủ', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      deadlineAt: DEADLINE,
      submittedAt: null,
      closedAt: null,
      closeReason: null,
      answers: [],
      assignment: timedAssignment,
    } as never);
    await expect(service.getAttempt(MINH, 'attempt')).resolves.toMatchObject({
      deadlineAt: DEADLINE.toISOString(),
      serverTime: NOW.toISOString(),
    });
  });

  it('lưu đáp án sau deadlineAt thì chốt và trả ATTEMPT_TIME_UP', async () => {
    const { service, repo } = await setup();
    const expired = {
      ...timedAssignment,
      status: 'OPEN' as const,
    };
    repo.findAttemptById.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      deadlineAt: new Date(NOW.getTime() - 1),
      submittedAt: null,
      closedAt: null,
      closeReason: null,
      answers: [],
      assignment: expired,
    } as never);
    repo.closeAttemptIfExpired.mockResolvedValue({
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status: 'AUTO_CLOSED',
      currentIndex: 0,
      version: 2,
      startedAt: NOW,
      deadlineAt: new Date(NOW.getTime() - 1),
      submittedAt: null,
      closedAt: new Date(NOW.getTime() - 1),
      closeReason: 'TIME_UP',
      answers: [],
      assignment: { ...expired, status: 'OPEN' },
    } as never);
    await expect(
      service.saveAnswer(MINH, 'attempt', 0, { choice: 0, version: 1 }),
    ).rejects.toMatchObject({ code: 'ATTEMPT_TIME_UP' });
    expect(repo.closeAttemptIfExpired).toHaveBeenCalledWith('attempt', NOW);
    expect(repo.saveAnswerIfVersion).not.toHaveBeenCalled();
  });
  it.todo(
    'lượt hết giờ được chốt khi người học mở lại lượt, giữ các câu đã lưu',
  );
  it.todo(
    'lượt hết giờ được chốt khi giảng viên xem trang theo dõi; closedAt bằng deadlineAt',
  );
  it.todo(
    'đóng bài trước hạn thì lượt bị chốt với closeReason ASSIGNMENT_CLOSED',
  );
  it.todo(
    'mở lại bài không gia hạn lượt đã hết giờ; người chưa bắt đầu được đủ thời gian',
  );
});

describe('Chống gian lận khi làm bài (RB-107, RB-108)', () => {
  const policy = {
    detectLeavePage: true,
    requireFullscreen: true,
    blockCopy: true,
    blurOnLeave: true,
    watermark: true,
    maxViolations: 2,
  } as const;

  function antiCheatAttempt(
    antiCheat: typeof policy | null = policy,
    violationCount = 0,
    status: 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_CLOSED' = 'IN_PROGRESS',
    assignmentStatus: 'OPEN' | 'CLOSED' = 'OPEN',
  ) {
    return {
      id: 'attempt',
      assignmentId: 'assignment',
      accountId: MINH.id,
      status,
      currentIndex: 0,
      version: 1,
      startedAt: NOW,
      submittedAt: status === 'SUBMITTED' ? NOW : null,
      closedAt: status === 'AUTO_CLOSED' ? NOW : null,
      closeReason: status === 'AUTO_CLOSED' ? ('VIOLATIONS' as const) : null,
      violationCount,
      deadlineAt: null,
      answers: [],
      assignment: {
        id: 'assignment',
        ownerId: HA.id,
        quizId: 'quiz',
        classId: null,
        title: 'CSC10004 — bài kiểm tra',
        questions: SNAPSHOT,
        status: assignmentStatus,
        openedAt: NOW,
        closedAt: assignmentStatus === 'CLOSED' ? NOW : null,
        antiCheat,
        timeLimitMinutes: null,
        classroom: null,
      },
    };
  }

  it('ghi nhận cài đặt chống gian lận khi giao bài', async () => {
    const { service, repo } = await setup();
    repo.findQuizForSnapshot.mockResolvedValue({
      id: 'quiz',
      ownerId: HA.id,
      title: 'Quiz',
      status: 'PUBLISHED',
      questions: [],
    } as never);
    repo.create.mockResolvedValue({
      ...antiCheatAttempt(),
      id: 'assignment',
      ownerId: HA.id,
      quizId: 'quiz',
      classId: null,
      title: 'Quiz',
      status: 'OPEN',
      openedAt: NOW,
      closedAt: null,
      recipients: [],
      attempts: [],
      classroom: null,
      questions: [],
    } as never);
    await service.create(HA, {
      quizId: 'quiz',
      classId: null,
      antiCheat: policy,
    });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ antiCheat: policy }),
    );
  });

  it('bài không bật chống gian lận thì không ghi sự kiện', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(antiCheatAttempt(null) as never);
    await expect(
      service.recordViolation(MINH, 'attempt', {
        eventId: 'event-1',
        type: 'LEAVE_PAGE',
      }),
    ).resolves.toMatchObject({
      counted: false,
      violationCount: 0,
      maxViolations: null,
    });
    expect(repo.recordViolation).not.toHaveBeenCalled();
  });

  it.each(['LEAVE_PAGE', 'FULLSCREEN_EXIT', 'SCREENSHOT_KEY'] as const)(
    '%s được chuyển cho máy chủ để tính vi phạm',
    async (type) => {
      const { service, repo } = await setup();
      repo.findAttemptById.mockResolvedValue(antiCheatAttempt() as never);
      repo.recordViolation.mockResolvedValue({
        duplicate: false,
        counted: true,
        violationCount: 1,
        status: 'IN_PROGRESS',
        closeReason: null,
      });
      await service.recordViolation(MINH, 'attempt', { eventId: type, type });
      expect(repo.recordViolation).toHaveBeenCalledWith(
        expect.objectContaining({
          attemptId: 'attempt',
          eventId: type,
          type,
        }),
      );
    },
  );

  it('COPY, PASTE và CONTEXT_MENU chỉ ghi nhận, không tăng giới hạn', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(antiCheatAttempt() as never);
    repo.recordViolation.mockResolvedValue({
      duplicate: false,
      counted: false,
      violationCount: 0,
      status: 'IN_PROGRESS',
      closeReason: null,
    });
    for (const type of ['COPY', 'PASTE', 'CONTEXT_MENU'] as const)
      await expect(
        service.recordViolation(MINH, 'attempt', { eventId: type, type }),
      ).resolves.toMatchObject({
        counted: false,
        violationCount: 0,
        remaining: 2,
      });
  });

  it('vượt maxViolations thì tự chốt và ghi audit', async () => {
    const { service, repo, events } = await setup();
    repo.findAttemptById.mockResolvedValue(
      antiCheatAttempt(policy, 2) as never,
    );
    repo.recordViolation.mockResolvedValue({
      duplicate: false,
      counted: true,
      violationCount: 3,
      status: 'AUTO_CLOSED',
      closeReason: 'VIOLATIONS',
    });
    await expect(
      service.recordViolation(MINH, 'attempt', {
        eventId: 'event-lock',
        type: 'LEAVE_PAGE',
      }),
    ).resolves.toMatchObject({
      counted: true,
      violationCount: 3,
      remaining: 0,
      status: 'AUTO_CLOSED',
      closeReason: 'VIOLATIONS',
    });
    expect(events.emit).toHaveBeenCalledWith(
      'audit.action',
      expect.objectContaining({
        action: 'attempt.violation_lock',
        targetId: 'attempt',
      }),
    );
  });

  it('sự kiện đến sau hạn làm bài: chốt TIME_UP, không đếm vi phạm (RB-109)', async () => {
    const { service, repo } = await setup();
    const attempt = antiCheatAttempt(policy, 1);
    repo.findAttemptById.mockResolvedValue({
      ...attempt,
      deadlineAt: new Date(NOW.getTime() - 1_000),
    } as never);
    repo.closeAttemptIfExpired.mockResolvedValue({
      ...attempt,
      status: 'AUTO_CLOSED',
      closeReason: 'TIME_UP',
      closedAt: new Date(NOW.getTime() - 1_000),
    } as never);
    await expect(
      service.recordViolation(MINH, 'attempt', {
        eventId: 'late-after-deadline',
        type: 'LEAVE_PAGE',
      }),
    ).resolves.toMatchObject({
      counted: false,
      violationCount: 1,
      remaining: 1,
      status: 'AUTO_CLOSED',
      closeReason: 'TIME_UP',
    });
    expect(repo.closeAttemptIfExpired).toHaveBeenCalledWith('attempt', NOW);
    expect(repo.recordViolation).not.toHaveBeenCalled();
  });

  it('sự kiện của lượt đã nộp không được ghi', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(
      antiCheatAttempt(policy, 1, 'SUBMITTED') as never,
    );
    await expect(
      service.recordViolation(MINH, 'attempt', {
        eventId: 'late',
        type: 'LEAVE_PAGE',
      }),
    ).resolves.toMatchObject({
      counted: false,
      violationCount: 1,
      status: 'SUBMITTED',
    });
    expect(repo.recordViolation).not.toHaveBeenCalled();
  });

  it('người khác gọi với lượt không phải của mình thì NOT_OWNER', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(antiCheatAttempt() as never);
    await expect(
      service.recordViolation(HA, 'attempt', {
        eventId: 'foreign',
        type: 'LEAVE_PAGE',
      }),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    expect(repo.recordViolation).not.toHaveBeenCalled();
  });
  it('trang theo dõi trả antiCheat, closeReason, violationCount và số vi phạm theo loại cho từng người (RB-107, RB-108)', async () => {
    const { service, repo } = await setup();
    const assignmentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const trangId = '33333333-3333-4333-8333-333333333333';
    const linhId = '44444444-4444-4444-8444-444444444444';
    const chiId = '55555555-5555-4555-8555-555555555555';
    repo.findWithProgress.mockResolvedValue({
      id: assignmentId,
      ownerId: HA.id,
      quizId: 'quiz-1',
      classId: 'class-1',
      title: 'CSC10004 · Kiểm tra chống gian lận',
      status: 'OPEN',
      questions: SNAPSHOT as unknown as AssignmentWithProgress['questions'],
      openedAt: NOW,
      closedAt: null,
      timeLimitMinutes: 30,
      antiCheat: policy as unknown as AssignmentWithProgress['antiCheat'],
      classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
      recipients: [
        { assignmentId, accountId: MINH.id, name: 'Trần Minh' },
        { assignmentId, accountId: trangId, name: 'Lê Thu Trang' },
        { assignmentId, accountId: linhId, name: 'Vũ Mỹ Linh' },
        { assignmentId, accountId: chiId, name: 'Hoàng Lan Chi' },
      ],
      attempts: [
        {
          id: 'att-minh',
          assignmentId,
          accountId: MINH.id,
          status: 'SUBMITTED',
          closeReason: null,
          violationCount: 2,
          currentIndex: 0,
          version: 2,
          startedAt: NOW,
          submittedAt: NOW,
          closedAt: null,
          deadlineAt: null,
          _count: { answers: 1 },
          violations: { LEAVE_PAGE: 2, COPY: 3 },
        },
        {
          id: 'att-trang',
          assignmentId,
          accountId: trangId,
          status: 'AUTO_CLOSED',
          closeReason: 'VIOLATIONS',
          violationCount: 3,
          currentIndex: 0,
          version: 4,
          startedAt: NOW,
          submittedAt: null,
          closedAt: NOW,
          deadlineAt: null,
          _count: { answers: 1 },
          violations: { LEAVE_PAGE: 2, FULLSCREEN_EXIT: 1 },
        },
        {
          id: 'att-linh',
          assignmentId,
          accountId: linhId,
          status: 'IN_PROGRESS',
          closeReason: null,
          violationCount: 0,
          currentIndex: 0,
          version: 1,
          startedAt: NOW,
          submittedAt: null,
          closedAt: null,
          deadlineAt: null,
          _count: { answers: 0 },
          violations: {},
        },
      ],
    });

    const detail = await service.get(HA, assignmentId);
    expect(detail.antiCheat).toEqual(policy);
    expect(detail.recipients).toEqual([
      expect.objectContaining({
        accountId: MINH.id,
        status: 'SUBMITTED',
        violationCount: 2,
        violations: { LEAVE_PAGE: 2, COPY: 3 },
      }),
      expect.objectContaining({
        accountId: trangId,
        status: 'AUTO_CLOSED',
        closeReason: 'VIOLATIONS',
        violationCount: 3,
        violations: { LEAVE_PAGE: 2, FULLSCREEN_EXIT: 1 },
      }),
      expect.objectContaining({
        accountId: linhId,
        status: 'IN_PROGRESS',
        violationCount: 0,
        violations: {},
      }),
      expect.objectContaining({
        accountId: chiId,
        status: 'NOT_STARTED',
      }),
    ]);
    // Người chưa bắt đầu không có violationCount / violations (web hiện "—").
    expect(detail.recipients[3]?.violationCount).toBeUndefined();
    expect(detail.recipients[3]?.violations).toBeUndefined();
    // Người nộp thường không có closeReason.
    expect(detail.recipients[0]?.closeReason).toBeUndefined();
  });

  it('bài không bật chống gian lận trả antiCheat null, không trả violationCount/violations nhưng vẫn trả closeReason khi hết giờ', async () => {
    const { service, repo } = await setup();
    const assignmentId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    repo.findWithProgress.mockResolvedValue({
      id: assignmentId,
      ownerId: HA.id,
      quizId: 'quiz-1',
      classId: 'class-1',
      title: 'CSC10004 · Bài thường',
      status: 'OPEN',
      questions: SNAPSHOT as unknown as AssignmentWithProgress['questions'],
      openedAt: NOW,
      closedAt: null,
      timeLimitMinutes: 15,
      antiCheat: null,
      classroom: { name: 'CSC10004 · Nhóm 2', orgId: ORG },
      recipients: [{ assignmentId, accountId: MINH.id, name: 'Trần Minh' }],
      attempts: [
        {
          id: 'att-minh',
          assignmentId,
          accountId: MINH.id,
          status: 'AUTO_CLOSED',
          closeReason: 'TIME_UP',
          violationCount: 0,
          currentIndex: 0,
          version: 2,
          startedAt: NOW,
          submittedAt: null,
          closedAt: NOW,
          deadlineAt: NOW,
          _count: { answers: 1 },
        },
      ],
    });

    const detail = await service.get(HA, assignmentId);
    expect(detail.antiCheat).toBeNull();
    expect(detail.recipients[0]).toMatchObject({
      accountId: MINH.id,
      status: 'AUTO_CLOSED',
      closeReason: 'TIME_UP',
    });
    expect(detail.recipients[0]?.violationCount).toBeUndefined();
    expect(detail.recipients[0]?.violations).toBeUndefined();
  });

  it('AssignmentsPrismaRepository.findWithProgress gom vi phạm bằng groupBy: loại tính giới hạn chỉ đếm counted=true, loại chỉ ghi nhận đếm đủ; bài không bật antiCheat bỏ qua groupBy', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      // LEAVE_PAGE: 2 dòng counted=true + 1 dòng dedup counted=false → chỉ đếm 2
      {
        attemptId: 'att-1',
        type: 'LEAVE_PAGE',
        counted: true,
        _count: { _all: 2 },
      },
      {
        attemptId: 'att-1',
        type: 'LEAVE_PAGE',
        counted: false,
        _count: { _all: 1 },
      },
      // COPY / PASTE / CONTEXT_MENU luôn counted=false → đếm tất cả
      { attemptId: 'att-1', type: 'COPY', counted: false, _count: { _all: 3 } },
      {
        attemptId: 'att-1',
        type: 'PASTE',
        counted: false,
        _count: { _all: 1 },
      },
      // SCREENSHOT_KEY counted=true
      {
        attemptId: 'att-2',
        type: 'SCREENSHOT_KEY',
        counted: true,
        _count: { _all: 1 },
      },
    ]);
    const findUnique = jest.fn().mockResolvedValueOnce({
      id: 'assign-1',
      antiCheat: policy,
      attempts: [
        { id: 'att-1', _count: { answers: 1 } },
        { id: 'att-2', _count: { answers: 1 } },
        { id: 'att-3', _count: { answers: 0 } },
      ],
      recipients: [],
      classroom: null,
    });
    const repository = new AssignmentsPrismaRepository({
      db: {
        assignment: { findUnique },
        attemptViolation: { groupBy },
      },
    } as unknown as PrismaService);

    const withAntiCheat = await repository.findWithProgress('assign-1');
    expect(groupBy).toHaveBeenCalledWith({
      by: ['attemptId', 'type', 'counted'],
      where: { attemptId: { in: ['att-1', 'att-2', 'att-3'] } },
      _count: { _all: true },
    });
    expect(withAntiCheat?.attempts.map((a) => a.violations)).toEqual([
      { LEAVE_PAGE: 2, COPY: 3, PASTE: 1 },
      { SCREENSHOT_KEY: 1 },
      {},
    ]);

    groupBy.mockClear();
    findUnique.mockResolvedValueOnce({
      id: 'assign-2',
      antiCheat: null,
      attempts: [{ id: 'att-4', _count: { answers: 1 } }],
      recipients: [],
      classroom: null,
    });
    const withoutAntiCheat = await repository.findWithProgress('assign-2');
    expect(groupBy).not.toHaveBeenCalled();
    expect(withoutAntiCheat?.attempts[0]?.violations).toBeUndefined();
  });

  it('AssignmentsPrismaRepository.closeWithAttempts và updateSettings vẫn gom vi phạm khi bài bật antiCheat', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      {
        attemptId: 'att-1',
        type: 'LEAVE_PAGE',
        counted: true,
        _count: { _all: 1 },
      },
      {
        attemptId: 'att-1',
        type: 'COPY',
        counted: false,
        _count: { _all: 2 },
      },
    ]);
    const tx = {
      assignment: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'assign-1',
          antiCheat: policy,
          attempts: [{ id: 'att-1', _count: { answers: 1 } }],
          recipients: [],
          classroom: null,
        }),
      },
      attempt: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      attemptViolation: { groupBy },
    };
    const repository = new AssignmentsPrismaRepository({
      db: {
        $transaction: jest.fn(async (op: (client: typeof tx) => unknown) =>
          op(tx),
        ),
      },
    } as unknown as PrismaService);

    const closed = await repository.closeWithAttempts('assign-1', NOW);
    expect(closed?.attempts[0]?.violations).toEqual({
      LEAVE_PAGE: 1,
      COPY: 2,
    });

    const updated = await repository.updateSettings('assign-1', {
      title: 'Tên mới',
      reopen: false,
    });
    expect(updated?.attempts[0]?.violations).toEqual({
      LEAVE_PAGE: 1,
      COPY: 2,
    });
    expect(groupBy).toHaveBeenCalledTimes(2);
  });
});

describe('Ảnh trong câu hỏi ở bài tự làm (SCRUM-178, RB-155 đến RB-157, AC-90, AC-91)', () => {
  const ref = (id: string) => ({ imageId: id, alt: `Mô tả ${id}` });
  /** Ảnh người làm nhận: đủ trường, không có imageId. */
  const seen = (id: string) => ({ ...resolvedImage(id), alt: `Mô tả ${id}` });

  // Câu 0 một đáp án kiểu cũ (không có type), lựa chọn C chỉ có ảnh; câu 3 không có ảnh.
  const WITH_IMAGES: AnyQuestionSnapshot[] = [
    {
      text: 'CSC10004: cây nào là cây AVL?',
      options: ['Cây A', 'Cây B', '', 'Cây D'],
      correctIndex: 2,
      explanation: 'Hai cây con lệch nhau 1.',
      image: ref('de'),
      optionImages: [ref('a'), ref('b'), ref('c'), ref('d')],
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'CSC10004: cây nào là cây nhị phân?',
      options: ['Cây A', 'Cây B', 'Cây C', 'Cây D'],
      correctIndexes: [0, 1],
      optionImages: [null, ref('b'), null, null],
    },
    {
      type: 'TRUE_FALSE',
      text: 'CSC10004: hình bên là cây AVL.',
      correct: true,
      image: ref('dung-sai'),
    },
    { ...SNAPSHOT[0] },
  ];
  const ALL_IDS = ['de', 'a', 'b', 'c', 'd', 'dung-sai'];

  function expectMedia(items: object[]) {
    expect(items[0]).toMatchObject({
      image: seen('de'),
      optionImages: [seen('a'), seen('b'), seen('c'), seen('d')],
    });
    expect(items[1]).toMatchObject({
      optionImages: [null, seen('b'), null, null],
    });
    expect(items[1]).not.toHaveProperty('image');
    expect(items[2]).toMatchObject({ image: seen('dung-sai') });
    expect(items[2]).not.toHaveProperty('optionImages');
    expect(items[3]).not.toHaveProperty('image');
    expect(items[3]).not.toHaveProperty('optionImages');
    expect(JSON.stringify(items)).not.toContain('imageId');
  }

  type Attempt = NonNullable<
    Awaited<ReturnType<AssignmentsRepository['findAttemptById']>>
  >;
  const assignmentOf = (
    status: 'OPEN' | 'CLOSED' = 'OPEN',
    questions = WITH_IMAGES,
  ): AssignmentRecord => ({
    id: 'assignment',
    ownerId: HA.id,
    quizId: 'quiz',
    classId: null,
    title: 'CSC10004 — bài có ảnh',
    questions: questions as unknown as AssignmentRecord['questions'],
    status,
    openedAt: NOW,
    closedAt: status === 'CLOSED' ? NOW : null,
    timeLimitMinutes: 10,
    antiCheat: null,
    classroom: null,
  });
  const attemptOf = (
    patch: Partial<Attempt> = {},
    assignment = assignmentOf(),
  ): Attempt => ({
    id: 'attempt',
    assignmentId: 'assignment',
    accountId: MINH.id,
    status: 'IN_PROGRESS',
    currentIndex: 0,
    version: 1,
    startedAt: NOW,
    deadlineAt: null,
    submittedAt: null,
    closedAt: null,
    closeReason: null,
    violationCount: 0,
    answers: [
      {
        attemptId: 'attempt',
        questionIndex: 0,
        choice: 2,
        response: null,
        updatedAt: NOW,
      },
    ],
    assignment,
    ...patch,
  });
  const PAST = new Date(NOW.getTime() - 1);
  const timeUp = () =>
    attemptOf({
      status: 'AUTO_CLOSED',
      closeReason: 'TIME_UP',
      deadlineAt: PAST,
      closedAt: PAST,
    });
  const submitted = () => attemptOf({ status: 'SUBMITTED', submittedAt: NOW });

  type Setup = Awaited<ReturnType<typeof setup>>;
  const start = ({ service, repo }: Setup) => {
    repo.findById.mockResolvedValue(assignmentOf());
    repo.findRecipient.mockResolvedValue(null);
    return service.startAttempt(MINH, 'assignment');
  };

  it.each<[string, string, (context: Setup) => ReturnType<typeof start>]>([
    [
      'bắt đầu lượt mới',
      'IN_PROGRESS',
      (context) => {
        context.repo.findAttemptOf.mockResolvedValue(null);
        context.repo.startAttempt.mockResolvedValue(attemptOf());
        return start(context);
      },
    ],
    [
      'vào lại lượt cũ',
      'IN_PROGRESS',
      (context) => {
        context.repo.findAttemptOf.mockResolvedValue(attemptOf());
        return start(context);
      },
    ],
    [
      'vào lại lượt vừa hết giờ',
      'AUTO_CLOSED',
      (context) => {
        context.repo.findAttemptOf.mockResolvedValue(
          attemptOf({ deadlineAt: PAST }),
        );
        context.repo.closeAttemptIfExpired.mockResolvedValue(timeUp());
        return start(context);
      },
    ],
    [
      'đọc lượt làm',
      'IN_PROGRESS',
      ({ service, repo }) => {
        repo.findAttemptById.mockResolvedValue(attemptOf());
        return service.getAttempt(MINH, 'attempt');
      },
    ],
    [
      'đọc lượt vừa hết giờ',
      'AUTO_CLOSED',
      ({ service, repo }) => {
        repo.findAttemptById.mockResolvedValue(attemptOf({ deadlineAt: PAST }));
        repo.closeAttemptIfExpired.mockResolvedValue(timeUp());
        return service.getAttempt(MINH, 'attempt');
      },
    ],
    [
      'nộp bài',
      'SUBMITTED',
      ({ service, repo }) => {
        repo.findAttemptById.mockResolvedValue(attemptOf());
        repo.submitIfInProgress.mockResolvedValue(submitted());
        return service.submit(MINH, 'attempt');
      },
    ],
    [
      'nộp lặp',
      'SUBMITTED',
      ({ service, repo }) => {
        repo.findAttemptById.mockResolvedValue(submitted());
        return service.submit(MINH, 'attempt');
      },
    ],
    [
      'nộp trùng với thiết bị khác',
      'SUBMITTED',
      ({ service, repo }) => {
        repo.findAttemptById
          .mockResolvedValueOnce(attemptOf())
          .mockResolvedValueOnce(submitted());
        repo.submitIfInProgress.mockResolvedValue(null);
        return service.submit(MINH, 'attempt');
      },
    ],
  ])(
    '%s: đủ ảnh đúng vị trí, không có imageId hay đáp án, một lượt đổi URL (TC-11)',
    async (_, status, call) => {
      const context = await setup();
      const view = await call(context);
      expect(view.status).toBe(status);
      expect(view.questions).toHaveLength(WITH_IMAGES.length);
      expectMedia(view.questions);
      expect(view.questions[0]).toMatchObject({
        options: ['Cây A', 'Cây B', '', 'Cây D'],
      });
      expect(JSON.stringify(view)).not.toMatch(/correct|explanation/);
      expect(context.images.resolve).toHaveBeenCalledTimes(1);
      expect(context.images.resolve).toHaveBeenCalledWith(ALL_IDS);
    },
  );

  it('ký ảnh chậm không ăn vào giờ làm bài và không làm lệch serverTime (RB-109)', async () => {
    const LATER = new Date(NOW.getTime() + 3_000);
    const slow = async () => {
      const context = await setup();
      const resolve = context.images.resolve.getMockImplementation();
      context.images.resolve.mockImplementation(async (ids) => {
        context.clock.now.mockReturnValue(LATER);
        return resolve?.(ids) ?? new Map();
      });
      return context;
    };

    const starting = await slow();
    starting.repo.findAttemptOf.mockResolvedValue(null);
    starting.repo.startAttempt.mockResolvedValue(attemptOf());
    const started = await start(starting);
    expect(starting.repo.startAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        startedAt: LATER,
        deadlineAt: new Date(LATER.getTime() + 10 * 60_000),
      }),
    );
    expect(started.serverTime).toBe(LATER.toISOString());

    const reading = await slow();
    reading.repo.findAttemptById.mockResolvedValue(attemptOf());
    const view = await reading.service.getAttempt(MINH, 'attempt');
    expect(view.serverTime).toBe(LATER.toISOString());
  });

  it('kết quả sau công bố: ảnh ở cả câu một đáp án cũ lẫn dạng khác, không có imageId (TC-11)', async () => {
    const { service, repo, images } = await setup();
    repo.findAttemptById.mockResolvedValue({
      ...submitted(),
      assignment: assignmentOf('CLOSED'),
    });
    const result = await service.getResult(MINH, 'attempt');
    expectMedia(result.items);
    expect(result.items[0]).toMatchObject({
      options: ['Cây A', 'Cây B', '', 'Cây D'],
      choice: 2,
      correctIndex: 2,
      // Màn kết quả vẽ ảnh của đáp án đúng theo trường này (HA-14); câu không ảnh lựa chọn không có, xem TC-16.
      correctAnswer: { choice: 2 },
    });
    expect(JSON.stringify(result)).not.toContain('imageId');
    expect(images.resolve).toHaveBeenCalledTimes(1);
  });

  it('người khác hay kết quả chưa công bố: từ chối trước khi đổi URL ảnh (RB-16, RB-19)', async () => {
    const { service, repo, images } = await setup();
    repo.findAttemptById.mockResolvedValue(submitted());
    for (const call of [
      () => service.getAttempt(HA, 'attempt'),
      () => service.submit(HA, 'attempt'),
      () => service.getResult(HA, 'attempt'),
    ])
      await expect(call()).rejects.toMatchObject({ code: 'NOT_OWNER' });
    await expect(service.getResult(MINH, 'attempt')).rejects.toMatchObject({
      code: 'RESULT_NOT_PUBLISHED',
    });
    expect(images.resolve).not.toHaveBeenCalled();
  });

  it('bản chụp cũ không có ảnh: câu hỏi và kết quả giữ nguyên dạng cũ (TC-16)', async () => {
    const { service, repo } = await setup();
    repo.findAttemptById.mockResolvedValue(
      attemptOf(
        { status: 'SUBMITTED', submittedAt: NOW },
        assignmentOf('CLOSED', SNAPSHOT),
      ),
    );
    const view = await service.getAttempt(MINH, 'attempt');
    expect(view.questions).toStrictEqual([
      { index: 0, text: SNAPSHOT[0].text, options: SNAPSHOT[0].options },
    ]);
    const result = await service.getResult(MINH, 'attempt');
    expect(result.items).toStrictEqual([
      {
        index: 0,
        text: SNAPSHOT[0].text,
        options: SNAPSHOT[0].options,
        choice: 2,
        correctIndex: 0,
        explanation: null,
      },
    ]);
  });

  it('giao bài chép ảnh vào bản chụp, chỉ imageId và alt (RB-157)', async () => {
    const { service, repo } = await setup();
    const media = {
      image: ref('de'),
      optionImages: [ref('a'), ref('b'), ref('c'), ref('d')],
    };
    repo.findQuizForSnapshot.mockResolvedValue({
      id: 'quiz',
      ownerId: HA.id,
      title: 'CSC10004',
      status: 'PUBLISHED',
      questions: [
        {
          id: 'q',
          quizId: 'quiz',
          position: 0,
          type: 'SINGLE_CHOICE',
          details: null,
          media,
          text: 'Cây nào là cây AVL?',
          options: ['Cây A', 'Cây B', '', 'Cây D'],
          correctIndex: 2,
          explanation: null,
        },
      ],
    });
    repo.create.mockResolvedValue({
      ...assignmentOf(),
      recipients: [],
      attempts: [],
    });
    await service.create(HA, { quizId: 'quiz', classId: null });
    expect(repo.create.mock.calls[0][0].questions).toEqual([
      {
        text: 'Cây nào là cây AVL?',
        options: ['Cây A', 'Cây B', '', 'Cây D'],
        correctIndex: 2,
        ...media,
      },
    ]);
  });

  it('thêm đáp án chấp nhận cho câu điền có ảnh: bản chụp còn ảnh ở mọi câu (TC-24)', async () => {
    const { service, repo } = await setup();
    const questions: AnyQuestionSnapshot[] = [
      {
        type: 'FILL_IN',
        text: 'CSC10004: tên cây trong hình?',
        acceptedAnswers: ['AVL'],
        caseSensitive: false,
        ignoreDiacritics: true,
        ignoreWhitespace: true,
        numeric: false,
        image: ref('dien'),
      },
      WITH_IMAGES[0],
    ];
    repo.findById.mockResolvedValue(assignmentOf('OPEN', questions));
    let written: AnyQuestionSnapshot[] = [];
    repo.updateSnapshot.mockImplementation(async (_id, mutate) => {
      written = mutate(questions);
      return written;
    });
    await service.addAcceptedAnswer(HA, 'assignment', 0, {
      answer: 'cây AVL',
    });
    expect(written).toEqual([
      { ...questions[0], acceptedAnswers: ['AVL', 'cây AVL'] },
      WITH_IMAGES[0],
    ]);
  });
});
