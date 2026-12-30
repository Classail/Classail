import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  LIVE_LIMITS,
  validateLiveForm,
  validateLiveFormAnswers,
  type LiveForm,
  type AnyQuestionSnapshot,
  type QuestionSnapshot,
} from '@classail/contracts';

describe('Biểu mẫu live lớp (F13)', () => {
  const form: LiveForm = {
    fields: [
      {
        id: 'mssv',
        type: 'NUMBER',
        label: 'MSSV',
        required: true,
        minLength: 8,
        maxLength: 8,
        identifier: true,
      },
      {
        id: 'name',
        type: 'LETTERS',
        label: 'Họ tên',
        required: true,
        displayName: true,
      },
      { id: 'note', type: 'TEXT', label: 'Ghi chú', required: false },
      { id: 'email', type: 'EMAIL', label: 'Email', required: false },
      {
        id: 'group',
        type: 'SELECT',
        label: 'Nhóm',
        required: true,
        options: ['Nhóm 1', 'Nhóm 2'],
      },
    ],
  };
  it('nhận đủ năm kiểu trường và giữ số 0 đầu MSSV', () => {
    expect(validateLiveForm(form)).toEqual([]);
    expect(
      validateLiveFormAnswers(form, {
        mssv: '00123456',
        name: 'Nguyễn Văn An',
        note: 'CSC10004',
        email: 'an.nv@hcmus.edu.vn',
        group: 'Nhóm 1',
      }),
    ).toEqual([]);
  });
  it.each([
    [{ mssv: '12A45678', name: 'Nguyễn Văn An', group: 'Nhóm 1' }, 'mssv'],
    [{ mssv: '12345678', name: 'An 2', group: 'Nhóm 1' }, 'name'],
    [
      { mssv: '12345678', name: 'An', email: 'sai-email', group: 'Nhóm 1' },
      'email',
    ],
    [{ mssv: '12345678', name: 'An', group: 'Nhóm 3' }, 'group'],
  ])('chặn dữ liệu sai định dạng của %s', (answers, field) => {
    expect(
      validateLiveFormAnswers(form, answers).some(
        (issue) => issue.field === `formAnswers.${field}`,
      ),
    ).toBe(true);
  });
  it('chặn quá sáu trường và hai mã định danh', () => {
    expect(
      validateLiveForm({ fields: [...form.fields, ...form.fields] }),
    ).not.toEqual([]);
    expect(
      validateLiveForm({
        fields: [form.fields[0], { ...form.fields[1], identifier: true }],
      }),
    ).not.toEqual([]);
  });
});
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Prisma } from '../../generated/prisma/client';
import type { LiveParticipant } from '../../generated/prisma/client';
import { JoinLiveDto, LiveAnswerDto } from './live.dto';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppError } from '../../common/errors/app-error';
import { hashToken } from '../../common/auth/participant-token.decorator';
import { canTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import type { QuestionImageStore } from '../question-images/question-images.image-store';
import {
  LIVE_READ_IMAGE_WAIT_MS,
  QuestionImagesService,
  SIGN_TIMEOUT_MS,
} from '../question-images/question-images.service';
import type { LiveSignalState } from '@classail/contracts';
import type { LiveChangedEvent } from '../../common/events';
import {
  ENDED_SIGNAL_STATE,
  readSnapshot,
  toOpenedSignalState,
  toQuestionForPlayer,
} from './live.mapper';
import { LivePolicy } from './live.policy';
import { LivePrismaRepository } from './live.prisma-repository';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';

import {
  LIVE_REPOSITORY,
  type LiveRepository,
  type LiveSessionWithQuiz,
  type QuizForSnapshot,
  type ParticipantWithAnswers,
} from './live.repository';
import {
  LIVE_TRANSITIONS,
  LiveService,
  autoAdvance,
  newPin,
  resolveAvatar,
  teacherAdvance,
  uniqueName,
} from './live.service';

describe('Danh mục nhân vật live', () => {
  it('trả đủ lựa chọn có mã duy nhất và tên chữ cho màn chọn (RB-35)', () => {
    const catalog = LiveService.prototype.getAvatarCatalog();
    expect(catalog.animals.map((item) => item.id)).toEqual([
      'cat',
      'bear',
      'fox',
      'penguin',
      'slime',
    ]);
    expect(catalog.colors).toHaveLength(6);
    expect(catalog.accessories).toHaveLength(6);
    expect(catalog.accessories.some((item) => item.id === 'none')).toBe(true);
    for (const items of [
      catalog.animals,
      catalog.colors,
      catalog.accessories,
    ]) {
      expect(items.every((item) => item.label.trim().length > 0)).toBe(true);
    }
    const colors = catalog.colors.map((item) => item.hex);
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors.every((color) => /^#[0-9A-F]{6}$/i.test(color))).toBe(true);
    const accessories = catalog.accessories.map((item) => item.id);
    expect(new Set(accessories).size).toBe(accessories.length);
  });
});

// Mẫu unit test cho service: repository và EventEmitter2 là đối tượng giả (jest.fn), không cần database.
// Giờ máy chủ cố định qua ClockService giả (NFR-09): test timer bằng cách đổi NOW, không dùng setTimeout.
// Các quy tắc live được kiểm tra bằng repository và đồng hồ giả, không ghi database.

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
const CAT = { skin: 'cat', color: '#FF9A3D', accessory: 'none' };

describe('LivePrismaRepository: giới hạn phòng và cache phiên (F56)', () => {
  const participant = {
    sessionId: 'session',
    accountId: null,
    name: 'An',
    avatar: { animal: 'cat', color: 'orange', accessory: 'none' },
    tokenHash: 'hash',
  };

  function txFor(joined: number) {
    return {
      $queryRaw: jest.fn().mockResolvedValue([{ status: 'WAITING' }]),
      liveParticipant: {
        count: jest.fn().mockResolvedValue(joined),
        create: jest.fn().mockResolvedValue({ id: 'p-new', answers: [] }),
        findFirst: jest.fn(),
      },
    };
  }

  it('người thứ 121 bị chặn LIVE_ROOM_FULL, đếm trong giao dịch đang khoá phiên (RB-100)', async () => {
    const full = txFor(LIVE_LIMITS.maxParticipants);
    const repository = new LivePrismaRepository({
      db: { $transaction: (run: (value: typeof full) => unknown) => run(full) },
    } as unknown as PrismaService);
    await expect(
      repository.addParticipant(participant as never),
    ).rejects.toMatchObject({ code: 'LIVE_ROOM_FULL' });
    expect(full.liveParticipant.count).toHaveBeenCalledWith({
      where: { sessionId: 'session', kickedAt: null },
    });
    expect(full.liveParticipant.create).not.toHaveBeenCalled();

    const room = txFor(LIVE_LIMITS.maxParticipants - 1);
    const open = new LivePrismaRepository({
      db: { $transaction: (run: (value: typeof room) => unknown) => run(room) },
    } as unknown as PrismaService);
    await expect(open.addParticipant(participant as never)).resolves.toEqual({
      id: 'p-new',
      answers: [],
    });
  });

  it('đọc phiên qua cache Redis, ghi phiên (chuyển câu, kết thúc) thì báo cache cũ', async () => {
    const redis = {
      getVersioned: jest.fn(
        (_p: string, _id: string, _t: number, load: () => unknown) => load(),
      ),
      bump: jest.fn().mockResolvedValue(undefined),
    };
    const db = {
      liveSession: {
        findUnique: jest.fn().mockResolvedValue({ id: 'session' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const repository = new LivePrismaRepository(
      { db } as unknown as PrismaService,
      redis as never,
    );
    await repository.findSessionById('session');
    expect(redis.getVersioned).toHaveBeenCalledWith(
      'live:session',
      'session',
      30,
      expect.any(Function),
    );
    await repository.openNextQuestion('session', 0, NOW);
    await repository.endSession('session', false, NOW);
    expect(redis.bump).toHaveBeenCalledTimes(2);
    expect(redis.bump).toHaveBeenCalledWith('live:session', 'session');

    db.liveSession.updateMany.mockResolvedValue({ count: 0 });
    await repository.openNextQuestion('session', 5, NOW);
    expect(redis.bump).toHaveBeenCalledTimes(2);
  });
});

describe('LivePrismaRepository: người tham gia tự rời phòng', () => {
  function txWith(status: string) {
    return {
      $queryRaw: jest.fn().mockResolvedValue([{ status }]),
      liveParticipant: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
  }

  it('phòng CHỜ: xoá dòng người tham gia trong giao dịch đang khoá phiên', async () => {
    const tx = txWith('WAITING');
    const repository = new LivePrismaRepository({
      db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
    } as unknown as PrismaService);
    await repository.removeParticipant('p-1');
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.liveParticipant.deleteMany).toHaveBeenCalledWith({
      where: { id: 'p-1', kickedAt: null },
    });
  });

  it.each(['RUNNING', 'ENDED'])(
    'phiên %s: không xoá, báo LIVE_LEAVE_CLOSED',
    async (status) => {
      const tx = txWith(status);
      const repository = new LivePrismaRepository({
        db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
      } as unknown as PrismaService);
      await expect(repository.removeParticipant('p-1')).rejects.toThrow(
        'LIVE_LEAVE_CLOSED',
      );
      expect(tx.liveParticipant.deleteMany).not.toHaveBeenCalled();
    },
  );
});

describe('LivePrismaRepository: tên dùng để đánh số tên trùng (RB-40)', () => {
  // Lỗi tái hiện: người đã bị loại không còn trong phòng nhưng tên vẫn được đếm, người sau bị đánh "(2)".
  it('chỉ lấy tên của người còn trong phòng, bỏ người đã bị loại', async () => {
    const findMany = jest.fn().mockResolvedValue([{ name: 'test' }]);
    const repository = new LivePrismaRepository({
      db: { liveParticipant: { findMany } },
    } as unknown as PrismaService);
    await expect(repository.listNames('session')).resolves.toEqual(['test']);
    expect(findMany).toHaveBeenCalledWith({
      where: { sessionId: 'session', kickedAt: null },
      select: { name: true },
    });
  });
});

describe('LivePrismaRepository: bắt đầu phiên', () => {
  it.each(['TEACHER', 'AUTO'] as const)(
    'bắt đầu %s khi còn người và khởi tạo đúng mốc thời gian (RB-08)',
    async (mode) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([{ status: 'WAITING' }]),
        liveParticipant: {
          count: jest.fn().mockResolvedValue(1),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        liveSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      };
      const repository = new LivePrismaRepository({
        db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
      } as unknown as PrismaService);
      await expect(repository.startSession('session', mode, NOW)).resolves.toBe(
        true,
      );
      expect(tx.liveParticipant.count).toHaveBeenCalledWith({
        where: { sessionId: 'session', kickedAt: null },
      });
      expect(tx.liveSession.updateMany).toHaveBeenCalledWith({
        where: { id: 'session', status: 'WAITING' },
        data: {
          status: 'RUNNING',
          startedAt: NOW,
          ...(mode === 'TEACHER'
            ? { currentIndex: 0, questionStartedAt: NOW }
            : {}),
        },
      });
      if (mode === 'AUTO') {
        expect(tx.liveParticipant.updateMany).toHaveBeenCalledWith({
          where: { sessionId: 'session', kickedAt: null },
          data: { currentIndex: 0, questionStartedAt: NOW },
        });
      } else expect(tx.liveParticipant.updateMany).not.toHaveBeenCalled();
    },
  );
  it('không bắt đầu phòng nếu người cuối bị loại trước khi lấy khoá (RB-08)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ status: 'WAITING' }]),
      liveParticipant: { count: jest.fn().mockResolvedValue(0) },
      liveSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const repository = new LivePrismaRepository({
      db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
    } as unknown as PrismaService);
    await expect(
      repository.startSession('session', 'TEACHER', NOW),
    ).rejects.toMatchObject({ code: 'LIVE_NO_PARTICIPANTS' });
    expect(tx.liveSession.updateMany).not.toHaveBeenCalled();
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.liveParticipant.count.mock.invocationCallOrder[0],
    );
  });
  it.each(['RUNNING', 'ENDED'])(
    'không bắt đầu lại phiên %s sau khi lấy khoá (RB-05)',
    async (status) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([{ status }]),
        liveParticipant: { count: jest.fn().mockResolvedValue(1) },
        liveSession: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      };
      const repository = new LivePrismaRepository({
        db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
      } as unknown as PrismaService);
      await expect(
        repository.startSession('session', 'TEACHER', NOW),
      ).resolves.toBe(false);
      expect(tx.liveSession.updateMany).not.toHaveBeenCalled();
    },
  );
});

const session = (
  patch: Partial<LiveSessionWithQuiz> = {},
): LiveSessionWithQuiz => ({
  speedScoring: false,
  themeChoice: 'AUTO',
  id: '44444444-4444-4444-8444-444444444444',
  ownerId: HA.id,
  title: 'Cây AVL và cây đỏ-đen',
  quizId: '33333333-3333-4333-8333-333333333333',
  classId: null,
  joinForm: null,
  kind: 'OPEN',
  advanceMode: 'TEACHER',
  questionDuration: 30,
  pin: '482913',
  status: 'WAITING',
  hideAvatars: false,
  questions: [
    {
      text: 'Chiều cao của cây AVL có n nút là?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
    },
  ],
  currentIndex: null,
  questionStartedAt: null,
  createdAt: NOW,
  startedAt: null,
  endedAt: null,
  endedEarly: false,
  quiz: { title: 'Cây AVL và cây đỏ-đen' },
  ...patch,
});

const quiz = (patch: Partial<QuizForSnapshot> = {}): QuizForSnapshot =>
  ({
    id: session().quizId,
    ownerId: HA.id,
    title: session().title,
    status: 'PUBLISHED',
    visibility: 'PRIVATE',
    publicHiddenAt: null,
    revisionOfId: null,
    owner: { suspendedAt: null },
    questions: [
      { text: 'Câu 1?', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
    ],
    ...patch,
  }) as QuizForSnapshot;

const participantRow = (
  patch: Partial<ParticipantWithAnswers> = {},
): ParticipantWithAnswers =>
  ({
    id: '55555555-5555-4555-8555-555555555555',
    sessionId: session().id,
    accountId: null,
    name: 'Minh',
    avatar: CAT,
    tokenHash: 'hash',
    joinedAt: NOW,
    kickedAt: null,
    currentIndex: 0,
    questionStartedAt: null,
    finishedAt: null,
    answers: [],
    ...patch,
  }) as ParticipantWithAnswers;

/** Người tham gia sau khi đáp án đã lưu: lượt đọc lại của getMyState thấy thêm dòng live_answers này. */
const withAnswer = (
  person: ParticipantWithAnswers,
  choice: number,
  correct: boolean | null,
  questionIndex = 0,
): ParticipantWithAnswers => ({
  ...person,
  answers: [
    ...person.answers,
    {
      participantId: person.id,
      questionIndex,
      choice,
      response: null,
      hiddenAt: null,
      answeredAt: NOW,
      correct,
      points: correct ? 100 : 0,
    },
  ] as ParticipantWithAnswers['answers'],
});

/**
 * insertAnswerIfAbsent giả cho lần ghi đầu: trả đúng dòng live_answers vừa tạo, đủ cột như repository thật. Chế độ
 * giáo viên dựng `state` của response từ chính dòng này (ADR-0016), nên dòng thiếu questionIndex sẽ cho state sai.
 */
const insertingAnswer = () =>
  jest.fn(async (data: Record<string, unknown>) => ({
    created: true,
    answer: { ...data, hiddenAt: null },
  }));

const twoQuestions = (): LiveSessionWithQuiz['questions'] =>
  [
    readSnapshot(session())[0],
    readSnapshot(session())[0],
  ] as unknown as LiveSessionWithQuiz['questions'];

// ADR-0016: tín hiệu cả phòng kèm trạng thái chung của câu vừa mở. Giá trị mong đợi dựng từ fixture bằng đúng mapper
// của REST (toQuestionForPlayer, RB-16), không gọi lại toOpenedSignalState, để test đỏ khi tín hiệu lệch khỏi REST.
const openedState = (
  live: Pick<LiveSessionWithQuiz, 'questions' | 'questionDuration'>,
  index: number,
  openedAt: Date = NOW,
): LiveSignalState => ({
  status: 'RUNNING',
  question: toQuestionForPlayer(readSnapshot(live)[index], index, NO_IMAGES),
  questionEndsAt: new Date(
    openedAt.getTime() + live.questionDuration * 1000,
  ).toISOString(),
});

/** Trạng thái chung kèm session.ended (ADR-0016): viết tay, không dùng lại ENDED_SIGNAL_STATE của mã nguồn. */
const ENDED_STATE: LiveSignalState = {
  status: 'ENDED',
  question: null,
  questionEndsAt: null,
};

/** Payload của mọi lần phát live.changed, theo thứ tự phát. */
const liveChanged = (events: { emit: jest.Mock }): LiveChangedEvent[] =>
  events.emit.mock.calls
    .filter(([name]) => name === 'live.changed')
    .map(([, payload]) => payload as LiveChangedEvent);

/** Đồng hồ giả mỗi lần gọi now() trả một mốc sau mốc trước 1 giây, bắt đầu từ NOW (thứ tự đọc giờ, ADR-0016). */
const tickingClock = () => {
  let calls = 0;
  return { now: jest.fn(() => new Date(NOW.getTime() + calls++ * 1000)) };
};

const NO_IMAGES = new Map<string, never>();

/** Tệp của ảnh giả: khác imageId như kho thật, để soi được imageId lọt ra phản hồi. */
const imageFile = (imageId: string) => ({
  path: `${imageId.replace('anh', 'tep')}.webp`,
  width: 1600,
  height: 900,
});
const signedImage = (imageId: string) => ({
  url: `https://kho.test/${imageFile(imageId).path}?chu-ky=1`,
  urlExpiresAt: new Date(NOW.getTime() + 4 * 3_600_000).toISOString(),
  width: 1600,
  height: 900,
});
const fakeImages = () => ({
  resolve: jest.fn(
    async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, signedImage(id)])),
  ),
});

async function setup(
  clock: Pick<ClockService, 'now'> = { now: () => NOW },
  images: Pick<QuestionImagesService, 'resolve'> = fakeImages(),
) {
  const repo: jest.Mocked<Pick<LiveRepository, 'findSessionById'>> = {
    findSessionById: jest.fn(),
    ...{ listStudents: jest.fn().mockResolvedValue([]) },
  };
  // Gói của tổ chức (F69): mặc định cho tạo; test hạn mức đặt mockRejectedValue.
  const plans = {
    requireFeature: jest.fn().mockResolvedValue(undefined),
    assertCanCreate: jest.fn().mockResolvedValue(undefined),
    usageOf: jest.fn(),
  };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      LiveService,
      LivePolicy,
      { provide: LIVE_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: clock },
      { provide: EventEmitter2, useValue: events },
      { provide: PlansService, useValue: plans },
      { provide: QuestionImagesService, useValue: images },
    ],
  }).compile();
  return { service: moduleRef.get(LiveService), repo, events, plans };
}

