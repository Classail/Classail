import { Test } from '@nestjs/testing';
import { POINTS_PER_CORRECT, type QuestionSnapshot } from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { hashToken } from '../../common/auth/participant-token.decorator';
import type {
  AssignmentStatus,
  AttemptStatus,
} from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { QuestionImagesService } from '../question-images/question-images.service';
import { toCsv, toQuestionStat } from './reports.mapper';
import { ReportsPolicy } from './reports.policy';
import { ReportsPrismaRepository } from './reports.prisma-repository';
import {
  REPORTS_REPOSITORY,
  type AssignmentActivityRecord,
  type AssignmentWithResults,
  type HistoryAttemptRecord,
  type HistoryLiveRecord,
  type LiveActivityRecord,
  type LiveParticipantWithAnswers,
  type LiveSessionWithResults,
  type ReportsRepository,
} from './reports.repository';
import { defaultScorer, rankRows, ReportsService } from './reports.service';

// Unit test service: repository là đối tượng giả (jest.fn), policy thật, giờ cố định; không cần database.
// Mỗi ca bám một quy tắc BRD (RB-16, RB-17, RB-18, RB-19, RB-28, RB-29, RB-30) hoặc tiêu chí AC-07/AC-12/AC-14.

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
const CREATED = new Date('2026-11-07T07:00:00.000Z');
const ENDED = new Date('2026-11-07T07:30:00.000Z');
const SESSION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ASSIGNMENT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OPTIONS: [string, string, string, string] = ['A', 'B', 'C', 'D'];

const QUESTIONS: QuestionSnapshot[] = [
  { text: 'Câu 1', options: OPTIONS, correctIndex: 0 },
  { text: 'Câu 2', options: OPTIONS, correctIndex: 1 },
  { text: 'Câu 3', options: OPTIONS, correctIndex: 2 },
  { text: 'Câu 4', options: OPTIONS, correctIndex: 3 },
  { text: 'Câu 5', options: OPTIONS, correctIndex: 0 },
];

const TEN_QUESTIONS: QuestionSnapshot[] = Array.from(
  { length: 10 },
  (_, index) => ({
    text: `Câu ${index + 1}`,
    options: OPTIONS,
    correctIndex: 0,
  }),
);

const ALL_CORRECT = [0, 1, 2, 3, 0];
const ALL_WRONG = [1, 0, 0, 0, 1];
const DEFAULT_AVATAR = { skin: 'cat', color: 'blue', accessory: 'none' };

let sequence = 0;

function liveAnswers(
  participantId: string,
  choices: readonly (number | null)[],
  questions: readonly QuestionSnapshot[] = QUESTIONS,
) {
  return choices.flatMap((choice, questionIndex) =>
    choice === null || choice === undefined
      ? []
      : [
          {
            participantId,
            questionIndex,
            choice,
            response: null,
            hiddenAt: null,
            correct: choice === questions[questionIndex]?.correctIndex,
            points: choice === questions[questionIndex]?.correctIndex ? 100 : 0,
            answeredAt: NOW,
          },
        ],
  );
}

function participant(
  overrides: {
    id?: string;
    name?: string;
    choices?: readonly (number | null)[];
    questions?: readonly QuestionSnapshot[];
    accountId?: string | null;
    kickedAt?: Date | null;
    tokenHash?: string;
    joinedAt?: Date;
    finishedAt?: Date | null;
  } = {},
): LiveParticipantWithAnswers {
  const id = overrides.id ?? `participant-${++sequence}`;
  return {
    id,
    sessionId: SESSION_ID,
    accountId: overrides.accountId ?? null,
    name: overrides.name ?? `Người chơi ${id}`,
    avatar: DEFAULT_AVATAR as LiveParticipantWithAnswers['avatar'],
    tokenHash: overrides.tokenHash ?? `token-hash-${id}`,
    formAnswers: null,
    identifierValue: null,
    linkedAccountId: null,
    linkedAt: null,
    linkedManually: false,
    rejoinAllowedAt: null,
    linkedStudentId: null,
    matchIgnored: false,
    joinedAt: overrides.joinedAt ?? NOW,
    kickedAt: overrides.kickedAt ?? null,
    currentIndex: 0,
    questionStartedAt: null,
    finishedAt: overrides.finishedAt ?? null,
    answers: liveAnswers(
      id,
      overrides.choices ?? [],
      overrides.questions ?? QUESTIONS,
    ),
  };
}

function session(
  overrides: Partial<LiveSessionWithResults> = {},
): LiveSessionWithResults {
  return {
    speedScoring: false,
    themeChoice: 'AUTO',
    id: SESSION_ID,
    ownerId: HA.id,
    quizId: 'quiz-1',
    classId: null,
    joinForm: null,
    title: 'Cấu trúc dữ liệu',
    kind: 'OPEN',
    advanceMode: 'TEACHER',
    questionDuration: 30,
    pin: '123456',
    status: 'ENDED',
    hideAvatars: false,
    questions: QUESTIONS as unknown as LiveSessionWithResults['questions'],
    currentIndex: 4,
    questionStartedAt: null,
    createdAt: CREATED,
    startedAt: CREATED,
    endedAt: ENDED,
    endedEarly: false,
    quiz: { title: 'Cấu trúc dữ liệu' },
    classroom: null,
    participants: [],
    ...overrides,
  };
}

function liveActivity(
  overrides: Partial<LiveActivityRecord> = {},
): LiveActivityRecord {
  return {
    ...session(),
    quiz: { title: 'Cấu trúc dữ liệu' },
    classroom: { name: 'CSC10004 · Nhóm 2' },
    _count: { participants: 5 },
    ...overrides,
  };
}

function attempt(overrides: {
  id?: string;
  accountId: string;
  accountName?: string;
  status?: AttemptStatus;
  choices?: readonly (number | null)[];
  questions?: readonly QuestionSnapshot[];
  startedAt?: Date;
  submittedAt?: Date | null;
  closedAt?: Date | null;
}) {
  const id = overrides.id ?? `attempt-${++sequence}`;
  const status = overrides.status ?? 'SUBMITTED';
  return {
    id,
    assignmentId: ASSIGNMENT_ID,
    accountId: overrides.accountId,
    status,
    currentIndex: 0,
    version: 1,
    startedAt: overrides.startedAt ?? NOW,
    submittedAt: overrides.submittedAt ?? (status === 'SUBMITTED' ? NOW : null),
    closedAt: overrides.closedAt ?? (status === 'AUTO_CLOSED' ? NOW : null),
    deadlineAt: null,
    closeReason: null,
    violationCount: 0,
    answers: liveAnswers(
      id,
      overrides.choices ?? [],
      overrides.questions ?? QUESTIONS,
    ).map((answer) => ({
      attemptId: id,
      questionIndex: answer.questionIndex,
      choice: answer.choice,
      response: null,
      updatedAt: NOW,
    })),
    account: { name: overrides.accountName ?? 'Tài khoản' },
  };
}

function assignment(
  overrides: Partial<AssignmentWithResults> = {},
): AssignmentWithResults {
  return {
    timeLimitMinutes: null,
    antiCheat: null,
    id: ASSIGNMENT_ID,
    ownerId: HA.id,
    quizId: 'quiz-1',
    classId: null,
    title: 'Bài tập tuần 10',
    questions: QUESTIONS as unknown as AssignmentWithResults['questions'],
    status: 'OPEN',
    openedAt: CREATED,
    closedAt: null,
    classroom: { name: 'CSC10004 · Nhóm 2', orgId: 'org-1' },
    recipients: [],
    attempts: [],
    ...overrides,
  };
}

function assignmentActivity(
  overrides: Partial<AssignmentActivityRecord> = {},
): AssignmentActivityRecord {
  return {
    ...assignment(),
    classroom: { name: 'CSC10004 · Nhóm 2' },
    _count: { attempts: 3 },
    ...overrides,
  };
}

function historyAttempt(
  overrides: {
    id?: string;
    attemptStatus?: AttemptStatus;
    assignmentStatus?: AssignmentStatus;
    choices?: readonly (number | null)[];
    startedAt?: Date;
  } = {},
): HistoryAttemptRecord {
  const assignmentStatus = overrides.assignmentStatus ?? 'CLOSED';
  const base = attempt({
    id: overrides.id,
    accountId: HA.id,
    status: overrides.attemptStatus ?? 'SUBMITTED',
    choices: overrides.choices ?? ALL_CORRECT,
    startedAt: overrides.startedAt,
    closedAt: assignmentStatus === 'CLOSED' ? ENDED : null,
  });
  return {
    ...base,
    assignment: {
      id: ASSIGNMENT_ID,
      title: 'Bài tập tuần 10',
      questions: QUESTIONS as never,
      status: assignmentStatus,
      closedAt: assignmentStatus === 'CLOSED' ? ENDED : null,
      classroom: { name: 'CSC10004 · Nhóm 2' },
    },
  };
}

function historyLive(
  overrides: {
    id?: string;
    choices?: readonly (number | null)[];
    joinedAt?: Date;
    endedAt?: Date | null;
  } = {},
): HistoryLiveRecord {
  const base = participant({
    id: overrides.id,
    accountId: HA.id,
    choices: overrides.choices ?? ALL_CORRECT,
    joinedAt: overrides.joinedAt,
  });
  return {
    ...base,
    session: {
      id: SESSION_ID,
      title: 'Cấu trúc dữ liệu',
      questions: QUESTIONS as never,
      status: 'ENDED',
      endedAt: overrides.endedAt ?? ENDED,
      quiz: { title: 'Cấu trúc dữ liệu' },
      classroom: { name: 'CSC10004 · Nhóm 2' },
    },
  };
}

/** Kết quả đổi imageId thành URL của QuestionImagesService giả: mỗi ảnh một URL riêng để kiểm đúng vị trí. */
const resolvedImage = (id: string) => ({
  url: `https://anh.test/${id}.webp?token=ky`,
  urlExpiresAt: '2026-11-07T12:00:00.000Z',
  width: 1600,
  height: 900,
});

