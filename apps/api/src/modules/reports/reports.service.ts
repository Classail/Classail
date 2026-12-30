import { Inject, Injectable } from '@nestjs/common';
import {
  type ActivityReport,
  type ActivityView,
  type AnswerValue,
  type AntiCheatSettings,
  type AnyQuestionSnapshot,
  type HistoryItem,
  type LeaderboardView,
  type Paginated,
  POINTS_PER_CORRECT,
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  readAnswerValue,
} from '@classail/contracts';
import {
  defaultScorer,
  type ScoreResult,
  type Scorer,
  type StoredAnswer,
} from '../../common/scoring';
import type { AuthUser } from '../../common/auth/auth-user';
import { hashToken } from '../../common/auth/participant-token.decorator';
import { AppError } from '../../common/errors/app-error';
import { paginate, toSkipTake } from '../../common/http/paginated';
import {
  questionImageIds,
  toPlayerMedia,
  type QuestionMediaSource,
} from '../../common/questions';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { QuestionImagesService } from '../question-images/question-images.service';
import type { ActivityQueryDto, HistoryQueryDto } from './reports.dto';
import {
  REPORT_CSV_HEADER,
  VIOLATION_CSV_HEADER,
  toAssignmentActivityView,
  toAttemptHistoryItem,
  toCsv,
  toLeaderboardRow,
  toLiveActivityView,
  toLiveHistoryItem,
  toParticipantResultRow,
  toQuestionStat,
  toReportCsvRow,
  toViolationCsvCells,
} from './reports.mapper';
import { ReportsPolicy } from './reports.policy';
import {
  REPORTS_REPOSITORY,
  type AssignmentWithResults,
  type LiveSessionWithResults,
  type ReportsRepository,
} from './reports.repository';

/** Bản chụp câu hỏi lưu dạng Json; dữ liệu cũ hoặc hỏng thì coi như không có câu nào. */
function toQuestionSnapshots(value: unknown): AnyQuestionSnapshot[] {
  return Array.isArray(value) ? (value as AnyQuestionSnapshot[]) : [];
}

/**
 * Đáp án lưu trong DB chỉ có dòng cho câu đã tương tác; dựng lại mảng theo questionIndex. response sai hình (dữ liệu
 * cũ) coi như không có, dùng choice (SCRUM-282).
 */
function choicesByQuestionIndex(
  questions: readonly AnyQuestionSnapshot[],
  answers: readonly {
    questionIndex: number;
    choice: number | null;
    response?: unknown;
  }[],
): StoredAnswer[] {
  return questions.map((_, index) =>
    (() => {
      const answer = answers.find((a) => a.questionIndex === index);
      if (!answer) return null;
      return readAnswerValue(answer.response) ?? answer.choice;
    })(),
  );
}

/**
 * Chấm một người tham gia live: số câu đúng, sai, trống và độ chính xác luôn theo scorer (RB-17, RB-18).
 * Khi phiên bật điểm tốc độ (RB-110), tổng điểm cộng từ điểm đã lưu của từng câu đúng (50 đến 100).
 */
function scoreLiveParticipant(
  scorer: Scorer,
  speedScoring: boolean | undefined,
  questions: readonly AnyQuestionSnapshot[],
  answers: readonly {
    questionIndex: number;
    choice: number | null;
    response?: unknown;
    points: number;
  }[],
): { choices: StoredAnswer[]; result: ScoreResult } {
  const choices = choicesByQuestionIndex(questions, answers);
  const base = scorer.score(questions, choices);
  if (!speedScoring) return { choices, result: base };
  let points = 0;
  questions.forEach((question, index) => {
    if (!isGradedType(questionTypeOf(question))) return;
    const stored = choices[index];
    const value: AnswerValue | null | undefined =
      typeof stored === 'number' ? { choice: stored } : stored;
    if (gradeAnswer(question, value) !== 'CORRECT') return;
    const row = answers.find((a) => a.questionIndex === index);
    points += row ? row.points : POINTS_PER_CORRECT;
  });
  return { choices, result: { ...base, points } };
}

function toQuestionStats(
  questions: readonly AnyQuestionSnapshot[],
  participantChoices: readonly (readonly StoredAnswer[])[],
  denominator: number,
) {
  return questions.map((question, index) =>
    toQuestionStat(
      index,
      question,
      participantChoices.map((choices) => choices[index]),
      denominator,
    ),
  );
}