describe('LiveService', () => {
  describe('F19: câu hỏi đa dạng', () => {
    const cases: {
      question: AnyQuestionSnapshot;
      response: import('@classail/contracts').AnswerValue;
      points: number;
    }[] = [
      {
        question: {
          type: 'MULTIPLE_CHOICE',
          text: 'Chọn cấu trúc tuyến tính',
          options: ['Mảng', 'Cây', 'Danh sách', 'Đồ thị'],
          correctIndexes: [0, 2],
        },
        response: { choices: [2, 0] },
        points: 100,
      },
      {
        question: { type: 'TRUE_FALSE', text: 'Ngăn xếp LIFO', correct: true },
        response: { choice: 0 },
        points: 100,
      },
      {
        question: {
          type: 'FILL_IN',
          text: 'Mã môn học',
          acceptedAnswers: ['CSC10004'],
          caseSensitive: false,
          ignoreDiacritics: false,
          ignoreWhitespace: false,
          numeric: false,
        },
        response: { text: 'csc10004' },
        points: 100,
      },
      {
        question: {
          type: 'ORDERING',
          text: 'Sắp xếp',
          items: ['Một', 'Hai'],
          displayOrder: [1, 0],
        },
        response: { order: [1, 0] },
        points: 100,
      },
      {
        question: {
          type: 'MATCHING',
          text: 'Ghép',
          pairs: [
            { left: 'Mảng', right: 'Array' },
            { left: 'Cây', right: 'Tree' },
          ],
          rightOrder: [1, 0],
        },
        response: { matches: [1, 0] },
        points: 100,
      },
      {
        question: {
          type: 'POLL',
          text: 'Bạn thích môn nào?',
          options: ['CSC10004', 'CSC10007'],
        },
        response: { choice: 1 },
        points: 0,
      },
      {
        question: {
          type: 'OPEN_ENDED',
          text: 'Ý kiến của bạn',
          maxLength: 200,
        },
        response: { text: 'Cần thêm ví dụ' },
        points: 0,
      },
    ];
    it.each(cases)(
      'nhận và chấm $question.type bằng bộ chấm dùng chung',
      async ({ question, response, points }) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(
          session({
            status: 'RUNNING',
            currentIndex: 0,
            questionStartedAt: NOW,
            questions: [
              question,
            ] as unknown as LiveSessionWithQuiz['questions'],
          }),
        );
        const insertAnswerIfAbsent = jest
          .fn()
          .mockImplementation(async (data) => ({
            answer: data,
            created: true,
          }));
        Object.assign(repo, {
          findParticipantByTokenHash: jest
            .fn()
            .mockResolvedValue(participantRow()),
          insertAnswerIfAbsent,
        });
        const result = await service.answer(session().id, 'token', 0, {
          response,
        });
        expect(result).toMatchObject({ outcome: 'ACCEPTED', response });
        expect(insertAnswerIfAbsent).toHaveBeenCalledWith(
          expect.objectContaining({ response, points }),
        );
      },
    );
    it('không lộ đáp án và thứ tự đúng trong payload người chơi', () => {
      for (const { question } of cases) {
        const player = toQuestionForPlayer(question, 0, NO_IMAGES);
        expect(player).not.toHaveProperty('correctIndexes');
        expect(player).not.toHaveProperty('acceptedAnswers');
        expect(player).not.toHaveProperty('displayOrder');
        expect(player).not.toHaveProperty('rightOrder');
        expect(player).not.toHaveProperty('correct');
      }
    });
    it.each([{ choices: [0, 0] }, { choices: [5] }, { text: 'x' }, null])(
      'chặn câu trả lời sai dạng qua API: %p',
      async (response) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(
          session({
            status: 'RUNNING',
            currentIndex: 0,
            questionStartedAt: NOW,
            questions: [
              cases[0].question,
            ] as unknown as LiveSessionWithQuiz['questions'],
          }),
        );
        const insertAnswerIfAbsent = jest.fn();
        Object.assign(repo, {
          findParticipantByTokenHash: jest
            .fn()
            .mockResolvedValue(participantRow()),
          insertAnswerIfAbsent,
        });
        await expect(
          service.answer(session().id, 'token', 0, {
            response: response as never,
          }),
        ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
        expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
      },
    );
  });
  describe('F14: gắn MSSV và vào lại', () => {
    it.each([undefined, HA])(
      'policy không yêu cầu đăng nhập hoặc thuộc danh sách lớp',
      (user) => {
        expect(() =>
          new LivePolicy().assertCanJoinClassLive(user, false),
        ).not.toThrow();
      },
    );
    const form = {
      fields: [
        {
          id: 'mssv',
          type: 'NUMBER',
          label: 'MSSV',
          required: true,
          identifier: true,
        },
        {
          id: 'name',
          type: 'TEXT',
          label: 'Họ tên',
          required: true,
          displayName: true,
        },
      ],
    };
    const dto = { formAnswers: { mssv: '00123456', name: 'Nguyễn Văn An' } };
    it.each(['Tên quá dài hơn 16 ký tự'])(
      'live lớp từ chối tên %p (RB-40)',
      async (name) => {
        const { service, methods } = await setupClass();
        await expect(
          service.join(undefined, session().id, {
            formAnswers: { mssv: '00123456', name },
          }),
        ).rejects.toMatchObject({ code: 'NAME_INVALID' });
        expect(methods.addParticipant).not.toHaveBeenCalled();
      },
    );
    it.each(['A', 'ABCDEFGHIJKLMNOP'])(
      'live lớp nhận tên ở biên độ dài: %p',
      async (name) => {
        const { service, methods } = await setupClass();
        await service.join(undefined, session().id, {
          formAnswers: { mssv: '00123456', name: ` ${name} ` },
        });
        expect(methods.addParticipant).toHaveBeenCalledWith(
          expect.objectContaining({ name }),
        );
      },
    );
    async function setupClass(
      status: 'WAITING' | 'RUNNING' | 'ENDED' = 'WAITING',
    ) {
      const context = await setup();
      context.repo.findSessionById.mockResolvedValue(
        session({ kind: 'CLASS', classId: HA.id, status, joinForm: form }),
      );
      const methods = {
        findParticipantByIdentifier: jest.fn().mockResolvedValue(null),
        findParticipantByTokenHash: jest.fn().mockResolvedValue(null),
        listStudents: jest.fn().mockResolvedValue([]),
        findStudent: jest.fn().mockResolvedValue({
          accountId: OTHER.id,
          studentId: '00123456',
          name: 'Nguyễn Văn An',
          email: 'an@hcmus.edu.vn',
        }),
        findParticipant: jest.fn().mockResolvedValue(participantRow()),
        addParticipant: jest
          .fn()
          .mockImplementation(async (data) => participantRow(data)),
        listNames: jest.fn().mockResolvedValue([]),
        consumeRejoin: jest.fn().mockResolvedValue(null),
        allowRejoin: jest.fn().mockResolvedValue(true),
        matchParticipant: jest.fn().mockResolvedValue(undefined),
      };
      Object.assign(context.repo, methods);
      return { ...context, methods };
    }
    it('khách được gắn theo MSSV đúng trong lớp, giữ số 0 đầu', async () => {
      const { service, methods } = await setupClass();
      await service.join(undefined, session().id, dto);
      expect(methods.findStudent).toHaveBeenCalledWith(HA.id, {
        studentId: '00123456',
      });
      expect(methods.addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: null,
          linkedAccountId: OTHER.id,
          linkedStudentId: '00123456',
        }),
      );
    });
    it('tài khoản đăng nhập không thay thế MSSV đã nhập', async () => {
      const { service, methods } = await setupClass();
      await service.join(HA, session().id, dto);
      expect(methods.addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: HA.id,
          linkedAccountId: OTHER.id,
        }),
      );
    });
    it('chặn thiết bị khác khi MSSV đã có và host chưa cho phép', async () => {
      const { service, methods } = await setupClass();
      methods.findParticipantByIdentifier.mockResolvedValue(participantRow());
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'STUDENT_ALREADY_JOINED' });
      expect(methods.addParticipant).not.toHaveBeenCalled();
    });
    it('host cho vào lại thì giữ nguyên người chơi và tiến độ khi đang chạy', async () => {
      const { service, methods, events } = await setupClass('RUNNING');
      const original = participantRow({ currentIndex: 3 });
      methods.findParticipantByIdentifier.mockResolvedValue(original);
      methods.consumeRejoin.mockResolvedValue(original);
      const result = await service.join(undefined, session().id, dto);
      expect(result.participant.id).toBe(original.id);
      expect(result.participant.currentIndex).toBe(3);
      expect(methods.consumeRejoin).toHaveBeenCalledWith(
        original.id,
        hashToken(result.participantToken),
      );
      expect(methods.addParticipant).not.toHaveBeenCalled();
      // Vé cũ hết hiệu lực giữa phiên đang chạy: Gateway phải ngắt kết nối của thiết bị cũ, nếu không thiết bị đó vẫn
      // nhận nội dung từng câu kèm tín hiệu (ADR-0016). Sự kiện chỉ mang bản băm của vé mới.
      expect(events.emit).toHaveBeenCalledWith('live.participant-token', {
        sessionId: session().id,
        participantId: original.id,
        tokenHash: hashToken(result.participantToken),
      });
    });
    it('vào lại bị từ chối (chưa được host cho phép) thì không báo đổi vé', async () => {
      const { service, methods, events } = await setupClass('RUNNING');
      methods.findParticipantByIdentifier.mockResolvedValue(participantRow());
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'STUDENT_ALREADY_JOINED' });
      expect(events.emit).not.toHaveBeenCalledWith(
        'live.participant-token',
        expect.anything(),
      );
    });
    it('không cho token phòng khác dùng để nối lại', async () => {
      const { service, methods } = await setupClass();
      methods.findParticipantByTokenHash.mockResolvedValue(
        participantRow({ sessionId: OTHER.id }),
      );
      await expect(
        service.join(undefined, session().id, {
          participantToken: 'other-room',
        }),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_NOT_FOUND' });
    });
    it('người bị loại khi phòng còn CHỜ vào lại được bằng MSSV của mình với tên mới (RB-41, RB-58)', async () => {
      const { service, methods } = await setupClass('WAITING');
      methods.findParticipantByIdentifier.mockResolvedValue(
        participantRow({ kickedAt: NOW }),
      );
      const result = await service.join(undefined, session().id, dto);
      expect(result.participantToken).toBeTruthy();
      expect(methods.consumeRejoin).not.toHaveBeenCalled();
      expect(methods.addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          identifierValue: '00123456',
          linkedAccountId: OTHER.id,
          linkedStudentId: '00123456',
        }),
      );
    });
    it('người bị loại khi phòng đã chạy không vào lại được bằng MSSV', async () => {
      const { service, methods } = await setupClass('RUNNING');
      methods.findParticipantByIdentifier.mockResolvedValue(
        participantRow({ kickedAt: NOW }),
      );
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'LIVE_ALREADY_STARTED' });
      expect(methods.consumeRejoin).not.toHaveBeenCalled();
      expect(methods.addParticipant).not.toHaveBeenCalled();
    });
    it('xử lý trùng MSSV do hai thiết bị ghi đồng thời', async () => {
      const { service, methods } = await setupClass();
      methods.addParticipant.mockRejectedValue(new Error('IDENTIFIER_IN_USE'));
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({
        code: 'STUDENT_ALREADY_JOINED',
        fieldErrors: [expect.objectContaining({ field: 'formAnswers.mssv' })],
      });
      expect(methods.addParticipant).toHaveBeenCalledTimes(1);
    });
    it('sinh viên đã gắn với người khác trong phiên thì STUDENT_ALREADY_LINKED, không sinh tên lại', async () => {
      const { service, methods } = await setupClass();
      methods.addParticipant.mockRejectedValue(new Error('STUDENT_LINKED'));
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'STUDENT_ALREADY_LINKED' });
      expect(methods.addParticipant).toHaveBeenCalledTimes(1);
    });
    it('lỗi khác của repository (không phải unique) được ném nguyên', async () => {
      const { service, methods } = await setupClass();
      methods.addParticipant.mockRejectedValue(new Error('DB_DOWN'));
      await expect(service.join(undefined, session().id, dto)).rejects.toThrow(
        'DB_DOWN',
      );
    });
    it('chỉ host được cấp quyền vào lại hoặc ghép kết quả', async () => {
      const { service, methods } = await setupClass('ENDED');
      await expect(
        service.allowRejoin(OTHER, session().id, participantRow().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      await expect(
        service.matchParticipant(
          OTHER,
          session().id,
          participantRow().id,
          HA.id,
        ),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(methods.matchParticipant).not.toHaveBeenCalled();
    });
    it('host cấp quyền vào lại trước khi kết thúc', async () => {
      const { service, methods } = await setupClass('RUNNING');
      await service.allowRejoin(HA, session().id, participantRow().id);
      expect(methods.allowRejoin).toHaveBeenCalledWith(
        session().id,
        participantRow().id,
        NOW,
      );
    });
    it('ghép tay sau phiên vào đúng sinh viên trong lớp', async () => {
      const { service, methods } = await setupClass('ENDED');
      await service.matchParticipant(
        HA,
        session().id,
        participantRow().id,
        OTHER.id,
      );
      expect(methods.matchParticipant).toHaveBeenCalledWith(
        session().id,
        participantRow().id,
        OTHER.id,
        '00123456',
        NOW,
      );
    });
    it('bỏ qua người ngoài danh sách không gắn điểm cho ai', async () => {
      const { service, methods } = await setupClass('ENDED');
      await service.matchParticipant(
        HA,
        session().id,
        participantRow().id,
        null,
      );
      expect(methods.matchParticipant).toHaveBeenCalledWith(
        session().id,
        participantRow().id,
        null,
        null,
        NOW,
      );
    });
    it('không ghép sang người ngoài lớp', async () => {
      const { service, methods } = await setupClass('ENDED');
      methods.findStudent.mockResolvedValue(null);
      await expect(
        service.matchParticipant(
          HA,
          session().id,
          participantRow().id,
          OTHER.id,
        ),
      ).rejects.toMatchObject({ code: 'NOT_IN_CLASS_ROSTER' });
      expect(methods.matchParticipant).not.toHaveBeenCalled();
    });
    it('không ghi đè kết quả đã gắn của sinh viên khác', async () => {
      const { service, methods } = await setupClass('ENDED');
      methods.matchParticipant.mockRejectedValue(new Error('STUDENT_LINKED'));
      await expect(
        service.matchParticipant(
          HA,
          session().id,
          participantRow().id,
          OTHER.id,
        ),
      ).rejects.toMatchObject({ code: 'STUDENT_ALREADY_LINKED' });
    });
    it('chưa kết thúc thì chưa được ghép tay', async () => {
      const { service, methods } = await setupClass();
      await expect(
        service.matchParticipant(
          HA,
          session().id,
          participantRow().id,
          OTHER.id,
        ),
      ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
      expect(methods.matchParticipant).not.toHaveBeenCalled();
    });
  });
  describe('quyền điều khiển phiên', () => {
    it.each(['start', 'nextQuestion', 'end'] as const)(
      '%s từ chối tài khoản khác trước khi ghi dữ liệu (RB-19)',
      async (action) => {
        const { service, repo, events } = await setup();
        repo.findSessionById.mockResolvedValue(session());
        const request =
          action === 'nextQuestion'
            ? service.nextQuestion(OTHER, session().id, { fromIndex: 0 })
            : service[action](OTHER, session().id);
        await expect(request).rejects.toMatchObject({ code: 'NOT_OWNER' });
        expect(events.emit).not.toHaveBeenCalled();
      },
    );
  });
  describe('bảng chuyển trạng thái (mẫu đã làm, RB-05)', () => {
    it('chỉ đi WAITING → RUNNING → ENDED hoặc WAITING → ENDED, không quay ngược', () => {
      expect(canTransition(LIVE_TRANSITIONS, 'WAITING', 'RUNNING')).toBe(true);
      expect(canTransition(LIVE_TRANSITIONS, 'WAITING', 'ENDED')).toBe(true);
      expect(canTransition(LIVE_TRANSITIONS, 'RUNNING', 'ENDED')).toBe(true);
      expect(canTransition(LIVE_TRANSITIONS, 'RUNNING', 'WAITING')).toBe(false);
      expect(canTransition(LIVE_TRANSITIONS, 'ENDED', 'RUNNING')).toBe(false);
      expect(canTransition(LIVE_TRANSITIONS, 'ENDED', 'WAITING')).toBe(false);
    });
  });

  describe('quyền chủ phiên (mẫu đã làm: findHostedSession)', () => {
    it('trả LIVE_NOT_FOUND khi không có phiên', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(null);
      await expect(service.getHostView(HA, session().id)).rejects.toMatchObject(
        { code: 'LIVE_NOT_FOUND' },
      );
    });

    it('chặn người không phải chủ phiên (RB-19)', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      await expect(service.start(OTHER, session().id)).rejects.toMatchObject({
        code: 'NOT_OWNER',
      });
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('câu hỏi cho người chơi (mẫu đã làm: mapper)', () => {
    it('không có correctIndex (RB-16)', () => {
      // Bản chụp mẫu của session() là câu một đáp án.
      const first = readSnapshot(session())[0] as QuestionSnapshot;
      const question = toQuestionForPlayer(first, 0, NO_IMAGES);
      expect(question).toEqual({
        index: 0,
        text: first.text,
        options: 'options' in first ? first.options : [],
      });
      expect(question).not.toHaveProperty('correctIndex');
    });
  });

  describe('create', () => {
    it('tạo phiên WAITING với PIN 6 chữ số chưa dùng (RB-06)', async () => {
      const { service, repo } = await setup();
      const quiz = {
        id: session().quizId,
        ownerId: HA.id,
        title: session().title,
        status: 'PUBLISHED',
        revisionOfId: null,
        questions: [
          { text: 'Câu 1?', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
        ],
      } as unknown as QuizForSnapshot;
      const createSession = jest.fn().mockResolvedValue(session());
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(quiz),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession,
      });
      const result = await service.create(HA, {
        quizId: quiz.id,
        kind: 'OPEN',
        advanceMode: 'TEACHER',
        questionDuration: 30,
      });
      expect(result.id).toBe(session().id);
      expect(result.pin).toMatch(/^[1-9]\d{5}$/);
      expect(createSession).toHaveBeenCalledWith(
        expect.objectContaining({
          pin: result.pin,
          classId: null,
          questions: [
            { text: 'Câu 1?', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
          ],
        }),
      );
    });
    it('dùng chế độ giáo viên và 30 giây khi không gửi cấu hình (RB-25)', async () => {
      const { service, repo, events } = await setup();
      const createSession = jest.fn().mockResolvedValue(session());
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(quiz()),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession,
      });
      await service.create(HA, { quizId: session().quizId, kind: 'OPEN' });
      expect(createSession).toHaveBeenCalledWith(
        expect.objectContaining({
          advanceMode: 'TEACHER',
          questionDuration: 30,
        }),
      );
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'live.create',
        targetId: session().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('chụp câu hỏi tại lúc tạo; thay đổi quiz sau đó không đổi dữ liệu đã gửi (RB-04)', async () => {
      const { service, repo } = await setup();
      const source = quiz();
      const createSession = jest.fn().mockResolvedValue(session());
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(source),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession,
      });
      await service.create(HA, {
        quizId: source.id,
        kind: 'OPEN',
        advanceMode: 'TEACHER',
        questionDuration: 30,
      });
      source.questions[0].text = 'Câu hỏi đã sửa';
      expect(createSession.mock.calls[0][0].questions[0].text).toBe('Câu 1?');
    });
    it('phân biệt quiz không có và quiz riêng tư của người khác (RB-128)', async () => {
      const { service, repo } = await setup();
      const findQuizForSnapshot = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(quiz({ ownerId: OTHER.id }));
      Object.assign(repo, { findQuizForSnapshot });
      const dto = {
        quizId: session().quizId,
        kind: 'OPEN' as const,
        advanceMode: 'TEACHER' as const,
        questionDuration: 30,
      };
      await expect(service.create(HA, dto)).rejects.toMatchObject({
        code: 'QUIZ_NOT_FOUND',
      });
      await expect(service.create(HA, dto)).rejects.toMatchObject({
        code: 'QUIZ_NOT_PUBLIC',
      });
    });

    describe('mở phòng từ quiz công khai của người khác (RB-128, RB-129)', () => {
      const publicQuiz = (patch: Partial<QuizForSnapshot> = {}) =>
        quiz({ visibility: 'PUBLIC', ...patch });
      function arrange(source: QuizForSnapshot, waiting = null as unknown) {
        return setup().then((ctx) => {
          const createSession = jest
            .fn()
            .mockResolvedValue(session({ ownerId: OTHER.id }));
          const findWaitingOpenSession = jest.fn().mockResolvedValue(waiting);
          Object.assign(ctx.repo, {
            findQuizForSnapshot: jest.fn().mockResolvedValue(source),
            isPinInUse: jest.fn().mockResolvedValue(false),
            findWaitingOpenSession,
            createSession,
          });
          return { ...ctx, createSession, findWaitingOpenSession };
        });
      }

      it('tài khoản thường mở được live mở, phiên thuộc người mở, cài đặt mặc định (AC-63)', async () => {
        const { service, createSession, findWaitingOpenSession, events } =
          await arrange(publicQuiz());
        const result = await service.create(OTHER, {
          quizId: session().quizId,
          kind: 'OPEN',
        });
        expect(result).toEqual({
          id: session().id,
          pin: expect.stringMatching(/^[1-9]\d{5}$/),
          resumed: false,
        });
        expect(findWaitingOpenSession).toHaveBeenCalledWith(
          OTHER.id,
          session().quizId,
        );
        expect(createSession).toHaveBeenCalledWith(
          expect.objectContaining({
            ownerId: OTHER.id,
            quizId: session().quizId,
            kind: 'OPEN',
            classId: null,
            advanceMode: 'TEACHER',
            questionDuration: 30,
            speedScoring: false,
          }),
        );
        expect(events.emit).toHaveBeenCalledWith(
          'audit.action',
          expect.objectContaining({ actorId: OTHER.id, action: 'live.create' }),
        );
      });

      it('đã có phòng CHỜ từ cùng quiz thì trả lại phòng đó, không tạo mới (RB-129)', async () => {
        const waiting = { id: session().id, pin: '482913' };
        const { service, createSession } = await arrange(publicQuiz(), waiting);
        await expect(
          service.create(OTHER, {
            quizId: session().quizId,
            kind: 'OPEN',
            questionDuration: 60,
          }),
        ).resolves.toEqual({ ...waiting, resumed: true });
        expect(createSession).not.toHaveBeenCalled();
      });

      it('chủ quiz mở từ quiz của mình luôn nhận phòng mới đúng cài đặt vừa chọn', async () => {
        const { service, createSession, findWaitingOpenSession } =
          await arrange(publicQuiz(), { id: 'cu', pin: '111111' });
        const result = await service.create(HA, {
          quizId: session().quizId,
          kind: 'OPEN',
          questionDuration: 60,
        });
        expect(result.resumed).toBe(false);
        expect(findWaitingOpenSession).not.toHaveBeenCalled();
        expect(createSession).toHaveBeenCalledWith(
          expect.objectContaining({ ownerId: HA.id, questionDuration: 60 }),
        );
      });

      it.each([
        ['riêng tư', { visibility: 'PRIVATE' as const }],
        ['chờ duyệt', { visibility: 'PENDING_REVIEW' as const }],
        ['bị ẩn (RB-68)', { publicHiddenAt: NOW }],
        ['tác giả bị khoá (RB-118)', { owner: { suspendedAt: NOW } }],
        ['nháp', { status: 'DRAFT' as const }],
      ])(
        'quiz %s thì QUIZ_NOT_PUBLIC, không tạo phòng (AC-67)',
        async (_label, patch) => {
          const { service, createSession, findWaitingOpenSession } =
            await arrange(publicQuiz(patch as Partial<QuizForSnapshot>));
          await expect(
            service.create(OTHER, { quizId: session().quizId, kind: 'OPEN' }),
          ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLIC' });
          expect(findWaitingOpenSession).not.toHaveBeenCalled();
          expect(createSession).not.toHaveBeenCalled();
        },
      );

      it('live lớp từ quiz công khai của người khác vẫn NOT_OWNER', async () => {
        const { service, createSession } = await arrange(publicQuiz());
        await expect(
          service.create(OTHER, {
            quizId: session().quizId,
            kind: 'CLASS',
            classId: '66666666-6666-4666-8666-666666666666',
          }),
        ).rejects.toMatchObject({ code: 'NOT_OWNER' });
        expect(createSession).not.toHaveBeenCalled();
      });

      it('tài khoản quản trị tổ chức không mở phòng (RB-43, AC-64)', async () => {
        const { service, createSession } = await arrange(publicQuiz());
        await expect(
          service.create(
            {
              ...OTHER,
              kind: 'ORG_ADMIN',
              memberships: [{ orgId: HA.id, role: 'ADMIN' }],
            },
            { quizId: session().quizId, kind: 'OPEN' },
          ),
        ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
        expect(createSession).not.toHaveBeenCalled();
      });
    });
    it.each([
      { status: 'DRAFT' as const },
      { revisionOfId: '77777777-7777-4777-8777-777777777777' },
    ])(
      'chỉ cho quiz đã xuất bản và không phải bản sửa: %p (RB-03)',
      async (patch) => {
        const { service, repo } = await setup();
        Object.assign(repo, {
          findQuizForSnapshot: jest.fn().mockResolvedValue(quiz(patch)),
        });
        await expect(
          service.create(HA, {
            quizId: session().quizId,
            kind: 'OPEN',
            advanceMode: 'TEACHER',
            questionDuration: 30,
          }),
        ).rejects.toMatchObject({ code: 'QUIZ_NOT_PUBLISHED' });
      },
    );
    it('live mở bỏ qua classId', async () => {
      const { service, repo } = await setup();
      const createSession = jest.fn().mockResolvedValue(session());
      const findClass = jest.fn();
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(quiz()),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession,
        findClass,
      });
      await service.create(HA, {
        quizId: session().quizId,
        kind: 'OPEN',
        classId: '66666666-6666-4666-8666-666666666666',
        advanceMode: 'TEACHER',
        questionDuration: 30,
      });
      expect(findClass).not.toHaveBeenCalled();
      expect(createSession).toHaveBeenCalledWith(
        expect.objectContaining({ classId: null }),
      );
    });
    it('tài khoản chỉ có vai trò quản trị không mở được live (RB-43)', async () => {
      const { service, repo } = await setup();
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(quiz()),
      });
      await expect(
        service.create(
          {
            ...HA,
            kind: 'ORG_ADMIN',
            memberships: [{ orgId: HA.id, role: 'ADMIN' }],
          },
          {
            quizId: session().quizId,
            kind: 'OPEN',
            advanceMode: 'TEACHER',
            questionDuration: 30,
          },
        ),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });
    });
    it('live lớp: chỉ chủ lớp, chỗ chứa không bị khoá (RB-46, RB-116)', async () => {
      const { service, repo } = await setup();
      const classroom = {
        id: '66666666-6666-4666-8666-666666666666',
        orgId: HA.id,
        ownerId: HA.id,
        archivedAt: null,
      };
      Object.assign(repo, {
        findQuizForSnapshot: jest
          .fn()
          .mockResolvedValueOnce(quiz())
          .mockResolvedValueOnce(quiz({ ownerId: OTHER.id })),
        findClass: jest.fn().mockResolvedValue(classroom),
      });
      const dto = {
        quizId: session().quizId,
        kind: 'CLASS' as const,
        classId: classroom.id,
        advanceMode: 'TEACHER' as const,
        questionDuration: 30,
      };
      await expect(
        service.create({ ...HA, suspendedOrgIds: [classroom.orgId] }, dto),
      ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
      await expect(
        service.create(
          {
            ...HA,
            memberships: [{ orgId: HA.id, role: 'TEACHER' }],
            id: OTHER.id,
          },
          dto,
        ),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });
    it('live lớp kiểm gói của tổ chức; đủ phiên đồng thời thì không tạo (RB-117)', async () => {
      const { service, repo, plans } = await setup();
      const classroom = {
        id: '66666666-6666-4666-8666-666666666666',
        orgId: HA.id,
        ownerId: HA.id,
        archivedAt: null,
        liveForm: null,
      };
      const createSession = jest.fn().mockResolvedValue(session());
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(quiz()),
        findClass: jest.fn().mockResolvedValue(classroom),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession,
      });
      plans.assertCanCreate.mockRejectedValueOnce(
        new AppError(
          'PLAN_LIMIT_REACHED',
          'Gói Tiêu chuẩn cho tối đa 5 phiên live lớp chạy cùng lúc.',
        ),
      );
      await expect(
        service.create(
          { ...HA, memberships: [{ orgId: HA.id, role: 'TEACHER' }] },
          {
            quizId: session().quizId,
            kind: 'CLASS',
            classId: classroom.id,
            advanceMode: 'TEACHER',
            questionDuration: 30,
          },
        ),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
      expect(plans.assertCanCreate).toHaveBeenCalledWith(HA.id, 'live');
      expect(createSession).not.toHaveBeenCalled();

      // Gói không có live lớp thì chặn trước khi xét số phiên (RB-134).
      plans.requireFeature.mockRejectedValueOnce(
        new AppError('PLAN_FEATURE_REQUIRED', 'Cần gói Cá nhân Pro.'),
      );
      await expect(
        service.create(HA, {
          quizId: session().quizId,
          kind: 'CLASS',
          classId: classroom.id,
          advanceMode: 'TEACHER',
          questionDuration: 30,
        }),
      ).rejects.toMatchObject({ code: 'PLAN_FEATURE_REQUIRED' });
      expect(plans.requireFeature).toHaveBeenCalledWith(HA.id, 'CLASS_LIVE');
      expect(createSession).not.toHaveBeenCalled();
    });
    it('live mở tự do không kiểm gói của tổ chức', async () => {
      const { service, repo, plans } = await setup();
      Object.assign(repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(quiz()),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession: jest.fn().mockResolvedValue(session()),
      });
      await service.create(HA, {
        quizId: session().quizId,
        kind: 'OPEN',
        advanceMode: 'TEACHER',
        questionDuration: 30,
      });
      expect(plans.assertCanCreate).not.toHaveBeenCalled();
    });
    it.each(['missing', 'archived'] as const)(
      'live lớp báo lỗi khi lớp %s',
      async (kind) => {
        const { service, repo } = await setup();
        Object.assign(repo, {
          findQuizForSnapshot: jest.fn().mockResolvedValue(quiz()),
          findClass: jest.fn().mockResolvedValue(
            kind === 'missing'
              ? null
              : {
                  id: '66666666-6666-4666-8666-666666666666',
                  ownerId: HA.id,
                  orgId: HA.id,
                  archivedAt: NOW,
                },
          ),
        });
        await expect(
          service.create(HA, {
            quizId: session().quizId,
            kind: 'CLASS',
            classId: '66666666-6666-4666-8666-666666666666',
            advanceMode: 'TEACHER',
            questionDuration: 30,
          }),
        ).rejects.toMatchObject({
          code: kind === 'missing' ? 'CLASS_NOT_FOUND' : 'CLASS_ARCHIVED',
        });
      },
    );
  });

  describe('getHostView', () => {
    it('chỉ hiện correctIndex khi câu đã khoá (RB-16)', async () => {
      const { service, repo } = await setup();
      const countActiveParticipants = jest.fn().mockResolvedValue(1);
      const countAnswers = jest.fn().mockResolvedValue(0);
      Object.assign(repo, { countActiveParticipants, countAnswers });
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: NOW,
        }),
      );
      const open = await service.getHostView(HA, session().id);
      expect(open.currentQuestion?.correctIndex).toBeNull();
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: new Date(NOW.getTime() - 30000),
        }),
      );
      const closed = await service.getHostView(HA, session().id);
      expect(closed.currentQuestion?.correctIndex).toBe(1);
    });
    it('trả mốc hết giờ và giờ máy chủ (RB-26, NFR-09)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      const view = await service.getHostView(HA, session().id);
      expect(view.questionEndsAt).toBe(
        new Date(NOW.getTime() + 30000).toISOString(),
      );
      expect(view.serverTime).toBe(NOW.toISOString());
    });
    it('đếm đáp án câu hiện tại qua repository đã lọc người bị loại', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      const countAnswers = jest.fn().mockResolvedValue(2);
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(3),
        countAnswers,
      });
      const view = await service.getHostView(HA, session().id);
      expect(view.answeredCount).toBe(2);
      expect(countAnswers).toHaveBeenCalledWith(session().id, 0);
    });
    it('chế độ tự động kết thúc khi mọi người đã xong (RB-39)', async () => {
      const { service, repo, events } = await setup();
      const running = session({ status: 'RUNNING', advanceMode: 'AUTO' });
      const ended = session({
        status: 'ENDED',
        advanceMode: 'AUTO',
        endedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(running)
        .mockResolvedValue(ended);
      const endSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        listActiveProgress: jest.fn().mockResolvedValue([]),
        countUnfinished: jest.fn().mockResolvedValue(0),
        countActiveParticipants: jest.fn().mockResolvedValue(0),
        endSession,
      });
      const view = await service.getHostView(HA, running.id);
      expect(view.status).toBe('ENDED');
      expect(endSession).toHaveBeenCalledWith(running.id, false, NOW);
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: running.id, reason: 'session.ended', state: ENDED_STATE },
      ]);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: null,
        action: 'live.end',
        targetId: session().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
  });

  describe('update', () => {
    async function arrangeUpdate(
      status: 'WAITING' | 'RUNNING' | 'ENDED',
      written = true,
    ) {
      const ctx = await setup();
      ctx.repo.findSessionById.mockResolvedValue(session({ status }));
      const updateLobbySettings = jest.fn().mockResolvedValue(written);
      const setHideAvatars = jest.fn().mockResolvedValue(undefined);
      Object.assign(ctx.repo, {
        updateLobbySettings,
        setHideAvatars,
        countActiveParticipants: jest.fn().mockResolvedValue(0),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      return { ...ctx, updateLobbySettings, setHideAvatars };
    }

    it('phòng còn CHỜ: đổi cách chuyển câu, thời gian mỗi câu, điểm tốc độ và phát tín hiệu (RB-132, AC-66)', async () => {
      const { service, updateLobbySettings, events } =
        await arrangeUpdate('WAITING');
      await service.update(HA, session().id, {
        advanceMode: 'AUTO',
        questionDuration: 20,
        speedScoring: true,
      });
      expect(updateLobbySettings).toHaveBeenCalledWith(session().id, {
        advanceMode: 'AUTO',
        questionDuration: 20,
        speedScoring: true,
      });
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'session.updated',
      });
    });

    it('phòng còn CHỜ: đổi chủ đề, báo cả phòng; chủ phòng và người tham gia nhận cùng chủ đề (RB-139, AC-74)', async () => {
      const { service, repo, updateLobbySettings, events } =
        await arrangeUpdate('WAITING');
      updateLobbySettings.mockImplementation(async (_id, data) => {
        repo.findSessionById.mockResolvedValue(session(data));
        return true;
      });
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow()),
      });

      const view = await service.update(HA, session().id, {
        themeChoice: 'TET',
      });
      expect(updateLobbySettings).toHaveBeenCalledWith(session().id, {
        themeChoice: 'TET',
      });
      expect(view).toMatchObject({ themeChoice: 'TET', theme: 'TET' });
      const mine = await service.getMyState(session().id, 'token');
      expect(mine.theme).toBe('TET');
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'session.theme_changed',
      });
    });

    it.each([
      ['RUNNING', 'LIVE_ALREADY_STARTED'],
      ['ENDED', 'LIVE_ENDED'],
    ] as const)(
      'phòng %s: đổi chủ đề bị chặn với %s (RB-139, AC-74)',
      async (status, code) => {
        const { service, updateLobbySettings, events } =
          await arrangeUpdate(status);
        await expect(
          service.update(HA, session().id, { themeChoice: 'TET' }),
        ).rejects.toMatchObject({ code });
        expect(updateLobbySettings).not.toHaveBeenCalled();
        expect(events.emit).not.toHaveBeenCalled();
      },
    );

    it('người khác không đổi được chủ đề (NOT_OWNER, RB-139)', async () => {
      const { service, updateLobbySettings } = await arrangeUpdate('WAITING');
      await expect(
        service.update(OTHER, session().id, { themeChoice: 'TET' }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(updateLobbySettings).not.toHaveBeenCalled();
    });

    it('gửi kèm hideAvatars thì ghi cùng một lần', async () => {
      const { service, updateLobbySettings, setHideAvatars } =
        await arrangeUpdate('WAITING');
      await service.update(HA, session().id, {
        questionDuration: 45,
        hideAvatars: true,
      });
      expect(updateLobbySettings).toHaveBeenCalledWith(session().id, {
        questionDuration: 45,
        hideAvatars: true,
      });
      expect(setHideAvatars).not.toHaveBeenCalled();
    });

    it.each([
      ['RUNNING', 'LIVE_ALREADY_STARTED'],
      ['ENDED', 'LIVE_ENDED'],
    ] as const)(
      'phòng %s: đổi cài đặt lối chơi bị chặn với %s, không ghi gì (AC-66)',
      async (status, code) => {
        const { service, updateLobbySettings, setHideAvatars, events } =
          await arrangeUpdate(status);
        await expect(
          service.update(HA, session().id, {
            questionDuration: 20,
            hideAvatars: true,
          }),
        ).rejects.toMatchObject({ code });
        expect(updateLobbySettings).not.toHaveBeenCalled();
        expect(setHideAvatars).not.toHaveBeenCalled();
        expect(events.emit).not.toHaveBeenCalled();
      },
    );

    it('bấm Bắt đầu cùng lúc (ghi có điều kiện trả false) thì LIVE_ALREADY_STARTED', async () => {
      const { service, repo } = await arrangeUpdate('WAITING', false);
      repo.findSessionById
        .mockResolvedValueOnce(session({ status: 'WAITING' }))
        .mockResolvedValue(session({ status: 'RUNNING' }));
      await expect(
        service.update(HA, session().id, { speedScoring: true }),
      ).rejects.toMatchObject({ code: 'LIVE_ALREADY_STARTED' });
    });

    it('không gửi trường nào thì VALIDATION_FAILED', async () => {
      const { service } = await arrangeUpdate('WAITING');
      await expect(service.update(HA, session().id, {})).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
    });

    it('người khác không đổi được cài đặt (NOT_OWNER)', async () => {
      const { service, updateLobbySettings } = await arrangeUpdate('WAITING');
      await expect(
        service.update(OTHER, session().id, { questionDuration: 20 }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(updateLobbySettings).not.toHaveBeenCalled();
    });

    it.each(['WAITING', 'RUNNING', 'ENDED'] as const)(
      'đổi hideAvatars ở trạng thái %s và phát tín hiệu (RB-42)',
      async (status) => {
        const { service, repo, events } = await setup();
        const before = session({ status });
        const after = session({ status, hideAvatars: true });
        repo.findSessionById
          .mockResolvedValueOnce(before)
          .mockResolvedValue(after);
        const setHideAvatars = jest.fn().mockResolvedValue(undefined);
        Object.assign(repo, {
          setHideAvatars,
          countActiveParticipants: jest.fn().mockResolvedValue(0),
          countAnswers: jest.fn().mockResolvedValue(0),
        });
        const view = await service.update(HA, before.id, { hideAvatars: true });
        expect(view.hideAvatars).toBe(true);
        expect(setHideAvatars).toHaveBeenCalledWith(before.id, true);
        expect(events.emit).toHaveBeenCalledWith('live.changed', {
          sessionId: before.id,
          reason: 'session.updated',
        });
      },
    );
  });

  describe('start', () => {
    it('trả LIVE_NO_PARTICIPANTS khi chưa có người chưa bị loại (RB-08)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(0),
      });
      await expect(service.start(HA, session().id)).rejects.toMatchObject({
        code: 'LIVE_NO_PARTICIPANTS',
      });
    });
    it.each(['RUNNING', 'ENDED'] as const)(
      'không bắt đầu phiên đã %s (RB-05)',
      async (status) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(session({ status }));
        await expect(service.start(HA, session().id)).rejects.toMatchObject({
          code: status === 'RUNNING' ? 'LIVE_ALREADY_STARTED' : 'LIVE_ENDED',
        });
      },
    );
    it('chế độ tự động giao câu đầu cho từng người cùng giờ máy chủ (RB-38)', async () => {
      const { service, repo } = await setup();
      const waiting = session({ advanceMode: 'AUTO' });
      const running = session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        startedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(waiting)
        .mockResolvedValue(running);
      const startSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        startSession,
        listActiveProgress: jest.fn().mockResolvedValue([]),
        countUnfinished: jest.fn().mockResolvedValue(1),
      });
      const view = await service.start(HA, waiting.id);
      expect(startSession).toHaveBeenCalledWith(waiting.id, 'AUTO', NOW);
      expect(view.status).toBe('RUNNING');
      expect(view.currentQuestion).toBeNull();
    });
    it('gửi bắt đầu đồng thời chỉ một lần thành công', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        startSession: jest.fn().mockResolvedValue(false),
      });
      await expect(service.start(HA, session().id)).rejects.toMatchObject({
        code: 'LIVE_ALREADY_STARTED',
      });
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('bắt đầu đúng một lần và phát tín hiệu (RB-08)', async () => {
      const { service, repo, events } = await setup();
      const waiting = session();
      const running = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
        startedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(waiting)
        .mockResolvedValue(running);
      const startSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
        startSession,
      });
      const view = await service.start(HA, waiting.id);
      expect(view.status).toBe('RUNNING');
      expect(view.currentIndex).toBe(0);
      expect(startSession).toHaveBeenCalledWith(waiting.id, 'TEACHER', NOW);
      // ADR-0016: cả hai tín hiệu kèm trạng thái chung của câu 0, câu hỏi dạng người chơi (RB-16), hạn theo RB-26.
      const state = {
        status: 'RUNNING',
        question: {
          index: 0,
          text: 'Chiều cao của cây AVL có n nút là?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        },
        questionEndsAt: new Date(NOW.getTime() + 30000).toISOString(),
      };
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: waiting.id, reason: 'session.started', state },
        { sessionId: waiting.id, reason: 'question.opened', state },
      ]);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'live.start',
        targetId: session().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
  });

  describe('nextQuestion', () => {
    it.each([
      {
        mode: 'AUTO' as const,
        status: 'RUNNING' as const,
        code: 'LIVE_MODE_MISMATCH',
      },
      {
        mode: 'TEACHER' as const,
        status: 'WAITING' as const,
        code: 'LIVE_NOT_RUNNING',
      },
      {
        mode: 'TEACHER' as const,
        status: 'ENDED' as const,
        code: 'LIVE_ENDED',
      },
    ])(
      'chỉ chuyển câu khi giáo viên điều khiển phiên đang chạy: %p',
      async ({ mode, status, code }) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(
          session({ advanceMode: mode, status }),
        );
        await expect(
          service.nextQuestion(HA, session().id, { fromIndex: 0 }),
        ).rejects.toMatchObject({ code });
      },
    );
    it('chuyển sớm khóa ngay câu cũ và phát question.opened (RB-27)', async () => {
      const { service, repo, events } = await setup();
      const questions = [
        readSnapshot(session())[0],
        {
          text: 'Câu 2?',
          options: ['A', 'B', 'C', 'D'] as [string, string, string, string],
          correctIndex: 2,
        },
      ] as unknown as LiveSessionWithQuiz['questions'];
      const first = session({
        status: 'RUNNING',
        questions,
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      const second = session({
        status: 'RUNNING',
        questions,
        currentIndex: 1,
        questionStartedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(first)
        .mockResolvedValue(second);
      const openNextQuestion = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        openNextQuestion,
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      const view = await service.nextQuestion(HA, first.id, { fromIndex: 0 });
      expect(view.currentIndex).toBe(1);
      expect(openNextQuestion).toHaveBeenCalledWith(first.id, 0, NOW);
      expect(
        teacherAdvance.isLocked(
          second,
          { kickedAt: null } as LiveParticipant,
          0,
          NOW,
        ),
      ).toBe(true);
      // ADR-0016: kèm trạng thái chung của câu vừa mở (fromIndex + 1), không có correctIndex (RB-16).
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: first.id,
          reason: 'question.opened',
          state: {
            status: 'RUNNING',
            question: {
              index: 1,
              text: 'Câu 2?',
              options: ['A', 'B', 'C', 'D'],
            },
            questionEndsAt: new Date(NOW.getTime() + 30000).toISOString(),
          },
        },
      ]);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'live.next_question',
        targetId: session().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('câu cuối kết thúc phiên, không tính kết thúc sớm', async () => {
      const { service, repo, events } = await setup();
      const running = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      const ended = session({
        status: 'ENDED',
        currentIndex: 0,
        questionStartedAt: NOW,
        endedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(running)
        .mockResolvedValueOnce(running)
        .mockResolvedValue(ended);
      const endSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        endSession,
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      const view = await service.nextQuestion(HA, running.id, { fromIndex: 0 });
      expect(view.status).toBe('ENDED');
      expect(endSession).toHaveBeenCalledWith(running.id, false, NOW);
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: running.id, reason: 'session.ended', state: ENDED_STATE },
      ]);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: HA.id,
        action: 'live.end',
        targetId: session().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    it('fromIndex cũ không chuyển thêm câu (AC-03)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 1, questionStartedAt: NOW }),
      );
      const openNextQuestion = jest.fn();
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
        openNextQuestion,
      });
      const view = await service.nextQuestion(HA, session().id, {
        fromIndex: 0,
      });
      expect(view.currentIndex).toBe(1);
      expect(openNextQuestion).not.toHaveBeenCalled();
    });
  });

  describe('end', () => {
    it.each(['WAITING', 'RUNNING'] as const)(
      'kết thúc phiên %s đúng một lần và phát session.ended',
      async (status) => {
        const { service, repo, events } = await setup();
        const before = session({
          status,
          currentIndex: status === 'RUNNING' ? 0 : null,
        });
        const after = session({
          status: 'ENDED',
          currentIndex: before.currentIndex,
          endedAt: NOW,
        });
        repo.findSessionById
          .mockResolvedValueOnce(before)
          .mockResolvedValue(after);
        const endSession = jest.fn().mockResolvedValue(true);
        Object.assign(repo, {
          endSession,
          countActiveParticipants: jest.fn().mockResolvedValue(0),
          countAnswers: jest.fn().mockResolvedValue(0),
        });
        const view = await service.end(HA, before.id);
        expect(view.status).toBe('ENDED');
        expect(endSession).toHaveBeenCalledWith(
          before.id,
          status === 'WAITING',
          NOW,
        );
        expect(liveChanged(events)).toStrictEqual([
          { sessionId: before.id, reason: 'session.ended', state: ENDED_STATE },
        ]);
      },
    );
    it('gọi kết thúc lặp trả phiên đã kết thúc và không phát thêm tín hiệu', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'ENDED', endedAt: NOW }),
      );
      const endSession = jest.fn();
      Object.assign(repo, {
        endSession,
        countActiveParticipants: jest.fn().mockResolvedValue(0),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      expect((await service.end(HA, session().id)).status).toBe('ENDED');
      expect(endSession).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('chế độ tự động tính endedEarly từ người chưa hoàn tất', async () => {
      const { service, repo } = await setup();
      const running = session({ status: 'RUNNING', advanceMode: 'AUTO' });
      repo.findSessionById
        .mockResolvedValueOnce(running)
        .mockResolvedValue(
          session({ status: 'ENDED', advanceMode: 'AUTO', endedAt: NOW }),
        );
      const endSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        listActiveProgress: jest.fn().mockResolvedValue([]),
        countUnfinished: jest.fn().mockResolvedValue(1),
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        endSession,
      });
      await service.end(HA, running.id);
      expect(endSession).toHaveBeenCalledWith(running.id, true, NOW);
    });
  });

  describe('listParticipants', () => {
    it('trả người còn trong phòng theo thứ tự repository, không lộ đáp án (RB-16)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const listActiveParticipants = jest.fn().mockResolvedValue([
        participantRow({ name: 'Minh', answers: [] }),
        participantRow({
          id: '66666666-6666-4666-8666-666666666666',
          name: 'An',
          answers: [],
        }),
      ]);
      Object.assign(repo, { listActiveParticipants });
      const rows = await service.listParticipants(HA, session().id);
      expect(rows.map((p) => p.name)).toEqual(['Minh', 'An']);
      expect(rows[0]).not.toHaveProperty('answers');
      expect(rows[0]).not.toHaveProperty('email');
      expect(listActiveParticipants).toHaveBeenCalledWith(session().id);
    });
    it('chế độ tự động bù tiến độ theo giờ máy chủ (RB-38)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          advanceMode: 'AUTO',
          questions: twoQuestions(),
        }),
      );
      const before = participantRow({
        questionStartedAt: new Date(NOW.getTime() - 30000),
      });
      const after = participantRow({ currentIndex: 1, questionStartedAt: NOW });
      // Bù tiến độ chỉ đọc cột tiến độ (không tải đáp án), rồi mới tải danh sách đầy đủ.
      const listActiveProgress = jest.fn().mockResolvedValue([
        {
          id: before.id,
          currentIndex: before.currentIndex,
          questionStartedAt: before.questionStartedAt,
          finishedAt: null,
          kickedAt: null,
        },
      ]);
      const listActiveParticipants = jest.fn().mockResolvedValue([after]);
      const moveParticipant = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        listActiveProgress,
        listActiveParticipants,
        moveParticipant,
        countUnfinished: jest.fn().mockResolvedValue(1),
      });
      const rows = await service.listParticipants(HA, session().id);
      expect(rows[0].currentIndex).toBe(1);
      expect(listActiveProgress).toHaveBeenCalledWith(session().id);
      expect(listActiveParticipants).toHaveBeenCalledTimes(1);
      expect(moveParticipant).toHaveBeenCalledWith(
        before.id,
        0,
        expect.objectContaining({ currentIndex: 1, questionStartedAt: NOW }),
      );
    });
  });

  describe('kick', () => {
    it('từ chối chủ phòng khác (RB-19)', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      await expect(
        service.kick(OTHER, session().id, participantRow().id),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(events.emit).not.toHaveBeenCalled();
    });
    it.each(['RUNNING', 'ENDED'] as const)(
      'kiểm lại trạng thái %s khi bắt đầu/kết thúc xen vào lúc loại người (RB-41)',
      async (status) => {
        const { service, repo, events } = await setup();
        repo.findSessionById
          .mockResolvedValueOnce(session())
          .mockResolvedValue(session({ status }));
        Object.assign(repo, {
          findParticipant: jest.fn().mockResolvedValue(participantRow()),
          kickParticipant: jest
            .fn()
            .mockRejectedValue(new Error('LIVE_KICK_CLOSED')),
        });
        await expect(
          service.kick(HA, session().id, participantRow().id),
        ).rejects.toMatchObject({
          code: status === 'RUNNING' ? 'LIVE_ALREADY_STARTED' : 'LIVE_ENDED',
        });
        expect(events.emit).not.toHaveBeenCalled();
      },
    );

    it.each(['RUNNING', 'ENDED'] as const)(
      'không loại người khi phiên %s (RB-41)',
      async (status) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(session({ status }));
        await expect(
          service.kick(HA, session().id, participantRow().id),
        ).rejects.toMatchObject({
          code: status === 'RUNNING' ? 'LIVE_ALREADY_STARTED' : 'LIVE_ENDED',
        });
      },
    );
    it('báo không tìm thấy người ngoài phiên', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      Object.assign(repo, {
        findParticipant: jest.fn().mockResolvedValue(null),
      });
      await expect(
        service.kick(HA, session().id, participantRow().id),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_NOT_FOUND' });
    });
    it('loại đúng một lần theo giờ máy chủ và báo participant.left (RB-41)', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const kickParticipant = jest.fn().mockResolvedValue(undefined);
      const findParticipant = jest
        .fn()
        .mockResolvedValueOnce(participantRow())
        .mockResolvedValue(participantRow({ kickedAt: NOW }));
      Object.assign(repo, { findParticipant, kickParticipant });
      await service.kick(HA, session().id, participantRow().id);
      await service.kick(HA, session().id, participantRow().id);
      expect(kickParticipant).toHaveBeenCalledTimes(1);
      expect(kickParticipant).toHaveBeenCalledWith(participantRow().id, NOW);
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toEqual([
        [
          'audit.action',
          {
            actorId: HA.id,
            action: 'live.participant_kick',
            targetId: participantRow().id,
            orgId: null,
          },
        ],
      ]);
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'participant.left',
        participantId: participantRow().id,
      });
    });
  });

  describe('lookupRoom', () => {
    it('trả ROOM_NOT_FOUND khi không có phòng với PIN', async () => {
      const { service, repo } = await setup();
      Object.assign(repo, {
        findSessionByPin: jest.fn().mockResolvedValue(null),
      });
      await expect(service.lookupRoom('482913')).rejects.toMatchObject({
        code: 'ROOM_NOT_FOUND',
      });
    });
    it.each(['WAITING', 'RUNNING', 'ENDED'] as const)(
      'phòng %s có trạng thái joinable đúng (RB-06, RB-07)',
      async (status) => {
        const { service, repo } = await setup();
        Object.assign(repo, {
          findSessionByPin: jest.fn().mockResolvedValue(session({ status })),
        });
        const room = await service.lookupRoom(session().pin);
        expect(room.status).toBe(status);
        expect(room.joinable).toBe(status === 'WAITING');
      },
    );
  });

  describe('join', () => {
    // Lỗi tái hiện: khách 1 và khách 2 cùng tên "test" vào rồi rời, khách 3 vào phòng trống lại thành "test (3)".
    // Repository giả giữ các dòng như database: rời thì xoá dòng, bị loại thì ghi kickedAt; listNames theo hợp đồng
    // chỉ trả tên người còn trong phòng.
    it('tên trùng chỉ đánh số theo người đang ở trong phòng, không đếm người đã rời hay bị loại (RB-40)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      let rows: ParticipantWithAnswers[] = [];
      let seq = 0;
      Object.assign(repo, {
        listNames: jest.fn(async () =>
          rows.filter((row) => !row.kickedAt).map((row) => row.name),
        ),
        addParticipant: jest.fn(async (data) => {
          const row = participantRow({
            ...data,
            id: `00000000-0000-4000-8000-00000000000${++seq}`,
          });
          rows.push(row);
          return row;
        }),
        findParticipantByTokenHash: jest.fn(
          async (tokenHash: string) =>
            rows.find((row) => row.tokenHash === tokenHash) ?? null,
        ),
        removeParticipant: jest.fn(async (id: string) => {
          rows = rows.filter((row) => row.id !== id);
        }),
        findParticipant: jest.fn(
          async (_sessionId: string, id: string) =>
            rows.find((row) => row.id === id) ?? null,
        ),
        kickParticipant: jest.fn(async (id: string, at: Date) => {
          rows = rows.map((row) =>
            row.id === id ? { ...row, kickedAt: at } : row,
          );
        }),
      });
      const join = () =>
        service.join(undefined, session().id, { name: 'test' });

      const first = await join();
      await service.leave(session().id, first.participantToken);
      const second = await join();
      expect(second.participant.name).toBe('test');
      await service.leave(session().id, second.participantToken);
      const third = await join();
      expect(third.participant.name).toBe('test');

      // Người bị loại cũng không còn trong phòng: tên được dùng lại, không thành "test (2)".
      await service.kick(HA, session().id, third.participant.id);
      const fourth = await join();
      expect(fourth.participant.name).toBe('test');
      const fifth = await join();
      expect(fifth.participant.name).toBe('test (2)');
    });

    it('kiểm tra biểu mẫu ở API, lưu câu trả lời, dùng tên hiển thị và mã định danh', async () => {
      const { service, repo } = await setup();
      const form: LiveForm = {
        fields: [
          {
            id: 'mssv',
            type: 'NUMBER',
            label: 'MSSV',
            required: true,
            minLength: 8,
            maxLength: 8,
            identifier: true,
          },
          {
            id: 'name',
            type: 'LETTERS',
            label: 'Họ tên',
            required: true,
            displayName: true,
          },
        ],
      };
      repo.findSessionById.mockResolvedValue(
        session({
          kind: 'CLASS',
          classId: HA.id,
          joinForm: form as unknown as LiveSessionWithQuiz['joinForm'],
        }),
      );
      const addParticipant = jest
        .fn()
        .mockImplementation(async (data) => participantRow(data));
      Object.assign(repo, {
        isInClassRoster: jest.fn().mockResolvedValue(true),
        findParticipantByAccount: jest.fn().mockResolvedValue(null),
        findParticipantByIdentifier: jest.fn().mockResolvedValue(null),
        listStudents: jest.fn().mockResolvedValue([]),
        findStudent: jest.fn().mockResolvedValue(null),
        listNames: jest.fn().mockResolvedValue([]),
        addParticipant,
      });
      await expect(
        service.join(HA, session().id, {
          formAnswers: { mssv: 'abc', name: 'An' },
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(addParticipant).not.toHaveBeenCalled();
      await service.join(HA, session().id, {
        formAnswers: { mssv: '00123456', name: 'Nguyễn Văn An' },
      });
      expect(addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Nguyễn Văn An',
          identifierValue: '00123456',
          formAnswers: { mssv: '00123456', name: 'Nguyễn Văn An' },
        }),
      );
    });
    it('cùng thiết bị nối lại bằng token ngay cả khi phiên đang chạy', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ kind: 'CLASS', classId: HA.id, status: 'RUNNING' }),
      );
      const person = participantRow({ currentIndex: 2 });
      const findParticipantByTokenHash = jest.fn().mockResolvedValue(person);
      const addParticipant = jest.fn();
      Object.assign(repo, { findParticipantByTokenHash, addParticipant });
      const result = await service.join(undefined, session().id, {
        participantToken: 'saved-token',
      });
      expect(result.participant.id).toBe(person.id);
      expect(result.participantToken).toBe('saved-token');
      expect(findParticipantByTokenHash).toHaveBeenCalledWith(
        hashToken('saved-token'),
      );
      expect(addParticipant).not.toHaveBeenCalled();
    });
    it('live lớp mới không nhận người mới sau khi bắt đầu', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ kind: 'CLASS', classId: HA.id, status: 'RUNNING' }),
      );
      const addParticipant = jest.fn();
      Object.assign(repo, {
        isInClassRoster: jest.fn().mockResolvedValue(true),
        findParticipantByAccount: jest.fn().mockResolvedValue(null),
        findParticipantByIdentifier: jest.fn().mockResolvedValue(null),
        listStudents: jest.fn().mockResolvedValue([]),
        findStudent: jest.fn().mockResolvedValue(null),
        addParticipant,
      });
      await expect(service.join(HA, session().id, {})).rejects.toMatchObject({
        code: 'LIVE_ALREADY_STARTED',
      });
      expect(addParticipant).not.toHaveBeenCalled();
    });

    it('sinh lại tên khi tên vừa bị người khác dùng (RB-40)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const listNames = jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(['Minh Anh']);
      const addParticipant = jest
        .fn()
        .mockRejectedValueOnce(new Error('NAME_IN_USE'))
        .mockImplementation(async (data) => participantRow(data));
      Object.assign(repo, { listNames, addParticipant });
      const result = await service.join(undefined, session().id, {
        name: 'Minh Anh',
      });
      expect(result.participant.name).toBe('Minh Anh (2)');
      expect(addParticipant).toHaveBeenCalledTimes(2);
      expect(addParticipant.mock.calls[0][0].name).toBe('Minh Anh');
      expect(addParticipant.mock.calls[1][0].name).toBe('Minh Anh (2)');
    });

    it('gán nhân vật ngẫu nhiên khi không chọn và không lưu vào hồ sơ (RB-35, RB-36)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const addParticipant = jest.fn().mockImplementation(async (data) => ({
        ...data,
        id: '55555555-5555-4555-8555-555555555555',
        joinedAt: NOW,
        kickedAt: null,
        currentIndex: 0,
        questionStartedAt: null,
        finishedAt: null,
        answers: [],
      }));
      Object.assign(repo, {
        listNames: jest.fn().mockResolvedValue([]),
        addParticipant,
      });
      const result = await service.join(undefined, session().id, {
        name: 'Minh',
      });
      expect(result.participant.avatar).toEqual(
        expect.objectContaining({
          skin: expect.any(String),
          color: expect.any(String),
          accessory: expect.any(String),
        }),
      );
      expect(addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: session().id,
          accountId: null,
          avatar: result.participant.avatar,
        }),
      );
    });
    it('từ chối nhân vật ngoài danh mục (RB-35)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const listNames = jest.fn();
      Object.assign(repo, { listNames, addParticipant: jest.fn() });
      await expect(
        service.join(undefined, session().id, {
          name: 'Minh',
          avatar: { ...CAT, color: 'red' },
        }),
      ).rejects.toMatchObject({ code: 'AVATAR_INVALID' });
      expect(listNames).not.toHaveBeenCalled();
    });
    it('phân biệt phòng không có, đã chạy và đã kết thúc (RB-06, RB-07)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(session({ status: 'RUNNING' }))
        .mockResolvedValue(session({ status: 'ENDED' }));
      const dto = { name: 'Minh', avatar: CAT };
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'LIVE_NOT_FOUND' });
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'LIVE_ALREADY_STARTED' });
      await expect(
        service.join(undefined, session().id, dto),
      ).rejects.toMatchObject({ code: 'LIVE_ENDED' });
    });
    it.each([' ', '                  ', 'Tên quá dài hơn 16 ký tự'])(
      'tên %p không hợp lệ (RB-40)',
      async (name) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(session());
        await expect(
          service.join(undefined, session().id, { name, avatar: CAT }),
        ).rejects.toMatchObject({ code: 'NAME_INVALID' });
      },
    );
    it('trim tên, thêm hậu tố để phân biệt trùng và chỉ lưu hash token (RB-29, DR-04)', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const addParticipant = jest
        .fn()
        .mockImplementation(async (data) => participantRow(data));
      Object.assign(repo, {
        listNames: jest.fn().mockResolvedValue(['Minh', 'Minh (2)']),
        addParticipant,
      });
      const result = await service.join(undefined, session().id, {
        name: '  Minh  ',
        avatar: CAT,
      });
      expect(result.participant.name).toBe('Minh (3)');
      expect(addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Minh (3)',
          tokenHash: hashToken(result.participantToken),
        }),
      );
      expect(addParticipant.mock.calls[0][0].tokenHash).not.toBe(
        result.participantToken,
      );
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'participant.joined',
      });
      // Báo Gateway vé đang có hiệu lực (chỉ bản băm) để kết nối còn dùng vé cũ của người này rời phòng (ADR-0016).
      expect(events.emit).toHaveBeenCalledWith('live.participant-token', {
        sessionId: session().id,
        participantId: result.participant.id,
        tokenHash: hashToken(result.participantToken),
      });
      expect(JSON.stringify(events.emit.mock.calls)).not.toContain(
        result.participantToken,
      );
    });
    it('khách ngoài danh sách vẫn vào được và không bị gắn sang tài khoản khác', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({
          kind: 'CLASS',
          classId: HA.id,
          joinForm: {
            fields: [
              {
                id: 'mssv',
                type: 'NUMBER',
                label: 'MSSV',
                required: true,
                identifier: true,
              },
              {
                id: 'name',
                type: 'TEXT',
                label: 'Họ tên',
                required: true,
                displayName: true,
              },
            ],
          },
        }),
      );
      const addParticipant = jest
        .fn()
        .mockImplementation(async (data) => participantRow(data));
      Object.assign(repo, {
        findParticipantByIdentifier: jest.fn().mockResolvedValue(null),
        listStudents: jest.fn().mockResolvedValue([]),
        findStudent: jest.fn().mockResolvedValue(null),
        listNames: jest.fn().mockResolvedValue([]),
        addParticipant,
      });
      await service.join(undefined, session().id, {
        formAnswers: { mssv: '00123456', name: 'Nguyễn Văn An' },
      });
      expect(addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: null,
          linkedAccountId: undefined,
        }),
      );
    });
    it('live lớp dùng tên tài khoản khi vào phòng (BR-LRN-08)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ kind: 'CLASS', classId: HA.id }),
      );
      const addParticipant = jest
        .fn()
        .mockImplementation(async (data) => participantRow(data));
      Object.assign(repo, {
        isInClassRoster: jest.fn().mockResolvedValue(true),
        findParticipantByAccount: jest.fn().mockResolvedValue(null),
        findParticipantByIdentifier: jest.fn().mockResolvedValue(null),
        listStudents: jest.fn().mockResolvedValue([]),
        findStudent: jest.fn().mockResolvedValue(null),
        listNames: jest.fn().mockResolvedValue([]),
        addParticipant,
      });
      const result = await service.join(HA, session().id, { avatar: CAT });
      expect(result.participant.name).toBe(HA.name);
      expect(addParticipant).toHaveBeenCalledWith(
        expect.objectContaining({ name: HA.name, accountId: HA.id }),
      );
    });
    it('không dùng tài khoản đăng nhập để tự chiếm lại phiên trên thiết bị khác', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ kind: 'CLASS', classId: HA.id, status: 'RUNNING' }),
      );
      await expect(service.join(HA, session().id, {})).rejects.toMatchObject({
        code: 'LIVE_ALREADY_STARTED',
      });
    });
  });

  describe('getMyState', () => {
    it('đọc lại sau hết giờ vẫn giữ câu và hạn cũ ở chế độ giáo viên (AC-13)', async () => {
      const { service, repo } = await setup();
      const startedAt = new Date(NOW.getTime() - 31000);
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: startedAt,
        }),
      );
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow()),
      });
      const first = await service.getMyState(session().id, 'token');
      const restored = await service.getMyState(session().id, 'token');
      expect(restored.question?.index).toBe(0);
      expect(restored.questionEndsAt).toBe(
        new Date(startedAt.getTime() + 30000).toISOString(),
      );
      expect(restored.questionEndsAt).toBe(first.questionEndsAt);
      expect(restored.serverTime).toBe(NOW.toISOString());
      expect(restored.question).not.toHaveProperty('correctIndex');
    });

    it.each([null, participantRow({ sessionId: OTHER.id })])(
      'token sai hoặc phiên khác trả PARTICIPANT_NOT_FOUND (AC-08)',
      async (me) => {
        const { service, repo } = await setup();
        Object.assign(repo, {
          findParticipantByTokenHash: jest.fn().mockResolvedValue(me),
        });
        await expect(
          service.getMyState(session().id, 'token'),
        ).rejects.toMatchObject({ code: 'PARTICIPANT_NOT_FOUND' });
      },
    );
    it('người bị loại vẫn thấy trạng thái kicked (RB-41)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow({ kickedAt: NOW })),
      });
      const state = await service.getMyState(session().id, 'token');
      expect(state.kicked).toBe(true);
      expect(state.question).toBeNull();
    });
    it('câu hiện tại không lộ correctIndex hoặc kết quả, chỉ có myChoice (RB-16)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(
          participantRow({
            answers: [
              {
                questionIndex: 0,
                choice: 1,
                correct: true,
                points: 100,
                answeredAt: NOW,
              },
            ] as ParticipantWithAnswers['answers'],
          }),
        ),
      });
      const state = await service.getMyState(session().id, 'token');
      expect(state.question).not.toHaveProperty('correctIndex');
      expect(state.myChoice).toBe(1);
      expect(state).not.toHaveProperty('correct');
    });
    it('refresh giữ timer máy chủ; chế độ tự động sang câu sau khi hết giờ (RB-26, RB-38)', async () => {
      const { service, repo } = await setup();
      const live = session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        questions: twoQuestions(),
      });
      repo.findSessionById.mockResolvedValue(live);
      const before = participantRow({
        questionStartedAt: new Date(NOW.getTime() - 30000),
      });
      const findParticipantByTokenHash = jest.fn().mockResolvedValue(before);
      const moveParticipant = jest.fn().mockResolvedValue(true);
      const listActiveParticipants = jest.fn();
      const listActiveProgress = jest.fn();
      const countUnfinished = jest.fn().mockResolvedValue(1);
      Object.assign(repo, {
        findParticipantByTokenHash,
        listActiveParticipants,
        listActiveProgress,
        countUnfinished,
        moveParticipant,
      });
      const state = await service.getMyState(live.id, 'token');
      expect(state.question?.index).toBe(1);
      expect(state.questionEndsAt).toBe(
        new Date(NOW.getTime() + 30000).toISOString(),
      );
      expect(moveParticipant).toHaveBeenCalledWith(
        before.id,
        0,
        expect.objectContaining({ currentIndex: 1 }),
      );
      // Chỉ bù chính mình: không tải cả phòng, không đọc lại dòng của mình khi ghi thành công, chưa xong thì
      // không cần đếm người chưa xong (ADR-0003 mục 3).
      expect(listActiveParticipants).not.toHaveBeenCalled();
      expect(listActiveProgress).not.toHaveBeenCalled();
      expect(findParticipantByTokenHash).toHaveBeenCalledTimes(1);
      expect(countUnfinished).not.toHaveBeenCalled();
    });
    it('ghi tiến độ trượt (yêu cầu khác của cùng người vừa ghi) thì đọc lại dòng của mình', async () => {
      const { service, repo } = await setup();
      const live = session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        questions: twoQuestions(),
      });
      repo.findSessionById.mockResolvedValue(live);
      const before = participantRow({
        questionStartedAt: new Date(NOW.getTime() - 30000),
      });
      const after = participantRow({ currentIndex: 1, questionStartedAt: NOW });
      const findParticipantByTokenHash = jest
        .fn()
        .mockResolvedValueOnce(before)
        .mockResolvedValue(after);
      Object.assign(repo, {
        findParticipantByTokenHash,
        moveParticipant: jest.fn().mockResolvedValue(false),
        countUnfinished: jest.fn().mockResolvedValue(1),
      });
      const state = await service.getMyState(live.id, 'token');
      expect(state.question?.index).toBe(1);
      expect(findParticipantByTokenHash).toHaveBeenCalledTimes(2);
    });
    it('người gọi hết giờ câu cuối và là người cuối cùng thì phiên tự kết thúc (RB-39)', async () => {
      const { service, repo, events } = await setup();
      const running = session({ status: 'RUNNING', advanceMode: 'AUTO' });
      const ended = session({
        status: 'ENDED',
        advanceMode: 'AUTO',
        endedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(running)
        .mockResolvedValue(ended);
      const me = participantRow({
        questionStartedAt: new Date(NOW.getTime() - 30000),
      });
      const moveParticipant = jest.fn().mockResolvedValue(true);
      const endSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(me),
        listActiveProgress: jest.fn(),
        moveParticipant,
        countUnfinished: jest.fn().mockResolvedValue(0),
        endSession,
      });
      const state = await service.getMyState(running.id, 'token');
      expect(moveParticipant).toHaveBeenCalledWith(
        me.id,
        0,
        expect.objectContaining({ currentIndex: 1, finishedAt: NOW }),
      );
      expect(endSession).toHaveBeenCalledWith(running.id, false, NOW);
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: running.id, reason: 'session.ended', state: ENDED_STATE },
      ]);
      expect(state.status).toBe('ENDED');
      expect(state.participant.finished).toBe(true);
      expect(state.question).toBeNull();
      expect(
        (repo as unknown as { listActiveProgress: jest.Mock })
          .listActiveProgress,
      ).not.toHaveBeenCalled();
    });
  });

  describe('getMyState: đúng sai từng câu khi câu khoá (RB-16, RB-39, AC-58)', () => {
    const LOCKED_AT = new Date(NOW.getTime() - 30000);
    const answerRow = (
      patch: Partial<ParticipantWithAnswers['answers'][number]> = {},
    ) =>
      ({
        questionIndex: 0,
        choice: 1,
        response: null,
        correct: true,
        points: 100,
        answeredAt: LOCKED_AT,
        ...patch,
      }) as ParticipantWithAnswers['answers'][number];
    async function stateOf(
      live: LiveSessionWithQuiz,
      me: ParticipantWithAnswers,
    ) {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(live);
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(me),
        listActiveParticipants: jest.fn().mockResolvedValue([me]),
        countUnfinished: jest.fn().mockResolvedValue(1),
        moveParticipant: jest.fn().mockResolvedValue(true),
      });
      return service.getMyState(live.id, 'token');
    }

    it('câu đã khoá ở chế độ giáo viên: báo đúng và đáp án đúng, không có điểm hay giải thích', async () => {
      const state = await stateOf(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: LOCKED_AT,
          questions: [
            {
              text: 'Chiều cao của cây AVL có n nút là?',
              options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
              correctIndex: 1,
              explanation: 'Cây AVL luôn cân bằng.',
            },
          ],
        }),
        participantRow({ answers: [answerRow()] }),
      );
      expect(state.lastResult).toEqual({
        questionIndex: 0,
        answered: true,
        correct: true,
        correctAnswer: { choice: 1 },
      });
      expect(JSON.stringify(state)).not.toContain('Cây AVL luôn cân bằng.');
      expect(state.lastResult).not.toHaveProperty('points');
      expect(state.question).not.toHaveProperty('correctIndex');
    });

    it('chọn sai thì correct false; chưa trả lời cũng là sai và answered false', async () => {
      const live = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: LOCKED_AT,
      });
      const wrong = await stateOf(
        live,
        participantRow({
          answers: [answerRow({ choice: 2, correct: false, points: 0 })],
        }),
      );
      expect(wrong.lastResult).toMatchObject({
        answered: true,
        correct: false,
        correctAnswer: { choice: 1 },
      });
      const blank = await stateOf(live, participantRow());
      expect(blank.lastResult).toEqual({
        questionIndex: 0,
        answered: false,
        correct: false,
        correctAnswer: { choice: 1 },
      });
    });

    it('câu chưa khoá: lastResult null dù đã trả lời', async () => {
      const state = await stateOf(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: new Date(NOW.getTime() - 29999),
        }),
        participantRow({ answers: [answerRow()] }),
      );
      expect(state.lastResult).toBeNull();
      expect(JSON.stringify(state)).not.toContain('"correct"');
    });

    it('chế độ tự động không báo đúng sai khi phiên còn chạy (RB-39)', async () => {
      const state = await stateOf(
        session({
          status: 'RUNNING',
          advanceMode: 'AUTO',
          questions: twoQuestions(),
        }),
        participantRow({
          currentIndex: 1,
          questionStartedAt: new Date(NOW.getTime() - 29000),
          answers: [answerRow()],
        }),
      );
      expect(state.lastResult).toBeNull();
      expect(JSON.stringify(state)).not.toContain('"correct"');
    });

    it('câu không chấm điểm (khảo sát) chỉ báo đã ghi nhận: correct và correctAnswer null', async () => {
      const state = await stateOf(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: LOCKED_AT,
          questions: [
            {
              type: 'POLL',
              text: 'Bạn thích cấu trúc dữ liệu nào?',
              options: ['Mảng', 'Cây'],
            },
          ] as unknown as LiveSessionWithQuiz['questions'],
        }),
        participantRow({
          answers: [answerRow({ choice: 0, correct: null, points: 0 })],
        }),
      );
      expect(state.lastResult).toEqual({
        questionIndex: 0,
        answered: true,
        correct: null,
        correctAnswer: null,
      });
    });

    it('revealsOutcome là nguồn duy nhất của cổng câu khoá: TEACHER theo isLocked, AUTO luôn false (RB-26, RB-39)', () => {
      const me = participantRow();
      const open = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      const locked = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: LOCKED_AT,
      });
      const atDeadline = new Date(LOCKED_AT.getTime() + 30000);
      expect(teacherAdvance.revealsOutcome(open, me, NOW)).toBe(false);
      expect(teacherAdvance.revealsOutcome(locked, me, NOW)).toBe(true);
      // Tại đúng mốc hết giờ: isLocked đã khoá nhận đáp án thì cũng đã báo đúng sai, không có khoảng hở.
      expect(teacherAdvance.isLocked(locked, me, 0, atDeadline)).toBe(true);
      expect(teacherAdvance.revealsOutcome(locked, me, atDeadline)).toBe(true);
      expect(teacherAdvance.revealsOutcome(session(), me, NOW)).toBe(false);
      expect(
        teacherAdvance.revealsOutcome(
          session({ ...locked, status: 'ENDED' }),
          me,
          NOW,
        ),
      ).toBe(false);
      expect(
        teacherAdvance.revealsOutcome(
          locked,
          participantRow({ kickedAt: NOW }),
          NOW,
        ),
      ).toBe(false);
      const auto = session({
        advanceMode: 'AUTO',
        status: 'RUNNING',
        questions: twoQuestions(),
      });
      const autoMe = participantRow({ questionStartedAt: LOCKED_AT });
      expect(autoAdvance.isLocked(auto, autoMe, 0, NOW)).toBe(true);
      expect(autoAdvance.revealsOutcome(auto, autoMe, NOW)).toBe(false);
    });

    it('phòng chờ, phiên đã kết thúc hay người bị loại: lastResult null', async () => {
      const waiting = await stateOf(session(), participantRow());
      const ended = await stateOf(
        session({
          status: 'ENDED',
          currentIndex: 0,
          questionStartedAt: LOCKED_AT,
        }),
        participantRow({ answers: [answerRow()] }),
      );
      const kicked = await stateOf(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: LOCKED_AT,
        }),
        participantRow({ kickedAt: NOW, answers: [answerRow()] }),
      );
      expect(waiting.lastResult).toBeNull();
      expect(ended.lastResult).toBeNull();
      expect(kicked.lastResult).toBeNull();
    });
  });

  describe('leave', () => {
    // Lỗi tái hiện: khách bấm "Về trang đầu" ở sảnh nhưng vẫn nằm trong danh sách và số người của giảng viên.
    it('người tự rời phòng CHỜ bị gỡ khỏi phiên và chủ phiên nhận participant.left', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const removeParticipant = jest.fn().mockResolvedValue(undefined);
      const findParticipantByTokenHash = jest
        .fn()
        .mockResolvedValue(participantRow());
      Object.assign(repo, { findParticipantByTokenHash, removeParticipant });

      await service.leave(session().id, 'token');

      expect(findParticipantByTokenHash).toHaveBeenCalledWith(
        hashToken('token'),
      );
      expect(removeParticipant).toHaveBeenCalledWith(participantRow().id);
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'participant.left',
        participantId: participantRow().id,
      });
    });

    it('token không thuộc phiên thì PARTICIPANT_NOT_FOUND, không gỡ ai', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const removeParticipant = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow({ sessionId: 'phien-khac' })),
        removeParticipant,
      });
      await expect(service.leave(session().id, 'token')).rejects.toMatchObject({
        code: 'PARTICIPANT_NOT_FOUND',
      });
      expect(removeParticipant).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('người đã bị loại rời phòng thì thôi, không phát tín hiệu lần nữa (RB-41)', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const removeParticipant = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow({ kickedAt: NOW })),
        removeParticipant,
      });
      await service.leave(session().id, 'token');
      expect(removeParticipant).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it.each(['RUNNING', 'ENDED'] as const)(
      'phiên %s thì không gỡ người, giữ kết quả đã có (RB-41)',
      async (status) => {
        const { service, repo, events } = await setup();
        repo.findSessionById.mockResolvedValue(session({ status }));
        const removeParticipant = jest.fn();
        Object.assign(repo, {
          findParticipantByTokenHash: jest
            .fn()
            .mockResolvedValue(participantRow()),
          removeParticipant,
        });
        await expect(
          service.leave(session().id, 'token'),
        ).rejects.toMatchObject({
          code: status === 'RUNNING' ? 'LIVE_ALREADY_STARTED' : 'LIVE_ENDED',
        });
        expect(removeParticipant).not.toHaveBeenCalled();
        expect(events.emit).not.toHaveBeenCalled();
      },
    );

    it('giảng viên bắt đầu xen vào lúc rời thì báo LIVE_ALREADY_STARTED', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById
        .mockResolvedValueOnce(session())
        .mockResolvedValue(session({ status: 'RUNNING' }));
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow()),
        removeParticipant: jest
          .fn()
          .mockRejectedValue(new Error('LIVE_LEAVE_CLOSED')),
      });
      await expect(service.leave(session().id, 'token')).rejects.toMatchObject({
        code: 'LIVE_ALREADY_STARTED',
      });
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('updateMyAvatar', () => {
    const person = (kickedAt: Date | null = null) => ({
      id: '55555555-5555-4555-8555-555555555555',
      sessionId: session().id,
      accountId: null,
      name: 'Minh',
      avatar: CAT,
      tokenHash: 'hash',
      formAnswers: null,
      identifierValue: null,
      linkedAccountId: null,
      linkedAt: null,
      linkedManually: false,
      rejoinAllowedAt: null,
      linkedStudentId: null,
      matchIgnored: false,
      joinedAt: NOW,
      kickedAt,
      currentIndex: 0,
      questionStartedAt: null,
      finishedAt: null,
      answers: [],
    });
    it('đổi nhân vật trong phòng CHỜ và phát participant.updated (RB-36)', async () => {
      const { service, repo, events } = await setup();
      const updated = { ...person(), avatar: { ...CAT, skin: 'fox' } };
      repo.findSessionById.mockResolvedValue(session());
      const updateAvatar = jest.fn().mockResolvedValue(updated);
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValueOnce(person())
          .mockResolvedValueOnce(updated),
        updateAvatar,
      });
      const result = await service.updateMyAvatar(session().id, 'token', {
        avatar: updated.avatar,
      });
      expect(result.participant.avatar).toEqual(updated.avatar);
      expect(updateAvatar).toHaveBeenCalledWith(person().id, updated.avatar);
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'participant.updated',
      });
    });
    it.each(['RUNNING', 'ENDED'] as const)(
      'khóa đổi nhân vật khi phiên %s',
      async (status) => {
        const { service, repo, events } = await setup();
        repo.findSessionById.mockResolvedValue(session({ status }));
        const updateAvatar = jest.fn();
        Object.assign(repo, {
          findParticipantByTokenHash: jest.fn().mockResolvedValue(person()),
          updateAvatar,
        });
        await expect(
          service.updateMyAvatar(session().id, 'token', { avatar: CAT }),
        ).rejects.toMatchObject({
          code: status === 'RUNNING' ? 'LIVE_ALREADY_STARTED' : 'LIVE_ENDED',
        });
        expect(updateAvatar).not.toHaveBeenCalled();
        expect(events.emit).not.toHaveBeenCalled();
      },
    );
    it('người bị loại không đổi được nhân vật (RB-41)', async () => {
      const { service, repo } = await setup();
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(person(NOW)),
      });
      await expect(
        service.updateMyAvatar(session().id, 'token', { avatar: CAT }),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_KICKED' });
    });
    it('đổi sang nhân vật ngẫu nhiên khác nhân vật hiện tại (RB-35)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      let current = person();
      const updateAvatar = jest.fn().mockImplementation(async (_id, avatar) => {
        current = { ...current, avatar };
        return current;
      });
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockImplementation(async () => current),
        updateAvatar,
      });
      const result = await service.updateMyAvatar(session().id, 'token', {});
      expect(result.participant.avatar).not.toEqual(CAT);
      expect(updateAvatar).toHaveBeenCalledWith(
        person().id,
        result.participant.avatar,
      );
    });
    it('từ chối nhân vật ngoài danh mục khi đổi (RB-35)', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const updateAvatar = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(person()),
        updateAvatar,
      });
      await expect(
        service.updateMyAvatar(session().id, 'token', {
          avatar: { ...CAT, accessory: 'sword' },
        }),
      ).rejects.toMatchObject({ code: 'AVATAR_INVALID' });
      expect(updateAvatar).not.toHaveBeenCalled();
    });
    it('từ chối giá trị ngoài danh mục, và chọn ngẫu nhiên từ danh mục (RB-35)', () => {
      expect(() => resolveAvatar({ ...CAT, skin: 'dragon' })).toThrow();
      for (let i = 0; i < 30; i++) {
        const avatar = resolveAvatar();
        expect(['cat', 'bear', 'fox', 'penguin', 'slime']).toContain(
          avatar.skin,
        );
        expect([
          '#FF9A3D',
          '#FF8FB1',
          '#5EE6C0',
          '#B58CFF',
          '#4DD0F5',
          '#FFE14D',
        ]).toContain(avatar.color);
        expect([
          'none',
          'wizard',
          'shades',
          'crown',
          'headset',
          'bow',
        ]).toContain(avatar.accessory);
      }
    });
  });

  describe('answer', () => {
    it.each(['RUNNING', 'ENDED'] as const)(
      'retry giữ đáp án đầu tiên khi phiên %s, không ghi hoặc phát thêm',
      async (status) => {
        const { service, repo, events } = await setup();
        const answeredAt = new Date(NOW.getTime() - 60000);
        Object.assign(repo, {
          findParticipantByTokenHash: jest.fn().mockResolvedValue(
            participantRow({
              answers: [
                {
                  participantId: participantRow().id,
                  questionIndex: 0,
                  choice: 1,
                  response: null,
                  hiddenAt: null,
                  answeredAt,
                  correct: true,
                  points: 100,
                },
              ],
            }),
          ),
          insertAnswerIfAbsent: jest.fn(),
          countAnswers: jest.fn(),
        });
        // Giáo viên đã chuyển sang câu 1 (RB-27) rồi người chơi mới gửi lại câu 0.
        repo.findSessionById.mockResolvedValue(
          session({
            status,
            questions: twoQuestions(),
            currentIndex: 1,
            questionStartedAt: NOW,
          }),
        );
        const { state, ...result } = await service.answer(
          session().id,
          'token',
          0,
          { choice: 2 },
        );
        expect(result).toEqual({
          outcome: 'DUPLICATE',
          choice: 1,
          answeredAt: answeredAt.toISOString(),
        });
        // ADR-0016: DUPLICATE cũng kèm trạng thái như GET …/participants/me, không có đúng sai (RB-16).
        expect(state).toEqual(await service.getMyState(session().id, 'token'));
        expect(state).toMatchObject({
          sessionId: session().id,
          status,
          myChoice: null,
          lastResult: null,
        });
        expect(state?.question?.index ?? null).toBe(
          status === 'RUNNING' ? 1 : null,
        );
        expect(JSON.stringify(state)).not.toMatch(/correctIndex|"correct"/);
        expect(
          (repo as unknown as LiveRepository).insertAnswerIfAbsent,
        ).not.toHaveBeenCalled();
        expect(
          (repo as unknown as LiveRepository).countAnswers,
        ).not.toHaveBeenCalled();
        expect(events.emit).not.toHaveBeenCalled();
      },
    );

    it.each([-1, 0, 1])(
      'biên hết giờ lệch %s ms: chỉ nhận trước hạn (AC-13)',
      async (offset) => {
        const { service, repo, events } = await setup();
        repo.findSessionById.mockResolvedValue(
          session({
            status: 'RUNNING',
            currentIndex: 0,
            questionStartedAt: new Date(NOW.getTime() - 30000 - offset),
          }),
        );
        const insertAnswerIfAbsent = jest.fn().mockResolvedValue({
          created: true,
          answer: { choice: 1, answeredAt: NOW },
        });
        Object.assign(repo, {
          findParticipantByTokenHash: jest
            .fn()
            .mockResolvedValue(participantRow()),
          insertAnswerIfAbsent,
        });
        const request = service.answer(session().id, 'token', 0, { choice: 1 });
        if (offset < 0) {
          await expect(request).resolves.toMatchObject({ outcome: 'ACCEPTED' });
          expect(insertAnswerIfAbsent).toHaveBeenCalledTimes(1);
        } else {
          await expect(request).rejects.toMatchObject({
            code: 'ANSWER_LOCKED',
          });
          expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
          expect(events.emit).not.toHaveBeenCalled();
        }
      },
    );

    it('ghi lần đầu trả ACCEPTED, 100 điểm nếu đúng (RB-17)', async () => {
      const { service, repo, events } = await setup();
      const person = participantRow({ questionStartedAt: NOW });
      const live = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      repo.findSessionById.mockResolvedValue(live);
      const insertAnswerIfAbsent = insertingAnswer();
      const countAnswers = jest.fn().mockResolvedValue(1);
      // Lượt đọc đầu là trước khi ghi; lượt đọc sau (GET …/participants/me của test) đã thấy đáp án vừa lưu.
      const findParticipantByTokenHash = jest
        .fn()
        .mockResolvedValueOnce(person)
        .mockResolvedValue(withAnswer(person, 1, true));
      Object.assign(repo, {
        findParticipantByTokenHash,
        insertAnswerIfAbsent,
        countAnswers,
      });
      const { state, ...result } = await service.answer(live.id, 'token', 0, {
        choice: 1,
      });
      expect(result).toEqual({
        outcome: 'ACCEPTED',
        choice: 1,
        answeredAt: NOW.toISOString(),
      });
      // ADR-0016: kèm trạng thái như GET …/participants/me để máy khách không gọi thêm một lượt REST. Chế độ giáo
      // viên dựng trạng thái từ dữ liệu vừa đọc cộng đáp án vừa ghi: không đọc lại người tham gia.
      expect(findParticipantByTokenHash).toHaveBeenCalledTimes(1);
      expect(state).toEqual(await service.getMyState(live.id, 'token'));
      expect(state).toMatchObject({
        sessionId: live.id,
        status: 'RUNNING',
        participant: { answeredCurrent: true },
        question: { index: 0 },
        questionEndsAt: new Date(NOW.getTime() + 30000).toISOString(),
        myChoice: 1,
        lastResult: null,
        serverTime: NOW.toISOString(),
      });
      expect(insertAnswerIfAbsent).toHaveBeenCalledWith(
        expect.objectContaining({
          participantId: person.id,
          choice: 1,
          correct: true,
          points: 100,
        }),
      );
      // Chế độ giáo viên: chủ phiên nhận luôn số người đã trả lời câu này (ADR-0016).
      expect(countAnswers).toHaveBeenCalledWith(live.id, 0);
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: live.id,
          reason: 'answer.received',
          answered: { questionIndex: 0, count: 1 },
        },
      ]);
    });
    it('đáp án sai lưu 0 điểm và không lộ kết quả chấm (RB-16, RB-17)', async () => {
      const { service, repo } = await setup();
      const live = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      repo.findSessionById.mockResolvedValue(live);
      const insertAnswerIfAbsent = insertingAnswer();
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValueOnce(participantRow())
          .mockResolvedValue(withAnswer(participantRow(), 0, false)),
        insertAnswerIfAbsent,
        countAnswers: jest.fn().mockResolvedValue(1),
      });
      const response = await service.answer(live.id, 'token', 0, { choice: 0 });
      const { state, ...result } = response;
      expect(result).toEqual({
        outcome: 'ACCEPTED',
        choice: 0,
        answeredAt: NOW.toISOString(),
      });
      // `state` kèm theo (ADR-0016) chỉ có lựa chọn đã gửi; câu chưa khoá nên không có đúng sai, điểm hay đáp án, dù
      // dòng đáp án dùng để dựng state có đủ correct và points.
      expect(state).toEqual(await service.getMyState(live.id, 'token'));
      expect(state).toMatchObject({
        sessionId: live.id,
        participant: { answeredCurrent: true },
        question: { index: 0 },
        myChoice: 0,
        lastResult: null,
      });
      expect(state?.question).not.toHaveProperty('correctIndex');
      expect(JSON.stringify(response)).not.toMatch(
        /correctIndex|correctAnswer|"correct"|"points"|explanation/,
      );
      expect(insertAnswerIfAbsent).toHaveBeenCalledWith(
        expect.objectContaining({
          choice: 0,
          correct: false,
          points: 0,
        }),
      );
    });

    it('gửi lặp trả DUPLICATE với lựa chọn cũ, kể cả khi phiên đã kết thúc (RB-09, RB-10)', async () => {
      const { service, repo, events } = await setup();
      const person = withAnswer(participantRow(), 2, false);
      const insertAnswerIfAbsent = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(person),
        insertAnswerIfAbsent,
      });
      // Quyết định DUPLICATE chỉ dựa vào đáp án đã lưu, không cần đọc được phiên: phiên đọc lỗi vẫn trả đúng bản cũ.
      // Phiên chỉ được đọc sau đó để dựng `state` (ADR-0016), đọc lỗi thì response không có `state`.
      repo.findSessionById.mockRejectedValueOnce(new Error('P1001'));
      const unreadable = await service.answer(session().id, 'token', 0, {
        choice: 1,
      });
      expect(unreadable).toStrictEqual({
        outcome: 'DUPLICATE',
        choice: 2,
        answeredAt: NOW.toISOString(),
      });
      // Phiên đã kết thúc: vẫn DUPLICATE (không phải LIVE_ENDED), kèm trạng thái ENDED.
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'ENDED',
          currentIndex: 0,
          questionStartedAt: NOW,
          endedAt: NOW,
        }),
      );
      const { state, ...result } = await service.answer(
        session().id,
        'token',
        0,
        { choice: 1 },
      );
      expect(result).toEqual({
        outcome: 'DUPLICATE',
        choice: 2,
        answeredAt: NOW.toISOString(),
      });
      expect(state).toEqual(await service.getMyState(session().id, 'token'));
      expect(state).toMatchObject({
        sessionId: session().id,
        status: 'ENDED',
        question: null,
        lastResult: null,
      });
      expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('gửi đồng thời trả DUPLICATE với đáp án đã lưu, không phát tín hiệu', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      const countAnswers = jest.fn();
      Object.assign(repo, {
        // Yêu cầu kia của cùng người đã ghi choice 2 trước: lượt đọc lại để dựng `state` thấy đáp án đó.
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValueOnce(participantRow())
          .mockResolvedValue(withAnswer(participantRow(), 2, false)),
        insertAnswerIfAbsent: jest.fn().mockResolvedValue({
          created: false,
          answer: { choice: 2, answeredAt: NOW },
        }),
        countAnswers,
      });
      const { state, ...response } = await service.answer(
        session().id,
        'token',
        0,
        { choice: 1 },
      );
      expect(response).toEqual({
        outcome: 'DUPLICATE',
        choice: 2,
        answeredAt: NOW.toISOString(),
      });
      // `state` (ADR-0016) theo đáp án đã lưu, không theo lựa chọn vừa gửi lại.
      expect(state).toEqual(await service.getMyState(session().id, 'token'));
      expect(state).toMatchObject({
        sessionId: session().id,
        status: 'RUNNING',
        question: { index: 0 },
        myChoice: 2,
        lastResult: null,
      });
      expect(countAnswers).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
    it('tại mốc hết giờ trả ANSWER_LOCKED theo giờ máy chủ (RB-26, NFR-09)', async () => {
      const { service, repo } = await setup();
      const person = {
        id: '55555555-5555-4555-8555-555555555555',
        sessionId: session().id,
        kickedAt: null,
        finishedAt: null,
        currentIndex: 0,
        answers: [],
      };
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: new Date(NOW.getTime() - 30000),
        }),
      );
      const insertAnswerIfAbsent = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest.fn().mockResolvedValue(person),
        insertAnswerIfAbsent,
      });
      await expect(
        service.answer(session().id, 'token', 0, { choice: 1 }),
      ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
    });
    it.each([1, 2])(
      'câu %s không phải câu đang mở trả ANSWER_LOCKED (RB-27)',
      async (questionIndex) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(
          session({
            status: 'RUNNING',
            currentIndex: 0,
            questionStartedAt: NOW,
          }),
        );
        Object.assign(repo, {
          findParticipantByTokenHash: jest
            .fn()
            .mockResolvedValue(participantRow()),
        });
        await expect(
          service.answer(session().id, 'token', questionIndex, { choice: 1 }),
        ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      },
    );
    it.each(['WAITING', 'ENDED'] as const)(
      'phiên %s không nhận đáp án',
      async (status) => {
        const { service, repo } = await setup();
        repo.findSessionById.mockResolvedValue(session({ status }));
        Object.assign(repo, {
          findParticipantByTokenHash: jest
            .fn()
            .mockResolvedValue(participantRow()),
        });
        await expect(
          service.answer(session().id, 'token', 0, { choice: 1 }),
        ).rejects.toMatchObject({
          code: status === 'WAITING' ? 'LIVE_NOT_RUNNING' : 'LIVE_ENDED',
        });
      },
    );
    it('người bị loại không gửi được đáp án (RB-41)', async () => {
      const { service, repo } = await setup();
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow({ kickedAt: NOW })),
      });
      await expect(
        service.answer(session().id, 'token', 0, { choice: 1 }),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_KICKED' });
    });
    it('chế độ giáo viên nhận đáp án nhưng không tự chuyển câu (RB-08)', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      const moveParticipant = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow()),
        insertAnswerIfAbsent: jest.fn().mockResolvedValue({
          created: true,
          answer: { choice: 1, answeredAt: NOW },
        }),
        moveParticipant,
        countAnswers: jest.fn().mockResolvedValue(3),
      });
      const response = await service.answer(session().id, 'token', 0, {
        choice: 1,
      });
      expect(response.outcome).toBe('ACCEPTED');
      // Vẫn ở câu 0: `state` kèm theo (ADR-0016) không nhảy sang câu sau như chế độ tự động.
      expect(response.state?.question?.index).toBe(0);
      expect(moveParticipant).not.toHaveBeenCalled();
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: session().id,
          reason: 'answer.received',
          answered: { questionIndex: 0, count: 3 },
        },
      ]);
    });
    it('chế độ tự động chuyển câu sau đáp án và người cuối xong thì kết thúc (RB-38, RB-39)', async () => {
      const { service, repo, events } = await setup();
      // Lượt đọc đầu: phiên còn chạy; sau endSession lượt đọc lại (dựng `state`, ADR-0016) thấy phiên đã kết thúc.
      repo.findSessionById
        .mockResolvedValueOnce(
          session({ status: 'RUNNING', advanceMode: 'AUTO' }),
        )
        .mockResolvedValue(
          session({ status: 'ENDED', advanceMode: 'AUTO', endedAt: NOW }),
        );
      const me = participantRow({ questionStartedAt: NOW });
      const moveParticipant = jest.fn().mockResolvedValue(true);
      const endSession = jest.fn().mockResolvedValue(true);
      const listActiveParticipants = jest.fn().mockResolvedValue([me]);
      const listActiveProgress = jest.fn().mockResolvedValue([me]);
      const countAnswers = jest.fn();
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValueOnce(me)
          .mockResolvedValue(
            withAnswer(
              {
                ...me,
                currentIndex: 1,
                questionStartedAt: null,
                finishedAt: NOW,
              },
              1,
              true,
            ),
          ),
        countUnfinished: jest.fn().mockResolvedValue(0),
        listActiveParticipants,
        listActiveProgress,
        insertAnswerIfAbsent: jest.fn().mockResolvedValue({
          created: true,
          answer: { choice: 1, answeredAt: NOW },
        }),
        moveParticipant,
        endSession,
        countAnswers,
      });
      const response = await service.answer(session().id, 'token', 0, {
        choice: 1,
      });
      expect(response.outcome).toBe('ACCEPTED');
      // `state` kèm theo đã là màn kết thúc: người chơi không phải chờ tín hiệu hay gọi lại REST (ADR-0016).
      expect(response.state).toMatchObject({
        sessionId: session().id,
        status: 'ENDED',
        question: null,
        questionEndsAt: null,
        participant: { finished: true },
      });
      // Trả lời không bù tiến độ cả phòng (ADR-0003 mục 3): chỉ một lần ghi tiến độ của chính mình.
      expect(listActiveParticipants).not.toHaveBeenCalled();
      expect(listActiveProgress).not.toHaveBeenCalled();
      expect(moveParticipant).toHaveBeenCalledTimes(1);
      expect(moveParticipant).toHaveBeenCalledWith(
        me.id,
        0,
        expect.objectContaining({ currentIndex: 1, finishedAt: NOW }),
      );
      expect(endSession).toHaveBeenCalledTimes(1);
      expect(endSession).toHaveBeenCalledWith(session().id, false, NOW);
      // Phiên tự kết thúc thì chỉ phát session.ended (kèm trạng thái ENDED), không phát answer.received.
      expect(countAnswers).not.toHaveBeenCalled();
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: session().id,
          reason: 'session.ended',
          state: ENDED_STATE,
        },
      ]);
      expect(events.emit).toHaveBeenCalledWith('audit.action', {
        actorId: null,
        action: 'live.end',
        targetId: session().id,
        orgId: null,
      });
      expect(
        events.emit.mock.calls.filter(([name]) => name === 'audit.action'),
      ).toHaveLength(1);
    });
    // SCRUM-289: chấm theo response nhưng lưu choice theo dto.choice làm thống kê theo choice lệch điểm.
    const answerSetup = async (
      question?: AnyQuestionSnapshot,
    ): Promise<{
      service: LiveService;
      insertAnswerIfAbsent: jest.Mock;
    }> => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: NOW,
          ...(question
            ? {
                questions: [
                  question,
                ] as unknown as LiveSessionWithQuiz['questions'],
              }
            : {}),
        }),
      );
      const insertAnswerIfAbsent = jest
        .fn()
        .mockImplementation(async (data) => ({ answer: data, created: true }));
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValue(participantRow()),
        insertAnswerIfAbsent,
      });
      return { service, insertAnswerIfAbsent };
    };
    it.each([
      ['choice khác response.choice', undefined, { choice: 1 }, 2],
      [
        'choice kèm câu nhiều đáp án',
        {
          type: 'MULTIPLE_CHOICE',
          text: 'Chọn cấu trúc tuyến tính',
          options: ['Mảng', 'Cây', 'Danh sách', 'Đồ thị'],
          correctIndexes: [0, 2],
        } as AnyQuestionSnapshot,
        { choices: [0, 2] },
        3,
      ],
    ])(
      'gửi cả choice và response mâu thuẫn (%s) thì VALIDATION_FAILED, không ghi',
      async (_, question, response, choice) => {
        const { service, insertAnswerIfAbsent } = await answerSetup(question);
        await expect(
          service.answer(session().id, 'token', 0, {
            choice,
            response: response as import('@classail/contracts').AnswerValue,
          }),
        ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
        expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
      },
    );
    it('choice lưu lấy từ câu trả lời được chấm: chỉ gửi response thì choice theo response', async () => {
      const { service, insertAnswerIfAbsent } = await answerSetup();
      const result = await service.answer(session().id, 'token', 0, {
        response: { choice: 2 },
      });
      expect(insertAnswerIfAbsent).toHaveBeenCalledWith(
        expect.objectContaining({ choice: 2, response: { choice: 2 } }),
      );
      expect(result.choice).toBe(2);
    });
    // SCRUM-289: DTO từng chặn choice > 3 nên khảo sát 6 lựa chọn không chọn được lựa chọn 5, 6.
    const poll6 = {
      type: 'POLL',
      text: 'Bạn muốn ôn chương nào của CSC10004?',
      options: ['Mảng', 'Danh sách', 'Ngăn xếp', 'Hàng đợi', 'Cây', 'Đồ thị'],
    } as AnyQuestionSnapshot;
    it('DTO nhận choice tới giới hạn lựa chọn lớn nhất của contracts (khảo sát 6 lựa chọn)', () => {
      const errorsOf = (choice: unknown) =>
        validateSync(plainToInstance(LiveAnswerDto, { choice }));
      expect(errorsOf(5)).toEqual([]);
      expect(errorsOf(6)).not.toEqual([]);
      expect(errorsOf(-1)).not.toEqual([]);
      expect(errorsOf(1.5)).not.toEqual([]);
    });
    it('khảo sát 6 lựa chọn nhận choice 5 và ghi đúng lựa chọn', async () => {
      const { service, insertAnswerIfAbsent } = await answerSetup(poll6);
      const result = await service.answer(session().id, 'token', 0, {
        choice: 5,
      });
      expect(result.outcome).toBe('ACCEPTED');
      expect(insertAnswerIfAbsent).toHaveBeenCalledWith(
        expect.objectContaining({ choice: 5 }),
      );
    });
    it.each([
      ['câu một đáp án 4 lựa chọn', undefined, 4],
      ['khảo sát 6 lựa chọn', poll6, 6],
      [
        'câu Đúng/Sai',
        { type: 'TRUE_FALSE', text: 'Ngăn xếp là LIFO', correct: true },
        2,
      ],
      [
        'câu điền (không nhận choice số)',
        {
          type: 'FILL_IN',
          text: 'Mã môn Cấu trúc dữ liệu',
          acceptedAnswers: ['CSC10004'],
          caseSensitive: false,
        },
        0,
      ],
    ])(
      'choice vượt số lựa chọn của %s thì VALIDATION_FAILED, không ghi',
      async (_, question, choice) => {
        const { service, insertAnswerIfAbsent } = await answerSetup(
          question as AnyQuestionSnapshot | undefined,
        );
        await expect(
          service.answer(session().id, 'token', 0, { choice }),
        ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
        expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
      },
    );
    it('gửi choice và response khớp nhau thì nhận, choice lưu đúng giá trị được chấm', async () => {
      const { service, insertAnswerIfAbsent } = await answerSetup();
      await service.answer(session().id, 'token', 0, {
        choice: 1,
        response: { choice: 1 },
      });
      expect(insertAnswerIfAbsent).toHaveBeenCalledWith(
        expect.objectContaining({ choice: 1, correct: true, points: 100 }),
      );
    });
  });

  describe('questionResults và moderateAnswer (thống kê theo câu, F19)', () => {
    const progress = (patch: Partial<LiveParticipant> = {}) => ({
      id: participantRow().id,
      currentIndex: 0,
      questionStartedAt: null,
      finishedAt: null,
      kickedAt: null,
      ...patch,
    });
    async function autoRunning(rows: ReturnType<typeof progress>[]) {
      const context = await setup();
      context.repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          advanceMode: 'AUTO',
          questions: twoQuestions(),
        }),
      );
      const listActiveProgress = jest.fn().mockResolvedValue(rows);
      const listActiveParticipants = jest.fn();
      const listAnswers = jest.fn().mockResolvedValue([
        {
          participantId: participantRow().id,
          questionIndex: 1,
          choice: 1,
          response: null,
          correct: true,
          points: 100,
          hiddenAt: null,
          answeredAt: NOW,
        },
      ]);
      Object.assign(context.repo, {
        listActiveProgress,
        listActiveParticipants,
        listAnswers,
      });
      return {
        ...context,
        listActiveProgress,
        listActiveParticipants,
        listAnswers,
      };
    }
    it('chế độ tự động: người đã hết giờ mọi câu theo strategy thì câu sau cũng đã khoá, dù cột currentIndex còn cũ', async () => {
      // currentIndex vẫn 0 (chưa ai bù tiến độ) nhưng đã qua 61 giây = hết cả hai câu 30 giây.
      const { service, listAnswers, listActiveParticipants } =
        await autoRunning([
          progress({ questionStartedAt: new Date(NOW.getTime() - 61000) }),
        ]);
      const results = await service.questionResults(HA, session().id, 1);
      expect(results).toMatchObject({
        index: 1,
        counts: [0, 1, 0, 0],
        total: 1,
      });
      expect(listAnswers).toHaveBeenCalledWith(session().id, 1);
      expect(listActiveParticipants).not.toHaveBeenCalled();
    });
    it('chế độ tự động: câu đang mở hoặc chưa tới với người chưa xong thì ANSWER_LOCKED', async () => {
      const { service, listAnswers } = await autoRunning([
        progress({ questionStartedAt: new Date(NOW.getTime() - 31000) }),
      ]);
      await expect(
        service.questionResults(HA, session().id, 1),
      ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      expect(listAnswers).not.toHaveBeenCalled();
      await expect(
        service.questionResults(HA, session().id, 0),
      ).resolves.toMatchObject({ index: 0 });
    });
    it('người đã xong hoặc phiên đã kết thúc không giữ câu mở', async () => {
      const { service, repo } = await autoRunning([
        progress({ currentIndex: 2, finishedAt: NOW }),
      ]);
      await expect(
        service.questionResults(HA, session().id, 1),
      ).resolves.toMatchObject({ index: 1 });
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'ENDED',
          advanceMode: 'AUTO',
          questions: twoQuestions(),
        }),
      );
      await expect(
        service.questionResults(HA, session().id, 0),
      ).resolves.toMatchObject({ index: 0 });
    });
    it('chế độ giáo viên: phiên chờ hoặc câu đang mở còn hạn thì ANSWER_LOCKED; hết hạn thì đọc được', async () => {
      const { service, repo } = await setup();
      const listAnswers = jest.fn().mockResolvedValue([]);
      Object.assign(repo, { listAnswers });
      repo.findSessionById.mockResolvedValue(session());
      await expect(
        service.questionResults(HA, session().id, 0),
      ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      await expect(
        service.questionResults(HA, session().id, 0),
      ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: new Date(NOW.getTime() - 30000),
        }),
      );
      await expect(
        service.questionResults(HA, session().id, 0),
      ).resolves.toMatchObject({ index: 0, total: 0 });
      await expect(
        service.questionResults(HA, session().id, 5),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
    it('moderateAnswer chỉ kiểm câu đã khoá, không tải đáp án của câu', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: new Date(NOW.getTime() - 30000),
          questions: [
            { type: 'OPEN_ENDED', text: 'Ý kiến', maxLength: 200 },
          ] as unknown as LiveSessionWithQuiz['questions'],
        }),
      );
      const listAnswers = jest.fn();
      const hideAnswer = jest.fn().mockResolvedValue(true);
      Object.assign(repo, { listAnswers, hideAnswer });
      await service.moderateAnswer(
        HA,
        session().id,
        0,
        participantRow().id,
        true,
      );
      expect(hideAnswer).toHaveBeenCalledWith(
        session().id,
        participantRow().id,
        0,
        NOW,
      );
      expect(listAnswers).not.toHaveBeenCalled();
      expect(events.emit).toHaveBeenCalledWith('live.changed', {
        sessionId: session().id,
        reason: 'session.updated',
      });
    });
  });

  describe('tiến độ tự động của từng người', () => {
    // SCRUM-289: mỗi request của người chơi từng tải và cập nhật cả phòng (O(N²) khi N người cùng gọi).
    const autoRoom = () => {
      const live = session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        questions: twoQuestions(),
      });
      const fast = participantRow({
        id: '11111111-1111-4111-8111-111111111111',
        currentIndex: 1,
        questionStartedAt: new Date(NOW.getTime() - 5000),
      });
      const slow = participantRow({
        questionStartedAt: new Date(NOW.getTime() - 31000),
      });
      return { live, fast, slow };
    };

    it('getMyState chỉ bù tiến độ của chính người gọi, không tải hay cập nhật người khác', async () => {
      const { service, repo } = await setup();
      const { live, fast, slow } = autoRoom();
      const listActiveParticipants = jest.fn().mockResolvedValue([fast, slow]);
      const moveParticipant = jest.fn().mockResolvedValue(true),
        endSession = jest.fn();
      repo.findSessionById.mockResolvedValue(live);
      Object.assign(repo, {
        listActiveParticipants,
        moveParticipant,
        countUnfinished: jest.fn().mockResolvedValue(2),
        endSession,
        findParticipantByTokenHash: jest.fn().mockResolvedValue(fast),
      });
      // Người nhanh đọc trạng thái của mình: còn hạn nên không ghi gì, và không chạm người chậm.
      const state = await service.getMyState(live.id, 'token');
      expect(state.question?.index).toBe(1);
      expect(state.questionEndsAt).toBe(
        new Date(NOW.getTime() + 25000).toISOString(),
      );
      expect(listActiveParticipants).not.toHaveBeenCalled();
      expect(moveParticipant).not.toHaveBeenCalled();
      expect(endSession).not.toHaveBeenCalled();
      expect(state.participant.finished).toBe(false);
    });

    it('answer chỉ ghi tiến độ của người trả lời, không bù người chậm khác', async () => {
      const { service, repo } = await setup();
      const { live, fast, slow } = autoRoom();
      const listActiveParticipants = jest.fn().mockResolvedValue([fast, slow]);
      const moveParticipant = jest.fn().mockResolvedValue(true);
      repo.findSessionById.mockResolvedValue(live);
      Object.assign(repo, {
        listActiveParticipants,
        moveParticipant,
        countUnfinished: jest.fn().mockResolvedValue(1),
        countTimedOut: jest.fn().mockResolvedValue(1),
        finishTimedOut: jest.fn().mockResolvedValue(0),
        endSession: jest.fn().mockResolvedValue(false),
        findParticipantByTokenHash: jest.fn().mockResolvedValue(fast),
        insertAnswerIfAbsent: jest.fn().mockResolvedValue({
          created: true,
          answer: { choice: 1, response: null, answeredAt: NOW },
        }),
      });
      const response = await service.answer(live.id, 'token', 1, {
        choice: 1,
      });
      expect(response.outcome).toBe('ACCEPTED');
      expect(listActiveParticipants).not.toHaveBeenCalled();
      expect(moveParticipant).toHaveBeenCalledTimes(1);
      expect(moveParticipant).toHaveBeenCalledWith(
        fast.id,
        1,
        expect.objectContaining({ currentIndex: 2, finishedAt: NOW }),
      );
    });

    it('người đã xong gọi getMyState: mọi người còn lại đã hết giờ thì ghi xong hàng loạt rồi kết thúc phòng bằng truy vấn đếm (RB-39)', async () => {
      const { service, repo, events } = await setup();
      const { live } = autoRoom();
      const done = participantRow({
        currentIndex: 2,
        questionStartedAt: null,
        finishedAt: new Date(NOW.getTime() - 20000),
      });
      const listActiveParticipants = jest.fn().mockResolvedValue([]);
      const countUnfinished = jest
        .fn()
        .mockResolvedValueOnce(1)
        .mockResolvedValue(0);
      const countTimedOut = jest.fn().mockResolvedValue(1);
      const finishTimedOut = jest.fn().mockResolvedValue(1);
      const endSession = jest.fn().mockResolvedValue(true);
      repo.findSessionById
        .mockResolvedValueOnce(live)
        .mockResolvedValue({ ...live, status: 'ENDED', endedAt: NOW });
      Object.assign(repo, {
        listActiveParticipants,
        countUnfinished,
        countTimedOut,
        finishTimedOut,
        endSession,
        moveParticipant: jest.fn(),
        findParticipantByTokenHash: jest.fn().mockResolvedValue(done),
      });
      const state = await service.getMyState(live.id, 'token');
      // Người ở câu i đã hết giờ mọi câu còn lại khi bắt đầu câu i từ (số câu - i) × 30 giây trước trở về trước.
      const cutoffs = [
        new Date(NOW.getTime() - 60000),
        new Date(NOW.getTime() - 30000),
      ];
      expect(listActiveParticipants).not.toHaveBeenCalled();
      expect(countTimedOut).toHaveBeenCalledWith(live.id, cutoffs);
      expect(finishTimedOut).toHaveBeenCalledWith(live.id, cutoffs, NOW);
      expect(endSession).toHaveBeenCalledWith(live.id, false, NOW);
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: live.id, reason: 'session.ended', state: ENDED_STATE },
      ]);
      expect(state.status).toBe('ENDED');
    });

    it('người đã xong gọi getMyState: còn người đang làm trong giờ thì không ghi gì, không kết thúc', async () => {
      const { service, repo } = await setup();
      const { live } = autoRoom();
      const done = participantRow({
        currentIndex: 2,
        questionStartedAt: null,
        finishedAt: NOW,
      });
      const finishTimedOut = jest.fn(),
        endSession = jest.fn();
      repo.findSessionById.mockResolvedValue(live);
      Object.assign(repo, {
        listActiveParticipants: jest.fn(),
        countUnfinished: jest.fn().mockResolvedValue(2),
        countTimedOut: jest.fn().mockResolvedValue(1),
        finishTimedOut,
        endSession,
        findParticipantByTokenHash: jest.fn().mockResolvedValue(done),
      });
      const state = await service.getMyState(live.id, 'token');
      expect(finishTimedOut).not.toHaveBeenCalled();
      expect(endSession).not.toHaveBeenCalled();
      expect(state.participant.finished).toBe(true);
    });

    it('màn chủ phiên vẫn bù người chậm, giữ timer người vừa nhận câu mới và chưa kết thúc phòng', async () => {
      const { service, repo } = await setup();
      const { live, fast, slow } = autoRoom();
      const moveParticipant = jest.fn().mockResolvedValue(true),
        endSession = jest.fn();
      repo.findSessionById.mockResolvedValue(live);
      Object.assign(repo, {
        // Màn chủ phiên bù cả phòng nhưng chỉ đọc cột tiến độ, không tải đáp án.
        listActiveProgress: jest.fn().mockResolvedValue([fast, slow]),
        listActiveParticipants: jest.fn().mockResolvedValue([fast, slow]),
        moveParticipant,
        countUnfinished: jest.fn().mockResolvedValue(2),
        countActiveParticipants: jest.fn().mockResolvedValue(2),
        endSession,
      });
      await service.getHostView(HA, live.id);
      expect(moveParticipant).toHaveBeenCalledTimes(1);
      expect(moveParticipant).toHaveBeenCalledWith(
        slow.id,
        0,
        expect.objectContaining({
          currentIndex: 1,
          questionStartedAt: new Date(NOW.getTime() - 1000),
        }),
      );
      expect(endSession).not.toHaveBeenCalled();
    });
  });
  describe('hàm phụ và strategy', () => {
    const participant = (
      patch: Partial<LiveParticipant> = {},
    ): LiveParticipant => ({
      id: '55555555-5555-4555-8555-555555555555',
      sessionId: session().id,
      accountId: null,
      name: 'Minh',
      avatar: { skin: 'cat', color: 'orange', accessory: 'none' },
      tokenHash: 'hash',
      formAnswers: null,
      identifierValue: null,
      linkedAccountId: null,
      linkedAt: null,
      linkedManually: false,
      rejoinAllowedAt: null,
      linkedStudentId: null,
      matchIgnored: false,
      joinedAt: NOW,
      kickedAt: null,
      currentIndex: 0,
      questionStartedAt: NOW,
      finishedAt: null,
      ...patch,
    });
    it('newPin trả đúng 6 chữ số, 100000 đến 999999 (RB-06)', () => {
      for (let i = 0; i < 100; i++) expect(newPin()).toMatch(/^[1-9]\d{5}$/);
    });
    it('uniqueName giữ tên trùng như người riêng (RB-40)', () => {
      expect(uniqueName([], 'Minh')).toBe('Minh');
      expect(uniqueName(['Minh', 'Minh (2)'], 'Minh')).toBe('Minh (3)');
    });
    it('teacherAdvance khoá đúng tại hạn máy chủ, không tự chuyển (RB-26)', () => {
      const live = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      const person = participant();
      expect(
        teacherAdvance.isLocked(
          live,
          person,
          0,
          new Date(NOW.getTime() + 29999),
        ),
      ).toBe(false);
      expect(
        teacherAdvance.isLocked(
          live,
          person,
          0,
          new Date(NOW.getTime() + 30000),
        ),
      ).toBe(true);
      expect(
        teacherAdvance.currentQuestion(
          live,
          person,
          new Date(NOW.getTime() + 60000),
        )?.index,
      ).toBe(0);
    });
    it('autoAdvance tính câu và mốc giờ riêng, hết câu thì null (RB-38)', () => {
      const live = session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        questions: [
          ...(session().questions as object[]),
          ...(session().questions as object[]),
        ],
      });
      const person = participant();
      expect(
        autoAdvance.currentQuestion(
          live,
          person,
          new Date(NOW.getTime() + 30000),
        )?.index,
      ).toBe(1);
      expect(
        autoAdvance.currentQuestion(
          live,
          person,
          new Date(NOW.getTime() + 30000),
        )?.startedAt,
      ).toEqual(new Date(NOW.getTime() + 30000));
      expect(
        autoAdvance.currentQuestion(
          live,
          person,
          new Date(NOW.getTime() + 60000),
        ),
      ).toBeNull();
    });
  });
});

