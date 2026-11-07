import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import {
  POINTS_PER_CORRECT,
  type ActivityReport,
  type ActivityView,
  type HistoryItem,
  type LeaderboardView,
  type Paginated,
  type QuestionSnapshot,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type { ActivityQueryDto, HistoryQueryDto } from './reports.dto';
import { ReportsPolicy } from './reports.policy';
import {
  REPORTS_REPOSITORY,
  type ReportsRepository,
} from './reports.repository';

// ---------- Strategy chấm điểm (ADR-0002 mục 3, pattern 7) ----------

/** Kết quả chấm một người trên một bản chụp câu hỏi (RB-17, RB-18). */
export interface ScoreResult {
  /** Tổng số câu của bản chụp, kể cả khi live kết thúc sớm (RB-18). */
  total: number;
  correct: number;
  wrong: number;
  /** Câu chưa trả lời hoặc đã bỏ chọn; tách riêng với sai (RB-18). */
  blank: number;
  /** correct × pointsPerCorrect; không có điểm tốc độ (RB-17). */
  points: number;
  /** correct / total × 100, làm tròn 2 chữ số; total 0 thì 0 (RB-17). */
  accuracy: number;
}

/**
 * Cách chấm điểm. Leaderboard, báo cáo, CSV, lịch sử chỉ gọi Scorer, không tự cộng điểm, nên thêm cách chấm mới
 * chỉ cần một cài đặt Scorer khác. Đặc tả sống: scoreAnswers ở apps/web/src/mock/scoring.ts.
 */
export interface Scorer {
  readonly pointsPerCorrect: number;
  /**
   * Chấm một người. `choices[i]` là lựa chọn 0..3 ở câu i; null hoặc undefined (kể cả thiếu phần tử) là trống.
   * @example 5 câu, 3 đúng, 1 sai, 1 trống → { total: 5, correct: 3, wrong: 1, blank: 1, points: 300, accuracy: 60 } (AC-07)
   */
  score(
    questions: readonly QuestionSnapshot[],
    choices: readonly (number | null | undefined)[],
  ): ScoreResult;
}

/** Cách chấm mặc định: mỗi câu đúng 100 điểm, sai hoặc trống 0 điểm (RB-17, POINTS_PER_CORRECT). */
export const defaultScorer: Scorer = {
  pointsPerCorrect: POINTS_PER_CORRECT,
  score(questions, choices) {
    throw new NotImplementedException(
      `TODO(SCRUM-95): chấm ${questions.length} câu với ${choices.length} lựa chọn: so choices[i] với correctIndex để đếm đúng, sai, trống; points = đúng × ${POINTS_PER_CORRECT}; accuracy = Math.round(đúng / tổng × 10000) / 100`,
    );
  },
};

/**
 * Xếp hạng theo điểm giảm dần, đồng điểm đồng hạng 1, 1, 3; không dùng thời gian trả lời phá hoà (RB-28).
 * Trả mảng mới đã sắp, mỗi phần tử thêm `rank`; người đồng điểm giữ thứ tự đầu vào (sort ổn định).
 * Giống leaderboard() ở apps/web/src/mock/scoring.ts.
 * @example điểm [200, 300, 300] → [300 hạng 1, 300 hạng 1, 200 hạng 3]
 */
export function rankRows<T extends { score: number }>(
  rows: readonly T[],
): (T & { rank: number })[] {
  throw new NotImplementedException(
    `TODO(SCRUM-95): xếp hạng ${rows.length} dòng theo điểm giảm dần, đồng điểm đồng hạng (1, 1, 3)`,
  );
}

// ---------- Use case ----------

/**
 * Use case báo cáo (E7, SCRUM-95): danh sách hoạt động, bảng xếp hạng, báo cáo, xuất CSV, lịch sử. Chỉ đọc dữ liệu.
 * Đặc tả sống: apps/web/src/mock/scoring.ts (điểm, độ chính xác, hạng), apps/web/src/screens/teacher/ActivityReport.tsx
 * (T-09, cột CSV), apps/web/src/screens/teacher/Activities.tsx (T-10), apps/web/src/screens/learner/History.tsx (S-09).
 *
 * Mô-đun này không có hàm mẫu đã làm: đọc list() và get() ở quizzes.service.ts trước khi viết.
 * Dùng sẵn: paginate, toSkipTake (common/http/paginated.ts); hashToken (common/auth/participant-token.decorator.ts);
 * AppError (common/errors/app-error.ts); các hàm đổi dữ liệu ở reports.mapper.ts.
 * Bản chụp câu hỏi (`questions` Json của live và bài giao) ép kiểu sang QuestionSnapshot[] trước khi chấm.
 */
@Injectable()
export class ReportsService {
  /** Strategy chấm điểm; đổi cách chấm chỉ sửa dòng này. */
  private readonly scorer: Scorer = defaultScorer;

  // repo, policy để protected (không phải private) chỉ vì mọi thân hàm còn TODO: noUnusedLocals báo lỗi private chưa đọc.
  constructor(
    @Inject(REPORTS_REPOSITORY) protected readonly repo: ReportsRepository,
    protected readonly policy: ReportsPolicy,
    private readonly clock: ClockService,
  ) {}

  /**
   * GET /activities — danh sách hoạt động của tôi (T-10, BR-TEA-08).
   * Quy tắc:
   * - Chỉ hoạt động do người gọi tạo (ownerId = user.id, RB-19); live và bài giao trộn chung, mới nhất trước.
   * - Lọc `type` (LIVE, ASSIGNMENT); `q` tìm theo tên (live dùng tên quiz); phân trang bằng toSkipTake, trả paginate().
   * - Live kèm advanceMode (BR-TEA-08); bài giao advanceMode null.
   * - participantCount: live đếm người chưa bị mời ra; bài giao đếm lượt đã chốt SUBMITTED, AUTO_CLOSED (RB-30).
   * - Đổi dòng bằng toLiveActivityView, toAssignmentActivityView.
   */
  async listActivities(
    user: AuthUser,
    query: ActivityQueryDto,
  ): Promise<Paginated<ActivityView>> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): hoạt động của ${user.id} (type ${query.type ?? 'tất cả'}, trang ${query.page ?? 1})`,
    );
  }

  /**
   * GET /live-sessions/{id}/leaderboard — bảng xếp hạng cuối phiên (T-07 cho chủ phiên, G-05 cho người chơi).
   * Route @Public(): chủ phiên gửi Bearer token; người chơi gửi X-Participant-Token (khách) hoặc Bearer (tài khoản đã vào phòng).
   * Quy tắc:
   * - Không có phiên: LIVE_NOT_FOUND.
   * - Người xem: policy.resolveLeaderboardViewer với hashToken(participantToken) — chủ phiên thấy toàn bộ; không token
   *   lẫn đăng nhập: UNAUTHENTICATED; token sai hoặc người ngoài phiên: PARTICIPANT_NOT_FOUND; bị mời ra: PARTICIPANT_KICKED.
   * - Chỉ công bố khi phiên ENDED (policy.assertLiveEnded, RB-16, RB-28); chưa kết thúc: LIVE_NOT_ENDED.
   * - Điểm: this.scorer trên bản chụp câu hỏi, 100 điểm mỗi câu đúng (RB-17); bỏ người bị mời ra.
   * - Hạng: rankRows, điểm giảm dần, đồng điểm đồng hạng 1, 1, 3, không dùng thời gian phá hoà (RB-28, AC-14).
   * - Phần được thấy: policy.visibleLeaderboard — chủ phiên toàn bộ, `me` null; người chơi top 10 và `me` là dòng của
   *   mình dù ngoài top 10 (RB-29). `total` = số người được xếp hạng.
   * - Không có email; tên trùng đã có hậu tố (2), (3); avatar null khi phiên bật hideAvatars (RB-29, RB-35).
   */
  async getLeaderboard(
    user: AuthUser | undefined,
    sessionId: string,
    participantToken?: string,
  ): Promise<LeaderboardView> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): bảng xếp hạng phiên ${sessionId} cho ${user?.id ?? 'khách'} (${participantToken ? 'có' : 'không có'} X-Participant-Token), ${this.scorer.pointsPerCorrect} điểm mỗi câu đúng`,
    );
  }

  /**
   * GET /live-sessions/{id}/report — báo cáo phiên live: từng người, từng câu (T-09, BR-TEA-08).
   * Quy tắc:
   * - Không có phiên: LIVE_NOT_FOUND; không phải chủ phiên: NOT_OWNER (policy.assertOwner, RB-19).
   * - Chỉ sau khi phiên ENDED (policy.assertLiveEnded, BR-TEA-08): chưa kết thúc thì LIVE_NOT_ENDED.
   * - participants: người chưa bị mời ra, status null, sắp theo hạng (rankRows); toParticipantResultRow.
   * - Độ chính xác từng người = đúng / tổng số câu bản chụp, kể cả khi kết thúc sớm (RB-17, RB-18); câu chưa trả lời
   *   là trống, tách riêng với sai.
   * - denominator = số người tham gia được tính; questions: toQuestionStat, accuracy = correctCount / denominator (RB-18).
   * - averageScore = tổng điểm / denominator; averageAccuracy = tổng đúng / (denominator × số câu) × 100, làm tròn
   *   2 chữ số; denominator 0 thì 0.
   * - Có advanceMode của phiên (BR-TEA-08); title là tên quiz; className là tên lớp hoặc null (live mở bằng PIN).
   */
  async getLiveReport(
    user: AuthUser,
    sessionId: string,
  ): Promise<ActivityReport> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): báo cáo phiên live ${sessionId} cho ${user.id}`,
    );
  }

  /**
   * GET /assignments/{id}/report — báo cáo bài giao: lượt chốt, tỷ lệ đúng từng câu (T-09, RB-30, AC-12).
   * Quy tắc:
   * - Không có bài: ASSIGNMENT_NOT_FOUND; không phải chủ sở hữu: NOT_OWNER (policy.assertOwner, RB-19).
   * - Chủ bài đọc được cả khi bài còn OPEN để theo dõi; chỉ tính lượt đã chốt (SUBMITTED, AUTO_CLOSED).
   * - denominator = số lượt chốt (RB-30). Người chưa bắt đầu (không có lượt) và đang làm không có dòng; không tạo
   *   điểm 0 cho người chưa bắt đầu (RB-30, AC-12).
   * - participants: status = trạng thái lượt; name = tên trong danh sách được giao, không có thì tên tài khoản; không email.
   * - Điểm, độ chính xác: this.scorer trên bản chụp câu hỏi (RB-17); questions, trung bình tính như getLiveReport.
   * - advanceMode null; endedAt = closedAt; createdAt = openedAt.
   */
  async getAssignmentReport(
    user: AuthUser,
    assignmentId: string,
  ): Promise<ActivityReport> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): báo cáo bài giao ${assignmentId} cho ${user.id}`,
    );
  }

  /**
   * GET /live-sessions/{id}/report.csv — xuất CSV báo cáo phiên live (T-09).
   * Quy tắc:
   * - Cùng quyền và điều kiện như getLiveReport: LIVE_NOT_FOUND, NOT_OWNER, LIVE_NOT_ENDED.
   * - Dòng đầu REPORT_CSV_HEADER (Người tham gia, Điểm, Đúng, Sai, Trống, Độ chính xác (%)); mỗi người một dòng
   *   toReportCsvRow, sắp theo hạng; ghép bằng toCsv (BOM UTF-8, chặn công thức Excel). Không có email (RB-29).
   */
  async exportLiveReportCsv(
    user: AuthUser,
    sessionId: string,
  ): Promise<string> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): xuất CSV phiên live ${sessionId} cho ${user.id} lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * GET /assignments/{id}/report.csv — xuất CSV báo cáo bài giao (T-09).
   * Quy tắc:
   * - Cùng quyền như getAssignmentReport: ASSIGNMENT_NOT_FOUND, NOT_OWNER.
   * - Chỉ lượt đã chốt (RB-30), điểm giảm dần; cột và mã hoá như exportLiveReportCsv. Không có email (RB-29).
   */
  async exportAssignmentReportCsv(
    user: AuthUser,
    assignmentId: string,
  ): Promise<string> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): xuất CSV bài giao ${assignmentId} cho ${user.id}`,
    );
  }

  /**
   * GET /me/history — lịch sử làm bài và live của tôi (S-09).
   * Quy tắc:
   * - Chỉ dữ liệu của người gọi: lượt làm bài giao của user.id và phiên live ENDED đã tham gia bằng tài khoản này
   *   (khách không có lịch sử). Người chưa bắt đầu không có lượt nên không có dòng (RB-30).
   * - Bài giao chưa CLOSED: score và correctCount null (policy.isAssignmentResultPublished, RB-16).
   * - Live: phiên đã ENDED nên luôn có điểm (this.scorer, RB-17).
   * - questionCount = số câu bản chụp; đổi dòng bằng toAttemptHistoryItem, toLiveHistoryItem.
   * - Mới nhất trước; phân trang page, pageSize bằng toSkipTake, trả paginate().
   */
  async listHistory(
    user: AuthUser,
    query: HistoryQueryDto,
  ): Promise<Paginated<HistoryItem>> {
    throw new NotImplementedException(
      `TODO(SCRUM-95): lịch sử của ${user.id} (trang ${query.page ?? 1})`,
    );
  }
}
