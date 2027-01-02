import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  COUNTED_VIOLATION_TYPES,
  TRUE_FALSE_OPTIONS,
  VIOLATION_DEDUP_WINDOW_MS,
  gradeAnswer,
  questionTypeOf,
  readAnswerValue,
  validateAnswerValue,
  type AnyQuestionSnapshot,
  type AntiCheatSettings,
} from '@classail/contracts';
import type {
  AcceptedAnswerRegradeResult,
  AuditAction,
  AssignmentDetail,
  AssignmentStatus,
  AssignmentSummary,
  AttemptResult,
  AttemptStatus,
  AttemptView,
  MyAssignmentView,
  Paginated,
  RecordViolationResponse,
  SaveAnswerResponse,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { canInClass, classRoleOf } from '../../common/access/org-access';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type ActivityRegradedEvent,
  type AuditActionEvent,
} from '../../common/events';
import { assertTransition, type Transitions } from '../../common/state-machine';
import { paginate, toOrderBy, toSkipTake } from '../../common/http/paginated';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import {
  appendFillInAcceptedAnswer,
  toQuestionSnapshot,
} from '../../common/questions';
import type {
  AddAcceptedAnswerDto,
  AssignmentQueryDto,
  CreateAssignmentDto,
  RecordViolationDto,
  SaveAnswerDto,
  UpdateAssignmentDto,
  UpdateAttemptDto,
} from './assignments.dto';
import { AssignmentsPolicy } from './assignments.policy';
import {
  readSnapshot,
  toAnswerArray,
  toAssignmentDetail,
  toAssignmentSummary,
  toAttemptResult,
  toAttemptView,
  toMyAssignmentView,
  toSaveAnswerResponse,
} from './assignments.mapper';
import {
  ASSIGNMENTS_REPOSITORY,
  type AssignmentRecipientProgress,
  type AssignmentRecord,
  type AssignmentsRepository,
  type AssignmentWithProgress,
} from './assignments.repository';

/** Có bật mục nào của chống gian lận không (RB-107); mọi mục đều tắt thì không phải dùng tính năng Pro. */
function usesAntiCheat(s: CreateAssignmentDto['antiCheat']): boolean {
  return (
    !!s &&
    (s.detectLeavePage ||
      s.requireFullscreen ||
      s.blockCopy ||
      s.blurOnLeave ||
      s.watermark ||
      s.maxViolations !== null)
  );
}

/**
 * Bài giao: MỞ → ĐÓNG, giáo viên đóng thủ công (RB-12); mở lại bài đã đóng ĐÓNG → MỞ qua update() (RB-105).
 * close() chỉ OPEN → CLOSED. Chuyển sai: ASSIGNMENT_CLOSED.
 */
export const ASSIGNMENT_TRANSITIONS: Transitions<AssignmentStatus> = {
  OPEN: ['CLOSED'],
  CLOSED: ['OPEN'],
};

/** Lượt làm: tự nộp (RB-14) hoặc bị chốt khi đóng bài (RB-15); đã chốt thì không đổi nữa. */
export const ATTEMPT_TRANSITIONS: Transitions<AttemptStatus> = {
  IN_PROGRESS: ['SUBMITTED', 'AUTO_CLOSED'],
  SUBMITTED: [],
  AUTO_CLOSED: [],
};

/**
 * Use case của bài tự làm (E5, SCRUM-93). Đặc tả sống: hành động createAssignment, closeAssignment, startAttempt,
 * saveAnswer (ok | closed | conflict), setAttemptIndex, submitAttempt ở apps/web/src/mock/store.ts; chấm điểm ở
 * apps/web/src/mock/scoring.ts. Endpoint: docs/backend/rest-api.md, mục Assignments.
 *
 * Mọi hàm còn TODO. Xem mẫu đã làm ở modules/quizzes (list, get, findOwned) trước khi viết.
 * Chuyển trạng thái đi qua assertTransition (common/state-machine.ts) với hai bảng ở trên; giờ luôn lấy từ clock.now().
 */
@Injectable()
export class AssignmentsService {
  // protected (không phải private) chỉ để tsc (noUnusedLocals) không báo lỗi khi mọi thân hàm còn TODO;
  // đổi lại thành private khi đã dùng hết.
  constructor(
    @Inject(ASSIGNMENTS_REPOSITORY)
    protected readonly repo: AssignmentsRepository,
    protected readonly policy: AssignmentsPolicy,
    protected readonly clock: ClockService,
    protected readonly events: EventEmitter2,
    private readonly plans: PlansService,
  ) {}