describe('LivePrismaRepository: khóa đáp án', () => {
  it.each([
    { status: 'RUNNING', index: 1, elapsed: 0 },
    { status: 'ENDED', index: 0, elapsed: 0 },
    { status: 'RUNNING', index: 0, elapsed: 30000 },
    { status: 'RUNNING', index: 0, elapsed: 30001 },
  ])(
    'không ghi đáp án mới sau chuyển câu, kết thúc hoặc hết hạn: %p (RB-20, AC-13)',
    async ({ status, index, elapsed }) => {
      const tx = {
        $queryRaw: jest
          .fn()
          .mockResolvedValueOnce([
            {
              status,
              advance_mode: 'TEACHER',
              current_index: index,
              question_started_at: new Date(NOW.getTime() - elapsed),
              question_duration: 30,
            },
          ])
          .mockResolvedValueOnce([{ current_index: 0, kicked_at: null }]),
        liveAnswer: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn(),
        },
      };
      const repository = new LivePrismaRepository({
        db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
      } as unknown as PrismaService);
      await expect(
        repository.insertAnswerIfAbsent({
          participantId: 'participant',
          questionIndex: 0,
          choice: 1,
          correct: true,
          points: 100,
          answeredAt: NOW,
        }),
      ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      expect(tx.liveAnswer.create).not.toHaveBeenCalled();
    },
  );
});

