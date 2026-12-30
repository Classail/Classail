import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  TOURNAMENT_CODE_ALPHABET,
  TOURNAMENT_CODE_LENGTH,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { EVENTS } from '../../common/events';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { CreateTournamentDto } from './tournaments.dto';
import {
  toTournamentDetail,
  toTournamentStandings,
  type RankedStandingRow,
} from './tournaments.mapper';
import { TournamentsPolicy } from './tournaments.policy';
import {
  TOURNAMENTS_REPOSITORY,
  type TournamentsRepository,
  type TournamentWithContent,
} from './tournaments.repository';
import {
  keepTopN,
  newTournamentCode,
  rankStandings,
  roundPoints,
  TournamentsService,
} from './tournaments.service';

const NOW = new Date('2026-12-05T08:00:00.000Z');
const ORG_ID = '0a000000-0000-4000-8000-000000000001';
const CLASS_ID = '0d000000-0000-4000-8000-000000000001';
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'TEACHER' }],
};
const MINH_ID = '22222222-2222-4222-8222-222222222222';
const MINH: AuthUser = {
  kind: 'REGULAR',
  id: MINH_ID,
  email: 'minh.lq@student.hcmus.edu.vn',
  name: 'Lê Quang Minh',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'LEARNER' }],
};
const VINH: AuthUser = {
  kind: 'ORG_ADMIN',
  id: '66666666-6666-4666-8666-666666666666',
  email: 'vinh.lq@hcmus.edu.vn',
  name: 'Lê Quang Vinh',
  activeOrgId: ORG_ID,
  memberships: [{ orgId: ORG_ID, role: 'ADMIN' }],
};
const TOURNAMENT_ID = '33333333-3333-4333-8333-333333333333';

const tournament = (
  patch: Partial<TournamentWithContent> = {},
): TournamentWithContent => ({
  id: TOURNAMENT_ID,
  ownerId: VINH.id,
  scope: 'ORG',
  orgId: ORG_ID,
  classId: null,
  name: 'Olympic Tin học cấp khoa',
  description: null,
  code: 'K7M2QX',
  status: 'RUNNING',
  createdAt: NOW,
  startedAt: NOW,
  endedAt: null,
  _count: { participants: 3, rounds: 1 },
  classroom: null,
  hosts: [{ accountId: HA.id, account: { name: HA.name } }],
  viewerEntry: null,
  rounds: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      tournamentId: TOURNAMENT_ID,
      roundIndex: 1,
      kind: 'LIVE',
      quizId: '0c000000-0000-4000-8000-000000000003',
      liveSessionId: '55555555-5555-4555-8555-555555555555',
      assignmentId: null,
      status: 'RUNNING',
      keepTopN: null,
      settings: {
        live: {
          advanceMode: 'TEACHER',
          questionDuration: 20,
          speedScoring: true,
        },
      },
      createdAt: NOW,
      startedAt: NOW,
      endedAt: null,
      quiz: { title: 'Ôn tập C++ cơ bản' },
      liveSession: {
        id: '55555555-5555-4555-8555-555555555555',
        pin: '482913',
        status: 'RUNNING',
      },
      assignment: null,
    },
  ],
  ...patch,
});