  /**
   * POST /assignments — giao bài cho một lớp hoặc mở link (T-04, BR-TEA-07).
   * Quy tắc:
   * - Mọi tài khoản thường (policy.assertCanAssign, RB-43, RB-46); chỗ chứa của lớp bị khoá thì ORG_SUSPENDED (RB-116).
   * - Quiz phải có (QUIZ_NOT_FOUND), của người gọi (NOT_OWNER, RB-19) và đã PUBLISHED (QUIZ_NOT_PUBLISHED, RB-03).
   * - Giao lớp: lớp phải có (CLASS_NOT_FOUND), người gọi là Chủ nhóm hoặc Admin (NOT_OWNER, RB-21, RB-142), lớp chưa lưu trữ (CLASS_ARCHIVED).
   *   Danh sách được giao là Thành viên còn trong lớp lúc này (không gồm Admin), chụp kèm tên; thêm hay loại thành viên sau đó không đổi
   *   bài này (RB-22, RB-23).
   * - Giao bằng link (classId null): danh sách được giao rỗng lúc giao; ai có link bắt đầu làm thì được thêm vào (startAttempt).
   * - Chụp câu hỏi của quiz thành QuestionSnapshot[] theo position (RB-04); title lấy tên quiz; openedAt = clock.now().
   * - Giao lại cùng quiz tạo hoạt động độc lập (RB-11). Tạo bài và danh sách trong một giao dịch (repo.create).
   * - Bật chống gian lận (ít nhất một mục) cần tính năng ANTI_CHEAT của gói: giao lớp xét gói của chỗ chứa lớp, giao bằng
   *   link xét gói của người giao; thiếu thì PLAN_FEATURE_REQUIRED (RB-134). Bài đã giao giữ cài đặt tới khi đóng (RB-126).
   * - Giao lớp khi gói của tổ chức READ_ONLY thì PLAN_READ_ONLY (RB-117); giao bằng link không thuộc tổ chức nên không kiểm.
   * - timeLimitMinutes (RB-109) và antiCheat (RB-107) chụp vào bài lúc giao, không sửa sau; thiếu là null.
   */
  async create(
    user: AuthUser,
    dto: CreateAssignmentDto,
  ): Promise<AssignmentDetail> {
    const classroom = dto.classId
      ? await this.repo.findClassWithRoster(dto.classId)
      : null;
    if (dto.classId && !classroom)
      throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
    if (classroom) {
      this.policy.assertCanAssign(user, classroom.orgId);
      this.policy.assertCanAssignTo(user, classroom);
      if (classroom.archivedAt)
        throw new AppError('CLASS_ARCHIVED', 'Lớp đã được lưu trữ.');
      await this.plans.assertCanCreate(classroom.orgId, 'class', 0);
    } else {
      this.policy.assertCanAssign(user);
    }

    if (usesAntiCheat(dto.antiCheat)) {
      if (classroom)
        await this.plans.requireFeature(classroom.orgId, 'ANTI_CHEAT');
      else await this.plans.requireAccountFeature(user.id, 'ANTI_CHEAT');
    }

    const quiz = await this.repo.findQuizForSnapshot(dto.quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    this.policy.assertQuizOwner(user, quiz);
    if (quiz.status !== 'PUBLISHED')
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Chỉ có thể giao quiz đã xuất bản.',
      );

    const recipients = classroom
      ? classroom.members
          .filter((member) => member.role === 'MEMBER')
          .map((member) => ({
            accountId: member.accountId,
            name: member.account.name,
          }))
      : [];

    const assignment = await this.repo.create({
      ownerId: user.id,
      quizId: quiz.id,
      classId: dto.classId,
      title: quiz.title,
      questions: quiz.questions.map((question) => toQuestionSnapshot(question)),
      timeLimitMinutes: dto.timeLimitMinutes ?? null,
      recipients,
      antiCheat: dto.antiCheat ?? null,
      openedAt: this.clock.now(),
    });
    this.audit(
      user.id,
      'assignment.create',
      assignment.id,
      classroom?.orgId ?? null,
    );
    return toAssignmentDetail(assignment, user);
  }

  /**
   * GET /assignments — bài tôi đã giao (T-10).
   * Quy tắc:
   * - Mọi tài khoản thường (RB-43, RB-46).
   * - Bài của người gọi; có classId mà người gọi là Chủ nhóm hoặc Admin thì mọi bài của nhóm (RB-143). Lọc classId, status, q theo tên bài; sort cho phép openedAt, title; mặc định openedAt giảm dần.
   * - submittedCount đếm lượt đã chốt (SUBMITTED hoặc AUTO_CLOSED, RB-30). Phân trang bằng toSkipTake, paginate.
   */
  async list(
    user: AuthUser,
    query: AssignmentQueryDto,
  ): Promise<Paginated<AssignmentSummary>> {
    this.policy.assertCanAssign(user);
    const classroom = query.classId
      ? await this.repo.findClassAccess(query.classId)
      : null;
    const { items, total } = await this.repo.listByOwner({
      ownerId: user.id,
      wholeClass:
        classroom !== null &&
        canInClass(classRoleOf(user, classroom), 'viewResults'),
      classId: query.classId,
      status: query.status,
      q: query.q,
      ...toSkipTake(query),
      orderBy: toOrderBy(query.sort, ['openedAt', 'title'], {
        openedAt: 'desc',
      }),
    });
    return paginate(
      items.map((item) => toAssignmentSummary(item, user)),
      total,
      query,
    );
  }