describe('LivePrismaRepository.findQuizForSnapshot (SCRUM-104)', () => {
  it('lấy quiz và câu hỏi trong một câu SQL (join) để không trộn hai phiên bản', async () => {
    const quiz = { id: 'quiz-1', title: 'A', questions: [] };
    const findUnique = jest.fn().mockResolvedValue(quiz);
    const repo = new LivePrismaRepository({
      db: { quiz: { findUnique } },
    } as unknown as PrismaService);

    await expect(repo.findQuizForSnapshot('quiz-1')).resolves.toBe(quiz);
    expect(findUnique).toHaveBeenCalledWith({
      relationLoadStrategy: 'join',
      where: { id: 'quiz-1' },
      include: {
        questions: { orderBy: { position: 'asc' } },
        owner: { select: { suspendedAt: true } },
      },
    });
  });
});

describe('LivePrismaRepository: phòng CHỜ cũ và cài đặt sảnh (RB-129, RB-132)', () => {
  it('tìm phiên OPEN còn WAITING mới nhất của người mở từ quiz đó', async () => {
    const findFirst = jest.fn().mockResolvedValue({ id: 's', pin: '482913' });
    const repo = new LivePrismaRepository({
      db: { liveSession: { findFirst } },
    } as unknown as PrismaService);
    await expect(repo.findWaitingOpenSession('acc', 'quiz')).resolves.toEqual({
      id: 's',
      pin: '482913',
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        ownerId: 'acc',
        quizId: 'quiz',
        kind: 'OPEN',
        status: 'WAITING',
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, pin: true },
    });
  });

  it('chỉ ghi cài đặt khi phiên còn WAITING, báo false khi không còn', async () => {
    const updateMany = jest
      .fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    const repo = new LivePrismaRepository({
      db: { liveSession: { updateMany } },
    } as unknown as PrismaService);
    await expect(
      repo.updateLobbySettings('s', { questionDuration: 20 }),
    ).resolves.toBe(true);
    await expect(
      repo.updateLobbySettings('s', { speedScoring: true }),
    ).resolves.toBe(false);
    expect(updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 's', status: 'WAITING' },
      data: { questionDuration: 20 },
    });
  });
});