function averageScoreOf(
  scores: readonly ScoreResult[],
  denominator: number,
): number {
  const totalPoints = scores.reduce((sum, score) => sum + score.points, 0);
  return denominator > 0
    ? Math.round((totalPoints / denominator) * 100) / 100
    : 0;
}

function averageAccuracyOf(
  scores: readonly ScoreResult[],
  denominator: number,
  questionCount: number,
): number {
  const totalCorrect = scores.reduce((sum, score) => sum + score.correct, 0);
  const totalAnswers = denominator * questionCount;
  return totalAnswers > 0
    ? Math.round((totalCorrect / totalAnswers) * 10000) / 100
    : 0;
}

// ---------- Strategy chấm điểm (ADR-0002 mục 3, pattern 7) ----------

// Giữ đường import cũ cho các consumer hiện có; quy tắc nằm ở common/scoring.
export { defaultScorer } from '../../common/scoring';
export type { ScoreResult, Scorer } from '../../common/scoring';

/**
 * Xếp hạng theo điểm giảm dần, đồng điểm đồng hạng 1, 1, 3; không dùng thời gian trả lời phá hoà (RB-28).
 * Trả mảng mới đã sắp, mỗi phần tử thêm `rank`; người đồng điểm giữ thứ tự đầu vào (sort ổn định).
 * Giống leaderboard() ở apps/web/src/mock/scoring.ts.
 * @example điểm [200, 300, 300] → [300 hạng 1, 300 hạng 1, 200 hạng 3]
 */