  /**
   * GET /assignments/{id} — theo dõi bài giao (T-08, RB-30, RB-107, RB-108).
   * Quy tắc:
   * - Không có bài thì ASSIGNMENT_NOT_FOUND; Chủ nhóm và Admin xem mọi bài của nhóm, bài bằng link chỉ người giao (NOT_OWNER, RB-143).
   * - Mỗi người trong danh sách được giao có trạng thái NOT_STARTED, IN_PROGRESS, SUBMITTED hoặc AUTO_CLOSED;
   *   người chưa bắt đầu không có lượt, không có điểm 0 (RB-15, RB-30).
   * - Trả `antiCheat` của bài (null nếu không bật) và `closeReason` khi lượt bị tự chốt. Khi bật chống gian lận,
   *   mỗi người đã có lượt có thêm `violationCount` và `violations` theo từng loại (loại tính giới hạn chỉ đếm
   *   sự kiện `counted = true`, loại chỉ ghi nhận đếm đủ; RB-108).
   * - completionRate = lượt chốt / số người được giao x 100, làm tròn 2 chữ số (RB-30, AC-12: 20/30 → 66,67).
   */
  async get(user: AuthUser, assignmentId: string): Promise<AssignmentDetail> {
    const assignment = await this.repo.findWithProgress(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    this.policy.assertCanAssign(user, assignment.classroom?.orgId);
    this.policy.assertCanView(user, assignment);
    return toAssignmentDetail(assignment, user);
  }

  /**
   * POST /assignments/{id}/close — đóng bài và công bố kết quả (T-08, BR-TEA-07).
   * Quy tắc:
   * - Không có bài thì ASSIGNMENT_NOT_FOUND; Chủ nhóm với mọi bài, Admin với bài mình giao, bài bằng link chỉ người giao (NOT_OWNER, RB-143).
   * - Chỉ OPEN → CLOSED (assertTransition với ASSIGNMENT_TRANSITIONS); đã đóng thì ASSIGNMENT_CLOSED (RB-12).
   * - Một giao dịch (repo.closeWithAttempts): đặt CLOSED, closedAt = clock.now() và chốt mọi lượt IN_PROGRESS thành
   *   AUTO_CLOSED theo đáp án đã lưu (RB-15). Repo trả null nghĩa là yêu cầu đóng khác vừa thắng → ASSIGNMENT_CLOSED (RB-20).
   * - Người chưa bắt đầu không được tạo lượt, không có điểm 0 (RB-15, RB-30).
   * - Giao dịch xong mới phát EVENTS.assignmentClosed (AssignmentClosedEvent: assignmentId, title, recipientIds là người
   *   có lượt đã chốt) để notifications báo kết quả; kết quả công bố từ lúc này (RB-16).
   */
  async close(user: AuthUser, assignmentId: string): Promise<AssignmentDetail> {
    const assignment = await this.repo.findById(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    this.policy.assertCanAssign(user, assignment.classroom?.orgId);
    this.policy.assertCanManage(user, assignment);
    assertTransition(
      ASSIGNMENT_TRANSITIONS,
      assignment.status,
      'CLOSED',
      'ASSIGNMENT_CLOSED',
    );
    const closed = await this.repo.closeWithAttempts(
      assignmentId,
      this.clock.now(),
    );
    if (!closed)
      throw new AppError(
        'ASSIGNMENT_CLOSED',
        'Bài giao đã được đóng bởi yêu cầu khác.',
      );
    this.audit(
      user.id,
      'assignment.close',
      closed.id,
      assignment.classroom?.orgId ?? null,
    );
    this.events.emit(EVENTS.assignmentClosed, {
      assignmentId: closed.id,
      title: closed.title,
      recipientIds: closed.attempts
        .filter(
          (attempt) =>
            attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_CLOSED',
        )
        .map((attempt) => attempt.accountId),
    });
    return toAssignmentDetail(closed, user);
  }

  /**
   * PATCH /assignments/{id} — sửa cài đặt bài đã giao (BR-26, RB-105). Trả AssignmentDetail sau khi ghi.
   * Quy tắc:
   * - Không có bài thì ASSIGNMENT_NOT_FOUND; không xét vai trò tổ chức (RB-46),
   *   sau đó Chủ nhóm với mọi bài, Admin với bài mình giao, bài bằng link chỉ người giao (NOT_OWNER, RB-143), như close().
   * - Body không có `title` lẫn `status` thì VALIDATION_FAILED "Cần gửi ít nhất một thay đổi.".
   * - `title` (DTO đã trim, 1..ASSIGNMENT_TITLE_MAX_LENGTH): đổi tên hoạt động ở mọi trạng thái; quiz gốc và bản chụp
   *   câu hỏi không đổi (RB-04). Ghi nhật ký 'assignment.update' (RB-69).
   *   `title` trùng tên hiện tại thì không ghi, không ghi nhật ký.
   * - `status: 'OPEN'` (mở lại, RB-12, RB-105): chỉ CLOSED → OPEN (assertTransition với ASSIGNMENT_TRANSITIONS);
   *   bài đang OPEN thì bỏ qua, không lỗi (gọi lặp an toàn). Bài giao cho lớp đã lưu trữ thì CLASS_ARCHIVED (kiểm
   *   trước khi ghi, kể cả khi body có `title`: không ghi phần nào). repo.updateSettings đặt OPEN, closedAt null; trả
   *   null (yêu cầu mở lại khác vừa thắng) thì vẫn đổi tên nếu có, rồi trả trạng thái hiện tại, không ghi nhật ký mở lại.
   * - Mở lại: lượt đã chốt (SUBMITTED, AUTO_CLOSED) giữ nguyên, không tạo lại, không mở cho làm tiếp; người chưa bắt
   *   đầu được bắt đầu (startAttempt). Kết quả đã công bố ẩn lại cho tới khi đóng lần nữa (RB-16): getResult trả
   *   RESULT_NOT_PUBLISHED, listMine trả correctCount null, báo cáo và bảng điểm lớp bỏ cột này (đã theo status
   *   CLOSED nên không cần sửa thêm). Ghi nhật ký 'assignment.reopen'. Đóng lần sau phát lại EVENTS.assignmentClosed.
   * - Không đổi được câu hỏi (RB-04), lớp hay danh sách được giao (RB-22, RB-23). Số lượt làm tối đa không sửa được:
   *   mỗi tài khoản một lượt (RB-11, Q02).
   */
  async update(
    user: AuthUser,
    assignmentId: string,
    dto: UpdateAssignmentDto,
  ): Promise<AssignmentDetail> {
    const assignment = await this.repo.findById(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    const orgId = assignment.classroom?.orgId ?? null;
    this.policy.assertCanAssign(user, assignment.classroom?.orgId);
    this.policy.assertCanManage(user, assignment);
    if (dto.title === undefined && dto.status === undefined)
      throw new AppError('VALIDATION_FAILED', 'Cần gửi ít nhất một thay đổi.');

    const title =
      dto.title !== undefined && dto.title !== assignment.title
        ? dto.title
        : undefined;
    // Bài đang OPEN mà gửi status OPEN thì bỏ qua (gọi lặp an toàn).
    const reopen = dto.status === 'OPEN' && assignment.status !== 'OPEN';
    if (reopen) {
      assertTransition(
        ASSIGNMENT_TRANSITIONS,
        assignment.status,
        'OPEN',
        'ASSIGNMENT_CLOSED',
      );
      await this.assertClassNotArchived(assignment.classId);
    }

    // Không có gì đổi (tên trùng, bài đã OPEN): trả chi tiết hiện tại, không ghi.
    let updated: AssignmentWithProgress | null =
      title === undefined && !reopen
        ? await this.repo.findWithProgress(assignmentId)
        : await this.repo.updateSettings(assignmentId, { title, reopen });
    const reopened = reopen && updated !== null;
    // null khi mở lại: yêu cầu mở lại khác vừa thắng, giao dịch không ghi gì; vẫn đổi tên nếu có rồi trả trạng thái
    // hiện tại.
    if (!updated && reopen)
      updated =
        title !== undefined
          ? await this.repo.updateSettings(assignmentId, {
              title,
              reopen: false,
            })
          : await this.repo.findWithProgress(assignmentId);
    if (!updated)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');

    if (title !== undefined)
      this.audit(user.id, 'assignment.update', assignmentId, orgId);
    if (reopened) this.audit(user.id, 'assignment.reopen', assignmentId, orgId);
    return toAssignmentDetail(updated, user);
  }

  /**
   * POST /assignments/{id}/questions/{questionIndex}/accepted-answers — thêm đáp án chấp nhận cho một câu điền rồi
   * chấm lại mọi lượt (BR-25, RB-104). Trả AcceptedAnswerRegradeResult.
   * Quy tắc:
   * - Không có bài thì ASSIGNMENT_NOT_FOUND; NOT_OWNER (RB-19) như close().
   * - Bài OPEN hay CLOSED đều được (kể cả đã công bố). questionIndex ngoài bản chụp thì VALIDATION_FAILED
   *   (assertQuestionIndex).
   * - Câu không phải FILL_IN thì QUESTION_NOT_FILL_IN "Chỉ thêm được đáp án cho câu điền.".
   * - repo.updateSnapshot(assignmentId, mutate): trong mutate, đáp án mới (DTO đã trim) trùng một đáp án đang có theo
   *   cách so của câu (normalizeFillIn, hoặc parseNumericAnswer khi numeric) thì ACCEPTED_ANSWER_EXISTS "Đáp án này đã
   *   được chấp nhận."; câu numeric mà đáp án không phải số thì VALIDATION_FAILED; đã đủ
   *   QUESTION_LIMITS.fillInAnswers.max đáp án thì VALIDATION_FAILED. Chỉ nối vào acceptedAnswers, không xoá, không
   *   sửa phần khác của bản chụp; quiz gốc không đổi (RB-04).
   * - Chấm lại: điểm bài giao tính lúc đọc từ bản chụp (scoreAnswers, gradebook) nên không ghi điểm. changedCount =
   *   số lượt đã nộp (SUBMITTED, AUTO_CLOSED) có câu này đổi từ WRONG sang CORRECT (gradeAnswer với bản chụp cũ và
   *   mới); điểm chỉ tăng. Lượt đang làm (IN_PROGRESS) không đếm vì chưa có điểm, khi nộp vẫn chấm theo bản chụp mới.
   * - Bài đã CLOSED: phát EVENTS.activityRegraded (type 'ASSIGNMENT', recipientIds là tài khoản của các lượt đã chốt
   *   vừa tăng điểm) để notifications báo "Điểm đã được cập nhật". Bài còn OPEN thì không báo (chưa công bố, RB-16).
   * - Ghi nhật ký 'assignment.regrade' (RB-69), không ghi đáp án.
   */
  async addAcceptedAnswer(
    user: AuthUser,
    assignmentId: string,
    questionIndex: number,
    dto: AddAcceptedAnswerDto,
  ): Promise<AcceptedAnswerRegradeResult> {
    const assignment = await this.repo.findById(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    const orgId = assignment.classroom?.orgId ?? null;
    this.policy.assertCanAssign(user, assignment.classroom?.orgId);
    this.policy.assertCanManage(user, assignment);

    const snapshot = readSnapshot(assignment.questions);
    this.assertQuestionIndex(questionIndex, snapshot.length);
    if (questionTypeOf(snapshot[questionIndex]) !== 'FILL_IN')
      throw new AppError(
        'QUESTION_NOT_FILL_IN',
        'Chỉ thêm được đáp án cho câu điền.',
      );

    let previousQuestion: AnyQuestionSnapshot = snapshot[questionIndex];
    const updatedQuestions = await this.repo.updateSnapshot(
      assignmentId,
      (current) => {
        const mutated = appendFillInAcceptedAnswer(
          current,
          questionIndex,
          dto.answer,
        );
        previousQuestion = mutated.previous;
        return mutated.nextQuestions;
      },
    );
    const updatedQuestion = updatedQuestions[questionIndex];
    const answers = await this.repo.listQuestionAnswers(
      assignmentId,
      questionIndex,
    );

    const improvedAccountIds: string[] = [];
    for (const row of answers) {
      if (
        row.attemptStatus !== 'SUBMITTED' &&
        row.attemptStatus !== 'AUTO_CLOSED'
      )
        continue;
      const value =
        readAnswerValue(row.response) ??
        (row.choice !== null ? { choice: row.choice } : null);
      if (
        gradeAnswer(previousQuestion, value) === 'WRONG' &&
        gradeAnswer(updatedQuestion, value) === 'CORRECT'
      ) {
        improvedAccountIds.push(row.accountId);
      }
    }

    this.audit(user.id, 'assignment.regrade', assignmentId, orgId);
    const recipientIds = [...new Set(improvedAccountIds)];
    if (assignment.status === 'CLOSED' && recipientIds.length > 0) {
      const event: ActivityRegradedEvent = {
        type: 'ASSIGNMENT',
        activityId: assignmentId,
        title: assignment.title,
        recipientIds,
      };
      this.events.emit(EVENTS.activityRegraded, event);
    }

    const acceptedAnswers =
      updatedQuestion.type === 'FILL_IN'
        ? [...updatedQuestion.acceptedAnswers]
        : [];
    return {
      activityId: assignmentId,
      type: 'ASSIGNMENT',
      questionIndex,
      acceptedAnswers,
      changedCount: improvedAccountIds.length,
    };
  }

  /**
   * GET /me/assignments — bài được giao cho tôi (S-01).
   * Quy tắc:
   * - Mọi tài khoản thường (policy.assertLearner, RB-43, RB-46), không cần thuộc tổ chức nào.
   * - Bài có người gọi trong danh sách được giao: bài theo lớp chốt lúc giao (RB-22, RB-23); bài giao bằng link chỉ có
   *   sau khi đã bắt đầu làm.
   * - Bài chưa bắt đầu mà vai trò trong nhóm không cho làm (policy.canLearn, RB-142) thì không có trong danh sách.
   * - Kèm lượt của tôi nếu có (attemptId, attemptStatus, answeredCount); correctCount chỉ có khi bài đã CLOSED (RB-16).
   * - Sắp: đang làm, chưa làm, chờ công bố, đã đóng; cùng nhóm thì mới giao trước (apps/web/src/screens/learner/data.tsx).
   */
  async listMine(user: AuthUser): Promise<MyAssignmentView[]> {
    this.policy.assertLearner(user);
    const items = await this.repo.listForRecipient(user.id);
    const rank = (item: (typeof items)[number]): number => {
      const attempt = item.attempts[0];
      if (item.status === 'CLOSED') return 3;
      if (attempt?.status === 'IN_PROGRESS') return 0;
      if (!attempt) return 1;
      return 2;
    };
    return items
      .filter(
        (item) =>
          item.attempts.length > 0 ||
          this.policy.canLearn(item, item.membership),
      )
      .map((item, index) => ({ item, index }))
      .sort(
        (a, b) =>
          rank(a.item) - rank(b.item) ||
          b.item.openedAt.getTime() - a.item.openedAt.getTime() ||
          a.index - b.index,
      )
      .map(({ item }) => toMyAssignmentView(item));
  }

  /**
   * GET /me/assignments/{id} — thông tin một bài của tôi trước khi bắt đầu (S-03, SCRUM-415).
   * Quy tắc:
   * - Có cả bài giao bằng link chưa bắt đầu (GET /me/assignments chưa có bài này), để người học biết giới hạn giờ
   *   trước khi đồng hồ chạy (RB-109). Chỉ đọc: không tạo lượt, không thêm vào danh sách được giao.
   * - Không có bài thì ASSIGNMENT_NOT_FOUND. Người trong danh sách được giao xem được như ở listMine; người ngoài danh
   *   sách theo đúng quyền bắt đầu (policy.assertCanStart, NOT_A_RECIPIENT; vòng giải đấu: NOT_A_TOURNAMENT_PLAYER).
   * - Không có câu hỏi; correctCount chỉ có khi bài đã CLOSED (RB-16).
   */
  async getMine(
    user: AuthUser,
    assignmentId: string,
  ): Promise<MyAssignmentView> {
    this.policy.assertLearner(user);
    const assignment = await this.repo.findById(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    const recipient = await this.repo.findRecipient(assignmentId, user.id);
    if (!recipient) {
      this.assertTournamentPlayer(assignment, recipient);
      this.policy.assertCanStart(user, assignment, recipient);
    }
    const attempt = await this.repo.findAttemptOf(assignmentId, user.id);
    if (!attempt) await this.assertCanLearn(user, assignment);
    const questionCount = readSnapshot(assignment.questions).length;
    return toMyAssignmentView({
      ...assignment,
      questionCount,
      attempts: attempt
        ? [
            {
              id: attempt.id,
              status: attempt.status,
              answeredCount: toAnswerArray(
                questionCount,
                attempt.answers,
              ).filter((answer) => answer !== null).length,
              answers: attempt.answers,
            },
          ]
        : [],
    });
  }

  /** Bài của nhóm mà người gọi chưa có lượt: vai trò trong nhóm có cho làm không (RB-142). */
  private async assertCanLearn(
    user: AuthUser,
    assignment: AssignmentRecord,
  ): Promise<void> {
    if (!assignment.classId) return;
    this.policy.assertCanLearn(
      assignment,
      await this.repo.findMembership(assignment.classId, user.id),
    );
  }

  /** Bài của vòng giải đấu chỉ dành cho người chơi có trong danh sách của vòng (RB-112). */
  private assertTournamentPlayer(
    assignment: AssignmentRecord,
    recipient: AssignmentRecipientProgress | null,
  ): void {
    if (assignment.tournamentRound && !recipient)
      throw new AppError(
        'NOT_A_TOURNAMENT_PLAYER',
        'Bạn không có trong danh sách người chơi của vòng giải đấu này.',
      );
  }

  /**
   * POST /assignments/{id}/attempts — bắt đầu lượt làm, đã có thì trả lượt cũ (S-03, RB-11).
   * Quy tắc:
   * - Không có bài thì ASSIGNMENT_NOT_FOUND.
   * - Quyền theo policy.assertCanStart: tài khoản thường (RB-43, RB-46); bài theo lớp cần có trong danh sách chốt lúc
   *   giao (NOT_A_RECIPIENT, RB-22, RB-23); bài giao bằng link thì ai có link cũng làm được, bắt đầu thì được thêm vào
   *   danh sách.
   * - Một lượt mỗi tài khoản (RB-11): đã có lượt (mọi trạng thái, kể cả khi bài đã đóng) thì trả lượt đó, không tạo mới;
   *   gọi lặp hay hai thiết bị cùng lúc vẫn ra một lượt (khoá duy nhất assignmentId + accountId).
   * - Chưa có lượt mà là Admin của nhóm, hoặc đã thôi Admin sau khi bài được giao, thì NOT_A_RECIPIENT (RB-142).
   * - Chưa có lượt mà bài đã CLOSED thì ASSIGNMENT_CLOSED; repo.startAttempt trả null (bài vừa đóng) cũng vậy (RB-20).
   * - startedAt = clock.now(); response không có đáp án đúng (RB-16).
   */
  async startAttempt(
    user: AuthUser,
    assignmentId: string,
  ): Promise<AttemptView> {
    const assignment = await this.repo.findById(assignmentId);
    if (!assignment)
      throw new AppError('ASSIGNMENT_NOT_FOUND', 'Không tìm thấy bài giao.');
    const recipient = await this.repo.findRecipient(assignmentId, user.id);
    this.assertTournamentPlayer(assignment, recipient);
    this.policy.assertCanStart(user, assignment, recipient);

    const now = this.clock.now();
    const existing = await this.repo.findAttemptOf(assignmentId, user.id);
    if (existing) {
      if (
        existing.status === 'IN_PROGRESS' &&
        existing.deadlineAt &&
        existing.deadlineAt <= now
      ) {
        const expired = await this.repo.closeAttemptIfExpired(existing.id, now);
        if (expired) return toAttemptView(expired, now);
      }
      return toAttemptView({ ...existing, assignment }, now);
    }
    await this.assertCanLearn(user, assignment);
    const deadlineAt = assignment.timeLimitMinutes
      ? new Date(now.getTime() + assignment.timeLimitMinutes * 60_000)
      : null;

    const attempt = await this.repo.startAttempt({
      assignmentId,
      accountId: user.id,
      name: recipient?.name ?? user.name,
      addRecipient: assignment.classId === null && !assignment.tournamentRound,
      startedAt: now,
      deadlineAt,
    });
    if (!attempt) throw new AppError('ASSIGNMENT_CLOSED', 'Bài giao đã đóng.');
    return toAttemptView({ ...attempt, assignment }, now);
  }

  /**
   * GET /attempts/{id} — câu hỏi và câu trả lời đã lưu (S-04, RB-13, RB-16).
   * Quy tắc:
   * - Không có lượt thì ATTEMPT_NOT_FOUND; chỉ người làm (policy.assertAttemptOwner, NOT_OWNER, RB-19).
   * - questions không có correctIndex (toQuestionsForPlayer, RB-16); answers đủ độ dài số câu, câu chưa chọn là null.
   * - Trả version và currentIndex để thiết bị khác tiếp tục đúng chỗ (RB-13).
   */
  async getAttempt(user: AuthUser, attemptId: string): Promise<AttemptView> {
    const attempt = await this.repo.findAttemptById(attemptId);
    if (!attempt)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.policy.assertAttemptOwner(user, attempt);
    const now = this.clock.now();
    const current =
      attempt.status === 'IN_PROGRESS' &&
      attempt.deadlineAt &&
      attempt.deadlineAt <= now
        ? ((await this.repo.closeAttemptIfExpired(attemptId, now)) ?? attempt)
        : attempt;
    return toAttemptView(current, now);
  }

  /**
   * PUT /attempts/{id}/answers/{questionIndex} — lưu một câu trả lời (S-04, S-08, RB-13, RB-20).
   * Quy tắc:
   * - Không có lượt thì ATTEMPT_NOT_FOUND; chỉ người làm (NOT_OWNER, RB-19).
   * - questionIndex trong [0, số câu của bản chụp), sai thì VALIDATION_FAILED.
   * - Lượt đã SUBMITTED thì ATTEMPT_SUBMITTED (RB-14); lượt AUTO_CLOSED hoặc bài CLOSED thì ASSIGNMENT_CLOSED (RB-15).
   * - choice khác null phải nằm trong [0, số lựa chọn của câu): khảo sát, một đáp án theo options, Đúng/Sai là 2, dạng
   *   khác không nhận choice; sai thì VALIDATION_FAILED (SCRUM-282).
   * - response khác null phải đúng hình theo dạng câu (validateAnswerValue partial: nhận câu đang làm dở như choices
   *   rỗng, matches còn null), sai thì VALIDATION_FAILED, không ghi (SCRUM-282).
   * - Ghi có điều kiện version (repo.saveAnswerIfVersion, savedAt = clock.now()): choice null là bỏ chọn; response null
   *   tường minh là xoá câu trả lời đã lưu, thiếu response là giữ nguyên; khớp thì version + 1. Không ghi đè im lặng
   *   (RB-13).
   * - Repo trả null: đọc lại lượt; đã nộp, bị chốt hay bài vừa đóng thì ATTEMPT_SUBMITTED / ASSIGNMENT_CLOSED (đóng thắng,
   *   không nhận đáp án sau khi đóng, RB-20); còn lại VERSION_CONFLICT để giao diện tải lại bản mới nhất (S-08).
   */
  async saveAnswer(
    user: AuthUser,
    attemptId: string,
    questionIndex: number,
    dto: SaveAnswerDto,
  ): Promise<SaveAnswerResponse> {
    const attempt = await this.repo.findAttemptById(attemptId);
    if (!attempt)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.policy.assertAttemptOwner(user, attempt);
    const snapshot = readSnapshot(attempt.assignment.questions);
    this.assertQuestionIndex(questionIndex, snapshot.length);
    const now = this.clock.now();
    if (
      attempt.status === 'IN_PROGRESS' &&
      attempt.deadlineAt &&
      attempt.deadlineAt <= now
    ) {
      const expired = await this.repo.closeAttemptIfExpired(attemptId, now);
      if (expired || attempt.deadlineAt <= now)
        throw new AppError('ATTEMPT_TIME_UP', 'Đã hết thời gian làm bài.');
    }
    this.assertCanChangeAttempt(attempt);
    if (dto.choice !== undefined && dto.choice !== null)
      this.assertChoiceInRange(snapshot[questionIndex], dto.choice);
    if (dto.response !== undefined && dto.response !== null)
      this.assertResponseShape(snapshot[questionIndex], dto.response);

    // undefined: không đổi response; null: xoá response đã lưu (bỏ chọn).
    const saved =
      dto.response === undefined
        ? await this.repo.saveAnswerIfVersion(
            attemptId,
            questionIndex,
            dto.choice ?? null,
            dto.version,
            now,
          )
        : await this.repo.saveAnswerIfVersion(
            attemptId,
            questionIndex,
            dto.choice ?? null,
            dto.version,
            now,
            dto.response,
          );
    if (saved) return toSaveAnswerResponse(saved);

    const current = await this.repo.findAttemptById(attemptId);
    if (!current)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.assertAttemptRaceState(current);
    throw new AppError(
      'VERSION_CONFLICT',
      'Lượt làm bài đã thay đổi, hãy tải lại trước khi lưu.',
    );
  }

  /**
   * PATCH /attempts/{id} — nhớ câu đang xem (S-04).
   * Quy tắc:
   * - Không có lượt thì ATTEMPT_NOT_FOUND; chỉ người làm (NOT_OWNER, RB-19).
   * - currentIndex trong [0, số câu của bản chụp), sai thì VALIDATION_FAILED.
   * - Chỉ lượt IN_PROGRESS: đã nộp thì ATTEMPT_SUBMITTED, bị chốt hay bài đã đóng thì ASSIGNMENT_CLOSED.
   * - Không tăng version vì không đổi câu trả lời (repo.setCurrentIndex).
   */
  async updateAttempt(
    user: AuthUser,
    attemptId: string,
    dto: UpdateAttemptDto,
  ): Promise<void> {
    const attempt = await this.repo.findAttemptById(attemptId);
    if (!attempt)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.policy.assertAttemptOwner(user, attempt);
    this.assertQuestionIndex(
      dto.currentIndex,
      readSnapshot(attempt.assignment.questions).length,
    );
    await this.expireIfNeeded(attempt);
    this.assertCanChangeAttempt(attempt);
    await this.repo.setCurrentIndex(attemptId, dto.currentIndex);
  }

  /**
   * POST /attempts/{id}/submit — nộp bài (S-05, RB-14).
   * Quy tắc:
   * - Không có lượt thì ATTEMPT_NOT_FOUND; chỉ người làm (NOT_OWNER, RB-19).
   * - Đã SUBMITTED thì trả lại đúng lượt đó, không lỗi, không tạo lượt thứ hai (RB-14).
   * - Lượt AUTO_CLOSED hoặc bài CLOSED thì ASSIGNMENT_CLOSED (RB-15, RB-20).
   * - IN_PROGRESS → SUBMITTED (assertTransition với ATTEMPT_TRANSITIONS), submittedAt = clock.now(), version + 1, qua
   *   repo.submitIfInProgress; repo trả null (vừa bị đóng hoặc vừa nộp ở thiết bị khác) thì đọc lại và áp lại hai quy tắc
   *   trên (RB-20).
   * - Nộp xong khoá sửa (RB-14); response không có điểm hay đáp án trước công bố (RB-16).
   */
  async submit(user: AuthUser, attemptId: string): Promise<AttemptView> {
    const attempt = await this.repo.findAttemptById(attemptId);
    if (!attempt)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.policy.assertAttemptOwner(user, attempt);
    const now = this.clock.now();
    if (attempt.status === 'SUBMITTED') return toAttemptView(attempt, now);
    await this.expireIfNeeded(attempt);
    this.assertCanChangeAttempt(attempt);
    assertTransition(
      ATTEMPT_TRANSITIONS,
      attempt.status,
      'SUBMITTED',
      'ATTEMPT_SUBMITTED',
    );
    const submitted = await this.repo.submitIfInProgress(attemptId, now);
    if (submitted) return toAttemptView(submitted, now);

    const current = await this.repo.findAttemptById(attemptId);
    if (!current)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    if (current.status === 'SUBMITTED') return toAttemptView(current, now);
    this.assertAttemptRaceState(current);
    throw new AppError('VERSION_CONFLICT', 'Lượt làm bài đã thay đổi.');
  }

  /**
   * GET /attempts/{id}/result — kết quả sau công bố (S-06, S-07, RB-16).
   * Quy tắc:
   * - Không có lượt thì ATTEMPT_NOT_FOUND; chỉ người làm (NOT_OWNER, RB-19).
   * - Bài còn OPEN thì RESULT_NOT_PUBLISHED, kể cả khi đã nộp (RB-16).
   * - score = POINTS_PER_CORRECT x số câu đúng, sai và chưa trả lời đều 0 điểm (RB-17); accuracy = đúng / tổng số câu
   *   x 100, làm tròn 2 chữ số (RB-18, AC-07: 3 đúng, 1 sai, 1 trống → 300 điểm, 60).
   * - status phân biệt SUBMITTED với AUTO_CLOSED (RB-15).
   */
  async getResult(user: AuthUser, attemptId: string): Promise<AttemptResult> {
    const attempt = await this.repo.findAttemptById(attemptId);
    if (!attempt)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.policy.assertAttemptOwner(user, attempt);
    if (attempt.assignment.status !== 'CLOSED')
      throw new AppError(
        'RESULT_NOT_PUBLISHED',
        'Kết quả chỉ được công bố sau khi bài giao đóng.',
      );
    return toAttemptResult(attempt);
  }

  /** choice chỉ dành cho câu chọn một; chỉ số phải nằm trong số lựa chọn của câu trong bản chụp. */
  private assertChoiceInRange(
    question: AnyQuestionSnapshot,
    choice: number,
  ): void {
    const type = questionTypeOf(question);
    const optionCount =
      type === 'TRUE_FALSE'
        ? TRUE_FALSE_OPTIONS.length
        : (type === 'SINGLE_CHOICE' || type === 'POLL') && 'options' in question
          ? question.options.length
          : 0;
    if (!Number.isInteger(choice) || choice < 0 || choice >= optionCount)
      throw new AppError(
        'VALIDATION_FAILED',
        'Lựa chọn không nằm trong các lựa chọn của câu hỏi.',
      );
  }

  /**
   * Câu trả lời đang làm dở phải đúng hình theo dạng câu; không kiểm thì dữ liệu hỏng làm chấm điểm lỗi. Không
   * kiểm ở DTO vì cần bản chụp. Lý do trả trong fieldErrors (field 'response'), không tiết lộ đáp án đúng.
   */
  private assertResponseShape(
    question: AnyQuestionSnapshot,
    response: unknown,
  ): void {
    const issues = validateAnswerValue(question, response, { partial: true });
    if (issues.length > 0)
      throw new AppError(
        'VALIDATION_FAILED',
        'Câu trả lời không đúng định dạng của câu hỏi.',
        issues.map((message) => ({ field: 'response', message })),
      );
  }

  /** Bài giao cho lớp đã lưu trữ (hay lớp không còn) thì không mở lại được (RB-105). Bài giao bằng link bỏ qua. */
  private async assertClassNotArchived(classId: string | null): Promise<void> {
    if (!classId) return;
    const classroom = await this.repo.findClassWithRoster(classId);
    if (!classroom || classroom.archivedAt)
      throw new AppError(
        'CLASS_ARCHIVED',
        'Lớp của bài giao đã được lưu trữ nên không mở lại được bài.',
      );
  }

  private assertQuestionIndex(index: number, questionCount: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= questionCount)
      throw new AppError(
        'VALIDATION_FAILED',
        'Chỉ số câu hỏi phải nằm trong phạm vi của bài.',
      );
  }

  private assertCanChangeAttempt(
    attempt: Awaited<ReturnType<AssignmentsRepository['findAttemptById']>> &
      object,
  ): void {
    if (attempt.status === 'AUTO_CLOSED' && attempt.closeReason === 'TIME_UP')
      throw new AppError('ATTEMPT_TIME_UP', 'Đã hết thời gian làm bài.');
    if (
      attempt.status === 'AUTO_CLOSED' &&
      attempt.closeReason === 'VIOLATIONS'
    )
      throw new AppError(
        'ATTEMPT_LOCKED_VIOLATIONS',
        'Lượt làm bài đã bị khóa do vi phạm.',
      );
    if (
      attempt.assignment.status === 'CLOSED' ||
      attempt.status === 'AUTO_CLOSED'
    )
      throw new AppError('ASSIGNMENT_CLOSED', 'Bài giao đã đóng.');
    if (attempt.status === 'SUBMITTED')
      throw new AppError('ATTEMPT_SUBMITTED', 'Lượt làm bài đã được nộp.');
    assertTransition(
      ATTEMPT_TRANSITIONS,
      attempt.status,
      'SUBMITTED',
      'ATTEMPT_SUBMITTED',
    );
  }

  private assertAttemptRaceState(
    attempt: Awaited<ReturnType<AssignmentsRepository['findAttemptById']>> &
      object,
  ): void {
    if (attempt.status === 'AUTO_CLOSED' && attempt.closeReason === 'TIME_UP')
      throw new AppError('ATTEMPT_TIME_UP', 'Đã hết thời gian làm bài.');
    if (
      attempt.status === 'AUTO_CLOSED' &&
      attempt.closeReason === 'VIOLATIONS'
    )
      throw new AppError(
        'ATTEMPT_LOCKED_VIOLATIONS',
        'Lượt làm bài đã bị khóa do vi phạm.',
      );
    if (
      attempt.assignment.status === 'CLOSED' ||
      attempt.status === 'AUTO_CLOSED'
    )
      throw new AppError('ASSIGNMENT_CLOSED', 'Bài giao đã đóng.');
    if (attempt.status === 'SUBMITTED')
      throw new AppError('ATTEMPT_SUBMITTED', 'Lượt làm bài đã được nộp.');
  }

  private async expireIfNeeded(
    attempt: Awaited<ReturnType<AssignmentsRepository['findAttemptById']>> &
      object,
  ): Promise<void> {
    const now = this.clock.now();
    if (
      attempt.status === 'IN_PROGRESS' &&
      attempt.deadlineAt &&
      attempt.deadlineAt <= now
    ) {
      await this.repo.closeAttemptIfExpired(attempt.id, now);
      throw new AppError('ATTEMPT_TIME_UP', 'Đã hết thời gian làm bài.');
    }
  }

  /**
   * POST /attempts/{id}/violations — ghi một vi phạm khi làm bài (RB-107, RB-108).
   * Quy tắc:
   * - Không có lượt thì ATTEMPT_NOT_FOUND; chỉ người làm (NOT_OWNER, RB-19).
   * - Bài không bật chống gian lận (antiCheat null) thì không ghi, trả counted false, violationCount 0.
   * - Lượt IN_PROGRESS đã quá deadlineAt (RB-109): chốt TIME_UP trước (closeAttemptIfExpired), không ghi vi phạm, trả
   *   trạng thái sau khi chốt.
   * - Lượt đã SUBMITTED hay AUTO_CLOSED, hoặc bài CLOSED: không ghi, trả trạng thái hiện tại (sự kiện đến muộn khi mất
   *   mạng không phải lỗi của người học).
   * - Ghi bằng repo.recordViolation trong giao dịch có khoá lượt: cùng eventId đã có thì không ghi thêm (gửi lặp).
   *   counted = loại thuộc COUNTED_VIOLATION_TYPES và không có vi phạm counted cùng loại trong
   *   VIOLATION_DEDUP_WINDOW_MS trước đó (theo giờ máy chủ, clock.now()). counted thì violationCount + 1.
   * - maxViolations khác null và violationCount > maxViolations: chốt lượt AUTO_CLOSED, closeReason VIOLATIONS với các câu
   *   đã lưu (RB-15), ghi nhật ký attempt.violation_lock. Không bao giờ nhận số đếm từ trình duyệt.
   * - remaining = max(0, maxViolations − violationCount), null khi maxViolations null.
   */
  async recordViolation(
    user: AuthUser,
    attemptId: string,
    dto: RecordViolationDto,
  ): Promise<RecordViolationResponse> {
    const attempt = await this.repo.findAttemptById(attemptId);
    if (!attempt)
      throw new AppError('ATTEMPT_NOT_FOUND', 'Không tìm thấy lượt làm bài.');
    this.policy.assertAttemptOwner(user, attempt);

    const antiCheat = attempt.assignment
      .antiCheat as unknown as AntiCheatSettings | null;
    const maxViolations = antiCheat?.maxViolations ?? null;
    const at = this.clock.now();
    const remainingOf = (count: number) =>
      maxViolations === null ? null : Math.max(0, maxViolations - count);
    // Hết giờ (RB-109) thì chốt TIME_UP trước, sự kiện đến sau hạn không tính là vi phạm.
    if (
      attempt.status === 'IN_PROGRESS' &&
      attempt.deadlineAt &&
      attempt.deadlineAt <= at
    ) {
      const expired = await this.repo.closeAttemptIfExpired(attempt.id, at);
      return {
        counted: false,
        violationCount: attempt.violationCount,
        maxViolations,
        remaining: remainingOf(attempt.violationCount),
        status: expired?.status ?? 'AUTO_CLOSED',
        closeReason: expired?.closeReason ?? 'TIME_UP',
      };
    }
    const inactive =
      !antiCheat ||
      attempt.assignment.status === 'CLOSED' ||
      attempt.status !== 'IN_PROGRESS';
    if (inactive)
      return {
        counted: false,
        violationCount: attempt.violationCount,
        maxViolations,
        remaining: remainingOf(attempt.violationCount),
        status: attempt.status,
        closeReason: attempt.closeReason,
      };

    const result = await this.repo.recordViolation({
      attemptId,
      eventId: dto.eventId,
      type: dto.type,
      occurredAt: at,
      clientAt: dto.clientAt ? new Date(dto.clientAt) : null,
      maxViolations,
      isCounted: (lastCountedSameTypeAt) =>
        COUNTED_VIOLATION_TYPES.includes(dto.type) &&
        (!lastCountedSameTypeAt ||
          at.getTime() - lastCountedSameTypeAt.getTime() >=
            VIOLATION_DEDUP_WINDOW_MS),
    });
    if (
      !result.duplicate &&
      result.status === 'AUTO_CLOSED' &&
      result.closeReason === 'VIOLATIONS'
    )
      this.audit(
        user.id,
        'attempt.violation_lock',
        attemptId,
        attempt.assignment.classroom?.orgId ?? null,
      );
    return {
      counted: result.counted,
      violationCount: result.violationCount,
      maxViolations,
      remaining:
        maxViolations === null
          ? null
          : Math.max(0, maxViolations - result.violationCount),
      status: result.status,
      closeReason: result.closeReason,
    };
  }

  /** Phát sau khi ghi thành công; không đưa thông tin cá nhân hoặc nội dung bài vào audit. */
  private audit(
    actorId: string | null,
    action: AuditAction,
    targetId: string,
    orgId: string | null,
  ): void {
    const event: AuditActionEvent = { actorId, action, targetId, orgId };
    this.events.emit(EVENTS.auditAction, event);
  }
}
