import { Test } from '@nestjs/testing';
import { POINTS_PER_CORRECT } from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { ReportsPolicy } from './reports.policy';
import {
  REPORTS_REPOSITORY,
  type ReportsRepository,
} from './reports.repository';
import { defaultScorer, ReportsService } from './reports.service';

// Mẫu unit test cho service: repository là đối tượng giả (jest.fn), policy thật, giờ cố định; không cần database.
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

async function setup() {
  const repo: jest.Mocked<ReportsRepository> = {
    listActivitiesByOwner: jest.fn(),
    findLiveWithResults: jest.fn(),
    findAssignmentWithResults: jest.fn(),
    listHistoryByAccount: jest.fn(),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ReportsService,
      ReportsPolicy,
      { provide: REPORTS_REPOSITORY, useValue: repo },
      { provide: ClockService, useValue: { now: () => NOW } },
    ],
  }).compile();
  return {
    service: moduleRef.get(ReportsService),
    policy: moduleRef.get(ReportsPolicy),
    repo,
  };
}

describe('ReportsService', () => {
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
    it.todo(
      'AC-07: 5 câu, 3 đúng, 1 sai, 1 trống → 300 điểm, 60%, sai và trống tách riêng (RB-17, RB-18)',
    );
    it.todo('độ chính xác làm tròn 2 chữ số: 2/3 câu đúng → 66.67 (RB-17)');
    it.todo('thiếu phần tử hoặc null trong choices tính là trống');
    it.todo('quiz 0 câu cho độ chính xác 0, không chia cho 0');
    it.todo(
      'rankRows: điểm 200, 300, 300 → hạng 1, 1, 3; không dùng thời gian phá hoà (RB-28)',
    );
  });

  describe('listActivities (T-10)', () => {
    it.todo(
      'chỉ lấy hoạt động của người gọi, live và bài giao trộn chung, mới nhất trước (RB-19)',
    );
    it.todo('lọc type LIVE hoặc ASSIGNMENT, tìm theo tên, phân trang');
    it.todo('live kèm advanceMode, bài giao advanceMode null (BR-TEA-08)');
    it.todo(
      'participantCount: live đếm người chưa bị mời ra, bài giao đếm lượt đã chốt (RB-30)',
    );
  });

  describe('getLeaderboard (T-07, G-05)', () => {
    it.todo('trả LIVE_NOT_FOUND khi không có phiên');
    it.todo('phiên chưa ENDED thì LIVE_NOT_ENDED (RB-16, RB-28)');
    it.todo('chủ phiên thấy toàn bộ bảng, me null (RB-29)');
    it.todo(
      'người chơi gửi X-Participant-Token thấy top 10 và dòng của mình dù ngoài top 10 (RB-29, AC-14)',
    );
    it.todo('nhận người chơi bằng tài khoản đã vào phòng khi không gửi token');
    it.todo('không token, không đăng nhập: UNAUTHENTICATED');
    it.todo('token sai hoặc người ngoài phiên: PARTICIPANT_NOT_FOUND (RB-29)');
    it.todo('người bị mời ra: PARTICIPANT_KICKED, không có trong bảng');
    it.todo(
      'đồng điểm đồng hạng 1, 1, 3; không dùng thời gian phá hoà (RB-28, AC-14)',
    );
    it.todo(
      'không có email; tên trùng giữ hậu tố (2), (3); avatar null khi hideAvatars (RB-29)',
    );
  });

  describe('getLiveReport (T-09)', () => {
    it.todo('trả LIVE_NOT_FOUND khi không có phiên');
    it.todo('chặn người không phải chủ phiên (NOT_OWNER, RB-19)');
    it.todo('phiên chưa ENDED thì LIVE_NOT_ENDED (BR-TEA-08)');
    it.todo(
      'kết thúc sớm vẫn chia cho tổng số câu bản chụp; sai và trống tách riêng (RB-18)',
    );
    it.todo(
      'mẫu số là số người tham gia; tỷ lệ đúng từng câu = đúng / mẫu số, làm tròn 2 chữ số',
    );
    it.todo('participants sắp theo hạng, không gồm người bị mời ra');
    it.todo('báo cáo có advanceMode của phiên (BR-TEA-08)');
  });

  describe('getAssignmentReport (T-09)', () => {
    it.todo('trả ASSIGNMENT_NOT_FOUND khi không có bài');
    it.todo('chặn người không phải chủ bài (NOT_OWNER, RB-19)');
    it.todo('đọc được khi bài còn OPEN; chỉ tính lượt SUBMITTED, AUTO_CLOSED');
    it.todo(
      'AC-12: 30 người được giao, 20 lượt chốt → denominator 20; 10 người chưa bắt đầu không có dòng điểm 0 (RB-30)',
    );
    it.todo(
      'tên lấy từ danh sách được giao, không có thì tên tài khoản; không có email',
    );
  });

  describe('xuất CSV (T-09)', () => {
    it.todo(
      'CSV live: cùng quyền như báo cáo; cột Người tham gia, Điểm, Đúng, Sai, Trống, Độ chính xác (%); sắp theo hạng',
    );
    it.todo('CSV bài giao: chỉ lượt đã chốt, cùng quyền như báo cáo');
    it.todo(
      'CSV có BOM UTF-8, ô trong ngoặc kép, dấu " nhân đôi, chặn ô bắt đầu bằng = + - @',
    );
  });

  describe('listHistory (S-09)', () => {
    it.todo(
      'chỉ lượt làm của người gọi và live ENDED đã tham gia bằng tài khoản này',
    );
    it.todo('bài giao chưa CLOSED: score và correctCount null (RB-16)');
    it.todo('người chưa bắt đầu không có dòng (RB-30)');
    it.todo('mới nhất trước, phân trang page, pageSize');
  });
});
