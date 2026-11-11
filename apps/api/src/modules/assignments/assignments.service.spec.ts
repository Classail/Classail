import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { QuestionSnapshot } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Prisma } from '../../generated/prisma/client';
import { EVENTS } from '../../common/events';
import { assertTransition, canTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { toQuestionsForPlayer } from './assignments.mapper';
import { AssignmentsPolicy } from './assignments.policy';
import {
  ASSIGNMENTS_REPOSITORY,
  type AssignmentRecord,
  type AssignmentsRepository,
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
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG,
  memberships: [{ orgId: ORG, role: 'TEACHER' }],
};
const MINH: AuthUser = {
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
  };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AssignmentsService,
      AssignmentsPolicy,
      { provide: ASSIGNMENTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  return {
    service: moduleRef.get(AssignmentsService),
    policy: moduleRef.get(AssignmentsPolicy),
    repo,
    events,
  };
}

describe('AssignmentsService', () => {
  it('dựng được service với repository, events giả và policy thật', async () => {
    const { service } = await setup();
    expect(service).toBeInstanceOf(AssignmentsService);
  });

  describe('bảng trạng thái (mẫu đã làm)', () => {
    it('bài đã đóng không mở lại (RB-12)', () => {
      expect(canTransition(ASSIGNMENT_TRANSITIONS, 'OPEN', 'CLOSED')).toBe(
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
    it('giao bài cần vai trò Giảng viên trong tổ chức (RB-46)', async () => {
      const { policy } = await setup();
      expect(() => policy.assertCanAssign(HA, ORG)).not.toThrow();
      expect(thrownBy(() => policy.assertCanAssign(MINH, ORG))).toMatchObject({
        code: 'ORG_ROLE_REQUIRED',
      });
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
  });

  it('create chụp quiz, roster và thời điểm theo clock', async () => {
    const { service, repo } = await setup();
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
          text: SNAPSHOT[0].text,
          options: SNAPSHOT[0].options,
          correctIndex: 0,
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

  it('close emit sau khi repository đóng thành công', async () => {
    const { service, repo, events } = await setup();
    repo.findById.mockResolvedValue({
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
      { ...base, id: 'closed', classId: null, status: 'CLOSED', attempts: [] },
      { ...base, id: 'new', classId: null, status: 'OPEN', attempts: [] },
    ] as never);
    expect(
      (await service.listMine(MINH)).map((item: { id: string }) => item.id),
    ).toEqual(['new', 'closed']);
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
});