async function setup() {
  const repo = {
    listVisible: jest.fn(),
    findById: jest.fn(),
    findActiveByCode: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findClass: jest.fn(),
    isClassMember: jest.fn(),
    findOrgTeacherIds: jest.fn(),
    findParticipant: jest.fn(),
    findParticipantById: jest.fn(),
    listParticipants: jest.fn(),
    join: jest.fn(),
    removeParticipant: jest.fn(),
    findQuizForRound: jest.fn(),
    findRoundSettings: jest.fn(),
    addRound: jest.fn(),
    startRound: jest.fn(),
    finishRound: jest.fn(),
    listEndedRoundResults: jest.fn(),
    findRoundResult: jest.fn(),
    end: jest.fn(),
  } satisfies Record<keyof TournamentsRepository, jest.Mock>;
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      TournamentsService,
      TournamentsPolicy,
      { provide: TOURNAMENTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  return { service: moduleRef.get(TournamentsService), repo, events };
}

describe('TournamentsService', () => {
  const OUTSIDER: AuthUser = {
    kind: 'REGULAR',
    id: '88888888-8888-4888-8888-888888888888',
    email: 'ngoai@hcmus.edu.vn',
    name: 'Người Ngoài',
    activeOrgId: '0a000000-0000-4000-8000-000000000099',
    memberships: [
      { orgId: '0a000000-0000-4000-8000-000000000099', role: 'LEARNER' },
    ],
  };
  const QUIZ_ID = '0c000000-0000-4000-8000-000000000003';
  const participant = (
    id: string,
    accountId: string,
    name: string,
    eliminatedAfterRound: number | null = null,
  ) => ({
    id,
    tournamentId: TOURNAMENT_ID,
    accountId,
    name,
    joinedAt: NOW,
    eliminatedAfterRound,
  });

  describe('CreateTournamentDto (RB-111)', () => {
    const errorsOf = async (body: object) =>
      (await validate(plainToInstance(CreateTournamentDto, body))).map(
        (error) => error.property,
      );

    it('scope CLASS cần classId, không cần hostIds', async () => {
      await expect(
        errorsOf({ name: 'Thử thách', scope: 'CLASS', classId: CLASS_ID }),
      ).resolves.toEqual([]);
      await expect(
        errorsOf({ name: 'Thử thách', scope: 'CLASS' }),
      ).resolves.toEqual(['classId']);
    });

    it('scope ORG cần 1 đến 5 người dẫn không trùng', async () => {
      await expect(
        errorsOf({ name: 'Olympic', scope: 'ORG', hostIds: [HA.id] }),
      ).resolves.toEqual([]);
      await expect(
        errorsOf({ name: 'Olympic', scope: 'ORG', hostIds: [] }),
      ).resolves.toEqual(['hostIds']);
      await expect(
        errorsOf({ name: 'Olympic', scope: 'ORG', hostIds: [HA.id, HA.id] }),
      ).resolves.toEqual(['hostIds']);
      await expect(
        errorsOf({
          name: 'Olympic',
          scope: 'ORG',
          hostIds: Array.from(
            { length: 6 },
            (_, i) => `1111111${i}-1111-4111-8111-111111111111`,
          ),
        }),
      ).resolves.toEqual(['hostIds']);
    });

    it('không có giải công khai: scope khác ORG, CLASS bị từ chối', async () => {
      await expect(
        errorsOf({ name: 'Giải mở', scope: 'PUBLIC' }),
      ).resolves.toEqual(['scope']);
    });
  });

  describe('policy (RB-43, RB-111, RB-112)', () => {
    const policy = new TournamentsPolicy();
    const orgTournament = tournament();
    const cls = {
      id: CLASS_ID,
      orgId: ORG_ID,
      ownerId: HA.id,
      name: 'CSC10001 Nhập môn lập trình',
      archivedAt: null,
    };

    it('quản trị tổ chức là người tạo, không phải người dẫn; giảng viên được chọn là người dẫn', () => {
      expect(policy.isCreator(VINH, orgTournament)).toBe(true);
      expect(policy.isHost(VINH, orgTournament)).toBe(false);
      expect(policy.isManager(VINH, orgTournament)).toBe(true);
      expect(policy.isHost(HA, orgTournament)).toBe(true);
      expect(policy.isManager(MINH, orgTournament)).toBe(false);
    });

    it('chỉ người dẫn thêm, mở, chốt vòng; người tạo nhận TOURNAMENT_HOST_ONLY', () => {
      expect(() => policy.assertHost(HA, orgTournament)).not.toThrow();
      expect(() => policy.assertHost(VINH, orgTournament)).toThrow(
        expect.objectContaining({ code: 'TOURNAMENT_HOST_ONLY' }),
      );
      expect(() => policy.assertManager(MINH, orgTournament)).toThrow(
        expect.objectContaining({ code: 'TOURNAMENT_HOST_ONLY' }),
      );
    });

    it('giải cấp tổ chức: chỉ quản trị của tổ chức đang chọn tạo được', () => {
      expect(policy.assertCanCreateOrgTournament(VINH)).toBe(ORG_ID);
      expect(() => policy.assertCanCreateOrgTournament(HA)).toThrow(
        expect.objectContaining({ code: 'ADMIN_ACCOUNT_ONLY' }),
      );
      expect(() =>
        policy.assertCanCreateOrgTournament({ ...VINH, activeOrgId: null }),
      ).toThrow(expect.objectContaining({ code: 'ADMIN_ACCOUNT_ONLY' }));
    });

    it('giải cấp lớp: chỉ chủ lớp, lớp chưa lưu trữ (RB-46)', () => {
      expect(() =>
        policy.assertCanCreateClassTournament(HA, cls),
      ).not.toThrow();
      expect(() => policy.assertCanCreateClassTournament(VINH, cls)).toThrow(
        expect.objectContaining({ code: 'REGULAR_ACCOUNT_ONLY' }),
      );
      expect(() => policy.assertCanCreateClassTournament(MINH, cls)).toThrow(
        expect.objectContaining({ code: 'NOT_OWNER' }),
      );
      expect(() =>
        policy.assertCanCreateClassTournament(
          { ...HA, id: MINH_ID },
          { ...cls },
        ),
      ).toThrow(expect.objectContaining({ code: 'NOT_OWNER' }));
      expect(() =>
        policy.assertCanCreateClassTournament(HA, {
          ...cls,
          archivedAt: NOW,
        }),
      ).toThrow(expect.objectContaining({ code: 'CLASS_ARCHIVED' }));
    });

    it('người chơi giải cấp tổ chức là Giảng viên hoặc Người học, không phải quản trị', () => {
      expect(policy.isOrgPlayer(HA, ORG_ID)).toBe(true);
      expect(policy.isOrgPlayer(MINH, ORG_ID)).toBe(true);
      expect(policy.isOrgPlayer(VINH, ORG_ID)).toBe(false);
      expect(policy.isOrgPlayer(MINH, CLASS_ID)).toBe(false);
    });
  });

  describe('hàm thuần (RB-111 đến RB-113)', () => {
    it('newTournamentCode sinh 6 ký tự trong bảng chữ, không có 0, O, 1, I, L', () => {
      for (let i = 0; i < 50; i += 1) {
        const code = newTournamentCode();
        expect(code).toHaveLength(TOURNAMENT_CODE_LENGTH);
        expect(
          [...code].every((ch) => TOURNAMENT_CODE_ALPHABET.includes(ch)),
        ).toBe(true);
        expect(code).not.toMatch(/[0O1IL]/);
      }
      expect(newTournamentCode(() => 0)).toBe('222222');
    });

    it('roundPoints: live giữ điểm phiên, bài tự làm là số câu đúng × 100', () => {
      expect(roundPoints('LIVE', 2750)).toBe(2750);
      expect(roundPoints('ASSIGNMENT', 7)).toBe(700);
      expect(roundPoints('ASSIGNMENT', 0)).toBe(0);
    });

    it('rankStandings cộng điểm các vòng, xếp giảm dần, đồng hạng 1, 1, 3', () => {
      const ranked = rankStandings([
        { name: 'Cường', rounds: [100, 0] },
        { name: 'An', rounds: [300, 100] },
        { name: 'Bình', rounds: [200, 300] },
        { name: 'Dũng', rounds: [400, 0] },
        { name: 'Giang', rounds: [] },
      ]);
      expect(ranked.map((r) => [r.name, r.total, r.rank])).toEqual([
        ['Bình', 500, 1],
        ['An', 400, 2],
        ['Dũng', 400, 2],
        ['Cường', 100, 4],
        ['Giang', 0, 5],
      ]);
    });

    it('rankStandings: AC-50, B 500 hạng 1, A 400 hạng 2, C bị loại vẫn có hạng', () => {
      const ranked = rankStandings([
        { name: 'A', rounds: [300, 100] },
        { name: 'B', rounds: [200, 300] },
        { name: 'C', rounds: [100, 0] },
      ]);
      expect(ranked.map((r) => `${r.rank} ${r.name} ${r.total}`)).toEqual([
        '1 B 500',
        '2 A 400',
        '3 C 100',
      ]);
    });

    it('rankStandings không đổi mảng đầu vào; mảng rỗng trả rỗng', () => {
      const rows = [
        { name: 'A', rounds: [1] },
        { name: 'B', rounds: [2] },
      ];
      rankStandings(rows);
      expect(rows.map((r) => r.name)).toEqual(['A', 'B']);
      expect(rankStandings([])).toEqual([]);
    });

    it('keepTopN giữ mọi người đồng hạng ở vị trí N', () => {
      const ranked = rankStandings([
        { name: 'A', rounds: [300] },
        { name: 'B', rounds: [200] },
        { name: 'C', rounds: [200] },
        { name: 'D', rounds: [100] },
      ]);
      const names = (n: number) => keepTopN(ranked, n).map((r) => r.name);
      expect(names(1)).toEqual(['A']);
      expect(names(2)).toEqual(['A', 'B', 'C']);
      expect(names(3)).toEqual(['A', 'B', 'C']);
      expect(names(4)).toEqual(['A', 'B', 'C', 'D']);
      expect(names(120)).toEqual(['A', 'B', 'C', 'D']);
    });

    it('keepTopN: tất cả đồng điểm thì không ai bị loại', () => {
      const ranked = rankStandings([
        { name: 'A', rounds: [0] },
        { name: 'B', rounds: [0] },
      ]);
      expect(keepTopN(ranked, 1)).toHaveLength(2);
    });

    it('keepTopN với N < 1 hoặc không nguyên thì VALIDATION_FAILED', () => {
      expect(() => keepTopN([], 0)).toThrow(
        expect.objectContaining({ code: 'VALIDATION_FAILED' }),
      );
      expect(() => keepTopN([], 1.5)).toThrow(
        expect.objectContaining({ code: 'VALIDATION_FAILED' }),
      );
    });
  });

  describe('mapper (RB-29, RB-111, RB-113)', () => {
    const row = (i: number): RankedStandingRow => ({
      accountId: `acc-${i}`,
      rank: i,
      name: `Người ${i}`,
      total: 1000 - i,
      rounds: [1000 - i],
      eliminatedAfterRound: null,
    });
    const ranked = Array.from({ length: 12 }, (_, i) => row(i + 1));

    it('người tạo, người dẫn thấy toàn bộ bảng điểm, không có isMe hay accountId', () => {
      const view = toTournamentStandings(tournament(), ranked, 1, {
        accountId: HA.id,
        isManager: true,
      });
      expect(view.rows).toHaveLength(12);
      expect(view.rows[0]).not.toHaveProperty('accountId');
      expect(view.rows.some((r) => r.isMe)).toBe(false);
    });

    it('người chơi ngoài top 10 thấy 10 dòng đầu và dòng của mình', () => {
      const view = toTournamentStandings(tournament(), ranked, 1, {
        accountId: 'acc-12',
        isManager: false,
      });
      expect(view.rows.map((r) => r.rank)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12,
      ]);
      expect(view.rows[10]).toMatchObject({ name: 'Người 12', isMe: true });
    });

    it('người chơi trong top 10 thấy đúng 10 dòng, dòng của mình có isMe', () => {
      const view = toTournamentStandings(tournament(), ranked, 1, {
        accountId: 'acc-3',
        isManager: false,
      });
      expect(view.rows).toHaveLength(10);
      expect(view.rows.filter((r) => r.isMe).map((r) => r.rank)).toEqual([3]);
    });

    const entry = (eliminatedAfterRound: number | null) => ({
      id: '77777777-7777-4777-8777-777777777777',
      name: 'Minh',
      eliminatedAfterRound,
    });

    it('người tạo và người dẫn thấy mã giải và PIN vòng đang chạy; người chơi không thấy mã', () => {
      const creator = toTournamentDetail(tournament(), VINH.id);
      expect(creator).toMatchObject({
        scope: 'ORG',
        orgId: ORG_ID,
        hosts: [{ accountId: HA.id, name: HA.name }],
        viewer: { isCreator: true, isHost: false, joined: false },
        code: 'K7M2QX',
        me: null,
      });
      expect(creator.rounds[0].pin).toBe('482913');

      const host = toTournamentDetail(tournament(), HA.id);
      expect(host).toMatchObject({
        viewer: { isCreator: false, isHost: true, joined: false },
        code: 'K7M2QX',
      });

      const player = toTournamentDetail(
        tournament({ viewerEntry: entry(null) }),
        MINH_ID,
      );
      expect(player).toMatchObject({
        viewer: { isCreator: false, isHost: false, joined: true },
        code: null,
        me: { name: 'Minh', eliminatedAfterRound: null },
      });
      expect(player.rounds[0].pin).toBe('482913');
    });

    it('thành viên chưa vào giải không thấy mã, PIN; giải cấp lớp có tên lớp', () => {
      const detail = toTournamentDetail(
        tournament({
          scope: 'CLASS',
          classId: CLASS_ID,
          classroom: { name: 'CSC10001 Nhập môn lập trình' },
        }),
        MINH_ID,
      );
      expect(detail).toMatchObject({
        classId: CLASS_ID,
        className: 'CSC10001 Nhập môn lập trình',
        viewer: { joined: false },
        code: null,
        me: null,
      });
      expect(detail.rounds[0].pin).toBeNull();
    });

    it('người chơi đã bị loại không thấy PIN của vòng đang chạy', () => {
      const detail = toTournamentDetail(
        tournament({ viewerEntry: entry(1) }),
        MINH_ID,
      );
      expect(detail.rounds[0].pin).toBeNull();
      expect(detail.me).toEqual({ name: 'Minh', eliminatedAfterRound: 1 });
    });
  });

  describe('create (RB-111)', () => {
    it('scope ORG: quản trị tổ chức tạo với hostIds là giảng viên tổ chức, ghi audit có orgId', async () => {
      const { service, repo, events } = await setup();
      repo.findOrgTeacherIds.mockResolvedValue([HA.id]);
      repo.create.mockResolvedValue(
        tournament({
          status: 'REGISTRATION',
          startedAt: null,
          rounds: [],
          _count: { participants: 0, rounds: 0 },
        }),
      );

      const res = await service.create(VINH, {
        name: '  Olympic Tin học cấp khoa  ',
        description: '   ',
        scope: 'ORG',
        hostIds: [HA.id],
      });

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: VINH.id,
          scope: 'ORG',
          orgId: ORG_ID,
          classId: null,
          hostIds: [HA.id],
          name: 'Olympic Tin học cấp khoa',
          description: null,
        }),
      );
      expect(res.code).toHaveLength(TOURNAMENT_CODE_LENGTH);
      expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
        actorId: VINH.id,
        action: 'tournament.create',
        targetId: TOURNAMENT_ID,
        orgId: ORG_ID,
      });
    });

    it('scope ORG: hostIds không phải giảng viên JOINED thì VALIDATION_FAILED; giảng viên tạo nhận ADMIN_ACCOUNT_ONLY', async () => {
      const { service, repo } = await setup();
      repo.findOrgTeacherIds.mockResolvedValue([]);
      await expect(
        service.create(VINH, {
          name: 'Olympic',
          scope: 'ORG',
          hostIds: [MINH.id],
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

      await expect(
        service.create(HA, { name: 'Olympic', scope: 'ORG', hostIds: [HA.id] }),
      ).rejects.toMatchObject({ code: 'ADMIN_ACCOUNT_ONLY' });

      await expect(
        service.create(VINH, {
          name: 'Olympic',
          scope: 'ORG',
          classId: CLASS_ID,
          hostIds: [HA.id],
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    });

    it('scope CLASS: giảng viên phụ trách tạo là người dẫn duy nhất; kiểm lớp thiếu, khác chủ, lưu trữ, kèm hostIds', async () => {
      const { service, repo } = await setup();
      await expect(
        service.create(HA, {
          name: 'Thử thách',
          scope: 'CLASS',
          classId: CLASS_ID,
          hostIds: [HA.id],
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

      repo.findClass.mockResolvedValueOnce(null);
      await expect(
        service.create(HA, {
          name: 'Thử thách',
          scope: 'CLASS',
          classId: CLASS_ID,
        }),
      ).rejects.toMatchObject({ code: 'CLASS_NOT_FOUND' });

      repo.findClass.mockResolvedValueOnce({
        id: CLASS_ID,
        orgId: ORG_ID,
        ownerId: HA.id,
        name: 'CSC10001',
        archivedAt: NOW,
      });
      await expect(
        service.create(HA, {
          name: 'Thử thách',
          scope: 'CLASS',
          classId: CLASS_ID,
        }),
      ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });

      repo.findClass.mockResolvedValueOnce({
        id: CLASS_ID,
        orgId: ORG_ID,
        ownerId: HA.id,
        name: 'CSC10001',
        archivedAt: null,
      });
      repo.create.mockResolvedValue(
        tournament({
          ownerId: HA.id,
          scope: 'CLASS',
          classId: CLASS_ID,
          classroom: { name: 'CSC10001' },
          status: 'REGISTRATION',
          rounds: [],
        }),
      );
      const res = await service.create(HA, {
        name: 'Thử thách lớp',
        scope: 'CLASS',
        classId: CLASS_ID,
      });
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: HA.id,
          scope: 'CLASS',
          orgId: ORG_ID,
          classId: CLASS_ID,
          hostIds: [HA.id],
        }),
      );
      expect(res.className).toBe('CSC10001');
    });

    it('mã trùng (P2002) thì sinh lại; 5 lần đều trùng thì INTERNAL_ERROR', async () => {
      const { service, repo } = await setup();
      repo.findOrgTeacherIds.mockResolvedValue([HA.id]);
      repo.create.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.create(VINH, { name: 'Giải', scope: 'ORG', hostIds: [HA.id] }),
      ).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
      expect(repo.create).toHaveBeenCalledTimes(5);
    });
  });

  describe('list, get, update', () => {
    it('lớp hay tổ chức của giải đang bị khoá: người dẫn và người chơi đều nhận ORG_SUSPENDED (RB-116)', async () => {
      const { service, repo } = await setup();
      for (const scope of ['CLASS', 'ORG'] as const) {
        repo.findById.mockResolvedValue(
          tournament({ scope, classId: scope === 'CLASS' ? CLASS_ID : null }),
        );
        for (const who of [HA, MINH]) {
          const user = { ...who, suspendedOrgIds: [ORG_ID] };
          await expect(service.get(user, TOURNAMENT_ID)).rejects.toMatchObject({
            code: 'ORG_SUSPENDED',
          });
          await expect(
            service.standings(user, TOURNAMENT_ID),
          ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
        }
        await expect(
          service.end({ ...HA, suspendedOrgIds: [ORG_ID] }, TOURNAMENT_ID),
        ).rejects.toMatchObject({ code: 'ORG_SUSPENDED' });
      }
    });

    it('list: chưa chọn tổ chức vẫn thấy giải của lớp mình (RB-46); có tổ chức thì thêm giải của tổ chức đó', async () => {
      const { service, repo } = await setup();
      repo.listVisible.mockResolvedValue([]);
      await expect(
        service.list({ ...HA, activeOrgId: null }, {}),
      ).resolves.toEqual([]);
      expect(repo.listVisible).toHaveBeenCalledWith({
        orgId: null,
        viewerId: HA.id,
        classId: undefined,
      });

      repo.listVisible.mockResolvedValue([tournament()]);
      const items = await service.list(HA, { classId: CLASS_ID });
      expect(repo.listVisible).toHaveBeenCalledWith({
        orgId: ORG_ID,
        viewerId: HA.id,
        classId: CLASS_ID,
      });
      expect(items[0].viewer.isHost).toBe(true);
    });

    it('get: TOURNAMENT_NOT_FOUND, TOURNAMENT_OUT_OF_SCOPE, thành viên chưa vào giải và người bị loại xem được', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValueOnce(null);
      await expect(service.get(HA, TOURNAMENT_ID)).rejects.toMatchObject({
        code: 'TOURNAMENT_NOT_FOUND',
      });

      repo.findById.mockResolvedValueOnce(tournament());
      await expect(service.get(OUTSIDER, TOURNAMENT_ID)).rejects.toMatchObject({
        code: 'TOURNAMENT_OUT_OF_SCOPE',
      });

      repo.findById.mockResolvedValueOnce(tournament({ viewerEntry: null }));
      const memberView = await service.get(MINH, TOURNAMENT_ID);
      expect(memberView.code).toBeNull();
      expect(memberView.viewer.joined).toBe(false);

      repo.findById.mockResolvedValueOnce(
        tournament({
          viewerEntry: { id: 'p-1', name: 'Minh', eliminatedAfterRound: 1 },
        }),
      );
      const outView = await service.get(MINH, TOURNAMENT_ID);
      expect(outView.me).toEqual({ name: 'Minh', eliminatedAfterRound: 1 });
    });

    it('update: TOURNAMENT_HOST_ONLY, TOURNAMENT_ENDED, đổi hostIds kiểm creator & không đang là người chơi', async () => {
      const { service, repo } = await setup();
      repo.findById.mockResolvedValue(tournament());
      await expect(
        service.update(MINH, TOURNAMENT_ID, { name: 'Đổi' }),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_HOST_ONLY' });

      await expect(
        service.update(HA, TOURNAMENT_ID, { hostIds: [HA.id] }),
      ).rejects.toMatchObject({ code: 'NOT_OWNER' });

      repo.findOrgTeacherIds.mockResolvedValue([HA.id]);
      repo.listParticipants.mockResolvedValue([
        participant('p-1', HA.id, 'Hà'),
      ]);
      await expect(
        service.update(VINH, TOURNAMENT_ID, { hostIds: [HA.id] }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });

      repo.listParticipants.mockResolvedValue([]);
      repo.update.mockResolvedValue(tournament({ description: null }));
      await service.update(VINH, TOURNAMENT_ID, {
        description: null,
        hostIds: [HA.id],
      });
      expect(repo.update).toHaveBeenCalledWith(
        TOURNAMENT_ID,
        { description: null, hostIds: [HA.id] },
        VINH.id,
      );
    });
  });

  describe('join, joinById & removeParticipant (RB-111, RB-40, RB-100)', () => {
    it('join & joinById: chặn ORG_ADMIN, mã sai, ngoài phạm vi, đóng đăng ký, đủ 120, người quản lý, đánh số tên trùng', async () => {
      const { service, repo } = await setup();
      await expect(
        service.join(VINH, { code: 'K7M2QX' }),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });

      repo.findActiveByCode.mockResolvedValue(null);
      await expect(
        service.join(MINH, { code: 'XXXXXX' }),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_CODE_INVALID' });

      repo.findActiveByCode.mockResolvedValue(tournament());
      repo.findById.mockResolvedValue(tournament());
      await expect(
        service.join(OUTSIDER, { code: 'K7M2QX' }),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_OUT_OF_SCOPE' });

      // Người dẫn vào giải mình dẫn: trả tournamentId, không tạo người chơi
      await expect(service.joinById(HA, TOURNAMENT_ID, {})).resolves.toEqual({
        tournamentId: TOURNAMENT_ID,
      });
      expect(repo.join).not.toHaveBeenCalled();

      // Giải cấp lớp: kiểm isClassMember
      repo.findById.mockResolvedValueOnce(
        tournament({ scope: 'CLASS', classId: CLASS_ID }),
      );
      repo.isClassMember.mockResolvedValueOnce(false);
      await expect(
        service.joinById(MINH, TOURNAMENT_ID, {}),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_OUT_OF_SCOPE' });

      repo.findById.mockResolvedValue(tournament());
      repo.join.mockResolvedValueOnce({ outcome: 'CLOSED' });
      await expect(
        service.joinById(MINH, TOURNAMENT_ID, {}),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_REGISTRATION_CLOSED' });

      repo.join.mockResolvedValueOnce({ outcome: 'FULL' });
      await expect(
        service.joinById(MINH, TOURNAMENT_ID, {}),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_FULL' });

      repo.join.mockImplementationOnce(async ({ nameFor }) => {
        expect(nameFor(['Minh Anh'])).toBe('Minh Anh (2)');
        return { outcome: 'JOINED', participantId: 'p-2' };
      });
      await expect(
        service.joinById(MINH, TOURNAMENT_ID, { name: 'Minh Anh' }),
      ).resolves.toEqual({ tournamentId: TOURNAMENT_ID });
    });

    it('removeParticipant: quản trị tạo giải loại được khi REGISTRATION; chặn RUNNING, ENDED, người ngoài', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(tournament({ status: 'REGISTRATION' }));
      await expect(
        service.removeParticipant(MINH, TOURNAMENT_ID, 'p-1'),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_HOST_ONLY' });

      repo.findParticipantById.mockResolvedValue(
        participant('p-1', MINH.id, 'Minh'),
      );
      repo.removeParticipant.mockResolvedValue(true);
      await service.removeParticipant(VINH, TOURNAMENT_ID, 'p-1');
      expect(events.emit).not.toHaveBeenCalled();
    });
  });

  describe('addRound, startRound, finishRound, end, standings (RB-112, RB-113)', () => {
    it('addRound: chỉ người dẫn (chặn quản trị tạo giải), kiểm quiz, ghi audit có orgId', async () => {
      const { service, repo, events } = await setup();
      await expect(
        service.addRound(VINH, TOURNAMENT_ID, {
          quizId: QUIZ_ID,
          kind: 'LIVE',
        }),
      ).rejects.toMatchObject({ code: 'REGULAR_ACCOUNT_ONLY' });

      repo.findById.mockResolvedValue(tournament());
      repo.findQuizForRound.mockResolvedValue({
        id: QUIZ_ID,
        ownerId: HA.id,
        status: 'PUBLISHED',
        title: 'Quiz 1',
        questions: [],
      });
      repo.addRound.mockResolvedValue(tournament().rounds[0]);
      await service.addRound(HA, TOURNAMENT_ID, {
        quizId: QUIZ_ID,
        kind: 'LIVE',
      });
      expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
        actorId: HA.id,
        action: 'tournament.round_add',
        targetId: TOURNAMENT_ID,
        orgId: ORG_ID,
      });
    });

    it('startRound: chỉ người dẫn, hostId là người dẫn mở vòng, mở vòng đầu chuyển giải RUNNING', async () => {
      const { service, repo, events } = await setup();
      const pendingRound = {
        ...tournament().rounds[0],
        status: 'PENDING' as const,
        liveSessionId: null,
        liveSession: null,
      };
      repo.findById.mockResolvedValue(
        tournament({ status: 'REGISTRATION', rounds: [pendingRound] }),
      );
      repo.listParticipants.mockResolvedValue([
        participant('p-1', MINH.id, 'Minh'),
      ]);
      repo.findQuizForRound.mockResolvedValue({
        id: QUIZ_ID,
        ownerId: HA.id,
        status: 'PUBLISHED',
        title: 'Ôn tập C++ cơ bản',
        questions: [],
      });
      repo.findRoundSettings.mockResolvedValue({
        live: {
          advanceMode: 'TEACHER',
          questionDuration: 20,
          speedScoring: true,
        },
      });
      repo.startRound.mockResolvedValue(tournament().rounds[0]);

      const res = await service.startRound(HA, TOURNAMENT_ID, 1);
      expect(res.round.pin).toBe('482913');
      expect(repo.startRound).toHaveBeenCalledWith(
        expect.objectContaining({ hostId: HA.id, startTournament: true }),
      );
      expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
        actorId: HA.id,
        action: 'tournament.round_start',
        targetId: TOURNAMENT_ID,
        orgId: ORG_ID,
      });
    });

    it.each(['LIVE', 'ASSIGNMENT'] as const)(
      'startRound %s: chụp đủ ảnh của câu và lựa chọn, chỉ imageId và alt (RB-157, SCRUM-178 TC-18)',
      async (kind) => {
        const { service, repo } = await setup();
        const media = {
          image: {
            imageId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            alt: 'Bốn cây nhị phân',
          },
          optionImages: [
            null,
            { imageId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', alt: '' },
            null,
            null,
          ],
        };
        const base = {
          quizId: QUIZ_ID,
          type: 'SINGLE_CHOICE' as const,
          details: null,
          explanation: null,
        };
        repo.findById.mockResolvedValue(
          tournament({
            rounds: [
              {
                ...tournament().rounds[0],
                kind,
                status: 'PENDING',
                liveSessionId: null,
                liveSession: null,
              },
            ],
          }),
        );
        repo.listParticipants.mockResolvedValue([
          participant('p-1', MINH.id, 'Minh'),
        ]);
        repo.findQuizForRound.mockResolvedValue({
          id: QUIZ_ID,
          ownerId: HA.id,
          status: 'PUBLISHED',
          title: 'Ôn tập CSC10004',
          questions: [
            {
              ...base,
              id: 'q-1',
              position: 0,
              text: 'Cây nào là cây AVL?',
              options: ['Cây A', '', 'Cây C', 'Cây D'],
              correctIndex: 1,
              media,
            },
            {
              ...base,
              id: 'q-2',
              position: 1,
              text: 'Độ phức tạp tìm kiếm trên cây AVL?',
              options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
              correctIndex: 1,
              media: null,
            },
          ],
        });
        repo.findRoundSettings.mockResolvedValue({});
        repo.startRound.mockResolvedValue(tournament().rounds[0]);

        await service.startRound(HA, TOURNAMENT_ID, 1);
        const { questions, live, assignment } =
          repo.startRound.mock.calls[0][0];
        expect(Boolean(live)).toBe(kind === 'LIVE');
        expect(Boolean(assignment)).toBe(kind === 'ASSIGNMENT');
        expect(questions).toEqual([
          {
            text: 'Cây nào là cây AVL?',
            options: ['Cây A', '', 'Cây C', 'Cây D'],
            correctIndex: 1,
            ...media,
          },
          {
            text: 'Độ phức tạp tìm kiếm trên cây AVL?',
            options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
            correctIndex: 1,
          },
        ]);
      },
    );

    it('finishRound (AC-50): phiên chưa ENDED thì TOURNAMENT_ROUND_NOT_ENDED; giữ top 2 loại C và ghi audit', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValue(tournament());
      await expect(
        service.finishRound(HA, TOURNAMENT_ID, 1, { keepTopN: 2 }),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_ROUND_NOT_ENDED' });

      const endedLiveRound = {
        ...tournament().rounds[0],
        liveSession: {
          id: '55555555-5555-4555-8555-555555555555',
          pin: '482913',
          status: 'ENDED' as const,
        },
      };
      repo.findById.mockResolvedValue(tournament({ rounds: [endedLiveRound] }));
      repo.listParticipants.mockResolvedValue([
        participant('p-a', 'acc-a', 'A'),
        participant('p-b', 'acc-b', 'B'),
        participant('p-c', 'acc-c', 'C'),
      ]);
      repo.listEndedRoundResults.mockResolvedValue([]);
      repo.findRoundResult.mockResolvedValue({
        roundIndex: 1,
        kind: 'LIVE',
        results: [
          { accountId: 'acc-a', value: 300 },
          { accountId: 'acc-b', value: 200 },
          { accountId: 'acc-c', value: 100 },
        ],
      });
      repo.finishRound.mockResolvedValue(true);

      const board = await service.finishRound(HA, TOURNAMENT_ID, 1, {
        keepTopN: 2,
      });
      expect(repo.finishRound).toHaveBeenCalledWith(
        expect.objectContaining({
          roundIndex: 1,
          keepTopN: 2,
          eliminatedParticipantIds: ['p-c'],
        }),
      );
      expect(board.rows.find((r) => r.name === 'C')?.eliminatedAfterRound).toBe(
        1,
      );
      expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
        actorId: HA.id,
        action: 'tournament.eliminate',
        targetId: TOURNAMENT_ID,
        orgId: ORG_ID,
      });
    });

    it('end & standings: quản trị tạo giải kết thúc được; thành viên chưa vào giải nhận NOT_A_TOURNAMENT_PLAYER; AC-50 tính đúng', async () => {
      const { service, repo, events } = await setup();
      repo.findById.mockResolvedValueOnce(
        tournament({ status: 'REGISTRATION', rounds: [] }),
      );
      repo.end.mockResolvedValue(true);
      repo.findById.mockResolvedValueOnce(
        tournament({ status: 'ENDED', endedAt: NOW, rounds: [] }),
      );
      const ended = await service.end(VINH, TOURNAMENT_ID);
      expect(ended.status).toBe('ENDED');
      expect(events.emit).toHaveBeenCalledWith(EVENTS.auditAction, {
        actorId: VINH.id,
        action: 'tournament.end',
        targetId: TOURNAMENT_ID,
        orgId: ORG_ID,
      });

      // Thành viên chưa vào giải: NOT_A_TOURNAMENT_PLAYER; người ngoài phạm vi: TOURNAMENT_OUT_OF_SCOPE
      repo.findById.mockResolvedValue(
        tournament({ status: 'ENDED', viewerEntry: null }),
      );
      await expect(
        service.standings(MINH, TOURNAMENT_ID),
      ).rejects.toMatchObject({
        code: 'NOT_A_TOURNAMENT_PLAYER',
      });
      await expect(
        service.standings(OUTSIDER, TOURNAMENT_ID),
      ).rejects.toMatchObject({ code: 'TOURNAMENT_OUT_OF_SCOPE' });

      // AC-50: vòng 1 LIVE (A 300, B 200, C 100), vòng 2 ASSIGNMENT (A 1 câu, B 3 câu)
      repo.listParticipants.mockResolvedValue([
        participant('p-a', 'acc-a', 'A'),
        participant('p-b', 'acc-b', 'B'),
        participant('p-c', 'acc-c', 'C', 1),
      ]);
      repo.listEndedRoundResults.mockResolvedValue([
        {
          roundIndex: 1,
          kind: 'LIVE',
          results: [
            { accountId: 'acc-a', value: 300 },
            { accountId: 'acc-b', value: 200 },
            { accountId: 'acc-c', value: 100 },
          ],
        },
        {
          roundIndex: 2,
          kind: 'ASSIGNMENT',
          results: [
            { accountId: 'acc-a', value: 1 },
            { accountId: 'acc-b', value: 3 },
          ],
        },
      ]);
      const board = await service.standings(VINH, TOURNAMENT_ID);
      expect(board.roundsCounted).toBe(2);
      expect(board.rows.map((r) => [r.rank, r.name, r.total])).toEqual([
        [1, 'B', 500],
        [2, 'A', 400],
        [3, 'C', 100],
      ]);
    });
  });
});
