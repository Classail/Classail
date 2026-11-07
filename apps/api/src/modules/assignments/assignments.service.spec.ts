import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import type { QuestionSnapshot } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { assertTransition, canTransition } from '../../common/state-machine';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { toQuestionsForPlayer } from './assignments.mapper';
import { AssignmentsPolicy } from './assignments.policy';
import {
  ASSIGNMENTS_REPOSITORY,
  type AssignmentsRepository,
} from './assignments.repository';
import {
  ASSIGNMENT_TRANSITIONS,
  ATTEMPT_TRANSITIONS,
  AssignmentsService,
} from './assignments.service';

// Mẫu unit test cho service: repository và events là đối tượng giả (jest.fn), policy thật, giờ cố định.
// Viết test cho từng quy tắc trước khi viết thân hàm; đổi it.todo thành it khi làm xong.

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

  describe('create', () => {
    it.todo(
      'chặn người không có vai trò Giảng viên (ORG_ROLE_REQUIRED, RB-46)',
    );
    it.todo('trả QUIZ_NOT_FOUND khi không có quiz');
    it.todo('chỉ giao quiz của mình (NOT_OWNER, RB-19)');
    it.todo('chỉ giao quiz đã xuất bản (QUIZ_NOT_PUBLISHED, RB-03)');
    it.todo('trả CLASS_NOT_FOUND khi không có lớp');
    it.todo('chỉ giao cho lớp mình sở hữu (NOT_OWNER, RB-21)');
    it.todo('không giao cho lớp đã lưu trữ (CLASS_ARCHIVED)');
    it.todo(
      'chốt danh sách được giao là thành viên còn trong lớp, kèm tên (RB-22, RB-23)',
    );
    it.todo('giao bằng link tạo bài classId null, danh sách rỗng');
    it.todo(
      'chụp câu hỏi theo position, title theo tên quiz, openedAt theo clock (RB-04)',
    );
    it.todo('giao lại cùng quiz tạo bài mới độc lập (RB-11)');
  });

  describe('list', () => {
    it.todo('chặn người không có vai trò Giảng viên (ORG_ROLE_REQUIRED)');
    it.todo(
      'chỉ lấy bài của người gọi, lọc classId và status, mặc định mới giao trước',
    );
    it.todo('submittedCount đếm lượt SUBMITTED và AUTO_CLOSED (RB-30)');
  });

  describe('get', () => {
    it.todo('trả ASSIGNMENT_NOT_FOUND khi không có bài');
    it.todo('chặn người không phải chủ sở hữu (NOT_OWNER, RB-19)');
    it.todo(
      'người chưa bắt đầu là NOT_STARTED, không có điểm 0 (RB-15, RB-30)',
    );
    it.todo('completionRate 20/30 = 66,67 (RB-30, AC-12)');
  });

  describe('close', () => {
    it.todo('trả ASSIGNMENT_NOT_FOUND khi không có bài');
    it.todo('chặn người không phải chủ sở hữu (NOT_OWNER, RB-19)');
    it.todo('bài đã đóng trả ASSIGNMENT_CLOSED (RB-12)');
    it.todo(
      'đóng trong một giao dịch, chốt lượt IN_PROGRESS thành AUTO_CLOSED với closedAt theo clock (RB-15)',
    );
    it.todo(
      'repo.closeWithAttempts trả null (đóng trùng lúc) thì ASSIGNMENT_CLOSED (RB-20)',
    );
    it.todo('không tạo lượt cho người chưa bắt đầu (RB-15)');
    it.todo(
      'phát EVENTS.assignmentClosed sau giao dịch với người có lượt đã chốt (RB-16)',
    );
  });

  describe('listMine', () => {
    it.todo('chặn người không có vai trò Người học (ORG_ROLE_REQUIRED, RB-46)');
    it.todo(
      'chỉ bài có tôi trong danh sách được giao, kèm lượt của tôi (RB-22, RB-23)',
    );
    it.todo('correctCount null khi bài còn mở (RB-16)');
    it.todo('sắp đang làm, chưa làm, chờ công bố, đã đóng; mới giao trước');
  });

  describe('startAttempt', () => {
    it.todo('trả ASSIGNMENT_NOT_FOUND khi không có bài');
    it.todo(
      'bài theo lớp cần vai trò Người học ở tổ chức của lớp (ORG_ROLE_REQUIRED, RB-46)',
    );
    it.todo(
      'người ngoài danh sách chốt lúc giao bị chặn (NOT_A_RECIPIENT, RB-22, RB-23)',
    );
    it.todo(
      'bài giao bằng link: tài khoản thường có link làm được và được thêm vào danh sách',
    );
    it.todo(
      'bài giao bằng link chặn tài khoản quản trị (REGULAR_ACCOUNT_ONLY, RB-43)',
    );
    it.todo('đã có lượt thì trả lượt cũ, không tạo lượt thứ hai (RB-11)');
    it.todo('chưa có lượt mà bài đã đóng thì ASSIGNMENT_CLOSED');
    it.todo(
      'repo.startAttempt trả null (bài vừa đóng) thì ASSIGNMENT_CLOSED (RB-20)',
    );
    it.todo('response không có đáp án đúng (RB-16)');
  });

  describe('getAttempt', () => {
    it.todo('trả ATTEMPT_NOT_FOUND khi không có lượt');
    it.todo('chặn người không phải người làm (NOT_OWNER, RB-19)');
    it.todo('không có correctIndex, answers đủ độ dài số câu (RB-16)');
    it.todo(
      'trả version và currentIndex để tiếp tục trên thiết bị khác (RB-13)',
    );
  });

  describe('saveAnswer', () => {
    it.todo('trả ATTEMPT_NOT_FOUND khi không có lượt');
    it.todo('chặn người không phải người làm (NOT_OWNER, RB-19)');
    it.todo('questionIndex ngoài khoảng số câu trả VALIDATION_FAILED');
    it.todo('lượt đã nộp trả ATTEMPT_SUBMITTED (RB-14)');
    it.todo('lượt bị chốt hoặc bài đã đóng trả ASSIGNMENT_CLOSED (RB-15)');
    it.todo('version khớp thì lưu, tăng version, savedAt theo clock (RB-13)');
    it.todo('choice null là bỏ chọn');
    it.todo('version cũ trả VERSION_CONFLICT, không ghi đè (RB-13, S-08)');
    it.todo(
      'repo trả null vì bài vừa đóng thì ASSIGNMENT_CLOSED, không nhận đáp án sau đóng (RB-20)',
    );
  });

  describe('updateAttempt', () => {
    it.todo('trả ATTEMPT_NOT_FOUND khi không có lượt');
    it.todo('chặn người không phải người làm (NOT_OWNER, RB-19)');
    it.todo('currentIndex ngoài khoảng số câu trả VALIDATION_FAILED');
    it.todo(
      'lượt đã nộp trả ATTEMPT_SUBMITTED, bị chốt hay bài đóng trả ASSIGNMENT_CLOSED',
    );
    it.todo('không tăng version');
  });

  describe('submit', () => {
    it.todo('trả ATTEMPT_NOT_FOUND khi không có lượt');
    it.todo('chặn người không phải người làm (NOT_OWNER, RB-19)');
    it.todo('nộp lặp trả cùng lượt, không lỗi (RB-14)');
    it.todo(
      'lượt bị chốt hoặc bài đã đóng trả ASSIGNMENT_CLOSED (RB-15, RB-20)',
    );
    it.todo('IN_PROGRESS → SUBMITTED, submittedAt theo clock, tăng version');
    it.todo(
      'repo.submitIfInProgress trả null thì đọc lại và áp lại quy tắc (RB-20)',
    );
    it.todo('response không có điểm hay đáp án trước công bố (RB-16)');
  });

  describe('getResult', () => {
    it.todo('trả ATTEMPT_NOT_FOUND khi không có lượt');
    it.todo('chặn người không phải người làm (NOT_OWNER, RB-19)');
    it.todo('bài còn mở trả RESULT_NOT_PUBLISHED dù đã nộp (RB-16)');
    it.todo('3 đúng, 1 sai, 1 trống cho 300 điểm và 60 (RB-17, RB-18, AC-07)');
    it.todo('status phân biệt SUBMITTED với AUTO_CLOSED (RB-15)');
  });
});