describe('LiveService audit context tổ chức', () => {
  it('lấy org của lớp trong session, độc lập tổ chức đang chọn của host', async () => {
    const { service, repo, events } = await setup();
    const orgId = '99999999-9999-4999-8999-999999999999';
    const live = session({ classroom: { orgId } });
    Object.assign(repo, {
      findSessionById: jest.fn().mockResolvedValue(live),
      endSession: jest.fn().mockResolvedValue(true),
      countActiveParticipants: jest.fn().mockResolvedValue(0),
    });
    await service.end({ ...HA, activeOrgId: 'different-org' }, live.id);
    expect(events.emit).toHaveBeenCalledWith('audit.action', {
      actorId: HA.id,
      action: 'live.end',
      targetId: live.id,
      orgId,
    });
  });
});

describe('LiveService.addAcceptedAnswer thêm đáp án rồi chấm lại (RB-104)', () => {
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

  const endedLive = (
    questions: AnyQuestionSnapshot[],
    patch: Partial<LiveSessionWithQuiz> = {},
  ) =>
    session({
      status: 'ENDED',
      endedAt: NOW,
      questions: questions as unknown as LiveSessionWithQuiz['questions'],
      ...patch,
    });

  it('không có phiên thì LIVE_NOT_FOUND; không phải chủ phiên thì NOT_OWNER; phiên chưa ENDED thì LIVE_NOT_ENDED', async () => {
    const { service, repo } = await setup();
    const applyAcceptedAnswer = jest.fn();
    Object.assign(repo, { applyAcceptedAnswer });

    repo.findSessionById.mockResolvedValueOnce(null);
    await expect(
      service.addAcceptedAnswer(HA, session().id, 0, { answer: 'log n' }),
    ).rejects.toMatchObject({ code: 'LIVE_NOT_FOUND' });

    repo.findSessionById.mockResolvedValueOnce(endedLive([fillIn()]));
    await expect(
      service.addAcceptedAnswer(
        { ...HA, id: '99999999-9999-4999-8999-999999999999' },
        session().id,
        0,
        { answer: 'log n' },
      ),
    ).rejects.toMatchObject({ code: 'NOT_OWNER' });

    for (const status of ['WAITING', 'RUNNING'] as const) {
      repo.findSessionById.mockResolvedValueOnce(
        endedLive([fillIn()], { status, endedAt: null }),
      );
      await expect(
        service.addAcceptedAnswer(HA, session().id, 0, { answer: 'log n' }),
      ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
    }
    expect(applyAcceptedAnswer).not.toHaveBeenCalled();
  });

  it('index ngoài bản chụp thì VALIDATION_FAILED; câu không phải FILL_IN thì QUESTION_NOT_FILL_IN', async () => {
    const { service, repo } = await setup();
    const applyAcceptedAnswer = jest.fn();
    Object.assign(repo, { applyAcceptedAnswer });
    repo.findSessionById.mockResolvedValue(
      endedLive([readSnapshot(session())[0], fillIn()]),
    );

    await expect(
      service.addAcceptedAnswer(HA, session().id, -1, { answer: 'log n' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(
      service.addAcceptedAnswer(HA, session().id, 2, { answer: 'log n' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(
      service.addAcceptedAnswer(HA, session().id, 0, { answer: 'O(log n)' }),
    ).rejects.toMatchObject({ code: 'QUESTION_NOT_FILL_IN' });
    expect(applyAcceptedAnswer).not.toHaveBeenCalled();
  });

  it('đáp án trùng sau khi chuẩn hoá theo cách so của câu thì ACCEPTED_ANSWER_EXISTS; đủ 10 đáp án hoặc sai số thì VALIDATION_FAILED', async () => {
    const { service, repo } = await setup();
    const applyAcceptedAnswer = jest.fn(async (_id, _idx, mutate) => ({
      questions: mutate(currentQuestions),
      improved: [],
    }));
    Object.assign(repo, { applyAcceptedAnswer });

    let currentQuestions: AnyQuestionSnapshot[] = [
      fillIn({ acceptedAnswers: ['Cây cân bằng'] }),
    ];
    repo.findSessionById.mockResolvedValueOnce(endedLive(currentQuestions));
    await expect(
      service.addAcceptedAnswer(HA, session().id, 0, {
        answer: 'cay can bang',
      }),
    ).rejects.toMatchObject({ code: 'ACCEPTED_ANSWER_EXISTS' });

    currentQuestions = [
      fillIn({
        acceptedAnswers: Array.from({ length: 10 }, (_, i) => `a${i}`),
      }),
    ];
    repo.findSessionById.mockResolvedValueOnce(endedLive(currentQuestions));
    await expect(
      service.addAcceptedAnswer(HA, session().id, 0, { answer: 'a10' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

    currentQuestions = [fillIn({ acceptedAnswers: ['3,14'], numeric: true })];
    repo.findSessionById.mockResolvedValueOnce(endedLive(currentQuestions));
    await expect(
      service.addAcceptedAnswer(HA, session().id, 0, { answer: '3.140' }),
    ).rejects.toMatchObject({ code: 'ACCEPTED_ANSWER_EXISTS' });

    repo.findSessionById.mockResolvedValueOnce(endedLive(currentQuestions));
    await expect(
      service.addAcceptedAnswer(HA, session().id, 0, { answer: 'pi' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('ghi lại correct, points của live_answers câu đó; người sai thành đúng được 100 điểm, người đã đúng giữ nguyên', async () => {
    const { service, repo } = await setup();
    const q0 = fillIn({ acceptedAnswers: ['O(log n)'] });
    type RegradeFn = Parameters<LiveRepository['applyAcceptedAnswer']>[3];
    const captured: {
      regrade?: RegradeFn;
      question?: AnyQuestionSnapshot;
    } = {};

    Object.assign(repo, {
      applyAcceptedAnswer: jest.fn(async (_id, idx, mutate, regrade) => {
        const next = mutate([q0]);
        captured.question = next[idx];
        captured.regrade = regrade;
        return {
          questions: next,
          improved: [{ participantId: 'p-wrong', accountId: null }],
        };
      }),
    });
    repo.findSessionById.mockResolvedValue(endedLive([q0]));

    const result = await service.addAcceptedAnswer(HA, session().id, 0, {
      answer: 'log2(n)',
    });

    expect(result).toEqual({
      activityId: session().id,
      type: 'LIVE',
      questionIndex: 0,
      acceptedAnswers: ['O(log n)', 'log2(n)'],
      changedCount: 1,
    });
    const runRegrade = captured.regrade;
    const questionAfter = captured.question;
    expect(runRegrade).toBeDefined();
    expect(questionAfter).toBeDefined();
    if (!runRegrade || !questionAfter) throw new Error('missing regrade');

    // Sai → đúng: được 100 điểm (POINTS_PER_CORRECT)
    expect(
      runRegrade(questionAfter, {
        participantId: 'p-wrong',
        questionIndex: 0,
        choice: null,
        response: { text: 'log2(n)' },
        correct: false,
        points: 0,
        answeredAt: NOW,
        hiddenAt: null,
      }),
    ).toEqual({ correct: true, points: 100 });

    // Đã đúng sẵn (kể cả có điểm tốc độ 78): giữ nguyên điểm cũ
    expect(
      runRegrade(questionAfter, {
        participantId: 'p-already-right',
        questionIndex: 0,
        choice: null,
        response: { text: 'O(log n)' },
        correct: true,
        points: 78,
        answeredAt: NOW,
        hiddenAt: null,
      }),
    ).toEqual({ correct: true, points: 78 });

    // Vẫn sai: giữ 0 điểm
    expect(
      runRegrade(questionAfter, {
        participantId: 'p-still-wrong',
        questionIndex: 0,
        choice: null,
        response: { text: 'O(n)' },
        correct: false,
        points: 0,
        answeredAt: NOW,
        hiddenAt: null,
      }),
    ).toEqual({ correct: false, points: 0 });
  });

  it('phát activityRegraded với tài khoản đã gắn hoặc đăng nhập của người vừa tăng điểm (bỏ khách), emitChanged session.updated', async () => {
    const { service, repo, events } = await setup();
    const q0 = fillIn({ acceptedAnswers: ['O(log n)'] });
    Object.assign(repo, {
      applyAcceptedAnswer: jest.fn(async (_id, _idx, mutate) => ({
        questions: mutate([q0]),
        improved: [
          { participantId: 'p-guest', accountId: null },
          { participantId: 'p-acc-1', accountId: 'acc-minh' },
          { participantId: 'p-acc-2', accountId: 'acc-trang' },
        ],
      })),
    });
    repo.findSessionById.mockResolvedValue(endedLive([q0]));

    const res = await service.addAcceptedAnswer(HA, session().id, 0, {
      answer: 'log n',
    });

    expect(res.changedCount).toBe(3);
    expect(events.emit).toHaveBeenCalledWith('activity.regraded', {
      type: 'LIVE',
      activityId: session().id,
      title: session().title,
      recipientIds: ['acc-minh', 'acc-trang'],
    });
    expect(events.emit).toHaveBeenCalledWith('live.changed', {
      sessionId: session().id,
      reason: 'session.updated',
    });
  });

  it('ghi nhật ký live.regrade, không kèm đáp án', async () => {
    const { service, repo, events } = await setup();
    const orgId = '99999999-9999-4999-8999-999999999999';
    const q0 = fillIn({ acceptedAnswers: ['O(log n)'] });
    Object.assign(repo, {
      applyAcceptedAnswer: jest.fn(async (_id, _idx, mutate) => ({
        questions: mutate([q0]),
        improved: [],
      })),
    });
    repo.findSessionById.mockResolvedValue(
      endedLive([q0], { classroom: { orgId } }),
    );

    await service.addAcceptedAnswer(HA, session().id, 0, {
      answer: 'đáp-án-bí-mật',
    });

    const auditCalls = events.emit.mock.calls.filter(
      ([name]) => name === 'audit.action',
    );
    expect(auditCalls).toEqual([
      [
        'audit.action',
        {
          actorId: HA.id,
          action: 'live.regrade',
          targetId: session().id,
          orgId,
        },
      ],
    ]);
    expect(JSON.stringify(auditCalls)).not.toContain('đáp-án-bí-mật');
    expect(events.emit).not.toHaveBeenCalledWith(
      'activity.regraded',
      expect.anything(),
    );
  });
});

describe('LivePrismaRepository.applyAcceptedAnswer (RB-104)', () => {
  it('khoá phiên FOR UPDATE, ghi bản chụp mới, chỉ cập nhật live_answers đổi điểm, bỏ người bị loại và bumpSession', async () => {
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
    const answers = [
      {
        participantId: 'p-linked',
        questionIndex: 0,
        choice: null,
        response: { text: 'log n' },
        correct: false,
        points: 0,
        answeredAt: NOW,
        hiddenAt: null,
        participant: {
          id: 'p-linked',
          accountId: null,
          linkedAccountId: 'acc-sv-1',
        },
      },
      {
        participantId: 'p-guest',
        questionIndex: 0,
        choice: null,
        response: { text: 'log n' },
        correct: false,
        points: 0,
        answeredAt: NOW,
        hiddenAt: null,
        participant: {
          id: 'p-guest',
          accountId: null,
          linkedAccountId: null,
        },
      },
      {
        participantId: 'p-right',
        questionIndex: 0,
        choice: null,
        response: { text: 'O(log n)' },
        correct: true,
        points: 85,
        answeredAt: NOW,
        hiddenAt: null,
        participant: {
          id: 'p-right',
          accountId: 'acc-sv-2',
          linkedAccountId: null,
        },
      },
    ];
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue([{ status: 'ENDED', questions: initial }]),
      liveSession: { update: jest.fn().mockResolvedValue({}) },
      liveAnswer: {
        findMany: jest.fn().mockResolvedValue(answers),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const redis = { bump: jest.fn().mockResolvedValue(undefined) };
    const repository = new LivePrismaRepository(
      {
        db: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) },
      } as unknown as PrismaService,
      redis as never,
    );

    const out = await repository.applyAcceptedAnswer(
      'session-1',
      0,
      (qs) => [
        {
          ...(qs[0] as (typeof initial)[0]),
          acceptedAnswers: ['O(log n)', 'log n'],
        },
      ],
      (_q, ans) =>
        ans.correct
          ? { correct: true, points: ans.points }
          : { correct: true, points: 100 },
    );

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.liveAnswer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          questionIndex: 0,
          participant: { sessionId: 'session-1', kickedAt: null },
        },
      }),
    );
    expect(tx.liveAnswer.update).toHaveBeenCalledTimes(2);
    expect(out.improved).toEqual([
      { participantId: 'p-linked', accountId: 'acc-sv-1' },
      { participantId: 'p-guest', accountId: null },
    ]);
    expect(redis.bump).toHaveBeenCalledWith('live:session', 'session-1');
  });

  it('phiên chưa ENDED trong giao dịch thì ném LIVE_NOT_ENDED và không bumpSession', async () => {
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue([{ status: 'RUNNING', questions: [] }]),
      liveSession: { update: jest.fn() },
    };
    const redis = { bump: jest.fn() };
    const repository = new LivePrismaRepository(
      {
        db: { $transaction: (run: (client: typeof tx) => unknown) => run(tx) },
      } as unknown as PrismaService,
      redis as never,
    );

    await expect(
      repository.applyAcceptedAnswer(
        'session-1',
        0,
        (qs) => qs,
        () => ({ correct: true, points: 100 }),
      ),
    ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
    expect(tx.liveSession.update).not.toHaveBeenCalled();
    expect(redis.bump).not.toHaveBeenCalled();
  });
});

describe('LiveService.getMyResult kết quả từng câu sau khi kết thúc (RB-16, RB-103)', () => {
  it.todo(
    'token sai phiên thì PARTICIPANT_NOT_FOUND; người bị loại thì PARTICIPANT_KICKED',
  );
  it.todo(
    'phiên WAITING hoặc RUNNING thì LIVE_NOT_ENDED, không trả đáp án hay giải thích',
  );
  it.todo(
    'sau ENDED: mỗi câu có câu trả lời của tôi, grade, correctAnswer và explanation; câu chưa trả lời là BLANK',
  );
  it.todo(
    'score và correctCount khớp hàng của tôi ở bảng xếp hạng, kể cả sau khi chấm lại (RB-104)',
  );
});

describe('LivePrismaRepository: dịch lỗi unique của Prisma cho service', () => {
  const p2002 = (target: unknown) =>
    new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target },
    });
  const data = {
    sessionId: session().id,
    accountId: null,
    name: 'Minh',
    avatar: CAT,
    tokenHash: 'hash',
  };
  function repoWithCreate(error: unknown) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ status: 'WAITING' }]),
      liveParticipant: {
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn(),
        create: jest.fn().mockRejectedValue(error),
      },
    };
    return new LivePrismaRepository({
      db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
    } as unknown as PrismaService);
  }
  it.each([
    [['session_id', 'name'], 'NAME_IN_USE'],
    ['live_participants_active_name_key', 'NAME_IN_USE'],
    [['session_id', 'identifier_value'], 'IDENTIFIER_IN_USE'],
    ['live_participants_active_identifier_key', 'IDENTIFIER_IN_USE'],
    [['session_id', 'linked_account_id'], 'STUDENT_LINKED'],
    ['live_participants_active_linked_account_key', 'STUDENT_LINKED'],
  ])(
    'addParticipant: P2002 trên %j thành Error(%s)',
    async (target, message) => {
      await expect(
        repoWithCreate(p2002(target)).addParticipant(data as never),
      ).rejects.toThrow(message);
    },
  );
  it('findParticipantByIdentifier: chỉ tìm người chưa bị loại (kickedAt: null)', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repository = new LivePrismaRepository({
      db: { liveParticipant: { findFirst } },
    } as unknown as PrismaService);
    await repository.findParticipantByIdentifier(session().id, '22120001');
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        sessionId: session().id,
        identifierValue: '22120001',
        kickedAt: null,
      },
      include: { answers: true },
    });
  });
  it('addParticipant: lỗi khác P2002 và LIVE_JOIN_CLOSED được ném nguyên', async () => {
    await expect(
      repoWithCreate(new Error('DB_DOWN')).addParticipant(data as never),
    ).rejects.toThrow('DB_DOWN');
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ status: 'RUNNING' }]),
      liveParticipant: {
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
    };
    const repository = new LivePrismaRepository({
      db: { $transaction: (run: (value: typeof tx) => unknown) => run(tx) },
    } as unknown as PrismaService);
    await expect(repository.addParticipant(data as never)).rejects.toThrow(
      'LIVE_JOIN_CLOSED',
    );
  });
  it('matchParticipant: P2002 thành Error(STUDENT_LINKED), không có dòng thì LIVE_NOT_ENDED', async () => {
    const updateMany = jest
      .fn()
      .mockRejectedValueOnce(p2002(['session_id', 'linked_account_id']))
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValue({ count: 1 });
    const repository = new LivePrismaRepository({
      db: { liveParticipant: { updateMany } },
    } as unknown as PrismaService);
    const args = [
      session().id,
      participantRow().id,
      OTHER.id,
      '00123456',
      NOW,
    ] as const;
    await expect(repository.matchParticipant(...args)).rejects.toThrow(
      'STUDENT_LINKED',
    );
    await expect(repository.matchParticipant(...args)).rejects.toMatchObject({
      code: 'LIVE_NOT_ENDED',
    });
    await expect(repository.matchParticipant(...args)).resolves.toBeUndefined();
  });
});

