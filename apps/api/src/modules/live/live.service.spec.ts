import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../../common/auth/auth-user';
import { canTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { readSnapshot, toQuestionForPlayer } from './live.mapper';
import { LivePolicy } from './live.policy';
import {
  LIVE_REPOSITORY,
  type LiveRepository,
  type LiveSessionWithQuiz,
} from './live.repository';
import { LIVE_TRANSITIONS, LiveService } from './live.service';

// Mẫu unit test cho service: repository và EventEmitter2 là đối tượng giả (jest.fn), không cần database.
// Giờ máy chủ cố định qua ClockService giả (NFR-09): test timer bằng cách đổi NOW, không dùng setTimeout.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

const HA: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  activeOrgId: null,
  memberships: [],
};
const OTHER: AuthUser = {
  ...HA,
  id: '22222222-2222-4222-8222-222222222222',
};
const NOW = new Date('2026-11-07T08:00:00.000Z');

const session = (
  patch: Partial<LiveSessionWithQuiz> = {},
): LiveSessionWithQuiz => ({
  id: '44444444-4444-4444-8444-444444444444',
  ownerId: HA.id,
  title: 'Cây AVL và cây đỏ-đen',
  quizId: '33333333-3333-4333-8333-333333333333',
  classId: null,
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

async function setup() {
  const repo: jest.Mocked<Pick<LiveRepository, 'findSessionById'>> = {
    findSessionById: jest.fn(),
  };
  const events = { emit: jest.fn() };
  const moduleRef = await Test.createTestingModule({
    providers: [
      LiveService,
      LivePolicy,
      { provide: LIVE_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
      { provide: EventEmitter2, useValue: events },
    ],
  }).compile();
  return { service: moduleRef.get(LiveService), repo, events };
}

describe('LiveService', () => {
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
      const [first] = readSnapshot(session());
      const question = toQuestionForPlayer(first, 0);
      expect(question).toEqual({
        index: 0,
        text: first.text,
        options: first.options,
      });
      expect(question).not.toHaveProperty('correctIndex');
    });
  });

  describe('create', () => {
    it.todo(
      'tạo phiên WAITING với PIN 6 chữ số chưa dùng bởi phiên chưa kết thúc (RB-06)',
    );
    it.todo(
      'chụp câu hỏi của quiz vào phiên; sửa quiz sau đó không đổi phiên (RB-04)',
    );
    it.todo(
      'trả QUIZ_NOT_FOUND khi không có quiz, NOT_OWNER khi quiz của người khác',
    );
    it.todo('trả QUIZ_NOT_PUBLISHED khi quiz còn nháp hoặc là bản sửa (RB-03)');
    it.todo('chặn tài khoản quản trị tổ chức mở live (RB-43)');
    it.todo(
      'live lớp cần vai trò Giảng viên ở tổ chức của lớp và là chủ lớp (RB-46)',
    );
    it.todo(
      'live lớp trả CLASS_NOT_FOUND khi không có lớp, CLASS_ARCHIVED khi lớp đã lưu trữ',
    );
    it.todo('live mở bỏ qua classId');
  });

  describe('getHostView', () => {
    it.todo(
      'chỉ hiện correctIndex khi câu hiện tại đã khoá hoặc phiên đã kết thúc (RB-16)',
    );
    it.todo(
      'questionEndsAt = questionStartedAt + questionDuration, serverTime theo clock (RB-26, NFR-09)',
    );
    it.todo('answeredCount chỉ đếm người chưa bị loại đã trả lời câu hiện tại');
    it.todo(
      'chế độ tự động: mọi người xong thì phiên tự kết thúc khi đọc (RB-39)',
    );
  });

  describe('update', () => {
    it.todo(
      'đổi hideAvatars ở mọi trạng thái, không đổi dữ liệu nhân vật (RB-42)',
    );
    it.todo('phát live.changed session.updated');
  });

  describe('start', () => {
    it.todo('trả LIVE_NO_PARTICIPANTS khi chưa có người chưa bị loại (RB-08)');
    it.todo(
      'trả LIVE_ALREADY_STARTED khi đang chạy, LIVE_ENDED khi đã kết thúc (RB-05)',
    );
    it.todo(
      'chế độ giáo viên mở câu 0 lúc clock.now(); chế độ tự động giao câu 0 cho từng người (RB-38)',
    );
    it.todo(
      'bấm bắt đầu lặp đồng thời (repo.startSession false) trả LIVE_ALREADY_STARTED',
    );
    it.todo('phát live.changed session.started');
  });

  describe('nextQuestion', () => {
    it.todo('chỉ chế độ giáo viên và chỉ khi đang chạy (RB-08, RB-39)');
    it.todo('chuyển sớm thì câu cũ khoá ngay (RB-27)');
    it.todo('đang ở câu cuối thì kết thúc phiên với endedEarly false');
    it.todo('bấm chuyển lặp đồng thời không bỏ qua câu (AC-03)');
    it.todo('phát live.changed question.opened');
  });

  describe('end', () => {
    it.todo(
      'WAITING hoặc RUNNING sang ENDED; gọi lặp trả trạng thái hiện tại (RB-05)',
    );
    it.todo(
      'endedEarly theo số câu đã mở (giáo viên) hoặc người chưa xong (tự động)',
    );
    it.todo('phát live.changed session.ended');
  });

  describe('listParticipants', () => {
    it.todo(
      'chỉ người chưa bị loại theo thứ tự vào phòng, không có đúng sai (RB-16, RB-39)',
    );
    it.todo(
      'chế độ tự động trả câu đang làm của từng người theo giờ máy chủ (RB-38)',
    );
  });

  describe('kick', () => {
    it.todo(
      'chỉ loại khi phòng CHỜ, sau đó trả LIVE_ALREADY_STARTED hoặc LIVE_ENDED (RB-41)',
    );
    it.todo('trả PARTICIPANT_NOT_FOUND khi người không thuộc phiên');
    it.todo('loại lặp không lỗi; ghi kickedAt theo clock, không xoá dòng');
    it.todo('phát live.changed participant.left kèm participantId');
  });

  describe('lookupRoom', () => {
    it.todo('trả ROOM_NOT_FOUND khi không có phòng với PIN');
    it.todo('ưu tiên phòng chưa kết thúc; joinable chỉ khi CHỜ (RB-06, RB-07)');
  });

  describe('join', () => {
    it.todo(
      'trả LIVE_NOT_FOUND khi không có phiên, LIVE_ENDED khi đã kết thúc (RB-06)',
    );
    it.todo(
      'người mới vào khi phiên đang chạy thì LIVE_ALREADY_STARTED (RB-07)',
    );
    it.todo(
      'live mở: tên trim 1 đến 16 ký tự, không chỉ khoảng trắng, sai thì NAME_INVALID (RB-40)',
    );
    it.todo('tên trùng thêm hậu tố (2), (3) (RB-29, RB-40)');
    it.todo(
      'live lớp: chưa đăng nhập thì UNAUTHENTICATED, ngoài danh sách lớp thì NOT_IN_CLASS_ROSTER (RB-22, RB-46)',
    );
    it.todo('live lớp: bỏ trống tên thì dùng tên tài khoản (BR-LRN-08)');
    it.todo(
      'live lớp: tài khoản đã vào được cấp token mới cho dòng cũ, kể cả khi đang chạy (RB-07, RB-09)',
    );
    it.todo('chỉ lưu hashToken, trả participantToken gốc một lần (DR-04)');
    it.todo('phát live.changed participant.joined');
  });

  describe('getMyState', () => {
    it.todo(
      'trả PARTICIPANT_NOT_FOUND khi token sai hoặc thuộc phiên khác (AC-08)',
    );
    it.todo('người bị loại nhận kicked = true (RB-41)');
    it.todo(
      'câu hiện tại không có correctIndex, myChoice không kèm đúng sai (RB-16)',
    );
    it.todo(
      'refresh không đặt lại timer; chế độ tự động hết giờ tự sang câu (RB-26, RB-38)',
    );
  });

  describe('updateMyAvatar', () => {
    it.todo(
      'chỉ đổi khi phòng CHỜ, sau đó trả LIVE_ALREADY_STARTED hoặc LIVE_ENDED (RB-36)',
    );
    it.todo('người bị loại trả PARTICIPANT_KICKED (RB-41)');
    it.todo('phát live.changed participant.updated để sảnh tải lại');
  });

  describe('answer', () => {
    it.todo(
      'ghi lần đầu trả ACCEPTED, 100 điểm nếu đúng, 0 nếu sai, không điểm tốc độ (RB-17)',
    );
    it.todo(
      'gửi lặp trả DUPLICATE với lựa chọn cũ, kể cả khi đã chuyển câu hoặc kết thúc (RB-09, RB-10)',
    );
    it.todo('gửi đồng thời (insertAnswerIfAbsent created false) trả DUPLICATE');
    it.todo(
      'tại hoặc sau mốc hết giờ trả ANSWER_LOCKED theo giờ máy chủ (RB-26, NFR-09)',
    );
    it.todo('câu đã qua hoặc chưa tới trả ANSWER_LOCKED (RB-27, RB-38)');
    it.todo('phiên chưa chạy trả LIVE_NOT_RUNNING, đã kết thúc trả LIVE_ENDED');
    it.todo('người bị loại trả PARTICIPANT_KICKED (RB-41)');
    it.todo('chế độ giáo viên không tự chuyển câu sau khi trả lời (RB-08)');
    it.todo(
      'chế độ tự động sang câu tiếp ngay; người cuối cùng xong thì phiên kết thúc (RB-38, RB-39)',
    );
    it.todo(
      'ghi lần đầu phát live.changed answer.received; DUPLICATE không phát',
    );
  });

  describe('hàm phụ và strategy', () => {
    it.todo('newPin trả đúng 6 chữ số, 100000 đến 999999 (RB-06)');
    it.todo('uniqueName giống apps/web/src/mock/live.ts (RB-29, RB-40)');
    it.todo(
      'teacherAdvance: câu chung của phòng, khoá tại mốc hết giờ, không tự chuyển (RB-08, RB-26)',
    );
    it.todo(
      'autoAdvance: câu hiện tại tính theo giờ máy chủ, hết giờ tự sang câu, hết câu thì null (RB-38)',
    );
  });
});