export function rankRows<T extends { score: number }>(
  rows: readonly T[],
): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  let currentRank = 1;
  return sorted.map((row, index) => {
    if (index > 0 && row.score !== sorted[index - 1].score) {
      currentRank = index + 1;
    }
    return { ...row, rank: currentRank };
  });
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

  // clock để protected (không phải private) vì service chỉ đọc dữ liệu, không dùng giờ máy chủ;
  // noUnusedLocals báo lỗi thuộc tính private không được đọc.
  constructor(
    @Inject(REPORTS_REPOSITORY) private readonly repo: ReportsRepository,
    private readonly policy: ReportsPolicy,
    protected readonly clock: ClockService,
    private readonly images: QuestionImagesService,
  ) {}

  /**
   * GET /activities — danh sách hoạt động của tôi (T-10, BR-TEA-08).
   * Quy tắc:
   * - Chỉ hoạt động do người gọi tạo (ownerId = user.id, RB-19); live và bài giao trộn chung, mới nhất trước.
   * - Lọc `type` (LIVE, ASSIGNMENT), `classId` (hoạt động của một nhóm); `q` tìm theo tên (live dùng tên quiz); phân trang bằng toSkipTake, trả paginate().
   * - Live kèm advanceMode (BR-TEA-08); bài giao advanceMode null.
   * - participantCount: live đếm người chưa bị mời ra; bài giao đếm lượt đã chốt SUBMITTED, AUTO_CLOSED (RB-30).
   * - Đổi dòng bằng toLiveActivityView, toAssignmentActivityView.
   */
  async listActivities(
    user: AuthUser,
    query: ActivityQueryDto,
  ): Promise<Paginated<ActivityView>> {
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.listActivitiesByOwner({
      ownerId: user.id,
      type: query.type,
      classId: query.classId,
      q: query.q,
      skip,
      take,
    });
    const data = items.map((item) =>
      item.type === 'LIVE'
        ? toLiveActivityView(item.live)
        : toAssignmentActivityView(item.assignment),
    );
    return paginate(data, total, query);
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
   * - Không có email; tên trùng đã có hậu tố (2), (3). Chỉ ẩn avatar ở response chủ phiên khi bật hideAvatars;
   *   người chơi luôn giữ nhân vật đã chọn (RB-29, RB-35, RB-42).
   */
  async getLeaderboard(
    user: AuthUser | undefined,
    sessionId: string,
    participantToken?: string,
  ): Promise<LeaderboardView> {
    const session = await this.repo.findLiveWithResults(sessionId);
    if (!session) {
      throw new AppError(
        'LIVE_NOT_FOUND',
        'Không tìm thấy phiên trực tiếp này.',
      );
    }
    const tokenHash = participantToken
      ? hashToken(participantToken)
      : undefined;
    const viewer = this.policy.resolveLeaderboardViewer(
      session,
      user,
      tokenHash,
    );
    this.policy.assertLiveEnded(session);

    const questions = toQuestionSnapshots(session.questions);
    const candidates = session.participants
      .filter((participant) => participant.kickedAt === null)
      .map((participant) => {
        const { result } = scoreLiveParticipant(
          this.scorer,
          session.speedScoring,
          questions,
          participant.answers,
        );
        return {
          participantId: participant.id,
          participant,
          result,
          score: result.points,
          correctCount: result.correct,
        };
      });
    const ranked = rankRows(candidates);
    const visible = this.policy.visibleLeaderboard(viewer, ranked);
    const hideAvatars = viewer.role === 'HOST' && session.hideAvatars;
    const toRow = (
      row: (typeof ranked)[number],
    ): ReturnType<typeof toLeaderboardRow> =>
      toLeaderboardRow(row.participant, row.result, row.rank, hideAvatars);

    const gradedQuestionCount = questions.filter((q) =>
      isGradedType(questionTypeOf(q)),
    ).length;
    return {
      sessionId: session.id,
      // Phiên có câu khảo sát hoặc trả lời mở: người chơi tính tỷ lệ đúng trên số câu có chấm.
      ...(gradedQuestionCount < questions.length
        ? { gradedQuestionCount }
        : {}),
      rows: visible.rows.map(toRow),
      me: visible.me ? toRow(visible.me) : null,
      total: ranked.length,
    };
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
   * - Có advanceMode của phiên (BR-TEA-08); title là tên quiz chụp lúc tạo phiên (RB-04); className là tên lớp hoặc null (live mở bằng PIN).
   * - Câu có ảnh trả ảnh trong bản chụp với URL ký, không có imageId (RB-157).
   */
  async getLiveReport(
    user: AuthUser,
    sessionId: string,
  ): Promise<ActivityReport> {
    const { session, report } = await this.loadLiveReport(user, sessionId);
    return this.withImages(report, toQuestionSnapshots(session.questions));
  }

  /** Báo cáo chưa có ảnh, dùng chung cho JSON và CSV; CSV không cần ký URL ảnh. */
  private async loadLiveReport(
    user: AuthUser,
    sessionId: string,
  ): Promise<{ session: LiveSessionWithResults; report: ActivityReport }> {
    const session = await this.repo.findLiveWithResults(sessionId);
    if (!session) {
      throw new AppError(
        'LIVE_NOT_FOUND',
        'Không tìm thấy phiên trực tiếp này.',
      );
    }
    this.policy.assertOwner(user, session);
    this.policy.assertLiveEnded(session);

    const questions = toQuestionSnapshots(session.questions);
    const activeParticipants = session.participants.filter(
      (participant) => participant.kickedAt === null,
    );
    const scored = activeParticipants.map((participant) => {
      const { choices, result } = scoreLiveParticipant(
        this.scorer,
        session.speedScoring,
        questions,
        participant.answers,
      );
      return {
        participant,
        choices,
        result,
      };
    });
    const denominator = scored.length;
    const participantRows = scored.map(({ participant, result }) => ({
      ...toParticipantResultRow(
        { id: participant.id, name: participant.name, status: null },
        result,
      ),
      ...(session.kind === 'CLASS'
        ? {
            studentLink: {
              accountId: participant.linkedAccountId ?? null,
              studentId: participant.linkedStudentId ?? null,
              status: participant.linkedAccountId
                ? ('MATCHED' as const)
                : participant.matchIgnored
                  ? ('IGNORED' as const)
                  : ('UNMATCHED' as const),
            },
          }
        : {}),
    }));

    const report: ActivityReport = {
      activityId: session.id,
      type: 'LIVE',
      title: session.title,
      className: session.classroom?.name ?? null,
      advanceMode: session.advanceMode,
      questionCount: questions.length,
      gradedQuestionCount: questions.filter((q) =>
        isGradedType(questionTypeOf(q)),
      ).length,
      denominator,
      recipientCount: null,
      averageScore: averageScoreOf(
        scored.map(({ result }) => result),
        denominator,
      ),
      averageAccuracy: averageAccuracyOf(
        scored.map(({ result }) => result),
        denominator,
        questions.filter((q) => isGradedType(questionTypeOf(q))).length,
      ),
      participants: rankRows(participantRows),
      questions: toQuestionStats(
        questions,
        scored.map(({ choices }) => choices),
        denominator,
      ),
      createdAt: session.createdAt.toISOString(),
      endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    };
    return { session, report };
  }

  /** Ghép ảnh vào từng câu của báo cáo, đổi URL một lượt; `report.questions[i]` là câu i của bản chụp. */
  private async withImages(
    report: ActivityReport,
    questions: readonly QuestionMediaSource[],
  ): Promise<ActivityReport> {
    const images = await this.images.resolve(questionImageIds(questions));
    return {
      ...report,
      questions: report.questions.map((stat, index) => ({
        ...stat,
        ...toPlayerMedia(questions[index], images),
      })),
    };
  }

  /**
   * GET /assignments/{id}/report — báo cáo bài giao: lượt chốt, tỷ lệ đúng từng câu (T-09, RB-30, AC-12).
   * Quy tắc:
   * - Không có bài: ASSIGNMENT_NOT_FOUND; không phải chủ sở hữu: NOT_OWNER (policy.assertOwner, RB-19).
   * - Chỉ đọc sau khi bài CLOSED (BR-TEA-08); bài OPEN trả RESULT_NOT_PUBLISHED. Tiến độ xem qua GET /assignments/{id}.
   * - denominator = số lượt chốt (RB-30). Người chưa bắt đầu (không có lượt) và đang làm không có dòng; không tạo
   *   điểm 0 cho người chưa bắt đầu (RB-30, AC-12).
   * - participants: status = trạng thái lượt; name = tên trong danh sách được giao, không có thì tên tài khoản; không email.
   * - Điểm, độ chính xác: this.scorer trên bản chụp câu hỏi (RB-17); questions, trung bình tính như getLiveReport.
   * - advanceMode null; endedAt = closedAt; createdAt = openedAt. Ảnh trong câu như getLiveReport.
   */
  async getAssignmentReport(
    user: AuthUser,
    assignmentId: string,
  ): Promise<ActivityReport> {
    const { assignment, report } = await this.loadAssignmentReport(
      user,
      assignmentId,
    );
    return this.withImages(report, toQuestionSnapshots(assignment.questions));
  }

  private async loadAssignmentReport(
    user: AuthUser,
    assignmentId: string,
  ): Promise<{ assignment: AssignmentWithResults; report: ActivityReport }> {
    const assignment = await this.repo.findAssignmentWithResults(assignmentId);
    if (!assignment) {
      throw new AppError(
        'ASSIGNMENT_NOT_FOUND',
        'Không tìm thấy bài giao này.',
      );
    }
    this.policy.assertOwner(user, assignment);
    if (!this.policy.isAssignmentResultPublished(assignment)) {
      throw new AppError(
        'RESULT_NOT_PUBLISHED',
        'Báo cáo chỉ được công bố sau khi bài giao đóng.',
      );
    }

    const questions = toQuestionSnapshots(assignment.questions);
    const closedAttempts = assignment.attempts.filter(
      (attempt) =>
        attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_CLOSED',
    );
    const scored = closedAttempts.map((attempt) => {
      const choices = choicesByQuestionIndex(questions, attempt.answers);
      return {
        attempt,
        choices,
        result: this.scorer.score(questions, choices),
      };
    });
    const denominator = scored.length;
    const participantRows = scored
      .map(({ attempt, result }) =>
        toParticipantResultRow(
          {
            id: attempt.accountId,
            name:
              assignment.recipients.find(
                (recipient) => recipient.accountId === attempt.accountId,
              )?.name ?? attempt.account.name,
            status: attempt.status,
          },
          result,
        ),
      )
      .sort((a, b) => b.score - a.score);

    const report: ActivityReport = {
      activityId: assignment.id,
      type: 'ASSIGNMENT',
      title: assignment.title,
      className: assignment.classroom?.name ?? null,
      advanceMode: null,
      questionCount: questions.length,
      gradedQuestionCount: questions.filter((q) =>
        isGradedType(questionTypeOf(q)),
      ).length,
      denominator,
      recipientCount: assignment.recipients.length,
      averageScore: averageScoreOf(
        scored.map(({ result }) => result),
        denominator,
      ),
      averageAccuracy: averageAccuracyOf(
        scored.map(({ result }) => result),
        denominator,
        questions.filter((q) => isGradedType(questionTypeOf(q))).length,
      ),
      participants: participantRows,
      questions: toQuestionStats(
        questions,
        scored.map(({ choices }) => choices),
        denominator,
      ),
      createdAt: assignment.openedAt.toISOString(),
      endedAt: assignment.closedAt ? assignment.closedAt.toISOString() : null,
    };
    return { assignment, report };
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
    const { session, report } = await this.loadLiveReport(user, sessionId);
    const form = session.joinForm as {
      fields: { id: string; label: string }[];
    } | null;
    const answers = new Map(
      session.participants.map((person) => [
        person.id,
        person.formAnswers as Record<string, string> | null,
      ]),
    );
    const rows = report.participants.map((participant) => [
      ...toReportCsvRow(participant.name, {
        total: report.questionCount,
        correct: participant.correctCount,
        wrong: participant.wrongCount,
        blank: participant.blankCount,
        points: participant.score,
        accuracy: participant.accuracy,
      }),
      ...(form?.fields ?? []).map(
        (field) => answers.get(participant.id)?.[field.id] ?? '',
      ),
      ...(session.kind === 'CLASS'
        ? [
            participant.studentLink?.studentId ?? '',
            participant.studentLink?.status ?? 'UNMATCHED',
          ]
        : []),
    ]);
    return toCsv([
      [
        ...REPORT_CSV_HEADER,
        ...(form?.fields ?? []).map((field) => field.label),
        ...(session.kind === 'CLASS' ? ['MSSV đã gắn', 'Trạng thái ghép'] : []),
      ],
      ...rows,
    ]);
  }

  /**
   * GET /assignments/{id}/report.csv — xuất CSV báo cáo bài giao (T-09).
   * Quy tắc:
   * - Cùng quyền và điều kiện CLOSED như getAssignmentReport: ASSIGNMENT_NOT_FOUND, NOT_OWNER, RESULT_NOT_PUBLISHED.
   * - Chỉ lượt đã chốt (RB-30), điểm giảm dần; cột và mã hoá như exportLiveReportCsv. Không có email (RB-29).
   * - Bài bật chống gian lận (`antiCheat !== null`): nối thêm 9 cột VIOLATION_CSV_HEADER (6 loại vi phạm,
   *   tổng vi phạm tính giới hạn, giới hạn và cờ tự nộp do vi phạm; RB-108).
   */
  async exportAssignmentReportCsv(
    user: AuthUser,
    assignmentId: string,
  ): Promise<string> {
    const { assignment, report } = await this.loadAssignmentReport(
      user,
      assignmentId,
    );
    const antiCheat =
      (assignment.antiCheat as unknown as AntiCheatSettings | null) ?? null;
    const attemptByAccount = new Map(
      assignment.attempts.map((attempt) => [attempt.accountId, attempt]),
    );
    const rows = report.participants.map((participant) => {
      const base = toReportCsvRow(participant.name, {
        total: report.questionCount,
        correct: participant.correctCount,
        wrong: participant.wrongCount,
        blank: participant.blankCount,
        points: participant.score,
        accuracy: participant.accuracy,
      });
      if (!antiCheat) return base;
      const attempt = attemptByAccount.get(participant.id);
      return [
        ...base,
        ...toViolationCsvCells(
          attempt ?? { violationCount: 0, closeReason: null, violations: {} },
          antiCheat,
        ),
      ];
    });
    return toCsv([
      antiCheat
        ? [...REPORT_CSV_HEADER, ...VIOLATION_CSV_HEADER]
        : REPORT_CSV_HEADER,
      ...rows,
    ]);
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
    const { skip, take } = toSkipTake(query);
    const { items, total } = await this.repo.listHistoryByAccount({
      accountId: user.id,
      skip,
      take,
    });
    const data = items.map((item) => {
      if (item.type === 'ASSIGNMENT') {
        const record = item.attempt;
        const questions = toQuestionSnapshots(record.assignment.questions);
        const score = this.policy.isAssignmentResultPublished(record.assignment)
          ? this.scorer.score(
              questions,
              choicesByQuestionIndex(questions, record.answers),
            )
          : null;
        return toAttemptHistoryItem(record, score);
      }
      const record = item.participation;
      const questions = toQuestionSnapshots(record.session.questions);
      const { result } = scoreLiveParticipant(
        this.scorer,
        record.session.speedScoring,
        questions,
        record.answers,
      );
      return toLiveHistoryItem(record, result);
    });
    return paginate(data, total, query);
  }
}