describe('LivePrismaRepository: truy vấn nhẹ cho bù tiến độ và thống kê theo câu', () => {
  it('listActiveProgress chỉ chọn cột tiến độ của người chưa bị loại, không tải đáp án', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repository = new LivePrismaRepository({
      db: { liveParticipant: { findMany } },
    } as unknown as PrismaService);
    await repository.listActiveProgress(session().id);
    expect(findMany).toHaveBeenCalledWith({
      where: { sessionId: session().id, kickedAt: null },
      orderBy: { joinedAt: 'asc' },
      select: {
        id: true,
        currentIndex: true,
        questionStartedAt: true,
        finishedAt: true,
        kickedAt: true,
      },
    });
    expect(findMany.mock.calls[0][0]).not.toHaveProperty('include');
  });
  it('listAnswers chỉ lấy đáp án của một câu từ người chưa bị loại', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repository = new LivePrismaRepository({
      db: { liveAnswer: { findMany } },
    } as unknown as PrismaService);
    await repository.listAnswers(session().id, 2);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        questionIndex: 2,
        participant: { sessionId: session().id, kickedAt: null },
      },
      orderBy: { answeredAt: 'asc' },
    });
  });
});

describe('LiveAnswerDto', () => {
  it('choice không bị chặn ở 3 (khảo sát tới QUESTION_LIMITS.pollOptions.max lựa chọn); vẫn phải là số nguyên từ 0', () => {
    expect(
      validateSync(plainToInstance(LiveAnswerDto, { choice: 5 })),
    ).toHaveLength(0);
    expect(
      validateSync(plainToInstance(LiveAnswerDto, { choice: -1 })),
    ).not.toHaveLength(0);
    expect(
      validateSync(plainToInstance(LiveAnswerDto, { choice: 1.5 })),
    ).not.toHaveLength(0);
  });
});

describe('JoinLiveDto (RB-40)', () => {
  it('tên quá 16 ký tự, rỗng hoặc có khoảng trắng thừa qua được DTO để service kiểm sau khi trim; không phải chuỗi vẫn bị chặn', () => {
    expect(
      validateSync(
        plainToInstance(JoinLiveDto, { name: 'Nguyễn Thị Minh Anh HCMUS' }),
      ),
    ).toHaveLength(0);
    expect(
      validateSync(plainToInstance(JoinLiveDto, { name: '   Minh Anh      ' })),
    ).toHaveLength(0);
    expect(
      validateSync(plainToInstance(JoinLiveDto, { name: '' })),
    ).toHaveLength(0);
    expect(
      validateSync(plainToInstance(JoinLiveDto, { name: 123 })),
    ).not.toHaveLength(0);
  });

  it('live mở: tên sau trim quá 16 ký tự trả NAME_INVALID, tên có khoảng trắng thừa nhưng sau trim 1..16 ký tự được nhận', async () => {
    const longDto = plainToInstance(JoinLiveDto, {
      name: 'Nguyễn Thị Minh Anh HCMUS',
    });
    expect(validateSync(longDto)).toHaveLength(0);

    const paddedDto = plainToInstance(JoinLiveDto, {
      name: '   Minh Anh      ',
    });
    expect(validateSync(paddedDto)).toHaveLength(0);

    const { service, repo } = await setup();
    const full = repo as unknown as jest.Mocked<LiveRepository>;
    full.findSessionById.mockResolvedValue(session({ kind: 'OPEN' }));
    full.listNames = jest.fn().mockResolvedValue([]);
    full.addParticipant = jest
      .fn()
      .mockImplementation(async (row) => participantRow({ name: row.name }));

    await expect(
      service.join(undefined, session().id, longDto),
    ).rejects.toMatchObject({
      code: 'NAME_INVALID',
      message: 'Tên hiển thị phải có từ 1 đến 16 ký tự.',
    });

    const joined = await service.join(undefined, session().id, paddedDto);
    expect(joined.participant.name).toBe('Minh Anh');
  });
});

describe('Điểm theo tốc độ trong live (RB-110)', () => {
  it('tạo phiên không gửi speedScoring thì phiên tắt điểm tốc độ', async () => {
    const { service, repo } = await setup();
    const full = repo as unknown as jest.Mocked<LiveRepository>;
    full.findQuizForSnapshot = jest.fn().mockResolvedValue(quiz());
    full.isPinInUse = jest.fn().mockResolvedValue(false);
    full.createSession = jest.fn().mockResolvedValue(session());

    await service.create(HA, { quizId: quiz().id, kind: 'OPEN' });

    expect(full.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ speedScoring: false }),
    );
  });

  it('tạo phiên speedScoring true thì LiveHostView trả speedScoring true', async () => {
    const { service, repo } = await setup();
    const full = repo as unknown as jest.Mocked<LiveRepository>;
    full.findQuizForSnapshot = jest.fn().mockResolvedValue(quiz());
    full.isPinInUse = jest.fn().mockResolvedValue(false);
    full.createSession = jest
      .fn()
      .mockResolvedValue(session({ speedScoring: true }));
    full.findSessionById.mockResolvedValue(session({ speedScoring: true }));
    full.countActiveParticipants = jest.fn().mockResolvedValue(0);
    full.countAnswers = jest.fn().mockResolvedValue(0);

    await service.create(HA, {
      quizId: quiz().id,
      kind: 'OPEN',
      speedScoring: true,
    });
    expect(full.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ speedScoring: true }),
    );

    const view = await service.getHostView(HA, session().id);
    expect(view.speedScoring).toBe(true);
  });

  it('phiên 30 giây bật điểm tốc độ: đúng ở giây 6 được 90, gần hết giờ (giây 30) được 50, sai được 0', async () => {
    const { service, repo } = await setup();
    const full = repo as unknown as jest.Mocked<LiveRepository>;
    const insert = jest.fn().mockResolvedValue({
      created: true,
      answer: { choice: 1, response: null, answeredAt: NOW },
    });
    full.insertAnswerIfAbsent = insert;
    full.findParticipantByTokenHash = jest
      .fn()
      .mockResolvedValue(participantRow());

    // Trả lời đúng sau 6 giây (t = 6000ms, T = 30s) → 90 điểm.
    full.findSessionById.mockResolvedValue(
      session({
        status: 'RUNNING',
        speedScoring: true,
        questionDuration: 30,
        currentIndex: 0,
        questionStartedAt: new Date(NOW.getTime() - 6_000),
      }),
    );
    await service.answer(session().id, 'tok', 0, { choice: 1 });
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ correct: true, points: 90 }),
    );

    // Trả lời đúng ở sát giây 30 (t = 29900ms, trước khi khoá) → 50 điểm.
    full.findSessionById.mockResolvedValue(
      session({
        status: 'RUNNING',
        speedScoring: true,
        questionDuration: 30,
        currentIndex: 0,
        questionStartedAt: new Date(NOW.getTime() - 29_900),
      }),
    );
    await service.answer(session().id, 'tok', 0, { choice: 1 });
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ correct: true, points: 50 }),
    );

    // Trả lời sai sau 1 giây → 0 điểm.
    full.findSessionById.mockResolvedValue(
      session({
        status: 'RUNNING',
        speedScoring: true,
        questionDuration: 30,
        currentIndex: 0,
        questionStartedAt: new Date(NOW.getTime() - 1_000),
      }),
    );
    await service.answer(session().id, 'tok', 0, { choice: 0 });
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ correct: false, points: 0 }),
    );
  });

  it('chế độ tự động tính t từ mốc mở câu của riêng người tham gia (RB-38)', async () => {
    const { service, repo } = await setup();
    const full = repo as unknown as jest.Mocked<LiveRepository>;
    const insert = jest.fn().mockResolvedValue({
      created: true,
      answer: { choice: 1, response: null, answeredAt: NOW },
    });
    full.insertAnswerIfAbsent = insert;
    full.moveParticipant = jest.fn().mockResolvedValue(true);
    full.countUnfinished = jest.fn().mockResolvedValue(1);
    full.countTimedOut = jest.fn().mockResolvedValue(0);

    // Người chơi mở câu 0 cách đây 12 giây (T = 30s) → 100 × (1 − 0.5 × 12/30) = 80 điểm.
    full.findParticipantByTokenHash = jest.fn().mockResolvedValue(
      participantRow({
        currentIndex: 0,
        questionStartedAt: new Date(NOW.getTime() - 12_000),
      }),
    );
    full.findSessionById.mockResolvedValue(
      session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        speedScoring: true,
        questionDuration: 30,
        questions: twoQuestions(),
        questionStartedAt: null,
      }),
    );

    await service.answer(session().id, 'tok', 0, { choice: 1 });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ correct: true, points: 80 }),
    );
  });

  it('gửi lặp hay chuyển câu sớm không đổi điểm đã nhận (RB-27)', async () => {
    const { service, repo } = await setup();
    const full = repo as unknown as jest.Mocked<LiveRepository>;
    const earlier = new Date(NOW.getTime() - 5_000);
    full.findParticipantByTokenHash = jest.fn().mockResolvedValue(
      participantRow({
        answers: [
          {
            participantId: participantRow().id,
            questionIndex: 0,
            choice: 1,
            response: null,
            correct: true,
            points: 90,
            answeredAt: earlier,
            hiddenAt: null,
          },
        ],
      }),
    );
    full.insertAnswerIfAbsent = jest.fn();
    // Giáo viên đã chuyển sớm sang câu 1 (RB-27): câu 0 gửi lại vẫn là bản đã lưu.
    full.findSessionById.mockResolvedValue(
      session({
        status: 'RUNNING',
        speedScoring: true,
        questions: twoQuestions(),
        currentIndex: 1,
        questionStartedAt: NOW,
      }),
    );

    const { state, ...res } = await service.answer(session().id, 'tok', 0, {
      choice: 1,
    });
    expect(res).toEqual({
      outcome: 'DUPLICATE',
      choice: 1,
      answeredAt: earlier.toISOString(),
    });
    // `state` kèm theo (ADR-0016) là câu đang mở, không có điểm đã nhận hay đúng sai của câu cũ (RB-16).
    expect(state).toMatchObject({
      sessionId: session().id,
      question: { index: 1 },
      myChoice: null,
      lastResult: null,
    });
    expect(JSON.stringify(state)).not.toMatch(/"points"|"correct"/);
    expect(full.insertAnswerIfAbsent).not.toHaveBeenCalled();
  });

  it.todo(
    'thêm đáp án chấp nhận sau khi kết thúc: câu được tính đúng nhận điểm theo t đã lưu (RB-104)',
  );
});

