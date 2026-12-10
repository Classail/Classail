import { NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import {
  TOURNAMENT_CODE_ALPHABET,
  TOURNAMENT_CODE_LENGTH,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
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
const HA: AuthUser = {
  kind: 'REGULAR',
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: null,
  memberships: [],
};
const MINH_ID = '22222222-2222-4222-8222-222222222222';
const TOURNAMENT_ID = '33333333-3333-4333-8333-333333333333';

const tournament = (
  patch: Partial<TournamentWithContent> = {},
): TournamentWithContent => ({
  id: TOURNAMENT_ID,
  ownerId: HA.id,
  name: 'Đấu trường CSC10004',
  description: null,
  code: 'K7M2QX',
  status: 'RUNNING',
  createdAt: NOW,
  startedAt: NOW,
  endedAt: null,
  _count: { participants: 3, rounds: 1 },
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
    listForAccount: jest.fn(),
    findById: jest.fn(),
    findActiveByCode: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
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
  describe('khung dựng sẵn (SCRUM-273)', () => {
    it('trả 501 NOT_IMPLEMENTED tới khi SCRUM-278 xong', async () => {
      const { service } = await setup();
      await expect(service.listMine(HA)).rejects.toBeInstanceOf(
        NotImplementedException,
      );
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

    it('chủ giải thấy toàn bộ bảng điểm, không có isMe hay accountId', () => {
      const view = toTournamentStandings(tournament(), ranked, 1, {
        accountId: HA.id,
        isOwner: true,
      });
      expect(view.rows).toHaveLength(12);
      expect(view.rows[0]).not.toHaveProperty('accountId');
      expect(view.rows.some((r) => r.isMe)).toBe(false);
    });

    it('người chơi ngoài top 10 thấy 10 dòng đầu và dòng của mình', () => {
      const view = toTournamentStandings(tournament(), ranked, 1, {
        accountId: 'acc-12',
        isOwner: false,
      });
      expect(view.rows.map((r) => r.rank)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12,
      ]);
      expect(view.rows[10]).toMatchObject({ name: 'Người 12', isMe: true });
    });

    it('người chơi trong top 10 thấy đúng 10 dòng, dòng của mình có isMe', () => {
      const view = toTournamentStandings(tournament(), ranked, 1, {
        accountId: 'acc-3',
        isOwner: false,
      });
      expect(view.rows).toHaveLength(10);
      expect(view.rows.filter((r) => r.isMe).map((r) => r.rank)).toEqual([3]);
    });

    it('chủ giải thấy mã giải và PIN vòng đang chạy; người chơi không thấy mã', () => {
      const owner = toTournamentDetail(tournament(), HA.id, null);
      expect(owner).toMatchObject({ owned: true, code: 'K7M2QX', me: null });
      expect(owner.rounds[0].pin).toBe('482913');

      const player = toTournamentDetail(tournament(), MINH_ID, {
        name: 'Minh',
        eliminatedAfterRound: null,
      });
      expect(player).toMatchObject({
        owned: false,
        code: null,
        me: { name: 'Minh', eliminatedAfterRound: null },
      });
      expect(player.rounds[0].pin).toBe('482913');
    });

    it('người chơi đã bị loại không thấy PIN của vòng đang chạy', () => {
      const detail = toTournamentDetail(tournament(), MINH_ID, {
        name: 'Minh',
        eliminatedAfterRound: 1,
      });
      expect(detail.rounds[0].pin).toBeNull();
      expect(detail.me).toEqual({ name: 'Minh', eliminatedAfterRound: 1 });
    });
  });

  describe('create (RB-111)', () => {
    it.todo('tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY (RB-43)');
    it.todo(
      'tài khoản thường không thuộc tổ chức nào tạo được giải; giải mới REGISTRATION, có mã 6 ký tự',
    );
    it.todo('mô tả rỗng sau khi trim lưu null');
    it.todo(
      'mã trùng giải chưa kết thúc (P2002) thì sinh lại; 5 lần đều trùng thì INTERNAL_ERROR',
    );
    it.todo('ghi nhật ký tournament.create với orgId null');
  });

  describe('listMine, get', () => {
    it.todo(
      'listMine gồm giải tôi tạo (owned true) và giải tôi tham gia, kể cả đã bị loại',
    );
    it.todo('get giải không có thì TOURNAMENT_NOT_FOUND');
    it.todo(
      'người không phải chủ giải hay người chơi nhận NOT_A_TOURNAMENT_PLAYER',
    );
    it.todo('người chơi đã bị loại vẫn xem được giải, me.eliminatedAfterRound');
  });

  describe('update', () => {
    it.todo('người khác chủ giải nhận NOT_OWNER');
    it.todo('giải ENDED thì TOURNAMENT_ENDED');
    it.todo('description null xoá mô tả; không đổi mã giải');
  });

  describe('join (RB-111, RB-40, RB-100)', () => {
    it.todo('tài khoản quản trị tổ chức nhận REGULAR_ACCOUNT_ONLY (RB-43)');
    it.todo(
      'mã không thuộc giải chưa kết thúc nào thì TOURNAMENT_CODE_INVALID',
    );
    it.todo(
      'giải đang diễn ra thì TOURNAMENT_REGISTRATION_CLOSED (repo.join trả CLOSED)',
    );
    it.todo('đã đủ 120 người thì TOURNAMENT_FULL (repo.join trả FULL)');
    it.todo('vào lặp trả cùng tournamentId, không tạo người chơi trùng');
    it.todo(
      'chủ giải nhập mã giải của mình: trả tournamentId, không tạo người chơi',
    );
    it.todo('bỏ trống tên thì lấy tên tài khoản, cắt còn 16 ký tự');
    it.todo('tên trùng người chơi khác được đánh số "Minh Anh (2)" (RB-40)');
  });

  describe('removeParticipant (RB-111)', () => {
    it.todo('người khác chủ giải nhận NOT_OWNER');
    it.todo('giải đang diễn ra thì TOURNAMENT_REGISTRATION_CLOSED');
    it.todo('giải đã kết thúc thì TOURNAMENT_ENDED');
    it.todo('người chơi không thuộc giải thì PARTICIPANT_NOT_FOUND');
    it.todo('xoá người chơi khi giải còn REGISTRATION, không ghi nhật ký');
  });

  describe('addRound (RB-112)', () => {
    it.todo(
      'người khác chủ giải nhận NOT_OWNER; giải ENDED thì TOURNAMENT_ENDED',
    );
    it.todo(
      'quiz không có thì QUIZ_NOT_FOUND; quiz của người khác thì NOT_OWNER',
    );
    it.todo('quiz chưa xuất bản thì QUIZ_NOT_PUBLISHED');
    it.todo(
      'kind LIVE kèm tuỳ chọn assignment (hoặc ngược lại) thì VALIDATION_FAILED',
    );
    it.todo('vòng mới PENDING, roundIndex = số vòng hiện có + 1');
    it.todo('thêm được vòng khi giải đang diễn ra');
    it.todo('ghi nhật ký tournament.round_add');
  });

  describe('startRound (RB-112)', () => {
    it.todo('đang có vòng khác chạy thì TOURNAMENT_ROUND_RUNNING');
    it.todo(
      'mở vòng không phải vòng PENDING nhỏ nhất, hoặc vòng đã chạy, thì VALIDATION_FAILED',
    );
    it.todo('không còn người chơi chưa bị loại thì VALIDATION_FAILED');
    it.todo('quiz không còn xuất bản thì QUIZ_NOT_PUBLISHED');
    it.todo('mở vòng đầu chuyển giải REGISTRATION → RUNNING, ghi startedAt');
    it.todo(
      'vòng live tạo phiên WAITING kind OPEN với PIN và tuỳ chọn của vòng; response có PIN',
    );
    it.todo(
      'vòng bài tự làm giao cho đúng người chơi còn trong giải lúc mở vòng, kèm tên trong giải',
    );
    it.todo('bản chụp câu hỏi lấy lúc mở vòng (RB-04)');
    it.todo('ghi nhật ký tournament.round_start');
  });

  describe('finishRound (RB-112, RB-113)', () => {
    it.todo('phiên live của vòng chưa ENDED thì TOURNAMENT_ROUND_NOT_ENDED');
    it.todo('bài giao của vòng chưa CLOSED thì TOURNAMENT_ROUND_NOT_ENDED');
    it.todo('vòng chưa mở hoặc đã chốt thì VALIDATION_FAILED');
    it.todo('người không tham gia vòng được 0 điểm vòng');
    it.todo(
      'giữ top 2 sau vòng 1 (A 300, B 200, C 100): C bị loại, eliminatedAfterRound 1 (AC-50)',
    );
    it.todo('người đồng hạng ở vị trí N đều được giữ');
    it.todo('bỏ trống keepTopN hoặc N ≥ số người còn lại thì không ai bị loại');
    it.todo('người đã bị loại ở vòng trước không bị tính lại vào top N');
    it.todo(
      'có người bị loại thì ghi nhật ký tournament.eliminate, không kèm tên hay điểm',
    );
  });

  describe('end (RB-113)', () => {
    it.todo('đang có vòng chạy thì TOURNAMENT_ROUND_RUNNING');
    it.todo('giải đã kết thúc thì TOURNAMENT_ENDED');
    it.todo('kết thúc được khi giải còn REGISTRATION');
    it.todo(
      'vòng PENDING giữ nguyên, không tính điểm; ghi nhật ký tournament.end',
    );
  });

  describe('standings (RB-113, RB-29, RB-16)', () => {
    it.todo(
      'người không phải chủ giải hay người chơi nhận NOT_A_TOURNAMENT_PLAYER',
    );
    it.todo('chỉ tính vòng ENDED; vòng đang chạy không lộ điểm (RB-16)');
    it.todo(
      'vòng 2 bài tự làm (A 1 câu, B 3 câu): B 500 hạng 1, A 400 hạng 2 (AC-50)',
    );
    it.todo(
      'chủ giải thấy toàn bộ; người chơi thấy 10 dòng đầu và dòng của mình',
    );
    it.todo('người bị loại vẫn thấy bảng điểm');
    it.todo('giải kết thúc thì bảng điểm chốt theo các vòng đã kết thúc');
  });
});