async function setup() {
  const repo: jest.Mocked<ReportsRepository> = {
    listActivitiesByOwner: jest.fn(),
    findLiveWithResults: jest.fn(),
    findAssignmentWithResults: jest.fn(),
    listHistoryByAccount: jest.fn(),
  };
  const images = {
    resolve: jest.fn(
      async (ids: readonly string[]) =>
        new Map(ids.map((id) => [id, resolvedImage(id)])),
    ),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ReportsService,
      ReportsPolicy,
      { provide: REPORTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: QuestionImagesService, useValue: images },
    ],
  }).compile();
  return {
    service: moduleRef.get(ReportsService),
    policy: moduleRef.get(ReportsPolicy),
    repo,
    images,
  };
}

describe('ReportsService', () => {
  describe('snapshot title (RB-04, AC-08)', () => {
    const title = 'CSC10004 HCMUS — Phiên bản A';
    const revisedTitle = 'CSC10004 HCMUS — Phiên bản B';

    it('giữ tên hoạt động live và bài giao sau khi quiz nguồn đổi tên', async () => {
      const { service, repo } = await setup();
      const live = liveActivity({ title, quiz: { title } });
      const given = assignmentActivity({ title });
      repo.listActivitiesByOwner.mockResolvedValue({
        items: [
          { type: 'LIVE', live },
          { type: 'ASSIGNMENT', assignment: given },
        ],
        total: 2,
      });
      const before = await service.listActivities(HA, {});
      live.quiz.title = revisedTitle;
      const after = await service.listActivities(HA, {});
      expect(before.data.map((item) => item.title)).toEqual([title, title]);
      expect(after).toEqual(before);
    });

    it('giữ báo cáo live cũ gồm tên, câu hỏi và điểm sau đổi tên quiz nguồn', async () => {
      const { service, repo } = await setup();
      const live = session({
        title,
        quiz: { title },
        participants: [participant({ choices: ALL_CORRECT })],
      });
      repo.findLiveWithResults.mockResolvedValue(live);
      const before = await service.getLiveReport(HA, SESSION_ID);
      live.quiz.title = revisedTitle;
      const after = await service.getLiveReport(HA, SESSION_ID);
      expect(before.title).toBe(title);
      expect(after).toEqual(before);
      expect(after.participants[0]).toMatchObject({
        score: 500,
        accuracy: 100,
      });
    });

    it('giữ tên và kết quả lịch sử live cùng bài giao khi quiz nguồn đổi tên', async () => {
      const { service, repo } = await setup();
      const live = historyLive();
      Object.assign(live.session, { title });
      live.session.quiz.title = title;
      const given = historyAttempt();
      given.assignment.title = title;
      repo.listHistoryByAccount.mockResolvedValue({
        items: [
          { type: 'LIVE', participation: live },
          { type: 'ASSIGNMENT', attempt: given },
        ],
        total: 2,
      });
      const before = await service.listHistory(HA, {});
      live.session.quiz.title = revisedTitle;
      const after = await service.listHistory(HA, {});
      expect(before.data.map((item) => item.title)).toEqual([title, title]);
      expect(after).toEqual(before);
      expect(after.data[0]).toMatchObject({ score: 500, questionCount: 5 });
    });
  });

  describe('khung mô-đun', () => {
    it('dựng được service với repository giả, policy thật và giờ cố định', async () => {
      const { service } = await setup();
      expect(service).toBeInstanceOf(ReportsService);
    });

    it('cách chấm mặc định cho 100 điểm mỗi câu đúng (RB-17)', () => {
      expect(defaultScorer.pointsPerCorrect).toBe(POINTS_PER_CORRECT);
      expect(defaultScorer.pointsPerCorrect).toBe(100);
    });

    it('chỉ chủ hoạt động xem báo cáo, người khác bị NOT_OWNER (RB-19)', async () => {
      const { policy } = await setup();
      expect(() => policy.assertOwner(HA, { ownerId: HA.id })).not.toThrow();
      expect(() => policy.assertOwner(OTHER, { ownerId: HA.id })).toThrow(
        expect.objectContaining({ code: 'NOT_OWNER' }),
      );
    });
  });

  describe('defaultScorer và rankRows', () => {
    it('AC-07: 5 câu, 3 đúng, 1 sai, 1 trống → 300 điểm, 60%, sai và trống tách riêng (RB-17, RB-18)', () => {
      const score = defaultScorer.score(QUESTIONS, [0, 1, 2, 0, null]);

      expect(score).toEqual({
        total: 5,
        correct: 3,
        wrong: 1,
        blank: 1,
        points: 300,
        accuracy: 60,
      });
    });

    it('độ chính xác làm tròn 2 chữ số: 2/3 câu đúng → 66.67 (RB-17)', () => {
      const score = defaultScorer.score(QUESTIONS.slice(0, 3), [0, 1, 0]);

      expect(score.correct).toBe(2);
      expect(score.wrong).toBe(1);
      expect(score.accuracy).toBe(66.67);
    });

    it('thiếu phần tử hoặc null trong choices tính là trống', () => {
      const score = defaultScorer.score(QUESTIONS, [0]);

      expect(score.correct).toBe(1);
      expect(score.wrong).toBe(0);
      expect(score.blank).toBe(4);

      const withUndefined = defaultScorer.score(QUESTIONS, [
        0,
        undefined,
        null,
      ]);
      expect(withUndefined.correct).toBe(1);
      expect(withUndefined.blank).toBe(4);
    });

    it('quiz 0 câu cho độ chính xác 0, không chia cho 0', () => {
      const score = defaultScorer.score([], []);

      expect(score).toEqual({
        total: 0,
        correct: 0,
        wrong: 0,
        blank: 0,
        points: 0,
        accuracy: 0,
      });
      expect(Number.isNaN(score.accuracy)).toBe(false);
    });

    it('rankRows: điểm 200, 300, 300 → hạng 1, 1, 3; không dùng thời gian phá hoà (RB-28)', () => {
      const ranked = rankRows([
        { id: 'thap', score: 200 },
        { id: 'som', score: 300 },
        { id: 'muon', score: 300 },
      ]);

      expect(ranked.map((row) => row.id)).toEqual(['som', 'muon', 'thap']);
      expect(ranked.map((row) => row.rank)).toEqual([1, 1, 3]);
    });
  });

  describe('listActivities (T-10)', () => {
    it('chỉ lấy hoạt động của người gọi, live và bài giao trộn chung, mới nhất trước (RB-19)', async () => {
      const { service, repo } = await setup();
      const live = liveActivity({
        id: 'live-1',
        createdAt: new Date('2026-11-07T09:00:00.000Z'),
      });
      const given = assignmentActivity({
        id: 'assignment-1',
        openedAt: new Date('2026-11-07T08:00:00.000Z'),
      });
      repo.listActivitiesByOwner.mockResolvedValue({
        items: [
          { type: 'LIVE', live },
          { type: 'ASSIGNMENT', assignment: given },
        ],
        total: 2,
      });

      const result = await service.listActivities(HA, {});

      expect(repo.listActivitiesByOwner).toHaveBeenCalledWith(
        expect.objectContaining({ ownerId: HA.id, skip: 0, take: 20 }),
      );
      expect(result.data.map((item) => item.id)).toEqual([
        'live-1',
        'assignment-1',
      ]);
      expect(result.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    });

    it('lọc type LIVE hoặc ASSIGNMENT, tìm theo tên, phân trang', async () => {
      const { service, repo } = await setup();
      repo.listActivitiesByOwner.mockResolvedValue({ items: [], total: 0 });

      const result = await service.listActivities(HA, {
        type: 'LIVE',
        q: 'AVL',
        page: 2,
        pageSize: 5,
      });

      expect(repo.listActivitiesByOwner).toHaveBeenCalledWith({
        ownerId: HA.id,
        type: 'LIVE',
        q: 'AVL',
        skip: 5,
        take: 5,
      });
      expect(result.meta).toEqual({ page: 2, pageSize: 5, total: 0 });
    });

    it('lọc theo một nhóm vẫn giới hạn ở hoạt động của người gọi (RB-19)', async () => {
      const { service, repo } = await setup();
      repo.listActivitiesByOwner.mockResolvedValue({ items: [], total: 0 });

      await service.listActivities(HA, { classId: 'class-1' });

      expect(repo.listActivitiesByOwner).toHaveBeenCalledWith(
        expect.objectContaining({ ownerId: HA.id, classId: 'class-1' }),
      );
    });

    it('live kèm advanceMode, bài giao advanceMode null (BR-TEA-08)', async () => {
      const { service, repo } = await setup();
      repo.listActivitiesByOwner.mockResolvedValue({
        items: [
          { type: 'LIVE', live: liveActivity({ advanceMode: 'AUTO' }) },
          {
            type: 'ASSIGNMENT',
            assignment: assignmentActivity({ id: 'assignment-1' }),
          },
        ],
        total: 2,
      });

      const result = await service.listActivities(HA, {});

      expect(result.data[0].advanceMode).toBe('AUTO');
      expect(result.data[1].advanceMode).toBeNull();
    });

    it('participantCount: live đếm người chưa bị mời ra, bài giao đếm lượt đã chốt (RB-30)', async () => {
      const { service, repo } = await setup();
      const live = liveActivity({ _count: { participants: 4 } });
      const given = assignmentActivity({ _count: { attempts: 3 } });
      (given._count as { attempts: number; recipients?: number }).recipients =
        30;
      repo.listActivitiesByOwner.mockResolvedValue({
        items: [
          { type: 'LIVE', live },
          { type: 'ASSIGNMENT', assignment: given },
        ],
        total: 2,
      });

      const result = await service.listActivities(HA, {});

      expect(result.data[0].participantCount).toBe(4);
      expect(result.data[0].recipientCount).toBeNull();
      expect(result.data[1].participantCount).toBe(3);
      expect(result.data[1].recipientCount).toBe(30);
    });
  });

  describe('getLeaderboard (T-07, G-05)', () => {
    it('trả LIVE_NOT_FOUND khi không có phiên', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(null);

      await expect(
        service.getLeaderboard(HA, SESSION_ID),
      ).rejects.toMatchObject({ code: 'LIVE_NOT_FOUND' });
    });

    it('phiên chưa ENDED thì LIVE_NOT_ENDED (RB-16, RB-28)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({ status: 'RUNNING', participants: [participant()] }),
      );

      await expect(
        service.getLeaderboard(HA, SESSION_ID),
      ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
    });

    it('chủ phiên thấy toàn bộ bảng, me null (RB-29)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({ id: 'p1', choices: ALL_CORRECT }),
            participant({ id: 'p2', choices: [0, 1, 2, null, null] }),
            participant({ id: 'p3', choices: [] }),
          ],
        }),
      );

      const result = await service.getLeaderboard(HA, SESSION_ID);

      expect(result.total).toBe(3);
      expect(result.me).toBeNull();
      expect(result.rows.map((row) => row.score)).toEqual([500, 300, 0]);
      expect(result.rows.map((row) => row.rank)).toEqual([1, 2, 3]);
    });

    it('người chơi gửi X-Participant-Token thấy top 10 và dòng của mình dù ngoài top 10 (RB-29, AC-14)', async () => {
      const { service, repo } = await setup();
      const leaders = Array.from({ length: 12 }, (_, index) =>
        participant({
          id: `leader-${index}`,
          name: `Dẫn đầu ${index + 1}`,
          choices: ALL_CORRECT,
        }),
      );
      const me = participant({
        id: 'me',
        name: 'Người hạng chót',
        choices: ALL_WRONG,
        tokenHash: hashToken('token-cua-toi'),
      });
      repo.findLiveWithResults.mockResolvedValue(
        session({ participants: [...leaders, me] }),
      );

      const result = await service.getLeaderboard(
        undefined,
        SESSION_ID,
        'token-cua-toi',
      );

      expect(result.rows).toHaveLength(10);
      expect(result.total).toBe(13);
      expect(result.me).not.toBeNull();
      expect(result.me?.participantId).toBe('me');
      expect(result.me?.rank).toBe(13);
      expect(result.rows.some((row) => row.participantId === 'me')).toBe(false);
    });

    it('nhận người chơi bằng tài khoản đã vào phòng khi không gửi token', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({
              id: 'p-account',
              accountId: OTHER.id,
              choices: ALL_CORRECT,
            }),
          ],
        }),
      );

      const result = await service.getLeaderboard(OTHER, SESSION_ID);

      expect(result.me?.participantId).toBe('p-account');
      expect(result.me?.score).toBe(500);
    });

    it('không token, không đăng nhập: UNAUTHENTICATED', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({ participants: [participant()] }),
      );

      await expect(
        service.getLeaderboard(undefined, SESSION_ID),
      ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    });

    it('token sai hoặc người ngoài phiên: PARTICIPANT_NOT_FOUND (RB-29)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({ participants: [participant({ id: 'p1' })] }),
      );

      await expect(
        service.getLeaderboard(undefined, SESSION_ID, 'token-sai'),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_NOT_FOUND' });
      await expect(
        service.getLeaderboard(OTHER, SESSION_ID),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_NOT_FOUND' });
    });

    it('người bị mời ra: PARTICIPANT_KICKED, không có trong bảng', async () => {
      const { service, repo } = await setup();
      const kicked = participant({
        id: 'kicked',
        kickedAt: NOW,
        tokenHash: hashToken('token-bi-kick'),
        choices: ALL_CORRECT,
      });
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [participant({ id: 'p1' }), kicked],
        }),
      );

      await expect(
        service.getLeaderboard(undefined, SESSION_ID, 'token-bi-kick'),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_KICKED' });

      const hostView = await service.getLeaderboard(HA, SESSION_ID);
      expect(hostView.rows.map((row) => row.participantId)).not.toContain(
        'kicked',
      );
      expect(hostView.total).toBe(1);
    });

    it('đồng điểm đồng hạng 1, 1, 3; không dùng thời gian phá hoà (RB-28, AC-14)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({ id: 'nhanh', choices: [0, 1, 2, null, null] }),
            participant({ id: 'cham', choices: [0, 1, 2, null, null] }),
            participant({ id: 'thap', choices: [0, 1, null, null, null] }),
          ],
        }),
      );

      const result = await service.getLeaderboard(HA, SESSION_ID);

      expect(result.rows.map((row) => row.participantId)).toEqual([
        'nhanh',
        'cham',
        'thap',
      ]);
      expect(result.rows.map((row) => row.rank)).toEqual([1, 1, 3]);
    });

    it('chủ phiên không thấy email; giữ tên trùng và ẩn avatar khi bật cờ (RB-29, RB-42)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          hideAvatars: true,
          participants: [
            participant({ id: 'p1', name: 'Trần Minh', choices: ALL_CORRECT }),
            participant({
              id: 'p2',
              name: 'Trần Minh (2)',
              choices: ALL_CORRECT,
            }),
          ],
        }),
      );

      const result = await service.getLeaderboard(HA, SESSION_ID);

      expect(result.rows.map((row) => row.name)).toEqual([
        'Trần Minh',
        'Trần Minh (2)',
      ]);
      for (const row of result.rows) {
        expect(row).not.toHaveProperty('email');
        expect(row.avatar).toBeNull();
      }
    });
  });

  describe('SCRUM-187: avatar theo người xem', () => {
    it('người chơi dùng token vẫn thấy nhân vật khi host bật ẩn (RB-42)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          hideAvatars: true,
          participants: [
            participant({
              id: 'minh',
              tokenHash: hashToken('token-minh'),
              choices: ALL_CORRECT,
            }),
            participant({ id: 'trang', choices: ALL_WRONG }),
          ],
        }),
      );

      const result = await service.getLeaderboard(
        undefined,
        SESSION_ID,
        'token-minh',
      );

      expect(result.rows.map((row) => row.avatar)).toEqual([
        DEFAULT_AVATAR,
        DEFAULT_AVATAR,
      ]);
      expect(result.me?.avatar).toEqual(DEFAULT_AVATAR);
    });

    it('người chơi dùng tài khoản vẫn thấy nhân vật khi host bật ẩn', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          hideAvatars: true,
          participants: [participant({ accountId: OTHER.id })],
        }),
      );

      const result = await service.getLeaderboard(OTHER, SESSION_ID);

      expect(result.rows[0].avatar).toEqual(DEFAULT_AVATAR);
      expect(result.me?.avatar).toEqual(DEFAULT_AVATAR);
    });

    it.each([true, false])(
      'chủ phiên xem đủ bảng, ẩn nhân vật theo cờ %s',
      async (hideAvatars) => {
        const { service, repo } = await setup();
        repo.findLiveWithResults.mockResolvedValue(
          session({
            hideAvatars,
            participants: Array.from({ length: 13 }, () => participant()),
          }),
        );

        const result = await service.getLeaderboard(HA, SESSION_ID);

        expect(result.rows).toHaveLength(13);
        expect(result.me).toBeNull();
        expect(result.rows.map((row) => row.avatar)).toEqual(
          Array(13).fill(hideAvatars ? null : DEFAULT_AVATAR),
        );
      },
    );

    it.each(['token', 'account'] as const)(
      'người chơi dùng %s giữ nhân vật khi không bật ẩn',
      async (auth) => {
        const { service, repo } = await setup();
        repo.findLiveWithResults.mockResolvedValue(
          session({
            hideAvatars: false,
            participants: [
              participant({
                accountId: OTHER.id,
                tokenHash: hashToken('token-minh'),
              }),
            ],
          }),
        );

        const result = await service.getLeaderboard(
          auth === 'account' ? OTHER : undefined,
          SESSION_ID,
          auth === 'token' ? 'token-minh' : undefined,
        );

        expect(result.rows[0].avatar).toEqual(DEFAULT_AVATAR);
        expect(result.me?.avatar).toEqual(DEFAULT_AVATAR);
      },
    );

    it('giữ nhân vật của người hạng 13 ngoài top 10 khi host bật ẩn', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          hideAvatars: true,
          participants: [
            ...Array.from({ length: 12 }, () =>
              participant({ choices: ALL_CORRECT }),
            ),
            participant({
              id: 'minh',
              choices: ALL_WRONG,
              tokenHash: hashToken('token-minh'),
            }),
          ],
        }),
      );

      const result = await service.getLeaderboard(
        undefined,
        SESSION_ID,
        'token-minh',
      );

      expect(result.rows).toHaveLength(10);
      expect(result.total).toBe(13);
      expect(result.rows.some((row) => row.participantId === 'minh')).toBe(
        false,
      );
      expect(result.me).toMatchObject({
        participantId: 'minh',
        rank: 13,
        score: 0,
        avatar: DEFAULT_AVATAR,
      });
    });

    it.each([true, false])(
      'người chơi có avatar null không được tự gán nhân vật khi cờ là %s',
      async (hideAvatars) => {
        const { service, repo } = await setup();
        const minh = participant({ tokenHash: hashToken('token-minh') });
        minh.avatar = null;
        repo.findLiveWithResults.mockResolvedValue(
          session({ hideAvatars, participants: [minh] }),
        );

        const result = await service.getLeaderboard(
          undefined,
          SESSION_ID,
          'token-minh',
        );

        expect(result.rows[0].avatar).toBeNull();
        expect(result.me?.avatar).toBeNull();
      },
    );

    it('host đọc trước không làm mất nhân vật hoặc đổi điểm, hạng của người chơi', async () => {
      const { service, repo } = await setup();
      const live = session({
        hideAvatars: true,
        participants: [
          participant({
            id: 'minh',
            name: 'Trần Minh',
            tokenHash: hashToken('token-minh'),
            choices: ALL_CORRECT,
          }),
        ],
      });
      const before = structuredClone(live);
      repo.findLiveWithResults.mockResolvedValue(live);

      const host = await service.getLeaderboard(HA, SESSION_ID);
      const player = await service.getLeaderboard(
        undefined,
        SESSION_ID,
        'token-minh',
      );

      expect(host.rows[0]).toEqual({
        participantId: 'minh',
        name: 'Trần Minh',
        rank: 1,
        score: 500,
        correctCount: 5,
        avatar: null,
      });
      expect(player.me).toEqual({ ...host.rows[0], avatar: DEFAULT_AVATAR });
      expect(player.rows[0]).toEqual(player.me);
      expect(live).toEqual(before);
    });
  });

  describe('SCRUM-48: biên quyền và top 10', () => {
    it.each(['WAITING', 'RUNNING'] as const)(
      '%s không công bố cho cả host và người chơi hợp lệ',
      async (status) => {
        const { service, repo } = await setup();
        repo.findLiveWithResults.mockResolvedValue(
          session({
            status,
            participants: [participant({ tokenHash: hashToken('minh') })],
          }),
        );
        await expect(
          service.getLeaderboard(HA, SESSION_ID),
        ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
        await expect(
          service.getLeaderboard(undefined, SESSION_ID, 'minh'),
        ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
      },
    );

    it.each([0, 9, 10, 11])(
      'top 10 không mở rộng vì đồng hạng; người %s giữ hạng toàn phiên',
      async (viewerIndex) => {
        const { service, repo } = await setup();
        const counts = [10, 10, 9, 8, 7, 6, 5, 4, 3, 2, 2, 0];
        const ranks = [1, 1, 3, 4, 5, 6, 7, 8, 9, 10, 10, 12];
        const people = counts.map((correct, index) =>
          participant({
            id: `hcmus-${index}`,
            name: `Minh ${index + 1}`,
            questions: TEN_QUESTIONS,
            choices: Array.from({ length: 10 }, (_, q) =>
              q < correct ? 0 : 1,
            ),
            tokenHash: hashToken(`token-${index}`),
          }),
        );
        repo.findLiveWithResults.mockResolvedValue(
          session({ questions: TEN_QUESTIONS as never, participants: people }),
        );
        const host = await service.getLeaderboard(HA, SESSION_ID);
        const player = await service.getLeaderboard(
          undefined,
          SESSION_ID,
          `token-${viewerIndex}`,
        );
        expect(host.rows.map((row) => row.rank)).toEqual(ranks);
        expect(host.rows.map((row) => row.score)).toEqual(
          counts.map((n) => n * 100),
        );
        expect(host.rows).toHaveLength(12);
        expect(host.me).toBeNull();
        expect(player.rows).toEqual(host.rows.slice(0, 10));
        expect(player.total).toBe(12);
        expect(player.me).toEqual(host.rows[viewerIndex]);
        expect(
          player.rows.some(
            (row) => row.participantId === `hcmus-${viewerIndex}`,
          ),
        ).toBe(viewerIndex < 10);
        for (const row of [...player.rows, player.me]) {
          expect(Object.keys(row ?? {}).sort()).toEqual([
            'avatar',
            'correctCount',
            'name',
            'participantId',
            'rank',
            'score',
          ]);
        }
      },
    );

    it('thời điểm vào, trả lời và hoàn tất khác nhau không phá hòa', async () => {
      const { service, repo } = await setup();
      const slow = participant({
        id: 'slow',
        choices: ALL_CORRECT,
        joinedAt: CREATED,
        finishedAt: ENDED,
      });
      const fast = participant({
        id: 'fast',
        choices: ALL_CORRECT,
        joinedAt: new Date(CREATED.getTime() + 60000),
        finishedAt: new Date(CREATED.getTime() + 180000),
      });
      slow.answers.forEach((answer) => {
        answer.answeredAt = ENDED;
      });
      fast.answers.forEach((answer) => {
        answer.answeredAt = new Date(CREATED.getTime() + 120000);
      });
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            slow,
            fast,
            participant({ id: 'third', choices: [0] }),
          ],
        }),
      );
      const result = await service.getLeaderboard(HA, SESSION_ID);
      expect(
        result.rows.map(({ participantId, rank }) => [participantId, rank]),
      ).toEqual([
        ['slow', 1],
        ['fast', 1],
        ['third', 3],
      ]);
    });

    it('token phiên khác không được thay bằng tài khoản hay tên trùng', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({
              accountId: OTHER.id,
              name: OTHER.name,
              tokenHash: hashToken('trong-phien'),
            }),
          ],
        }),
      );
      await expect(
        service.getLeaderboard(OTHER, SESSION_ID, 'phien-khac'),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_NOT_FOUND' });
      expect(
        (await service.getLeaderboard(OTHER, SESSION_ID)).me,
      ).not.toBeNull();
    });

    it('tài khoản vào lại được nhận theo lượt còn hiệu lực, không chọn lượt đã bị mời ra', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({
              id: 'old',
              accountId: OTHER.id,
              kickedAt: NOW,
              tokenHash: hashToken('old'),
            }),
            participant({
              id: 'active',
              accountId: OTHER.id,
              choices: ALL_CORRECT,
            }),
          ],
        }),
      );
      const result = await service.getLeaderboard(OTHER, SESSION_ID);
      expect(result.total).toBe(1);
      expect(result.me?.participantId).toBe('active');
      await expect(
        service.getLeaderboard(undefined, SESSION_ID, 'old'),
      ).rejects.toMatchObject({ code: 'PARTICIPANT_KICKED' });
    });

    it('host xem phiên ENDED rỗng nhận bảng rỗng, không tạo dòng điểm 0', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(session());
      await expect(service.getLeaderboard(HA, SESSION_ID)).resolves.toEqual({
        sessionId: SESSION_ID,
        rows: [],
        me: null,
        total: 0,
      });
    });
  });

  describe('getLiveReport (T-09)', () => {
    it('trả LIVE_NOT_FOUND khi không có phiên', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(null);

      await expect(service.getLiveReport(HA, SESSION_ID)).rejects.toMatchObject(
        {
          code: 'LIVE_NOT_FOUND',
        },
      );
    });

    it('chặn người không phải chủ phiên (NOT_OWNER, RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(session());

      await expect(
        service.getLiveReport(OTHER, SESSION_ID),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('phiên chưa ENDED thì LIVE_NOT_ENDED (BR-TEA-08)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({ status: 'WAITING' }),
      );

      await expect(service.getLiveReport(HA, SESSION_ID)).rejects.toMatchObject(
        {
          code: 'LIVE_NOT_ENDED',
        },
      );
    });

    it('kết thúc sớm vẫn chia cho tổng số câu bản chụp; sai và trống tách riêng (RB-18)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          questions:
            TEN_QUESTIONS as unknown as LiveSessionWithResults['questions'],
          endedEarly: true,
          participants: [
            participant({
              id: 'p1',
              name: 'Trả lời 3 câu',
              choices: [0, 0, 0],
              questions: TEN_QUESTIONS,
            }),
          ],
        }),
      );

      const report = await service.getLiveReport(HA, SESSION_ID);

      expect(report.questionCount).toBe(10);
      expect(report.denominator).toBe(1);
      expect(report.participants[0]).toMatchObject({
        id: 'p1',
        correctCount: 3,
        wrongCount: 0,
        blankCount: 7,
        score: 300,
        accuracy: 30,
      });
    });

    it('mẫu số là số người tham gia; tỷ lệ đúng từng câu = đúng / mẫu số, làm tròn 2 chữ số', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({ id: 'p1', choices: ALL_CORRECT }),
            participant({ id: 'p2', choices: ALL_CORRECT }),
            participant({ id: 'p3', choices: [0, 0, 0, 0, 0] }),
            participant({ id: 'p4', choices: [1, 0, 0, 0, 0] }),
            participant({ id: 'p5', choices: [null, null, null, null, null] }),
          ],
        }),
      );

      const report = await service.getLiveReport(HA, SESSION_ID);

      expect(report.denominator).toBe(5);
      expect(report.questions[0]).toMatchObject({
        index: 0,
        correctCount: 3,
        answeredCount: 4,
        accuracy: 60,
      });
      expect(report.questions[1]).toMatchObject({
        index: 1,
        correctCount: 2,
        answeredCount: 4,
        accuracy: 40,
      });
      expect(report.averageScore).toBe(260);
      expect(report.averageAccuracy).toBe(52);
    });

    it('participants sắp theo hạng, không gồm người bị mời ra', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({ id: 'p1', choices: [0, 1, 2, null, null] }),
            participant({ id: 'p2', choices: [0, 1, null, null, null] }),
            participant({
              id: 'bi-kick',
              choices: ALL_CORRECT,
              kickedAt: NOW,
            }),
          ],
        }),
      );

      const report = await service.getLiveReport(HA, SESSION_ID);

      expect(report.denominator).toBe(2);
      expect(report.participants.map((row) => row.id)).toEqual(['p1', 'p2']);
      expect(report.participants.map((row) => row.rank)).toEqual([1, 2]);
      expect(report.participants.map((row) => row.id)).not.toContain('bi-kick');
    });

    it('báo cáo có advanceMode của phiên (BR-TEA-08)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({ advanceMode: 'AUTO' }),
      );

      const report = await service.getLiveReport(HA, SESSION_ID);

      expect(report.advanceMode).toBe('AUTO');
      expect(report.title).toBe('Cấu trúc dữ liệu');
      expect(report.className).toBeNull();
    });
  });

  describe('getAssignmentReport (T-09)', () => {
    it('lớp đang bị khoá thì không xem, xuất báo cáo của lớp; live mở bằng PIN vẫn xem được (RB-116)', async () => {
      const { service, repo } = await setup();
      const suspended: AuthUser = { ...HA, suspendedOrgIds: ['org-1'] };
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({ status: 'CLOSED', closedAt: ENDED }),
      );
      repo.findLiveWithResults.mockResolvedValue(
        session({
          kind: 'CLASS',
          classroom: { name: 'CSC10004 · Nhóm 2', orgId: 'org-1' },
        }),
      );
      for (const run of [
        () => service.getAssignmentReport(suspended, ASSIGNMENT_ID),
        () => service.exportAssignmentReportCsv(suspended, ASSIGNMENT_ID),
        () => service.getLiveReport(suspended, SESSION_ID),
        () => service.exportLiveReportCsv(suspended, SESSION_ID),
      ])
        await expect(run()).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });

      repo.findLiveWithResults.mockResolvedValue(session());
      await expect(
        service.getLiveReport(suspended, SESSION_ID),
      ).resolves.toBeDefined();
    });

    it('SCRUM-282: response sai hình đã lưu từ trước không làm báo cáo lỗi, câu đó tính là chưa trả lời', async () => {
      const { service, repo } = await setup();
      const multi = [
        {
          type: 'MULTIPLE_CHOICE',
          text: 'CSC10004: cấu trúc nào là tuyến tính?',
          options: OPTIONS,
          correctIndexes: [0, 1],
        },
      ];
      const broken = attempt({ id: 'broken', accountId: 'acc-1' });
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          questions: multi as unknown as AssignmentWithResults['questions'],
          attempts: [
            {
              ...broken,
              answers: [
                {
                  attemptId: 'broken',
                  questionIndex: 0,
                  choice: null,
                  response: { choices: null },
                  updatedAt: NOW,
                },
              ],
            },
          ],
        }),
      );

      const report = await service.getAssignmentReport(HA, ASSIGNMENT_ID);
      expect(report.participants.map((row) => row.score)).toEqual([0]);
      expect(report.questions[0]).toMatchObject({
        correctCount: 0,
        answeredCount: 0,
      });
    });

    it('trả ASSIGNMENT_NOT_FOUND khi không có bài', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(null);

      await expect(
        service.getAssignmentReport(HA, ASSIGNMENT_ID),
      ).rejects.toMatchObject({ code: 'ASSIGNMENT_NOT_FOUND' });
    });

    it('chặn người không phải chủ bài (NOT_OWNER, RB-19)', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(assignment());

      await expect(
        service.getAssignmentReport(OTHER, ASSIGNMENT_ID),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('bài CLOSED chỉ tính lượt SUBMITTED, AUTO_CLOSED', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          attempts: [
            attempt({
              id: 'submitted',
              accountId: 'acc-1',
              status: 'SUBMITTED',
              choices: ALL_CORRECT,
            }),
            attempt({
              id: 'auto-closed',
              accountId: 'acc-2',
              status: 'AUTO_CLOSED',
              choices: [0, 1, null, null, null],
            }),
            attempt({
              id: 'in-progress',
              accountId: 'acc-3',
              status: 'IN_PROGRESS',
              choices: ALL_CORRECT,
            }),
          ],
        }),
      );

      const report = await service.getAssignmentReport(HA, ASSIGNMENT_ID);

      expect(report.denominator).toBe(2);
      expect(report.participants.map((row) => row.status)).toEqual([
        'SUBMITTED',
        'AUTO_CLOSED',
      ]);
      expect(report.participants.map((row) => row.score)).toEqual([500, 200]);
      expect(report.averageScore).toBe(350);
      expect(report.questions[2]).toMatchObject({
        correctCount: 1,
        answeredCount: 1,
        accuracy: 50,
      });
    });

    it('AC-12: 30 người được giao, 20 lượt chốt → denominator 20; 10 người chưa bắt đầu không có dòng điểm 0 (RB-30)', async () => {
      const { service, repo } = await setup();
      const recipients = Array.from({ length: 30 }, (_, index) => ({
        assignmentId: ASSIGNMENT_ID,
        accountId: `acc-${index}`,
        name: `Sinh viên ${index + 1}`,
      }));
      const attempts = recipients.slice(0, 20).map((recipient, index) =>
        attempt({
          id: `attempt-${index}`,
          accountId: recipient.accountId,
          status: 'SUBMITTED',
          choices: ALL_CORRECT,
        }),
      );
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          recipients,
          attempts,
        }),
      );

      const report = await service.getAssignmentReport(HA, ASSIGNMENT_ID);

      expect(report.denominator).toBe(20);
      expect(report.recipientCount).toBe(30);
      expect(report.participants).toHaveLength(20);
      expect(report.participants.every((row) => row.score === 500)).toBe(true);
      expect(report.participants.some((row) => row.score === 0)).toBe(false);
    });

    it('tên lấy từ danh sách được giao, không có thì tên tài khoản; không có email', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          recipients: [
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-trong-danh-sach',
              name: 'Tên trong danh sách',
            },
          ],
          attempts: [
            attempt({
              accountId: 'acc-trong-danh-sach',
              accountName: 'Tên tài khoản',
              choices: ALL_CORRECT,
            }),
            attempt({
              accountId: 'acc-ngoai-danh-sach',
              accountName: 'Tên ngoài danh sách',
              choices: ALL_CORRECT,
            }),
          ],
        }),
      );

      const report = await service.getAssignmentReport(HA, ASSIGNMENT_ID);

      expect(report.participants.map((row) => row.name)).toEqual([
        'Tên trong danh sách',
        'Tên ngoài danh sách',
      ]);
      for (const row of report.participants) {
        expect(row).not.toHaveProperty('email');
      }
    });
  });

  describe('SCRUM-49: công bố và mẫu số báo cáo', () => {
    it.each(['report', 'csv'] as const)(
      'bài OPEN có lượt đã nộp vẫn chặn %s cho chủ bài',
      async (kind) => {
        const { service, repo } = await setup();
        repo.findAssignmentWithResults.mockResolvedValue(
          assignment({
            status: 'OPEN',
            attempts: [attempt({ accountId: HA.id, choices: ALL_CORRECT })],
          }),
        );
        const request =
          kind === 'report'
            ? service.getAssignmentReport(HA, ASSIGNMENT_ID)
            : service.exportAssignmentReportCsv(HA, ASSIGNMENT_ID);
        await expect(request).rejects.toMatchObject({
          code: 'RESULT_NOT_PUBLISHED',
          status: 409,
        });
      },
    );

    it.each(['report', 'csv'] as const)(
      'kiểm tra owner trước trạng thái công bố khi đọc %s',
      async (kind) => {
        const { service, repo } = await setup();
        repo.findAssignmentWithResults.mockResolvedValue(
          assignment({ status: 'OPEN' }),
        );
        const request =
          kind === 'report'
            ? service.getAssignmentReport(OTHER, ASSIGNMENT_ID)
            : service.exportAssignmentReportCsv(OTHER, ASSIGNMENT_ID);
        await expect(request).rejects.toMatchObject({
          code: 'NOT_OWNER',
          status: 403,
        });
      },
    );

    it.each(['LIVE', 'ASSIGNMENT'] as const)(
      '%s không có lượt khác với có lượt nhưng 0 câu đúng',
      async (type) => {
        const { service, repo } = await setup();
        const get = () =>
          type === 'LIVE'
            ? service.getLiveReport(HA, SESSION_ID)
            : service.getAssignmentReport(HA, ASSIGNMENT_ID);
        repo.findLiveWithResults.mockResolvedValue(session());
        repo.findAssignmentWithResults.mockResolvedValue(
          assignment({ status: 'CLOSED', closedAt: ENDED }),
        );
        const empty = await get();
        expect(empty).toMatchObject({
          denominator: 0,
          participants: [],
          averageScore: 0,
          averageAccuracy: 0,
        });
        expect(empty.questions).toHaveLength(5);
        expect(
          empty.questions.every(
            (q) =>
              q.answeredCount === 0 &&
              q.correctCount === 0 &&
              q.accuracy === 0 &&
              q.choiceCounts.every((n) => n === 0),
          ),
        ).toBe(true);
        repo.findLiveWithResults.mockResolvedValue(
          session({ participants: [participant({ choices: ALL_WRONG })] }),
        );
        repo.findAssignmentWithResults.mockResolvedValue(
          assignment({
            status: 'CLOSED',
            closedAt: ENDED,
            attempts: [attempt({ accountId: HA.id, choices: ALL_WRONG })],
          }),
        );
        const wrong = await get();
        expect(wrong.denominator).toBe(1);
        expect(wrong.participants[0]).toMatchObject({
          score: 0,
          wrongCount: 5,
          blankCount: 0,
        });
        expect(
          wrong.questions.every(
            (q) => q.accuracy === 0 && q.answeredCount === 1,
          ),
        ).toBe(true);
      },
    );

    it.each(['LIVE', 'ASSIGNMENT'] as const)(
      '%s: AC-07 và câu trống vẫn thuộc mẫu số từng câu',
      async (type) => {
        const { service, repo } = await setup();
        const choices = [0, 1, 2, 0, null];
        repo.findLiveWithResults.mockResolvedValue(
          session({
            participants: [
              participant({ id: 'scored', choices }),
              participant({ id: 'blank', choices: [] }),
              participant({
                id: 'kicked',
                choices: ALL_CORRECT,
                kickedAt: NOW,
              }),
            ],
          }),
        );
        repo.findAssignmentWithResults.mockResolvedValue(
          assignment({
            status: 'CLOSED',
            closedAt: ENDED,
            recipients: Array.from({ length: 30 }, (_, i) => ({
              assignmentId: ASSIGNMENT_ID,
              accountId: `hcmus-${i}`,
              name: `HCMUS ${i}`,
            })),
            attempts: [
              attempt({ accountId: 'hcmus-0', choices, status: 'SUBMITTED' }),
              attempt({
                accountId: 'hcmus-1',
                choices: [],
                status: 'AUTO_CLOSED',
              }),
              attempt({
                accountId: 'hcmus-2',
                choices: ALL_CORRECT,
                status: 'IN_PROGRESS',
              }),
            ],
          }),
        );
        const report =
          type === 'LIVE'
            ? await service.getLiveReport(HA, SESSION_ID)
            : await service.getAssignmentReport(HA, ASSIGNMENT_ID);
        expect(report.denominator).toBe(2);
        expect(report.participants).toHaveLength(2);
        expect(report.participants[0]).toMatchObject({
          score: 300,
          accuracy: 60,
          correctCount: 3,
          wrongCount: 1,
          blankCount: 1,
        });
        expect(report.averageScore).toBe(150);
        expect(report.averageAccuracy).toBe(30);
        expect(report.questions[0]).toMatchObject({
          answeredCount: 1,
          correctCount: 1,
          accuracy: 50,
        });
        expect(report.questions[4]).toMatchObject({
          answeredCount: 0,
          correctCount: 0,
          accuracy: 0,
        });
      },
    );
  });

  describe('xuất CSV (T-09)', () => {
    it('CSV live lớp kèm giá trị biểu mẫu và giữ an toàn ô do người chơi nhập', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          joinForm: {
            fields: [
              { id: 'mssv', label: 'MSSV' },
              { id: 'note', label: 'Ghi chú' },
            ],
          },
          participants: [
            {
              ...participant({
                id: 'p-form',
                name: 'Nguyễn Minh An',
                choices: ALL_CORRECT,
              }),
              formAnswers: { mssv: '00123456', note: '=1+1' },
            },
          ],
        }),
      );
      const csv = await service.exportLiveReportCsv(HA, SESSION_ID);
      expect(csv).toContain('"MSSV","Ghi chú"');
      expect(csv).toContain('"00123456","\'=1+1"');
    });
    it('CSV live: cùng quyền như báo cáo; cột Người tham gia, Điểm, Đúng, Sai, Trống, Độ chính xác (%); sắp theo hạng', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          participants: [
            participant({
              id: 'p1',
              name: 'Nguyễn Thu Hà',
              choices: ALL_CORRECT,
            }),
            participant({
              id: 'p2',
              name: 'Trần Minh',
              choices: [0, 1, null, null, null],
            }),
          ],
        }),
      );

      const csv = await service.exportLiveReportCsv(HA, SESSION_ID);
      const lines = csv.split('\n');

      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(lines[0]).toBe(
        '\uFEFF"Người tham gia","Điểm","Đúng","Sai","Trống","Độ chính xác (%)"',
      );
      expect(lines[1]).toBe('"Nguyễn Thu Hà","500","5","0","0","100"');
      expect(lines[2]).toBe('"Trần Minh","200","2","0","3","40"');

      repo.findLiveWithResults.mockResolvedValue(session());
      await expect(
        service.exportLiveReportCsv(OTHER, SESSION_ID),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('CSV bài giao: chỉ lượt đã chốt, cùng quyền như báo cáo', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          recipients: [
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-1',
              name: 'Lê Thu Trang',
            },
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-2',
              name: 'Đỗ Đức Mạnh',
            },
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-3',
              name: 'Chưa nộp',
            },
          ],
          attempts: [
            attempt({
              accountId: 'acc-1',
              status: 'SUBMITTED',
              choices: ALL_CORRECT,
            }),
            attempt({
              accountId: 'acc-2',
              status: 'AUTO_CLOSED',
              choices: [0, 1, null, null, null],
            }),
            attempt({
              accountId: 'acc-3',
              status: 'IN_PROGRESS',
              choices: ALL_CORRECT,
            }),
          ],
        }),
      );

      const csv = await service.exportAssignmentReportCsv(HA, ASSIGNMENT_ID);
      const lines = csv.split('\n');

      expect(lines).toHaveLength(3);
      expect(lines[1]).toBe('"Lê Thu Trang","500","5","0","0","100"');
      expect(lines[2]).toBe('"Đỗ Đức Mạnh","200","2","0","3","40"');

      repo.findAssignmentWithResults.mockResolvedValue(assignment());
      await expect(
        service.exportAssignmentReportCsv(OTHER, ASSIGNMENT_ID),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
    });

    it('CSV bài giao bật chống gian lận (RB-108): thêm đủ 9 cột vi phạm, giới hạn và cờ tự nộp, không email', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          antiCheat: {
            detectLeavePage: true,
            requireFullscreen: true,
            blockCopy: true,
            blurOnLeave: false,
            watermark: false,
            maxViolations: 3,
          },
          recipients: [
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-1',
              name: 'Lê Thu Trang',
            },
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-2',
              name: '=Đỗ Đức Mạnh',
            },
          ],
          attempts: [
            {
              ...attempt({
                accountId: 'acc-1',
                status: 'SUBMITTED',
                choices: ALL_CORRECT,
              }),
              violationCount: 1,
              closeReason: null,
              violations: { LEAVE_PAGE: 1, COPY: 2 },
            },
            {
              ...attempt({
                accountId: 'acc-2',
                status: 'AUTO_CLOSED',
                choices: [0, 1, null, null, null],
              }),
              violationCount: 4,
              closeReason: 'VIOLATIONS',
              violations: {
                LEAVE_PAGE: 3,
                FULLSCREEN_EXIT: 1,
                CONTEXT_MENU: 2,
              },
            },
          ],
        }),
      );

      const csv = await service.exportAssignmentReportCsv(HA, ASSIGNMENT_ID);
      const lines = csv.split('\n');

      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe(
        '\uFEFF"Người tham gia","Điểm","Đúng","Sai","Trống","Độ chính xác (%)",' +
          '"Rời trang","Thoát toàn màn hình","Phím chụp màn hình","Sao chép, cắt","Dán","Chuột phải",' +
          '"Vi phạm tính giới hạn","Giới hạn","Tự nộp do vi phạm"',
      );
      expect(lines[1]).toBe(
        '"Lê Thu Trang","500","5","0","0","100","1","0","0","2","0","0","1","3",""',
      );
      expect(lines[2]).toBe(
        '"\'=Đỗ Đức Mạnh","200","2","0","3","40","3","1","0","0","0","2","4","3","Có"',
      );
      expect(csv).not.toContain('@hcmus.edu.vn');
    });

    it('CSV bài giao bật chống gian lận chế độ chỉ ghi nhận (maxViolations null): cột Giới hạn và Tự nộp để trống', async () => {
      const { service, repo } = await setup();
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({
          status: 'CLOSED',
          closedAt: ENDED,
          antiCheat: {
            detectLeavePage: true,
            requireFullscreen: false,
            blockCopy: false,
            blurOnLeave: false,
            watermark: false,
            maxViolations: null,
          },
          recipients: [
            {
              assignmentId: ASSIGNMENT_ID,
              accountId: 'acc-1',
              name: 'Lê Thu Trang',
            },
          ],
          attempts: [
            {
              ...attempt({
                accountId: 'acc-1',
                status: 'SUBMITTED',
                choices: ALL_CORRECT,
              }),
              violationCount: 2,
              closeReason: null,
              violations: { LEAVE_PAGE: 2 },
            },
          ],
        }),
      );

      const csv = await service.exportAssignmentReportCsv(HA, ASSIGNMENT_ID);
      const lines = csv.split('\n');

      expect(lines).toHaveLength(2);
      expect(lines[1]).toBe(
        '"Lê Thu Trang","500","5","0","0","100","2","0","0","0","0","0","2","",""',
      );
    });

    it('ReportsPrismaRepository.findAssignmentWithResults gom vi phạm bằng groupBy khi bật antiCheat và bỏ qua khi tắt', async () => {
      const groupBy = jest.fn().mockResolvedValue([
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
        {
          attemptId: 'att-1',
          type: 'CONTEXT_MENU',
          counted: false,
          _count: { _all: 4 },
        },
      ]);
      const findUnique = jest.fn().mockResolvedValueOnce({
        id: ASSIGNMENT_ID,
        antiCheat: {
          detectLeavePage: true,
          requireFullscreen: false,
          blockCopy: true,
          blurOnLeave: false,
          watermark: false,
          maxViolations: 3,
        },
        attempts: [{ id: 'att-1' }, { id: 'att-2' }],
        recipients: [],
        classroom: null,
      });
      const repository = new ReportsPrismaRepository({
        db: {
          assignment: { findUnique },
          attemptViolation: { groupBy },
        },
      } as unknown as PrismaService);

      const withAntiCheat =
        await repository.findAssignmentWithResults(ASSIGNMENT_ID);
      expect(groupBy).toHaveBeenCalledWith({
        by: ['attemptId', 'type', 'counted'],
        where: { attemptId: { in: ['att-1', 'att-2'] } },
        _count: { _all: true },
      });
      expect(withAntiCheat?.attempts.map((a) => a.violations)).toEqual([
        { LEAVE_PAGE: 2, CONTEXT_MENU: 4 },
        {},
      ]);

      groupBy.mockClear();
      findUnique.mockResolvedValueOnce({
        id: ASSIGNMENT_ID,
        antiCheat: null,
        attempts: [{ id: 'att-3' }],
        recipients: [],
        classroom: null,
      });
      const withoutAntiCheat =
        await repository.findAssignmentWithResults(ASSIGNMENT_ID);
      expect(groupBy).not.toHaveBeenCalled();
      expect(withoutAntiCheat?.attempts[0]?.violations).toBeUndefined();
    });

    describe('ReportsPrismaRepository.findLiveWithResults: gộp đợt gọi bảng xếp hạng lúc phiên kết thúc', () => {
      const LIVE = '44444444-4444-4444-8444-444444444444';
      /** Database giả: mỗi lượt đọc chờ tới khi test gọi `release` của lượt đó. */
      function setup() {
        const releases: ((row: unknown) => void)[] = [];
        const findUnique = jest.fn(
          () => new Promise((resolve) => releases.push(resolve)),
        );
        const repository = new ReportsPrismaRepository({
          db: { liveSession: { findUnique } },
        } as unknown as PrismaService);
        return { repository, findUnique, releases };
      }
      const flush = async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
      };

      it('121 request cùng lúc chỉ còn hai lượt đọc database: lượt đang chạy và một lượt dùng chung', async () => {
        const { repository, findUnique, releases } = setup();
        const first = repository.findLiveWithResults(LIVE);
        const rest = Array.from({ length: 120 }, () =>
          repository.findLiveWithResults(LIVE),
        );
        await flush();
        expect(findUnique).toHaveBeenCalledTimes(1);

        const older = { id: LIVE, status: 'ENDED', participants: [], n: 1 };
        releases[0](older);
        await expect(first).resolves.toBe(older);
        await flush();
        // Lượt dùng chung chỉ bắt đầu sau khi lượt đang chạy xong.
        expect(findUnique).toHaveBeenCalledTimes(2);
        const newer = { id: LIVE, status: 'ENDED', participants: [], n: 2 };
        releases[1](newer);
        const results: unknown[] = await Promise.all(rest);
        expect(results.every((row) => row === newer)).toBe(true);

        // Đọc xong thì không giữ lại: request sau đó đọc database lần nữa.
        const later = repository.findLiveWithResults(LIVE);
        await flush();
        expect(findUnique).toHaveBeenCalledTimes(3);
        releases[2](newer);
        await expect(later).resolves.toBe(newer);
      });

      it('request tới sau một lần ghi không nhận kết quả của lượt đọc bắt đầu trước lần ghi đó (RB-104, RB-28)', async () => {
        const { repository, releases } = setup();
        // Lượt đọc A bắt đầu; sau đó chủ phiên chấm lại (hoặc phiên kết thúc); rồi request B tới.
        const before = repository.findLiveWithResults(LIVE);
        const after = repository.findLiveWithResults(LIVE);
        await flush();
        releases[0]({ id: LIVE, status: 'RUNNING', score: 100 });
        await expect(before).resolves.toMatchObject({ score: 100 });
        await flush();
        releases[1]({ id: LIVE, status: 'ENDED', score: 200 });
        await expect(after).resolves.toMatchObject({
          status: 'ENDED',
          score: 200,
        });
      });

      it('lượt dùng chung lỗi thì mọi request chờ nó nhận cùng lỗi, không giữ gì lại, request sau đọc được', async () => {
        const ended = { id: LIVE, status: 'ENDED', participants: [] };
        const findUnique = jest
          .fn()
          .mockResolvedValueOnce(ended)
          .mockRejectedValueOnce(new Error('P2024'))
          .mockResolvedValue(ended);
        const repository = new ReportsPrismaRepository({
          db: { liveSession: { findUnique } },
        } as unknown as PrismaService);
        const first = repository.findLiveWithResults(LIVE);
        const queued = Array.from({ length: 120 }, () =>
          repository.findLiveWithResults(LIVE),
        );
        await expect(first).resolves.toBe(ended);
        const settled = await Promise.allSettled(queued);
        expect(
          settled.every(
            (result) =>
              result.status === 'rejected' &&
              (result.reason as Error).message === 'P2024',
          ),
        ).toBe(true);
        expect(findUnique).toHaveBeenCalledTimes(2);
        expect(
          (
            repository as unknown as {
              liveResultsLoading: Map<string, unknown>;
            }
          ).liveResultsLoading.size,
        ).toBe(0);
        await expect(repository.findLiveWithResults(LIVE)).resolves.toBe(ended);
        expect(findUnique).toHaveBeenCalledTimes(3);
      });

      it('lượt đọc lỗi không kẹt lại: request đang xếp hàng và request sau đó vẫn đọc được', async () => {
        const failing = jest
          .fn()
          .mockRejectedValueOnce(new Error('P1001'))
          .mockResolvedValue({ id: LIVE, status: 'ENDED', participants: [] });
        const repository = new ReportsPrismaRepository({
          db: { liveSession: { findUnique: failing } },
        } as unknown as PrismaService);
        const first = repository.findLiveWithResults(LIVE);
        const queued = repository.findLiveWithResults(LIVE);
        await expect(first).rejects.toThrow('P1001');
        await expect(queued).resolves.toMatchObject({ status: 'ENDED' });
        await expect(
          repository.findLiveWithResults(LIVE),
        ).resolves.toMatchObject({ status: 'ENDED' });
        expect(failing).toHaveBeenCalledTimes(3);
      });
    });

    it('CSV có BOM UTF-8, ô trong ngoặc kép, dấu " nhân đôi, chặn ô bắt đầu bằng = + - @ tab CR', () => {
      const csv = toCsv([
        ['Người tham gia', 'Điểm'],
        ['=SUM(A1)', 100],
        ['+1+1', 50],
        ['-2+5', 0],
        ['@cmd', 0],
        ['\t=1+1', 0],
        ['\r=2+2', 0],
        ['Nguyễn "Hà"', 300],
      ]);

      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain('"\'=SUM(A1)","100"');
      expect(csv).toContain('"\'+1+1","50"');
      expect(csv).toContain('"\'-2+5","0"');
      expect(csv).toContain('"\'@cmd","0"');
      expect(csv).toContain('"\'\t=1+1","0"');
      expect(csv).toContain('"\'\r=2+2","0"');
      expect(csv).toContain('"Nguyễn ""Hà""","300"');
    });
  });

  describe('lịch sử cá nhân và công bố (BR-LRN-07, RB-16, RB-19)', () => {
    it.each(['IN_PROGRESS', 'SUBMITTED'] as const)(
      'bài OPEN có lượt %s vẫn ẩn điểm và số câu đúng',
      async (attemptStatus) => {
        const { service, repo } = await setup();
        const record = historyAttempt({
          assignmentStatus: 'OPEN',
          attemptStatus,
        });
        repo.listHistoryByAccount.mockResolvedValue({
          items: [{ type: 'ASSIGNMENT', attempt: record }],
          total: 1,
        });
        const result = await service.listHistory(HA, {});
        expect(result.data[0]).toMatchObject({
          type: 'ASSIGNMENT',
          activityId: ASSIGNMENT_ID,
          attemptId: record.id,
          score: null,
          correctCount: null,
          questionCount: 5,
        });
        expect(JSON.stringify(result)).not.toMatch(
          /"correctIndex"|"answers"|"points"/,
        );
      },
    );

    it.each(['SUBMITTED', 'AUTO_CLOSED'] as const)(
      'bài CLOSED có lượt %s tính điểm theo snapshot, kể cả câu bỏ trống',
      async (attemptStatus) => {
        const { service, repo } = await setup();
        const record = historyAttempt({
          assignmentStatus: 'CLOSED',
          attemptStatus,
          choices: [0, 1, 2, 0, null],
        });
        repo.listHistoryByAccount.mockResolvedValue({
          items: [{ type: 'ASSIGNMENT', attempt: record }],
          total: 1,
        });
        const result = await service.listHistory(HA, {});
        expect(result.data[0]).toMatchObject({
          attemptId: record.id,
          score: 300,
          correctCount: 3,
          questionCount: 5,
          finishedAt: (record.submittedAt ?? record.closedAt)?.toISOString(),
        });
        expect(JSON.stringify(result)).not.toMatch(
          /"correctIndex"|"answers"|"points"/,
        );
      },
    );

    it('live kết thúc chỉ trả điểm của người gọi, không trả lựa chọn hay đáp án', async () => {
      const { service, repo } = await setup();
      repo.listHistoryByAccount.mockResolvedValue({
        items: [
          {
            type: 'LIVE',
            participation: historyLive({ choices: [0, 1, null, null, null] }),
          },
        ],
        total: 1,
      });
      const result = await service.listHistory(HA, { page: 2, pageSize: 3 });
      expect(repo.listHistoryByAccount).toHaveBeenCalledWith({
        accountId: HA.id,
        skip: 3,
        take: 3,
      });
      expect(result.data[0]).toMatchObject({
        type: 'LIVE',
        activityId: SESSION_ID,
        score: 200,
        correctCount: 2,
        questionCount: 5,
        attemptId: null,
      });
      expect(JSON.stringify(result)).not.toMatch(
        /"correctIndex"|"answers"|"points"|"email"/,
      );
    });
  });

  describe('listHistory (S-09)', () => {
    it('chỉ lượt làm của người gọi và live ENDED đã tham gia bằng tài khoản này', async () => {
      const { service, repo } = await setup();
      repo.listHistoryByAccount.mockResolvedValue({
        items: [
          { type: 'ASSIGNMENT', attempt: historyAttempt() },
          {
            type: 'LIVE',
            participation: historyLive({ choices: [0, 1, 2, null, null] }),
          },
        ],
        total: 2,
      });

      const result = await service.listHistory(HA, {});

      expect(repo.listHistoryByAccount).toHaveBeenCalledWith({
        accountId: HA.id,
        skip: 0,
        take: 20,
      });
      expect(result.data.map((item) => item.type)).toEqual([
        'ASSIGNMENT',
        'LIVE',
      ]);
      expect(result.data[1].score).toBe(300);
      expect(result.data[1].questionCount).toBe(5);
      expect(result.meta.total).toBe(2);
    });

    it('bài giao chưa CLOSED: score và correctCount null (RB-16)', async () => {
      const { service, repo } = await setup();
      repo.listHistoryByAccount.mockResolvedValue({
        items: [
          {
            type: 'ASSIGNMENT',
            attempt: historyAttempt({ assignmentStatus: 'OPEN' }),
          },
          {
            type: 'ASSIGNMENT',
            attempt: historyAttempt({
              id: 'attempt-closed',
              assignmentStatus: 'CLOSED',
            }),
          },
        ],
        total: 2,
      });

      const result = await service.listHistory(HA, {});

      expect(result.data[0]).toMatchObject({
        score: null,
        correctCount: null,
        attemptId: expect.any(String),
      });
      expect(result.data[1]).toMatchObject({ score: 500, correctCount: 5 });
    });

    it('người chưa bắt đầu không có dòng (RB-30)', async () => {
      const { service, repo } = await setup();
      repo.listHistoryByAccount.mockResolvedValue({ items: [], total: 0 });

      const result = await service.listHistory(HA, {});

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });

    it('mới nhất trước, phân trang page, pageSize', async () => {
      const { service, repo } = await setup();
      repo.listHistoryByAccount.mockResolvedValue({
        items: [
          {
            type: 'LIVE',
            participation: historyLive({
              id: 'moi-nhat',
              joinedAt: new Date('2026-11-07T09:00:00.000Z'),
            }),
          },
          {
            type: 'ASSIGNMENT',
            attempt: historyAttempt({
              id: 'cu-hon',
              startedAt: new Date('2026-11-06T09:00:00.000Z'),
            }),
          },
        ],
        total: 25,
      });

      const result = await service.listHistory(HA, { page: 3, pageSize: 10 });

      expect(repo.listHistoryByAccount).toHaveBeenCalledWith({
        accountId: HA.id,
        skip: 20,
        take: 10,
      });
      expect(result.data.map((item) => item.activityId)).toEqual([
        SESSION_ID,
        ASSIGNMENT_ID,
      ]);
      expect(result.meta).toEqual({ page: 3, pageSize: 10, total: 25 });
    });
  });
  describe('SCRUM-88: chế độ chuyển câu trong báo cáo và hoạt động', () => {
    it.each(['TEACHER', 'AUTO'] as const)(
      '%s kết thúc sớm giữ nguyên chế độ, snapshot và câu trống',
      async (advanceMode) => {
        const { service, repo } = await setup();
        repo.findLiveWithResults.mockResolvedValue(
          session({
            advanceMode,
            endedEarly: true,
            participants: [
              participant({ id: 'answered', choices: [0, 1] }),
              participant({ id: 'wrong', choices: [1] }),
              participant({
                id: 'kicked',
                choices: ALL_CORRECT,
                kickedAt: NOW,
              }),
            ],
          }),
        );
        const report = await service.getLiveReport(HA, SESSION_ID);
        expect(report).toMatchObject({
          advanceMode,
          questionCount: 5,
          denominator: 2,
          averageScore: 100,
          averageAccuracy: 20,
        });
        expect(report.participants).toHaveLength(2);
        expect(report.participants[0]).toMatchObject({
          score: 200,
          accuracy: 40,
          correctCount: 2,
          wrongCount: 0,
          blankCount: 3,
        });
        expect(report.participants[1]).toMatchObject({
          score: 0,
          correctCount: 0,
          wrongCount: 1,
          blankCount: 4,
        });
        expect(report.questions[0]).toMatchObject({
          answeredCount: 2,
          correctCount: 1,
          accuracy: 50,
        });
        expect(report.questions[4]).toMatchObject({
          answeredCount: 0,
          correctCount: 0,
          accuracy: 0,
        });
      },
    );

    it('activities trộn hai chế độ và bài giao: giữ mode/null, owner và phân trang', async () => {
      const { service, repo } = await setup();
      repo.listActivitiesByOwner.mockResolvedValue({
        items: [
          {
            type: 'LIVE',
            live: liveActivity({ id: 'teacher', advanceMode: 'TEACHER' }),
          },
          {
            type: 'LIVE',
            live: liveActivity({ id: 'auto', advanceMode: 'AUTO' }),
          },
          {
            type: 'ASSIGNMENT',
            assignment: assignmentActivity({ id: 'assignment' }),
          },
        ],
        total: 7,
      });
      const report = await service.listActivities(HA, {
        q: 'CSC10004',
        page: 2,
        pageSize: 3,
      });
      expect(repo.listActivitiesByOwner).toHaveBeenCalledWith({
        ownerId: HA.id,
        type: undefined,
        q: 'CSC10004',
        skip: 3,
        take: 3,
      });
      expect(
        report.data.map(({ id, advanceMode }) => [id, advanceMode]),
      ).toEqual([
        ['teacher', 'TEACHER'],
        ['auto', 'AUTO'],
        ['assignment', null],
      ]);
      expect(report.meta).toEqual({ page: 2, pageSize: 3, total: 7 });
    });

    it.each([
      ['TEACHER', 'WAITING'],
      ['TEACHER', 'RUNNING'],
      ['AUTO', 'WAITING'],
      ['AUTO', 'RUNNING'],
    ] as const)(
      '%s/%s không lộ báo cáo và không bỏ qua quyền owner',
      async (advanceMode, status) => {
        const { service, repo } = await setup();
        repo.findLiveWithResults.mockResolvedValue(
          session({
            advanceMode,
            status,
            participants: [participant({ choices: ALL_CORRECT })],
          }),
        );
        await expect(
          service.getLiveReport(HA, SESSION_ID),
        ).rejects.toMatchObject({ code: 'LIVE_NOT_ENDED' });
        await expect(
          service.getLiveReport(OTHER, SESSION_ID),
        ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      },
    );

    it('AUTO có đáp án rời rạc/khác thứ tự vẫn chấm theo questionIndex của snapshot', async () => {
      const { service, repo } = await setup();
      const person = participant({ choices: [0, null, null, null, 0] });
      person.answers.reverse();
      repo.findLiveWithResults.mockResolvedValue(
        session({
          advanceMode: 'AUTO',
          endedEarly: true,
          participants: [person],
        }),
      );
      const report = await service.getLiveReport(HA, SESSION_ID);
      expect(report.participants[0]).toMatchObject({
        score: 200,
        accuracy: 40,
        blankCount: 3,
        wrongCount: 0,
      });
      expect(report.questions.map((q) => q.accuracy)).toEqual([
        100, 0, 0, 0, 100,
      ]);
      expect(report.questionCount).toBe(5);
    });

    it('phiên bật điểm tốc độ (RB-110): leaderboard và báo cáo cộng điểm đã lưu, độ chính xác vẫn theo số câu đúng', async () => {
      const { service, repo } = await setup();
      const fast = participant({
        id: 'fast',
        name: 'An',
        choices: [ALL_CORRECT[0], ALL_CORRECT[1], null, null, null],
      });
      fast.answers[0].points = 95;
      fast.answers[1].points = 90;
      const slow = participant({
        id: 'slow',
        name: 'Bình',
        choices: [ALL_CORRECT[0], ALL_CORRECT[1], null, null, null],
      });
      slow.answers[0].points = 60;
      slow.answers[1].points = 55;
      repo.findLiveWithResults.mockResolvedValue(
        session({
          speedScoring: true,
          participants: [slow, fast],
        }),
      );

      const board = await service.getLeaderboard(HA, SESSION_ID);
      expect(board.rows).toMatchObject([
        { participantId: 'fast', rank: 1, score: 185, correctCount: 2 },
        { participantId: 'slow', rank: 2, score: 115, correctCount: 2 },
      ]);

      const report = await service.getLiveReport(HA, SESSION_ID);
      expect(report.participants).toMatchObject([
        { id: 'fast', rank: 1, score: 185, correctCount: 2, accuracy: 40 },
        { id: 'slow', rank: 2, score: 115, correctCount: 2, accuracy: 40 },
      ]);
      expect(report.averageScore).toBe(150);
      expect(report.averageAccuracy).toBe(40);
    });

    it('toQuestionStat câu FILL_IN gom câu trả lời khác nhau kèm số lượt vào answerDistribution (RB-104)', () => {
      const stat = toQuestionStat(
        0,
        {
          type: 'FILL_IN',
          text: 'CSC10004: độ phức tạp tìm kiếm nhị phân?',
          acceptedAnswers: ['O(log n)'],
          caseSensitive: false,
          ignoreDiacritics: false,
          ignoreWhitespace: true,
          numeric: false,
        },
        [
          { text: 'O(log n)' },
          { text: ' log2(n) ' },
          { text: 'log2(n)' },
          { text: '  ' },
          null,
          { text: 'O(n)' },
        ],
        6,
      );

      expect(stat.type).toBe('FILL_IN');
      expect(stat.correctCount).toBe(1);
      expect(stat.answerDistribution).toEqual([
        { label: 'log2(n)', count: 2, percentage: 40 },
        { label: 'O(log n)', count: 1, percentage: 20 },
        { label: 'O(n)', count: 1, percentage: 20 },
      ]);
    });

    it('toQuestionStat câu FILL_IN gom các câu trả lời mà câu coi là một (không phân biệt hoa thường, dấu)', () => {
      const stat = toQuestionStat(
        0,
        {
          type: 'FILL_IN',
          text: 'CSC10001: thủ đô của Việt Nam?',
          acceptedAnswers: ['Hà Nội'],
          caseSensitive: false,
          ignoreDiacritics: true,
          ignoreWhitespace: false,
          numeric: false,
        },
        [{ text: 'Ha Noi' }, { text: 'ha noi' }, { text: 'Hà Nội' }],
        3,
      );

      expect(stat.answerDistribution).toEqual([
        { label: 'Ha Noi', count: 3, percentage: 100 },
      ]);
    });
  });

  describe('ảnh trong câu hỏi (SCRUM-178, RB-155 đến RB-157, AC-90)', () => {
    const ref = (id: string) => ({ imageId: id, alt: `Mô tả ${id}` });
    /** Ảnh trong báo cáo: đủ trường, không có imageId. */
    const seen = (id: string) => ({ ...resolvedImage(id), alt: `Mô tả ${id}` });
    // Câu 1 chỉ có ảnh ở lựa chọn, lựa chọn C trống chữ; câu 2 là dạng khác có ảnh đề; các câu sau không có ảnh.
    const WITH_IMAGES = [
      {
        ...QUESTIONS[0],
        options: ['A', 'B', '', 'D'],
        optionImages: [ref('a'), ref('b'), ref('c'), null],
      },
      {
        type: 'TRUE_FALSE',
        text: 'CSC10004: hình bên là cây AVL.',
        correct: true,
        image: ref('de'),
      },
      ...QUESTIONS.slice(2),
    ] as never;
    const live = () =>
      session({
        questions: WITH_IMAGES,
        participants: [participant({ choices: [2] })],
      });
    const closed = () =>
      assignment({
        questions: WITH_IMAGES,
        status: 'CLOSED',
        closedAt: ENDED,
        attempts: [attempt({ accountId: OTHER.id, choices: [2] })],
      });

    it('báo cáo live và bài giao: đủ ảnh đúng vị trí, không có imageId, một lượt đổi URL (TC-11)', async () => {
      const { service, repo, images } = await setup();
      repo.findLiveWithResults.mockResolvedValue(live());
      repo.findAssignmentWithResults.mockResolvedValue(closed());
      for (const load of [
        () => service.getLiveReport(HA, SESSION_ID),
        () => service.getAssignmentReport(HA, ASSIGNMENT_ID),
      ]) {
        images.resolve.mockClear();
        const report = await load();
        expect(report.questions[0]).toMatchObject({
          choiceCounts: [0, 0, 1, 0],
          optionImages: [seen('a'), seen('b'), seen('c'), null],
        });
        expect(report.questions[0]).not.toHaveProperty('image');
        expect(report.questions[1]).toMatchObject({ image: seen('de') });
        for (const question of report.questions.slice(1))
          expect(question).not.toHaveProperty('optionImages');
        for (const question of report.questions.slice(2))
          expect(question).not.toHaveProperty('image');
        expect(JSON.stringify(report)).not.toContain('imageId');
        expect(images.resolve).toHaveBeenCalledTimes(1);
        expect(images.resolve).toHaveBeenCalledWith(['a', 'b', 'c', 'de']);
      }
    });

    it('bản chụp cũ không có ảnh: từng câu giữ nguyên dạng cũ (TC-16)', async () => {
      const { service, repo } = await setup();
      repo.findLiveWithResults.mockResolvedValue(session());
      repo.findAssignmentWithResults.mockResolvedValue(
        assignment({ status: 'CLOSED' }),
      );
      for (const report of [
        await service.getLiveReport(HA, SESSION_ID),
        await service.getAssignmentReport(HA, ASSIGNMENT_ID),
      ])
        expect(report.questions).toStrictEqual(
          QUESTIONS.map((question, index) =>
            toQuestionStat(index, question, [], 0),
          ),
        );
    });

    it('CSV, bảng xếp hạng, lịch sử không đổi URL ảnh; người khác bị từ chối trước khi đổi', async () => {
      const { service, repo, images } = await setup();
      repo.findLiveWithResults.mockResolvedValue(live());
      repo.findAssignmentWithResults.mockResolvedValue(closed());
      const played = historyLive();
      repo.listHistoryByAccount.mockResolvedValue({
        items: [
          {
            type: 'LIVE',
            participation: {
              ...played,
              session: { ...played.session, questions: WITH_IMAGES },
            },
          },
        ],
        total: 1,
      });
      await service.exportLiveReportCsv(HA, SESSION_ID);
      await service.exportAssignmentReportCsv(HA, ASSIGNMENT_ID);
      await service.getLeaderboard(HA, SESSION_ID);
      await service.listHistory(HA, { page: 1, pageSize: 20 });
      await expect(
        service.getLiveReport(OTHER, SESSION_ID),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      await expect(
        service.getAssignmentReport(OTHER, ASSIGNMENT_ID),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });
      expect(images.resolve).not.toHaveBeenCalled();
    });
  });
});