// ADR-0016: tín hiệu live.changed kèm bản sao sớm của trạng thái mà người nhận đằng nào cũng đọc được qua REST, và PUT
// đáp án trả kèm `state`. REST vẫn là nguồn sự thật. Các test dưới đây ghim ba điều: dữ liệu kèm đúng bằng thứ REST trả,
// không lộ gì thêm (RB-16, RISK-04), và thiếu dữ liệu kèm thì mọi thứ vẫn chạy như trước.
describe('LiveService: tín hiệu kèm trạng thái và response kèm state (ADR-0016)', () => {
  const EXPLANATION = 'GIẢI THÍCH CHỈ HIỆN SAU KHI KẾT THÚC';
  /** Mỗi dạng câu một bản chụp có đủ đáp án và giải thích (docs/backend/question-types.md). */
  const ALL_TYPES: AnyQuestionSnapshot[] = [
    {
      text: 'Tìm kiếm trên cây AVL có n nút tốn bao nhiêu?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
      explanation: EXPLANATION,
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Chọn các cấu trúc tuyến tính',
      options: ['Mảng', 'Cây', 'Danh sách', 'Đồ thị'],
      correctIndexes: [0, 2],
      explanation: EXPLANATION,
    },
    {
      type: 'TRUE_FALSE',
      text: 'Ngăn xếp hoạt động theo LIFO',
      correct: true,
      explanation: EXPLANATION,
    },
    {
      type: 'FILL_IN',
      text: 'Mã môn Cấu trúc dữ liệu và giải thuật ở HCMUS là gì?',
      acceptedAnswers: ['CSC10004'],
      caseSensitive: false,
      ignoreDiacritics: false,
      ignoreWhitespace: false,
      numeric: false,
      explanation: EXPLANATION,
    },
    {
      type: 'ORDERING',
      text: 'Sắp xếp các bước của Quick Sort',
      items: ['Chọn chốt', 'Phân hoạch', 'Gọi đệ quy'],
      displayOrder: [2, 0, 1],
      explanation: EXPLANATION,
    },
    {
      type: 'MATCHING',
      text: 'Ghép thuật ngữ với tên tiếng Anh',
      pairs: [
        { left: 'Mảng', right: 'Array' },
        { left: 'Cây', right: 'Tree' },
      ],
      rightOrder: [1, 0],
      explanation: EXPLANATION,
    },
    {
      type: 'POLL',
      text: 'Bạn muốn ôn chương nào của môn CSC10007?',
      options: ['Tiến trình', 'Bộ nhớ'],
      explanation: EXPLANATION,
    },
    {
      type: 'OPEN_ENDED',
      text: 'Ý kiến của bạn về buổi học',
      maxLength: 200,
      explanation: EXPLANATION,
    },
  ];
  const allTypes = () =>
    ALL_TYPES as unknown as LiveSessionWithQuiz['questions'];
  /**
   * Thứ không bao giờ được nằm trong tín hiệu gửi cả phòng: khoá chứa đáp án của từng dạng, thứ tự đúng của câu sắp xếp
   * và ghép cặp, giải thích (RB-16, RB-103, RISK-04), cùng chính giá trị đáp án câu điền và nội dung giải thích.
   */
  const LEAKS =
    /correctIndex|acceptedAnswers|correctAnswer|explanation|"correct"|displayOrder|rightOrder|GIẢI THÍCH|CSC10004/;

  const threeQuestions = () =>
    [1, 2, 3].map((n) => ({
      text: `Câu ${n}?`,
      options: ['A', 'B', 'C', 'D'],
      correctIndex: n,
    })) as unknown as LiveSessionWithQuiz['questions'];

  describe('toOpenedSignalState và ENDED_SIGNAL_STATE (mapper)', () => {
    it('câu trong bản chụp: câu hỏi đúng như toQuestionForPlayer, hạn = mốc mở + questionDuration (RB-16, RB-26)', () => {
      const live = { questions: allTypes(), questionDuration: 45 };
      const openedAt = new Date('2026-11-07T08:15:00.000Z');
      ALL_TYPES.forEach((snapshot, index) => {
        const state = toOpenedSignalState(live, index, openedAt, NO_IMAGES);
        expect(state).toStrictEqual({
          status: 'RUNNING',
          question: toQuestionForPlayer(snapshot, index, NO_IMAGES),
          questionEndsAt: '2026-11-07T08:15:45.000Z',
        });
        expect(JSON.stringify(state)).not.toMatch(LEAKS);
      });
      // Bản chụp fixture thật sự có đáp án: nếu LEAKS không khớp gì ở đây thì phép soi phía trên vô nghĩa.
      expect(JSON.stringify(ALL_TYPES)).toMatch(LEAKS);
    });

    it('câu sắp xếp và ghép cặp đi theo thứ tự đã trộn, không theo thứ tự đúng (RB-16)', () => {
      const live = { questions: allTypes(), questionDuration: 30 };
      expect(
        toOpenedSignalState(live, 4, NOW, NO_IMAGES)?.question,
      ).toStrictEqual({
        index: 4,
        type: 'ORDERING',
        text: 'Sắp xếp các bước của Quick Sort',
        items: ['Gọi đệ quy', 'Chọn chốt', 'Phân hoạch'],
      });
      expect(
        toOpenedSignalState(live, 5, NOW, NO_IMAGES)?.question,
      ).toStrictEqual({
        index: 5,
        type: 'MATCHING',
        text: 'Ghép thuật ngữ với tên tiếng Anh',
        left: ['Mảng', 'Cây'],
        right: ['Tree', 'Array'],
      });
    });

    it.each([8, 9, -1, 100])(
      'chỉ số %i ngoài bản chụp thì trả undefined (tín hiệu đi không kèm state)',
      (index) => {
        expect(
          toOpenedSignalState(
            { questions: allTypes(), questionDuration: 30 },
            index,
            NOW,
            NO_IMAGES,
          ),
        ).toBeUndefined();
      },
    );

    it('bản chụp rỗng thì câu 0 cũng trả undefined', () => {
      expect(
        toOpenedSignalState(
          { questions: [], questionDuration: 30 },
          0,
          NOW,
          NO_IMAGES,
        ),
      ).toBeUndefined();
    });

    it('ENDED_SIGNAL_STATE: phiên kết thúc, không còn câu và mốc khoá nào', () => {
      expect(ENDED_SIGNAL_STATE).toStrictEqual({
        status: 'ENDED',
        question: null,
        questionEndsAt: null,
      });
    });
  });

  describe('start', () => {
    it('TEACHER: session.started và question.opened cùng kèm câu 0; hạn tính từ đúng mốc đã ghi xuống database (RB-26)', async () => {
      const clock = tickingClock();
      const { service, repo, events } = await setup(clock);
      const waiting = session({
        questions: threeQuestions(),
        questionDuration: 45,
      });
      repo.findSessionById.mockResolvedValueOnce(waiting).mockResolvedValue(
        session({
          ...waiting,
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: NOW,
          startedAt: NOW,
        }),
      );
      const startSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(2),
        countAnswers: jest.fn().mockResolvedValue(0),
        startSession,
      });
      await service.start(HA, waiting.id);
      const startedAt = startSession.mock.calls[0][2] as Date;
      expect(startSession).toHaveBeenCalledTimes(1);
      // getHostView trả về sau đó đọc giờ thêm lần nữa: tín hiệu phải dùng mốc đã ghi, không phải mốc đọc sau.
      expect(clock.now.mock.calls.length).toBeGreaterThan(1);
      const state = {
        status: 'RUNNING',
        question: { index: 0, text: 'Câu 1?', options: ['A', 'B', 'C', 'D'] },
        questionEndsAt: new Date(startedAt.getTime() + 45000).toISOString(),
      };
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: waiting.id, reason: 'session.started', state },
        { sessionId: waiting.id, reason: 'question.opened', state },
      ]);
    });

    it('AUTO: chỉ phát session.started, kèm câu 0 mà mọi người cùng nhận một mốc (RB-38)', async () => {
      const { service, repo, events } = await setup();
      const waiting = session({
        advanceMode: 'AUTO',
        questions: threeQuestions(),
        questionDuration: 20,
      });
      repo.findSessionById
        .mockResolvedValueOnce(waiting)
        .mockResolvedValue(
          session({ ...waiting, status: 'RUNNING', startedAt: NOW }),
        );
      const startSession = jest.fn().mockResolvedValue(true);
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(2),
        startSession,
        listActiveProgress: jest.fn().mockResolvedValue([]),
        countUnfinished: jest.fn().mockResolvedValue(2),
      });
      await service.start(HA, waiting.id);
      expect(startSession).toHaveBeenCalledWith(waiting.id, 'AUTO', NOW);
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: waiting.id,
          reason: 'session.started',
          state: {
            status: 'RUNNING',
            question: {
              index: 0,
              text: 'Câu 1?',
              options: ['A', 'B', 'C', 'D'],
            },
            questionEndsAt: new Date(NOW.getTime() + 20000).toISOString(),
          },
        },
      ]);
    });

    it('bản chụp không có câu 0: tín hiệu vẫn phát nhưng không có khoá state (máy khách gọi lại REST)', async () => {
      const { service, repo, events } = await setup();
      const waiting = session({ questions: [] });
      repo.findSessionById.mockResolvedValueOnce(waiting).mockResolvedValue(
        session({
          questions: [],
          status: 'RUNNING',
          currentIndex: 0,
          questionStartedAt: NOW,
          startedAt: NOW,
        }),
      );
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
        startSession: jest.fn().mockResolvedValue(true),
      });
      await service.start(HA, waiting.id);
      // toStrictEqual: `state: undefined` cũng bị coi là sai, payload chỉ có đúng hai khoá.
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: waiting.id, reason: 'session.started' },
        { sessionId: waiting.id, reason: 'question.opened' },
      ]);
    });
  });

  describe('tín hiệu mở câu với mọi dạng câu hỏi (RB-16, RISK-04)', () => {
    it.each<[string, number]>(
      ALL_TYPES.map((question, index) => [
        question.type ?? 'SINGLE_CHOICE',
        index,
      ]),
    )(
      'câu %s (vị trí %i): state là câu hỏi dạng người chơi, không có đáp án, thứ tự đúng hay giải thích',
      async (_type, index) => {
        const { service, repo, events } = await setup();
        // Câu 0 mở bằng start, các câu sau mở bằng nextQuestion từ câu liền trước.
        const before =
          index === 0
            ? session({ questions: allTypes() })
            : session({
                status: 'RUNNING',
                questions: allTypes(),
                currentIndex: index - 1,
                questionStartedAt: new Date(NOW.getTime() - 5000),
                startedAt: new Date(NOW.getTime() - 60000),
              });
        repo.findSessionById.mockResolvedValueOnce(before).mockResolvedValue(
          session({
            status: 'RUNNING',
            questions: allTypes(),
            currentIndex: index,
            questionStartedAt: NOW,
            startedAt: NOW,
          }),
        );
        Object.assign(repo, {
          countActiveParticipants: jest.fn().mockResolvedValue(1),
          countAnswers: jest.fn().mockResolvedValue(0),
          startSession: jest.fn().mockResolvedValue(true),
          openNextQuestion: jest.fn().mockResolvedValue(true),
        });
        if (index === 0) await service.start(HA, before.id);
        else
          await service.nextQuestion(HA, before.id, { fromIndex: index - 1 });

        const signals = liveChanged(events);
        expect(signals.map((signal) => signal.reason)).toEqual(
          index === 0
            ? ['session.started', 'question.opened']
            : ['question.opened'],
        );
        for (const signal of signals) {
          expect(Object.keys(signal).sort()).toEqual([
            'reason',
            'sessionId',
            'state',
          ]);
          expect(signal.state).toStrictEqual(openedState(before, index));
          expect(signal.state?.question?.index).toBe(index);
          expect(JSON.stringify(signal)).not.toMatch(LEAKS);
        }
      },
    );
  });

  describe('nextQuestion', () => {
    const arrange = async (written: boolean, currentIndex = 1) => {
      const clock = tickingClock();
      const ctx = await setup(clock);
      const before = session({
        status: 'RUNNING',
        questions: threeQuestions(),
        questionDuration: 20,
        currentIndex,
        questionStartedAt: new Date(NOW.getTime() - 10000),
      });
      ctx.repo.findSessionById.mockResolvedValueOnce(before).mockResolvedValue(
        written
          ? session({
              ...before,
              currentIndex: currentIndex + 1,
              questionStartedAt: NOW,
            })
          : before,
      );
      const openNextQuestion = jest.fn().mockResolvedValue(written);
      Object.assign(ctx.repo, {
        openNextQuestion,
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      return { ...ctx, clock, before, openNextQuestion };
    };

    it('state là câu fromIndex + 1, hạn tính từ đúng mốc mở đã ghi xuống database (RB-26, RB-27)', async () => {
      const { service, events, clock, before, openNextQuestion } =
        await arrange(true);
      const view = await service.nextQuestion(HA, before.id, { fromIndex: 1 });
      expect(view.currentIndex).toBe(2);
      const openedAt = openNextQuestion.mock.calls[0][2] as Date;
      expect(openNextQuestion).toHaveBeenCalledTimes(1);
      expect(openNextQuestion).toHaveBeenCalledWith(before.id, 1, openedAt);
      expect(clock.now.mock.calls.length).toBeGreaterThan(1);
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: before.id,
          reason: 'question.opened',
          state: {
            status: 'RUNNING',
            question: {
              index: 2,
              text: 'Câu 3?',
              options: ['A', 'B', 'C', 'D'],
            },
            questionEndsAt: new Date(openedAt.getTime() + 20000).toISOString(),
          },
        },
      ]);
    });

    it('bấm lặp với fromIndex cũ: không ghi, không phát tín hiệu hay nhật ký nào (AC-03)', async () => {
      // Không có lần ghi nào nên lượt đọc lại vẫn thấy phiên ở câu 1.
      const { service, events, before, openNextQuestion } =
        await arrange(false);
      const view = await service.nextQuestion(HA, before.id, { fromIndex: 0 });
      expect(view.currentIndex).toBe(1);
      expect(openNextQuestion).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('hai lần bấm đồng thời, lần ghi có điều kiện trượt: không phát question.opened lần hai (AC-03)', async () => {
      const { service, events, before, openNextQuestion } =
        await arrange(false);
      await service.nextQuestion(HA, before.id, { fromIndex: 1 });
      expect(openNextQuestion).toHaveBeenCalledTimes(1);
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('session.ended', () => {
    it('chủ phiên kết thúc phiên tự động giữa chừng: kèm { status: ENDED, question: null, questionEndsAt: null }', async () => {
      const { service, repo, events } = await setup();
      const running = session({ status: 'RUNNING', advanceMode: 'AUTO' });
      repo.findSessionById
        .mockResolvedValueOnce(running)
        .mockResolvedValue(
          session({ status: 'ENDED', advanceMode: 'AUTO', endedAt: NOW }),
        );
      Object.assign(repo, {
        listActiveProgress: jest.fn().mockResolvedValue([]),
        countUnfinished: jest.fn().mockResolvedValue(1),
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        endSession: jest.fn().mockResolvedValue(true),
      });
      await service.end(HA, running.id);
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: running.id,
          reason: 'session.ended',
          state: { status: 'ENDED', question: null, questionEndsAt: null },
        },
      ]);
    });

    it('yêu cầu khác vừa kết thúc phiên (ghi có điều kiện trượt): không phát session.ended lần hai', async () => {
      const { service, repo, events } = await setup();
      const running = session({
        status: 'RUNNING',
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      repo.findSessionById
        .mockResolvedValueOnce(running)
        .mockResolvedValue(
          session({ status: 'ENDED', currentIndex: 0, endedAt: NOW }),
        );
      Object.assign(repo, {
        endSession: jest.fn().mockResolvedValue(false),
        countActiveParticipants: jest.fn().mockResolvedValue(1),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      expect((await service.end(HA, running.id)).status).toBe('ENDED');
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('tín hiệu chỉ chủ phiên nhận không kèm gì thêm', () => {
    it('session.updated chỉ có sessionId và reason', async () => {
      const { service, repo, events } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      Object.assign(repo, {
        setHideAvatars: jest.fn().mockResolvedValue(undefined),
        countActiveParticipants: jest.fn().mockResolvedValue(0),
        countAnswers: jest.fn().mockResolvedValue(0),
      });
      await service.update(HA, session().id, { hideAvatars: true });
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: session().id, reason: 'session.updated' },
      ]);
    });
  });

  describe('answer', () => {
    /** Phiên giáo viên đang mở câu `currentIndex`, người chơi chưa trả lời câu đó và chọn lựa chọn 1. */
    const teacherRoom = async (
      currentIndex = 0,
      clock?: Pick<ClockService, 'now'>,
    ) => {
      const ctx = await setup(clock);
      const live = session({
        status: 'RUNNING',
        questions: threeQuestions(),
        currentIndex,
        questionStartedAt: NOW,
      });
      ctx.repo.findSessionById.mockResolvedValue(live);
      const me = participantRow();
      const insertAnswerIfAbsent = insertingAnswer();
      // Lượt đọc đầu: chưa có đáp án. Lượt đọc sau đó (nếu có): repository đã thấy đáp án vừa ghi.
      const findParticipantByTokenHash = jest
        .fn()
        .mockResolvedValueOnce(me)
        .mockResolvedValue(withAnswer(me, 1, currentIndex === 0, currentIndex));
      const countAnswers = jest.fn().mockResolvedValue(2);
      Object.assign(ctx.repo, {
        findParticipantByTokenHash,
        insertAnswerIfAbsent,
        countAnswers,
      });
      return {
        ...ctx,
        live,
        me,
        insertAnswerIfAbsent,
        findParticipantByTokenHash,
        countAnswers,
      };
    };
    /** Phiên tự động ba câu; người chơi đang ở câu 0, trả lời xong thì được giao câu 1 lúc NOW (RB-38). */
    const autoRoom = async () => {
      const ctx = await setup();
      const live = session({
        status: 'RUNNING',
        advanceMode: 'AUTO',
        questions: threeQuestions(),
      });
      const me = participantRow({
        questionStartedAt: new Date(NOW.getTime() - 5000),
      });
      const moved = withAnswer(
        { ...me, currentIndex: 1, questionStartedAt: NOW },
        1,
        true,
      );
      const insertAnswerIfAbsent = insertingAnswer();
      const moveParticipant = jest.fn().mockResolvedValue(true);
      const countAnswers = jest.fn();
      Object.assign(ctx.repo, {
        insertAnswerIfAbsent,
        moveParticipant,
        countAnswers,
        countUnfinished: jest.fn().mockResolvedValue(1),
      });
      return {
        ...ctx,
        live,
        me,
        moved,
        insertAnswerIfAbsent,
        moveParticipant,
        countAnswers,
      };
    };
    const ACCEPTED = {
      outcome: 'ACCEPTED',
      choice: 1,
      answeredAt: NOW.toISOString(),
    };

    it('TEACHER: answer.received kèm số người đã trả lời đúng câu vừa nhận đáp án, lấy từ repo.countAnswers', async () => {
      const { service, events, live, countAnswers } = await teacherRoom(1);
      const response = await service.answer(live.id, 'token', 1, { choice: 1 });
      expect(response.outcome).toBe('ACCEPTED');
      expect(countAnswers).toHaveBeenCalledTimes(1);
      expect(countAnswers).toHaveBeenCalledWith(live.id, 1);
      expect(liveChanged(events)).toStrictEqual([
        {
          sessionId: live.id,
          reason: 'answer.received',
          answered: { questionIndex: 1, count: 2 },
        },
      ]);
      // Tín hiệu chỉ có con số: không có ai trả lời, chọn gì hay đúng sai (RISK-04).
      expect(JSON.stringify(liveChanged(events))).not.toMatch(
        /participantId|choice|correct|points|Minh/,
      );
    });

    it('TEACHER: đếm lỗi thì vẫn phát answer.received (không có khoá answered) và response vẫn ACCEPTED kèm state', async () => {
      const { service, events, live, countAnswers, insertAnswerIfAbsent } =
        await teacherRoom();
      countAnswers.mockRejectedValue(new Error('P1001'));
      const { state, ...response } = await service.answer(live.id, 'token', 0, {
        choice: 1,
      });
      expect(response).toStrictEqual(ACCEPTED);
      expect(state).toMatchObject({
        sessionId: live.id,
        question: { index: 0 },
        myChoice: 1,
      });
      expect(insertAnswerIfAbsent).toHaveBeenCalledTimes(1);
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: live.id, reason: 'answer.received' },
      ]);
    });

    it('TEACHER: đếm lỗi được ghi log bằng nhãn lỗi, không kèm message của tầng database (NFR-06)', async () => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      try {
        const { service, live, countAnswers } = await teacherRoom();
        countAnswers.mockRejectedValue(
          new Error('Invalid invocation: token_hash = 9f86d081884c7d65'),
        );
        await service.answer(live.id, 'token', 0, { choice: 1 });
        expect(warn).toHaveBeenCalledTimes(1);
        const message = String(warn.mock.calls[0][0]);
        expect(message).toContain(live.id);
        expect(message).toContain('Error');
        expect(message).not.toContain('token_hash');
        expect(message).not.toContain('9f86d081884c7d65');
      } finally {
        warn.mockRestore();
      }
    });

    it('TEACHER ghi lần đầu: state dựng từ dữ liệu vừa đọc cộng đáp án vừa ghi, không đọc lại người tham gia hay phiên, không có đúng sai (RB-16)', async () => {
      const { service, repo, live, me, findParticipantByTokenHash } =
        await teacherRoom();
      const response = await service.answer(live.id, 'token', 0, { choice: 1 });
      // Cả request chỉ có một lượt đọc người tham gia và một lượt đọc phiên: không gọi getMyState sau khi ghi.
      expect(findParticipantByTokenHash).toHaveBeenCalledTimes(1);
      expect(repo.findSessionById).toHaveBeenCalledTimes(1);
      expect(response.state).toMatchObject({
        sessionId: live.id,
        status: 'RUNNING',
        participant: {
          id: me.id,
          currentIndex: 0,
          answeredCurrent: true,
          finished: false,
        },
        questionCount: 3,
        question: { index: 0, text: 'Câu 1?', options: ['A', 'B', 'C', 'D'] },
        questionEndsAt: new Date(NOW.getTime() + 30000).toISOString(),
        myChoice: 1,
        myResponse: null,
        lastResult: null,
        kicked: false,
        serverTime: NOW.toISOString(),
      });
      // Dòng đáp án dùng để dựng state có correct và points, nhưng response không được mang theo (RB-16).
      expect(JSON.stringify(response)).not.toMatch(
        /correctIndex|correctAnswer|"correct"|"points"/,
      );
      // Cùng mapper với REST: khi repository đã thấy đáp án mới, GET …/participants/me trả đúng trạng thái này.
      expect(response.state).toStrictEqual(
        await service.getMyState(live.id, 'token'),
      );
    });

    it('TEACHER ghi lần đầu, câu trả lời dạng response: state có myResponse vừa ghi, myChoice null', async () => {
      const { service, repo } = await setup();
      const live = session({
        status: 'RUNNING',
        questions: [
          ALL_TYPES[1],
        ] as unknown as LiveSessionWithQuiz['questions'],
        currentIndex: 0,
        questionStartedAt: NOW,
      });
      repo.findSessionById.mockResolvedValue(live);
      const me = participantRow();
      const stored = {
        ...withAnswer(me, 0, true).answers[0],
        choice: null,
        response: { choices: [2, 0] },
      };
      const findParticipantByTokenHash = jest
        .fn()
        .mockResolvedValueOnce(me)
        .mockResolvedValue({ ...me, answers: [stored] });
      Object.assign(repo, {
        findParticipantByTokenHash,
        insertAnswerIfAbsent: insertingAnswer(),
        countAnswers: jest.fn().mockResolvedValue(1),
      });
      const response = await service.answer(live.id, 'token', 0, {
        response: { choices: [2, 0] },
      });
      expect(findParticipantByTokenHash).toHaveBeenCalledTimes(1);
      expect(response).toMatchObject({
        outcome: 'ACCEPTED',
        choice: null,
        response: { choices: [2, 0] },
        state: {
          participant: { answeredCurrent: true },
          question: { index: 0, type: 'MULTIPLE_CHOICE' },
          myChoice: null,
          myResponse: { choices: [2, 0] },
          lastResult: null,
        },
      });
      expect(JSON.stringify(response)).not.toMatch(LEAKS);
      expect(response.state).toStrictEqual(
        await service.getMyState(live.id, 'token'),
      );
    });

    it('TEACHER ghi lần đầu: serverTime của state là mốc đọc giờ đầu tiên của request, trước mọi lượt đọc (NFR-09)', async () => {
      const clock = tickingClock();
      const {
        service,
        repo,
        live,
        findParticipantByTokenHash,
        insertAnswerIfAbsent,
      } = await teacherRoom(0, clock);
      const response = await service.answer(live.id, 'token', 0, { choice: 1 });
      expect(response.state?.serverTime).toBe(NOW.toISOString());
      const stamped = clock.now.mock.invocationCallOrder[0];
      expect(stamped).toBeLessThan(
        findParticipantByTokenHash.mock.invocationCallOrder[0],
      );
      expect(stamped).toBeLessThan(
        repo.findSessionById.mock.invocationCallOrder[0],
      );
      // Mốc chấm và ghi đáp án là lần đọc giờ sau đó: serverTime không lấy theo mốc muộn hơn này.
      const answeredAt = insertAnswerIfAbsent.mock.calls[0][0]
        .answeredAt as Date;
      expect(answeredAt.getTime()).toBeGreaterThan(NOW.getTime());
      expect(response.answeredAt).toBe(answeredAt.toISOString());
    });

    it('AUTO: answer.received không kèm answered, không đếm; state là câu kế tiếp của riêng người này (RB-38, RB-39)', async () => {
      const {
        service,
        repo,
        events,
        live,
        me,
        moved,
        moveParticipant,
        countAnswers,
      } = await autoRoom();
      repo.findSessionById.mockResolvedValue(live);
      Object.assign(repo, {
        // Sau khi ghi đáp án câu 0, người này được giao câu 1 lúc NOW: lượt đọc lại thấy tiến độ mới.
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValueOnce(me)
          .mockResolvedValue(moved),
      });
      const { state, ...response } = await service.answer(live.id, 'token', 0, {
        choice: 1,
      });
      expect(response).toStrictEqual(ACCEPTED);
      expect(moveParticipant).toHaveBeenCalledWith(me.id, 0, {
        currentIndex: 1,
        questionStartedAt: NOW,
        finishedAt: null,
      });
      expect(state).toEqual(await service.getMyState(live.id, 'token'));
      expect(state).toMatchObject({
        sessionId: live.id,
        status: 'RUNNING',
        participant: { currentIndex: 1, answeredCurrent: false },
        question: { index: 1, text: 'Câu 2?' },
        questionEndsAt: new Date(NOW.getTime() + 30000).toISOString(),
        myChoice: null,
        lastResult: null,
      });
      // Chế độ tự động không báo đúng sai khi phiên còn chạy (RB-39).
      expect(JSON.stringify(state)).not.toMatch(/correctIndex|"correct"/);
      expect(countAnswers).not.toHaveBeenCalled();
      expect(liveChanged(events)).toStrictEqual([
        { sessionId: live.id, reason: 'answer.received' },
      ]);
    });

    it.each<[string, 'participant' | 'session']>([
      ['đọc lại người tham gia lỗi', 'participant'],
      ['đọc lại phiên lỗi', 'session'],
    ])(
      'AUTO: đáp án đã ghi mà %s thì vẫn trả ACCEPTED không có state, không ném lỗi, chủ phiên vẫn được báo',
      async (_title, failing) => {
        const {
          service,
          repo,
          events,
          live,
          me,
          moved,
          insertAnswerIfAbsent,
          moveParticipant,
        } = await autoRoom();
        const findParticipantByTokenHash = jest.fn().mockResolvedValueOnce(me);
        repo.findSessionById.mockResolvedValueOnce(live);
        if (failing === 'participant') {
          findParticipantByTokenHash.mockRejectedValue(new Error('P1001'));
          repo.findSessionById.mockResolvedValue(live);
        } else {
          findParticipantByTokenHash.mockResolvedValue(moved);
          repo.findSessionById.mockRejectedValue(new Error('P1001'));
        }
        Object.assign(repo, { findParticipantByTokenHash });
        const response = await service.answer(live.id, 'token', 0, {
          choice: 1,
        });
        // toStrictEqual: không có khoá state, kể cả `state: undefined`. Máy khách tự gọi GET …/participants/me.
        expect(response).toStrictEqual(ACCEPTED);
        expect(insertAnswerIfAbsent).toHaveBeenCalledTimes(1);
        expect(moveParticipant).toHaveBeenCalledTimes(1);
        expect(liveChanged(events)).toStrictEqual([
          { sessionId: live.id, reason: 'answer.received' },
        ]);
      },
    );

    it('DUPLICATE do gửi đồng thời mà đọc lại trạng thái lỗi: vẫn trả bản đã lưu, không có state, không phát tín hiệu', async () => {
      const { service, repo, events, live, me, countAnswers } =
        await teacherRoom();
      const saved = withAnswer(me, 2, false).answers[0];
      const insertAnswerIfAbsent = jest
        .fn()
        .mockResolvedValue({ created: false, answer: saved });
      Object.assign(repo, {
        findParticipantByTokenHash: jest
          .fn()
          .mockResolvedValueOnce(me)
          .mockRejectedValue(new Error('P1001')),
        insertAnswerIfAbsent,
      });
      await expect(
        service.answer(live.id, 'token', 0, { choice: 1 }),
      ).resolves.toStrictEqual({
        outcome: 'DUPLICATE',
        choice: 2,
        answeredAt: NOW.toISOString(),
      });
      expect(insertAnswerIfAbsent).toHaveBeenCalledTimes(1);
      expect(countAnswers).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });

    it('lỗi trước khi ghi (câu đã khoá) vẫn ném như cũ: không trả state thay cho lỗi', async () => {
      const { service, events, live, insertAnswerIfAbsent } =
        await teacherRoom(1);
      await expect(
        service.answer(live.id, 'token', 0, { choice: 1 }),
      ).rejects.toMatchObject({ code: 'ANSWER_LOCKED' });
      expect(insertAnswerIfAbsent).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('serverTime lấy trước mọi lượt đọc (NFR-09)', () => {
    // Phản hồi đọc trước một lần chuyển câu phải có serverTime nhỏ hơn tín hiệu của lần chuyển câu đó. Đồng hồ giả mỗi
    // lần gọi trả một mốc mới: serverTime phải là mốc ĐẦU TIÊN và mốc đó phải được lấy trước khi chạm repository.
    it.each(['TEACHER', 'AUTO'] as const)(
      'getMyState (%s): serverTime là mốc đọc đầu tiên, trước findParticipantByTokenHash và findSessionById',
      async (advanceMode) => {
        const clock = tickingClock();
        const { service, repo } = await setup(clock);
        repo.findSessionById.mockResolvedValue(
          session({
            status: 'RUNNING',
            advanceMode,
            questions: twoQuestions(),
            currentIndex: advanceMode === 'TEACHER' ? 0 : null,
            questionStartedAt: advanceMode === 'TEACHER' ? NOW : null,
          }),
        );
        const findParticipantByTokenHash = jest.fn().mockResolvedValue(
          participantRow({
            questionStartedAt: new Date(NOW.getTime() - 5000),
          }),
        );
        Object.assign(repo, { findParticipantByTokenHash });
        const state = await service.getMyState(session().id, 'token');
        expect(state.serverTime).toBe(NOW.toISOString());
        expect(state.question?.index).toBe(0);
        const stamped = clock.now.mock.invocationCallOrder[0];
        expect(stamped).toBeLessThan(
          findParticipantByTokenHash.mock.invocationCallOrder[0],
        );
        expect(stamped).toBeLessThan(
          repo.findSessionById.mock.invocationCallOrder[0],
        );
      },
    );

    it.each(['TEACHER', 'AUTO'] as const)(
      'getHostView (%s): serverTime là mốc đọc đầu tiên, trước mọi lượt đọc repository',
      async (advanceMode) => {
        const clock = tickingClock();
        const { service, repo } = await setup(clock);
        repo.findSessionById.mockResolvedValue(
          session({
            status: 'RUNNING',
            advanceMode,
            questions: twoQuestions(),
            currentIndex: advanceMode === 'TEACHER' ? 0 : null,
            questionStartedAt: advanceMode === 'TEACHER' ? NOW : null,
          }),
        );
        const reads = {
          countActiveParticipants: jest.fn().mockResolvedValue(2),
          countAnswers: jest.fn().mockResolvedValue(1),
          countUnfinished: jest.fn().mockResolvedValue(1),
          listActiveProgress: jest.fn().mockResolvedValue([]),
        };
        Object.assign(repo, reads);
        const view = await service.getHostView(HA, session().id);
        expect(view.serverTime).toBe(NOW.toISOString());
        const stamped = clock.now.mock.invocationCallOrder[0];
        const firstRead = Math.min(
          repo.findSessionById.mock.invocationCallOrder[0],
          ...Object.values(reads).flatMap(
            (read) => read.mock.invocationCallOrder,
          ),
        );
        expect(stamped).toBeLessThan(firstRead);
      },
    );
  });

  describe('getHostView: hai truy vấn đếm chạy song song', () => {
    it('TEACHER: đếm đáp án được gọi khi đếm người tham gia còn chưa trả về', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', currentIndex: 0, questionStartedAt: NOW }),
      );
      let release!: (count: number) => void;
      const countActiveParticipants = jest.fn(
        () =>
          new Promise<number>((resolve) => {
            release = resolve;
          }),
      );
      const countAnswers = jest.fn().mockResolvedValue(2);
      Object.assign(repo, { countActiveParticipants, countAnswers });
      const pending = service.getHostView(HA, session().id);
      await new Promise((resolve) => setImmediate(resolve));
      expect(countActiveParticipants).toHaveBeenCalledTimes(1);
      expect(countAnswers).toHaveBeenCalledWith(session().id, 0);
      release(3);
      await expect(pending).resolves.toMatchObject({
        participantCount: 3,
        answeredCount: 2,
      });
    });

    it('AUTO: answeredCount = số người chưa bị loại trừ số người chưa xong', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(
        session({ status: 'RUNNING', advanceMode: 'AUTO' }),
      );
      const countAnswers = jest.fn();
      Object.assign(repo, {
        listActiveProgress: jest.fn().mockResolvedValue([]),
        countActiveParticipants: jest.fn().mockResolvedValue(5),
        countUnfinished: jest.fn().mockResolvedValue(2),
        countAnswers,
      });
      await expect(
        service.getHostView(HA, session().id),
      ).resolves.toMatchObject({ participantCount: 5, answeredCount: 3 });
      expect(countAnswers).not.toHaveBeenCalled();
    });

    it('phòng chờ chưa có câu mở: answeredCount 0, không đếm đáp án', async () => {
      const { service, repo } = await setup();
      repo.findSessionById.mockResolvedValue(session());
      const countAnswers = jest.fn();
      Object.assign(repo, {
        countActiveParticipants: jest.fn().mockResolvedValue(4),
        countAnswers,
      });
      await expect(
        service.getHostView(HA, session().id),
      ).resolves.toMatchObject({ participantCount: 4, answeredCount: 0 });
      expect(countAnswers).not.toHaveBeenCalled();
    });
  });
});

describe('LiveService: ảnh trong câu hỏi (SCRUM-178, RB-155 đến RB-157, AC-90, AC-91)', () => {
  /** Câu 0: ảnh của câu và bốn ảnh lựa chọn, lựa chọn C (đáp án đúng) để trống chữ. Câu 2 không có ảnh. */
  const QUESTIONS: AnyQuestionSnapshot[] = [
    {
      text: 'Cây nào là cây AVL?',
      options: ['Cây A', 'Cây B', '', 'Cây D'],
      correctIndex: 2,
      image: { imageId: 'anh-0', alt: 'Bốn cây nhị phân' },
      optionImages: [
        { imageId: 'anh-0a', alt: 'Cây lệch trái' },
        { imageId: 'anh-0b', alt: '' },
        { imageId: 'anh-0c', alt: 'Cây cân bằng' },
        { imageId: 'anh-0d', alt: '' },
      ],
    },
    {
      type: 'MULTIPLE_CHOICE',
      text: 'Chọn các cấu trúc tuyến tính',
      options: ['Mảng', '', 'Danh sách', 'Đồ thị'],
      correctIndexes: [0, 2],
      optionImages: [null, { imageId: 'anh-1b', alt: 'Cây' }, null, null],
    },
    {
      text: 'Tìm kiếm trên cây AVL có n nút tốn bao nhiêu?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
    },
  ];
  const IDS = [
    ['anh-0', 'anh-0a', 'anh-0b', 'anh-0c', 'anh-0d'],
    ['anh-1b'],
    [],
  ];
  const view = (imageId: string, alt: string) => ({
    ...signedImage(imageId),
    alt,
  });
  /** Ảnh người chơi phải nhận ở từng câu, đúng vị trí. */
  const MEDIA = [
    {
      image: view('anh-0', 'Bốn cây nhị phân'),
      optionImages: [
        view('anh-0a', 'Cây lệch trái'),
        view('anh-0b', ''),
        view('anh-0c', 'Cây cân bằng'),
        view('anh-0d', ''),
      ],
    },
    { optionImages: [null, view('anh-1b', 'Cây'), null, null] },
  ];
  const PLAYER = [
    {
      index: 0,
      text: 'Cây nào là cây AVL?',
      options: ['Cây A', 'Cây B', '', 'Cây D'],
      ...MEDIA[0],
    },
    {
      index: 1,
      type: 'MULTIPLE_CHOICE',
      text: 'Chọn các cấu trúc tuyến tính',
      options: ['Mảng', '', 'Danh sách', 'Đồ thị'],
      ...MEDIA[1],
    },
    {
      index: 2,
      text: 'Tìm kiếm trên cây AVL có n nút tốn bao nhiêu?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    },
  ];
  const expectNoImageId = (value: unknown) =>
    expect(JSON.stringify(value)).not.toMatch(/imageId|anh-/);
  const ids = (images: ReturnType<typeof fakeImages>) =>
    images.resolve.mock.calls
      .map(([asked]) => asked)
      .filter((asked) => asked.length > 0);

  /** Phòng giả có trạng thái: ghi so sánh rồi mới đổi như repository thật, đọc lại thấy đúng bản vừa ghi. */
  async function room(
    patch: Partial<LiveSessionWithQuiz> = {},
    images: Pick<QuestionImagesService, 'resolve'> = fakeImages(),
  ) {
    const time = { now: NOW.getTime() };
    const ctx = await setup({ now: () => new Date(time.now) }, images);
    let live = session({
      questions: QUESTIONS as unknown as LiveSessionWithQuiz['questions'],
      ...patch,
    });
    let me = participantRow({
      questionStartedAt: live.advanceMode === 'AUTO' ? NOW : null,
    });
    const full = {
      findSessionById: jest.fn(async () => live),
      findParticipantByTokenHash: jest.fn(async () => me),
      countActiveParticipants: jest.fn().mockResolvedValue(2),
      countAnswers: jest.fn().mockResolvedValue(1),
      countUnfinished: jest.fn().mockResolvedValue(1),
      countTimedOut: jest.fn().mockResolvedValue(0),
      listActiveProgress: jest.fn().mockResolvedValue([]),
      updateLobbySettings: jest.fn().mockResolvedValue(true),
      startSession: jest.fn(async (_id: string, mode: string, at: Date) => {
        if (live.status !== 'WAITING') return false;
        live = {
          ...live,
          status: 'RUNNING',
          startedAt: at,
          ...(mode === 'TEACHER'
            ? { currentIndex: 0, questionStartedAt: at }
            : {}),
        };
        return true;
      }),
      openNextQuestion: jest.fn(async (_id: string, from: number, at: Date) => {
        if (live.status !== 'RUNNING' || live.currentIndex !== from)
          return false;
        live = { ...live, currentIndex: from + 1, questionStartedAt: at };
        return true;
      }),
      endSession: jest.fn(async (_id: string, _early: boolean, at: Date) => {
        live = { ...live, status: 'ENDED', endedAt: at };
        return true;
      }),
      insertAnswerIfAbsent: jest.fn(async (data: object) => {
        const answer = { ...data, hiddenAt: null } as never;
        me = { ...me, answers: [...me.answers, answer] };
        return { created: true, answer };
      }),
      moveParticipant: jest.fn(
        async (_id: string, _from: number, next: object) => {
          me = { ...me, ...next };
          return true;
        },
      ),
    };
    Object.assign(ctx.repo, full);
    return {
      ...ctx,
      full,
      time,
      id: live.id,
      set: (next: Partial<LiveSessionWithQuiz>) =>
        (live = { ...live, ...next }),
    };
  }
  const running = (currentIndex = 0): Partial<LiveSessionWithQuiz> => ({
    status: 'RUNNING',
    currentIndex,
    questionStartedAt: NOW,
    startedAt: NOW,
  });
  /** QuestionImagesService thật với repository và kho giả. */
  const realImages = (
    signedUrls: (paths: string[]) => Promise<Map<string, never>>,
  ) => {
    const repo = {
      create: jest.fn(),
      findFiles: jest.fn(
        async (asked: string[]) =>
          new Map(asked.map((id) => [id, imageFile(id)])),
      ),
    };
    const store = {
      signedUrls: jest.fn(signedUrls),
      unsignedUrl: (path: string) => `https://kho.test/${path}`,
    };
    const service = new QuestionImagesService(
      repo as never,
      store as unknown as QuestionImageStore,
      { now: () => NOW } as ClockService,
    );
    jest
      .spyOn((service as unknown as { logger: Logger }).logger, 'warn')
      .mockImplementation(() => undefined);
    return { service, repo, store };
  };
  const signAll = async (paths: string[]) =>
    new Map(
      paths.map((path) => [
        path,
        {
          url: `https://kho.test/${path}?chu-ky=1`,
          expiresAt: new Date(NOW.getTime() + 4 * 3_600_000),
        },
      ]),
    ) as unknown as Map<string, never>;

  describe('màn chủ phòng', () => {
    it('GET: câu đang mở có đủ ảnh đúng vị trí, chỉ lấy ảnh của câu đó; chưa khoá thì không có đáp án (TC-11)', async () => {
      const images = fakeImages();
      const { service, id } = await room(running(), images);
      const host = await service.getHostView(HA, id);
      expect(host.currentQuestion).toStrictEqual({
        ...PLAYER[0],
        correctIndex: null,
      });
      expect(ids(images)).toEqual([IDS[0]]);
      expectNoImageId(host);
    });

    it('sảnh chờ, chế độ tự động: không có câu chung nên không lấy ảnh nào', async () => {
      for (const patch of [
        {},
        { status: 'RUNNING' as const, advanceMode: 'AUTO' as const },
      ]) {
        const images = fakeImages();
        const { service, id } = await room(patch, images);
        expect((await service.getHostView(HA, id)).currentQuestion).toBeNull();
        expect(ids(images)).toEqual([]);
      }
    });

    it('đổi cài đặt, bắt đầu, chuyển câu, kết thúc: phản hồi có ảnh của câu đang hiện (TC-11)', async () => {
      const { service, id } = await room();
      await service.update(HA, id, { questionDuration: 60 });
      const started = await service.start(HA, id);
      expect(started.currentQuestion).toMatchObject(MEDIA[0]);
      const next = await service.nextQuestion(HA, id, { fromIndex: 0 });
      expect(next.currentQuestion).toMatchObject(MEDIA[1]);
      const ended = await service.end(HA, id);
      expect(ended).toMatchObject({
        status: 'ENDED',
        currentQuestion: MEDIA[1],
      });
      expectNoImageId([started, next, ended]);
    });

    it('serverTime vẫn là mốc trước khi ký ảnh (ADR-0016)', async () => {
      const images = fakeImages();
      const { service, id, time } = await room(running(), images);
      images.resolve.mockImplementation(async (asked) => {
        time.now += 2_000;
        return new Map(asked.map((i) => [i, signedImage(i)]));
      });
      expect((await service.getHostView(HA, id)).serverTime).toBe(
        NOW.toISOString(),
      );
      time.now = NOW.getTime();
      expect((await service.getMyState(id, 'token')).serverTime).toBe(
        NOW.toISOString(),
      );
    });

    it('thống kê câu cho chủ phòng không lấy ảnh', async () => {
      const images = fakeImages();
      const { service, id, repo } = await room(
        { ...running(), status: 'ENDED' },
        images,
      );
      Object.assign(repo, { listAnswers: jest.fn().mockResolvedValue([]) });
      const results = await service.questionResults(HA, id, 0);
      expect(results).not.toHaveProperty('image');
      expect(images.resolve).not.toHaveBeenCalled();
    });
  });

  describe('mở câu', () => {
    it.each(['TEACHER', 'AUTO'] as const)(
      'start (%s): tín hiệu cả phòng có đủ ảnh của câu 0, không có imageId hay đáp án (TC-11, TC-23)',
      async (advanceMode) => {
        const { service, id, events } = await room({ advanceMode });
        await service.start(HA, id);
        const signals = liveChanged(events);
        expect(signals.map((s) => s.reason)).toEqual(
          advanceMode === 'TEACHER'
            ? ['session.started', 'question.opened']
            : ['session.started'],
        );
        for (const signal of signals)
          expect(signal.state?.question).toStrictEqual(PLAYER[0]);
        expectNoImageId(signals);
        expect(JSON.stringify(signals)).not.toMatch(/correct/);
      },
    );

    it('nextQuestion: tín hiệu có ảnh của câu vừa mở; câu không ảnh giữ dạng cũ (TC-11, TC-16)', async () => {
      const { service, id, events } = await room(running());
      await service.nextQuestion(HA, id, { fromIndex: 0 });
      await service.nextQuestion(HA, id, { fromIndex: 1 });
      const signals = liveChanged(events);
      expect(signals.map((s) => s.state?.question)).toStrictEqual([
        PLAYER[1],
        PLAYER[2],
      ]);
      expectNoImageId(signals);
    });

    it('ký xong mới lấy mốc mở câu: thời gian ký không ăn vào giờ làm bài (start, nextQuestion)', async () => {
      const images = fakeImages();
      const { service, id, time, full, events } = await room({}, images);
      const slow = async (asked: readonly string[]) => {
        await new Promise((resolve) => setImmediate(resolve));
        if (asked.length > 0) time.now += 2_500;
        return new Map(asked.map((i) => [i, signedImage(i)]));
      };
      images.resolve.mockImplementationOnce(slow);
      await service.start(HA, id);
      const startedAt = new Date(NOW.getTime() + 2_500);
      expect(full.startSession).toHaveBeenCalledWith(id, 'TEACHER', startedAt);
      images.resolve.mockImplementationOnce(slow);
      await service.nextQuestion(HA, id, { fromIndex: 0 });
      const openedAt = new Date(NOW.getTime() + 5_000);
      expect(full.openNextQuestion).toHaveBeenCalledWith(id, 0, openedAt);
      expect(
        liveChanged(events).map((s) =>
          Date.parse(s.state?.questionEndsAt ?? ''),
        ),
      ).toEqual([
        startedAt.getTime() + 30_000,
        startedAt.getTime() + 30_000,
        openedAt.getTime() + 30_000,
      ]);
    });

    it('sai trạng thái, không có người, bấm lặp: không ký ảnh của câu chưa mở', async () => {
      const images = fakeImages();
      const lobby = await room({}, images);
      lobby.full.countActiveParticipants.mockResolvedValue(0);
      await expect(lobby.service.start(HA, lobby.id)).rejects.toMatchObject({
        code: 'LIVE_NO_PARTICIPANTS',
      });
      lobby.set({ status: 'ENDED' });
      await expect(lobby.service.start(HA, lobby.id)).rejects.toMatchObject({
        code: 'LIVE_ENDED',
      });
      await expect(
        lobby.service.nextQuestion(HA, lobby.id, { fromIndex: 0 }),
      ).rejects.toMatchObject({ code: 'LIVE_ENDED' });
      expect(images.resolve).not.toHaveBeenCalled();

      const stale = fakeImages();
      const live = await room(running(1), stale);
      await live.service.nextQuestion(HA, live.id, { fromIndex: 0 });
      expect(live.full.openNextQuestion).not.toHaveBeenCalled();
      expect(ids(stale)).toEqual([IDS[1]]);
    });

    it('hai lần bấm đồng thời trong lúc ký: chỉ chuyển một câu, một tín hiệu (AC-03)', async () => {
      const { service, id, events, full } = await room(running());
      const views = await Promise.all([
        service.nextQuestion(HA, id, { fromIndex: 0 }),
        service.nextQuestion(HA, id, { fromIndex: 0 }),
      ]);
      expect(views.map((v) => v.currentIndex)).toEqual([1, 1]);
      expect(full.openNextQuestion).toHaveBeenCalledTimes(2);
      expect(liveChanged(events)).toHaveLength(1);
    });

    it('hai lần bấm Bắt đầu đồng thời: một lần thành công, lần kia LIVE_ALREADY_STARTED', async () => {
      const { service, id, events } = await room();
      const results = await Promise.allSettled([
        service.start(HA, id),
        service.start(HA, id),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(results.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { code: 'LIVE_ALREADY_STARTED' },
      });
      expect(
        liveChanged(events).filter((s) => s.reason === 'session.started'),
      ).toHaveLength(1);
    });

    it('phiên đổi trong lúc ký: start theo cài đặt mới nhất, phòng vừa kết thúc thì LIVE_ENDED', async () => {
      const images = fakeImages();
      const live = await room({}, images);
      images.resolve.mockImplementationOnce(async (asked) => {
        live.set({ advanceMode: 'AUTO', questionDuration: 90 });
        return new Map(asked.map((i) => [i, signedImage(i)]));
      });
      await live.service.start(HA, live.id);
      expect(live.full.startSession).toHaveBeenCalledWith(live.id, 'AUTO', NOW);
      const signals = liveChanged(live.events);
      expect(signals.map((s) => s.reason)).toEqual(['session.started']);
      expect(signals[0].state?.questionEndsAt).toBe(
        new Date(NOW.getTime() + 90_000).toISOString(),
      );

      const late = fakeImages();
      const closed = await room({}, late);
      late.resolve.mockImplementationOnce(async () => {
        closed.set({ status: 'ENDED' });
        return new Map([['anh-0', signedImage('anh-0')]]);
      });
      await expect(closed.service.start(HA, closed.id)).rejects.toMatchObject({
        code: 'LIVE_ENDED',
      });
      expect(closed.full.startSession).not.toHaveBeenCalled();
    });

    it('kho ảnh lỗi: vẫn bắt đầu, chuyển câu được; ảnh còn mô tả và kích thước (TC-13)', async () => {
      const { service: images } = realImages(async () => {
        throw new Error('kho không phản hồi');
      });
      const { service, id, events } = await room({}, images);
      await service.start(HA, id);
      const host = await service.nextQuestion(HA, id, { fromIndex: 0 });
      expect(host.currentIndex).toBe(1);
      expect(liveChanged(events).at(-1)?.state?.question).toMatchObject({
        optionImages: [
          null,
          {
            url: 'https://kho.test/tep-1b.webp',
            urlExpiresAt: new Date(0).toISOString(),
            width: 1600,
            height: 900,
            alt: 'Cây',
          },
          null,
          null,
        ],
      });
    });

    it('kho ảnh treo: chuyển câu sau SIGN_TIMEOUT_MS, phản hồi không chờ kho thêm lần nữa (TC-13)', async () => {
      const { service: images, store } = realImages(
        () => new Promise(() => undefined),
      );
      const { service, id, full } = await room(running(), images);
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      try {
        const pending = service.nextQuestion(HA, id, { fromIndex: 0 });
        await jest.advanceTimersByTimeAsync(SIGN_TIMEOUT_MS - 1);
        expect(full.openNextQuestion).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);
        await expect(pending).resolves.toMatchObject({ currentIndex: 1 });
        expect(store.signedUrls).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it('kho ảnh treo: hai lượt đọc trạng thái chỉ chờ LIVE_READ_IMAGE_WAIT_MS, để đồng hồ của máy khách không lệch (NFR-09)', async () => {
    const { service: images } = realImages(() => new Promise(() => undefined));
    const { service, id } = await room(running(1), images);
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    try {
      for (const read of [
        () => service.getMyState(id, 'token'),
        () => service.getHostView(HA, id),
      ]) {
        const answered = jest.fn();
        const pending = read().then(answered);
        await jest.advanceTimersByTimeAsync(LIVE_READ_IMAGE_WAIT_MS);
        expect(answered).toHaveBeenCalledTimes(1);
        await pending;
      }
    } finally {
      jest.useRealTimers();
    }
  });

  describe('người chơi', () => {
    it('participants/me ở chế độ giáo viên: ảnh của câu đang mở, không có imageId (TC-11)', async () => {
      const images = fakeImages();
      const { service, id } = await room(running(1), images);
      const state = await service.getMyState(id, 'token');
      expect(state.question).toStrictEqual(PLAYER[1]);
      expect(ids(images)).toEqual([IDS[1]]);
      expectNoImageId(state);
    });

    it('120 lượt participants/me cùng lúc: một lượt đọc database, một lượt ký, cùng một URL (TC-12)', async () => {
      const { service: images, repo, store } = realImages(signAll);
      const { service, id } = await room(running(), images);
      const states = await Promise.all(
        Array.from({ length: 120 }, (_, i) =>
          service.getMyState(id, `token-${i}`),
        ),
      );
      expect(repo.findFiles).toHaveBeenCalledTimes(1);
      expect(store.signedUrls).toHaveBeenCalledTimes(1);
      for (const state of states)
        expect(state.question).toStrictEqual(PLAYER[0]);
    });

    it('trả lời ở chế độ giáo viên: state có ảnh của câu đang mở, gửi lặp cũng vậy (TC-11)', async () => {
      const images = fakeImages();
      const { service, id } = await room(running(), images);
      const first = await service.answer(id, 'token', 0, { choice: 2 });
      expect(first.outcome).toBe('ACCEPTED');
      expect(first.state?.question).toStrictEqual(PLAYER[0]);
      const again = await service.answer(id, 'token', 0, { choice: 1 });
      expect(again).toMatchObject({ outcome: 'DUPLICATE', choice: 2 });
      expect(again.state?.question).toStrictEqual(PLAYER[0]);
      expect(ids(images)).toEqual([IDS[0], IDS[0]]);
      expectNoImageId([first, again]);
    });

    it('ký ảnh chậm không giữ lại tín hiệu answer.received của chủ phòng', async () => {
      const images = fakeImages();
      const { service, id, events } = await room(running(), images);
      let release!: () => void;
      images.resolve.mockImplementationOnce(
        (asked) =>
          new Promise((resolve) => {
            release = () =>
              resolve(new Map(asked.map((i) => [i, signedImage(i)])));
          }),
      );
      const pending = service.answer(id, 'token', 0, { choice: 2 });
      await new Promise((resolve) => setImmediate(resolve));
      expect(liveChanged(events)).toEqual([
        expect.objectContaining({ reason: 'answer.received' }),
      ]);
      release();
      expect((await pending).state?.question).toStrictEqual(PLAYER[0]);
    });

    it('chế độ tự động: participants/me và câu kế tiếp trong phản hồi trả lời có ảnh, chỉ lấy ảnh câu đang hiện (TC-23)', async () => {
      const images = fakeImages();
      const { service, id } = await room(
        { status: 'RUNNING', advanceMode: 'AUTO', startedAt: NOW },
        images,
      );
      const state = await service.getMyState(id, 'token');
      expect(state.question).toStrictEqual(PLAYER[0]);
      const answered = await service.answer(id, 'token', 0, { choice: 2 });
      expect(answered.state?.question).toStrictEqual(PLAYER[1]);
      expect(ids(images)).toEqual([IDS[0], IDS[1]]);
      expectNoImageId([state, answered]);
    });

    it('chọn lựa chọn chỉ có ảnh (trống chữ) vẫn được nhận và chấm đúng', async () => {
      const { service, id, full } = await room(running());
      await service.answer(id, 'token', 0, { choice: 2 });
      expect(full.insertAnswerIfAbsent).toHaveBeenCalledWith(
        expect.objectContaining({ choice: 2, correct: true, points: 100 }),
      );
    });

    it('kết quả của tôi: ảnh ở câu một đáp án lẫn dạng khác, lấy một lượt; câu không ảnh giữ dạng cũ (TC-11, TC-16)', async () => {
      const images = fakeImages();
      const { service, id } = await room(
        { ...running(), status: 'ENDED' },
        images,
      );
      const result = await service.getMyResult(id, 'token');
      expect(result.items[0]).toMatchObject({
        options: ['Cây A', 'Cây B', '', 'Cây D'],
        correctIndex: 2,
        ...MEDIA[0],
      });
      expect(result.items[1]).toMatchObject({
        type: 'MULTIPLE_CHOICE',
        ...MEDIA[1],
      });
      expect(result.items[2]).not.toHaveProperty('image');
      expect(result.items[2]).not.toHaveProperty('optionImages');
      expect(ids(images)).toEqual([IDS.flat()]);
      expectNoImageId(result);
    });
  });

  describe('làm nóng đệm ở nền', () => {
    /** Quiz công khai của người khác, dạng hàng bảng questions. */
    const publicQuiz = () =>
      quiz({
        ownerId: OTHER.id,
        visibility: 'PUBLIC',
        questions: QUESTIONS.map((question, position) => {
          const { image, optionImages, ...rest } = question;
          return {
            position,
            type: 'SINGLE_CHOICE',
            details:
              'correctIndexes' in rest
                ? { correctIndexes: rest.correctIndexes }
                : null,
            media: image || optionImages ? { image, optionImages } : null,
            ...rest,
          };
        }) as unknown as QuizForSnapshot['questions'],
      });
    const creating = async (
      images: Pick<QuestionImagesService, 'resolve'>,
      source = publicQuiz(),
    ) => {
      const ctx = await setup(undefined, images);
      const createSession = jest.fn().mockResolvedValue(session());
      Object.assign(ctx.repo, {
        findQuizForSnapshot: jest.fn().mockResolvedValue(source),
        findWaitingOpenSession: jest.fn().mockResolvedValue(null),
        isPinInUse: jest.fn().mockResolvedValue(false),
        createSession,
      });
      return { ...ctx, createSession };
    };

    it('mở live từ quiz công khai của người khác: bản chụp giữ ảnh và lựa chọn trống chữ, đệm nạp đủ ảnh (TC-25)', async () => {
      const images = fakeImages();
      const { service, createSession } = await creating(images);
      await expect(
        service.create(HA, { quizId: quiz().id, kind: 'OPEN' }),
      ).resolves.toMatchObject({ resumed: false });
      expect(createSession.mock.calls[0][0].questions).toEqual(QUESTIONS);
      expect(ids(images)).toEqual([IDS.flat()]);
    });

    it('quiz không có ảnh: bản chụp không có khoá ảnh, không hỏi ảnh nào (TC-16)', async () => {
      const images = fakeImages();
      const { service, createSession } = await creating(images, quiz());
      await service.create(HA, { quizId: quiz().id, kind: 'OPEN' });
      expect(createSession.mock.calls[0][0].questions).toStrictEqual([
        { text: 'Câu 1?', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
      ]);
      expect(ids(images)).toEqual([]);
    });

    it('tạo phiên không chờ kho ảnh, lỗi ở nền được bắt', async () => {
      const waiting = await creating({
        resolve: jest.fn(() => new Promise<never>(() => undefined)),
      });
      await expect(
        waiting.service.create(HA, { quizId: quiz().id, kind: 'OPEN' }),
      ).resolves.toMatchObject({ resumed: false });

      // Không ai bắt thì Node dừng cả tiến trình test ở vòng lặp sự kiện kế tiếp.
      const failing = jest.fn(async () => {
        throw new Error('kho lỗi');
      });
      const broken = await creating({ resolve: failing });
      await expect(
        broken.service.create(HA, { quizId: quiz().id, kind: 'OPEN' }),
      ).resolves.toMatchObject({ resumed: false });
      await new Promise((resolve) => setImmediate(resolve));
      expect(failing).toHaveBeenCalledTimes(1);
    });

    it('bắt đầu: ký câu 0 trước, sau khi ghi mới nạp ảnh cả bản chụp và không chờ', async () => {
      const images = fakeImages();
      const { service, id, full } = await room({}, images);
      images.resolve.mockImplementation((asked) =>
        asked.length > 5
          ? new Promise(() => undefined)
          : Promise.resolve(new Map(asked.map((i) => [i, signedImage(i)]))),
      );
      await expect(service.start(HA, id)).resolves.toMatchObject({
        status: 'RUNNING',
      });
      expect(ids(images)[0]).toEqual(IDS[0]);
      const warmed = images.resolve.mock.calls.findIndex(
        ([asked]) => asked.length === IDS.flat().length,
      );
      expect(warmed).toBeGreaterThan(0);
      expect(images.resolve.mock.invocationCallOrder[warmed]).toBeGreaterThan(
        full.startSession.mock.invocationCallOrder[0],
      );
    });
  });
});
