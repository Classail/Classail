import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  POINTS_PER_CORRECT,
  correctAnswerOf,
  gradeAnswer,
  isGradedType,
  questionTypeOf,
  readAnswerValue,
  validateAnswerValue,
  type AnswerValue,
} from '@classail/contracts';
import { defaultScorer } from '../../common/scoring';
import {
  appendFillInAcceptedAnswer,
  questionImageIds,
  toPlayerMedia,
  toQuestionSnapshot,
  toQuestionForPlayer as questionForPlayer,
  type QuestionImageMap,
} from '../../common/questions';
import type {
  AcceptedAnswerRegradeResult,
  AnyQuestionSnapshot,
  AuditAction,
  CreateLiveResponse,
  JoinLiveResponse,
  LiveAnswerResponse,
  LiveSignalAnswered,
  LiveAvatarCatalog,
  LiveHostView,
  LiveParticipantResult,
  LiveQuestionResults,
  LiveRoomLookup,
  LiveJoinProfile,
  LiveSessionStatus,
  AvatarInput,
  ParticipantStateView,
  ParticipantView,
  LiveForm,
  LiveFormAnswers,
} from '@classail/contracts';
import {
  LIVE_FORM_PRESET,
  speedPoints,
  validateLiveForm,
  validateLiveFormAnswers,
} from '@classail/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import {
  hashToken,
  newToken,
} from '../../common/auth/participant-token.decorator';
import { AppError } from '../../common/errors/app-error';
import {
  EVENTS,
  type ActivityRegradedEvent,
  type AuditActionEvent,
  type LiveChangedEvent,
  type LiveParticipantTokenEvent,
} from '../../common/events';
import type { Transitions } from '../../common/state-machine';
import { assertTransition } from '../../common/state-machine';
import type {
  LiveAdvanceMode,
  LiveParticipant,
  LiveSession,
} from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { PlansService } from '../platform-system/plans.service';
import {
  LIVE_READ_IMAGE_WAIT_MS,
  QuestionImagesService,
} from '../question-images/question-images.service';
import type {
  AddLiveAcceptedAnswerDto,
  CreateLiveDto,
  JoinLiveDto,
  LiveAnswerDto,
  NextQuestionDto,
  UpdateLiveDto,
  UpdateParticipantDto,
} from './live.dto';
import { LivePolicy } from './live.policy';
import {
  ENDED_SIGNAL_STATE,
  readSnapshot,
  toLiveHostView,
  toOpenedSignalState,
  toParticipantState,
  toParticipantView,
  toRoomLookup,
} from './live.mapper';
import {
  LIVE_REPOSITORY,
  type LiveRepository,
  type LiveSessionWithQuiz,
  type ParticipantProgress,
  type ParticipantWithAnswers,
} from './live.repository';

// ---------- State machine (ADR-0002 mục 3, pattern 6) ----------

/**
 * Vòng đời phiên: CHỜ → ĐANG CHẠY → KẾT THÚC, hoặc CHỜ → KẾT THÚC; không quay ngược, không mở lại (RB-05).
 * Dùng với assertTransition(LIVE_TRANSITIONS, from, to, code) ở common/state-machine.ts.
 */
export const LIVE_TRANSITIONS: Transitions<LiveSessionStatus> = {
  WAITING: ['RUNNING', 'ENDED'],
  RUNNING: ['ENDED'],
  ENDED: [],
};

// ---------- Strategy chuyển câu (ADR-0002 mục 3, pattern 7; RB-08, RB-38) ----------

/** Câu đang mở với một người, theo giờ máy chủ (RB-25, RB-26, NFR-09). */
export interface OpenQuestion {
  index: number;
  /** TEACHER: session.questionStartedAt. AUTO: mốc máy chủ giao câu này cho người đó. */
  startedAt: Date;
  /** startedAt + questionDuration giây; tại hoặc sau mốc này câu bị khoá (RB-26). */
  endsAt: Date;
}

/**
 * Việc service làm sau khi nhận đáp án lần đầu của một người.
 * STAY: giữ nguyên, chờ giáo viên chuyển câu (RB-08).
 * ADVANCE: ghi `progress` bằng repo.moveParticipant; progress.finishedAt khác null là người này đã xong (RB-38, RB-39).
 */
export type AfterAnswer =
  { kind: 'STAY' } | { kind: 'ADVANCE'; progress: ParticipantProgress };

/** Phần của người tham gia mà strategy cần; nhận cả dòng đầy đủ lẫn dòng chỉ có tiến độ (repo.listActiveProgress). */
export type ParticipantForAdvance = Pick<
  LiveParticipant,
  'currentIndex' | 'questionStartedAt' | 'finishedAt' | 'kickedAt'
>;

/**
 * Cách chuyển câu, chọn theo session.advanceMode qua ADVANCE_STRATEGIES. Hàm thuần: chỉ tính, không ghi
 * database, không tự đọc giờ (service truyền `now = clock.now()`). Thêm chế độ mới chỉ thêm một đối tượng.
 */
export interface AdvanceStrategy {
  /** Câu người này đang làm tại `now`; null khi phiên không RUNNING hoặc người này đã làm hết câu. */
  currentQuestion(
    session: LiveSession,
    participant: ParticipantForAdvance,
    now: Date,
  ): OpenQuestion | null;

  /** Câu questionIndex có bị khoá với người này tại `now`: không phải câu đang mở, hoặc đã tới mốc hết giờ (RB-26). */
  isLocked(
    session: LiveSession,
    participant: ParticipantForAdvance,
    questionIndex: number,
    now: Date,
  ): boolean;

  /** Việc làm sau khi nhận đáp án lần đầu cho câu questionIndex. */
  afterAnswer(
    session: LiveSession,
    participant: ParticipantForAdvance,
    questionIndex: number,
    now: Date,
  ): AfterAnswer;

  /**
   * Người này có được thấy đúng sai của câu hiện tại tại `now` (ngoại lệ RB-16, AC-58): câu đang mở đã khoá theo
   * isLocked mà chưa chuyển câu. Nguồn duy nhất cho lastResult của getMyState; chế độ tự động luôn false (RB-39).
   */
  revealsOutcome(
    session: LiveSession,
    participant: LiveParticipant,
    now: Date,
  ): boolean;
}

/**
 * Giáo viên chuyển câu (RB-08). Câu chung cho cả phòng: session.currentIndex, mở lúc session.questionStartedAt.
 * Hết giờ thì khoá nhận nhưng không tự chuyển (RB-26); giáo viên chuyển sớm thì câu cũ khoá ngay (RB-27).
 */
export const teacherAdvance: AdvanceStrategy = {
  currentQuestion(session, participant) {
    if (
      session.status !== 'RUNNING' ||
      session.currentIndex === null ||
      !session.questionStartedAt ||
      participant.kickedAt
    )
      return null;
    const startedAt = session.questionStartedAt;
    return {
      index: session.currentIndex,
      startedAt,
      endsAt: new Date(startedAt.getTime() + session.questionDuration * 1000),
    };
  },
  isLocked(session, participant, questionIndex, now) {
    const current = this.currentQuestion(session, participant, now);
    return !current || current.index !== questionIndex || now >= current.endsAt;
  },
  // Mẫu đã làm: chế độ giáo viên không làm gì thêm sau khi nhận đáp án.
  afterAnswer: () => ({ kind: 'STAY' }),
  // Hết giờ mà giáo viên chưa chuyển câu: câu hiện tại vẫn là câu đó và đã khoá (RB-26), cả phòng thấy đúng sai.
  revealsOutcome(session, participant, now) {
    const current = this.currentQuestion(session, participant, now);
    return !!current && this.isLocked(session, participant, current.index, now);
  },
};

/**
 * Tự động (RB-38, RB-39): mỗi người có câu và đồng hồ riêng (participant.currentIndex, questionStartedAt).
 * Câu hiện tại tính lười theo giờ máy chủ: đã qua k lần questionDuration kể từ questionStartedAt thì câu hiện
 * tại là currentIndex + k, mở lúc questionStartedAt + k × questionDuration (hết giờ tự sang câu; refresh không
 * đặt lại timer). Chỉ số từ readSnapshot(session).length trở đi là đã làm hết.
 */
export const autoAdvance: AdvanceStrategy = {
  currentQuestion(session, participant, now) {
    if (
      session.status !== 'RUNNING' ||
      participant.kickedAt ||
      participant.finishedAt ||
      !participant.questionStartedAt
    )
      return null;
    const duration = session.questionDuration * 1000;
    const elapsed = Math.max(
      0,
      Math.floor(
        (now.getTime() - participant.questionStartedAt.getTime()) / duration,
      ),
    );
    const index = participant.currentIndex + elapsed;
    if (index >= readSnapshot(session).length) return null;
    const startedAt = new Date(
      participant.questionStartedAt.getTime() + elapsed * duration,
    );
    return {
      index,
      startedAt,
      endsAt: new Date(startedAt.getTime() + duration),
    };
  },
  isLocked(session, participant, questionIndex, now) {
    const current = this.currentQuestion(session, participant, now);
    return !current || current.index !== questionIndex || now >= current.endsAt;
  },
  afterAnswer(session, participant, questionIndex, now) {
    const finished = questionIndex + 1 >= readSnapshot(session).length;
    return {
      kind: 'ADVANCE',
      progress: {
        currentIndex: questionIndex + 1,
        questionStartedAt: finished ? null : now,
        finishedAt: finished ? now : null,
      },
    };
  },
  // Mỗi người một nhịp, hết giờ tự sang câu: không báo đúng sai khi phiên còn chạy (RB-39).
  revealsOutcome: () => false,
};

/** Bảng chọn strategy theo chế độ chuyển câu của phiên: ADVANCE_STRATEGIES[session.advanceMode]. */
export const ADVANCE_STRATEGIES: Readonly<
  Record<LiveAdvanceMode, AdvanceStrategy>
> = {
  TEACHER: teacherAdvance,
  AUTO: autoAdvance,
};

// ---------- Hàm phụ ----------

/** Số lựa chọn mà `choice` được chọn trong câu: một đáp án, khảo sát theo options; Đúng/Sai 2; dạng khác 0. */
function choiceCount(question: AnyQuestionSnapshot): number {
  switch (question.type) {
    case undefined:
    case 'SINGLE_CHOICE':
    case 'POLL':
      return question.options.length;
    case 'TRUE_FALSE':
      return 2;
    default:
      return 0;
  }
}

/**
 * Nhãn ngắn của một lỗi để ghi log: mã của AppError hoặc tên lớp lỗi. Không ghi message vì lỗi của tầng database có
 * thể kèm tham số truy vấn (hash của participantToken), trái NFR-06.
 */
function errorLabel(e: unknown): string {
  if (e instanceof AppError) return e.code;
  return e instanceof Error ? e.name : typeof e;
}

/** PIN 6 chữ số ngẫu nhiên, 100000 đến 999999 (RB-06). Service gọi lặp tới khi repo.isPinInUse trả false. */
export function newPin(): string {
  return String(randomInt(100000, 1000000));
}

/**
 * Tên trùng thêm hậu tố: "Minh Anh", "Minh Anh (2)", "Minh Anh (3)" nhưng vẫn là người riêng (RB-29, RB-40).
 * `name` đã trim. Giống uniqueName ở apps/web/src/mock/live.ts.
 */
export function uniqueName(existing: readonly string[], name: string): string {
  if (!existing.includes(name)) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} (${n})`;
    if (!existing.includes(candidate)) return candidate;
  }
}

/** Danh mục nhân vật cố định, đồng nhất với Character.tsx (RB-35). */
const AVATAR_ANIMALS = [
  { id: 'cat', label: 'Mèo' },
  { id: 'bear', label: 'Gấu' },
  { id: 'fox', label: 'Cáo' },
  { id: 'penguin', label: 'Cánh cụt' },
  { id: 'slime', label: 'Slime' },
] as const;
const AVATAR_SKINS = AVATAR_ANIMALS.map((item) => item.id);

const AVATAR_CATALOG: LiveAvatarCatalog = {
  animals: AVATAR_ANIMALS.map(({ id, label }) => ({ id, label })),
  colors: [
    { hex: '#FF9A3D', label: 'Cam' },
    { hex: '#FF8FB1', label: 'Hồng' },
    { hex: '#5EE6C0', label: 'Bạc hà' },
    { hex: '#B58CFF', label: 'Tím' },
    { hex: '#4DD0F5', label: 'Xanh trời' },
    { hex: '#FFE14D', label: 'Chanh' },
  ],
  accessories: [
    { id: 'none', label: 'Không' },
    { id: 'wizard', label: 'Nón phù thủy' },
    { id: 'shades', label: 'Kính râm' },
    { id: 'crown', label: 'Vương miện' },
    { id: 'headset', label: 'Tai nghe' },
    { id: 'bow', label: 'Nơ hồng' },
  ],
};
const AVATAR_COLORS = AVATAR_CATALOG.colors.map((item) => item.hex);
const AVATAR_ACCESSORIES = AVATAR_CATALOG.accessories.map((item) => item.id);

/** Không tin giá trị nhân vật từ máy khách; thiếu lựa chọn thì máy chủ chọn ngẫu nhiên. */
export function resolveAvatar(avatar?: AvatarInput): AvatarInput {
  if (!avatar)
    return {
      skin: AVATAR_SKINS[randomInt(AVATAR_SKINS.length)],
      color: AVATAR_COLORS[randomInt(AVATAR_COLORS.length)],
      accessory: AVATAR_ACCESSORIES[randomInt(AVATAR_ACCESSORIES.length)],
    };
  if (
    !AVATAR_SKINS.includes(avatar.skin as (typeof AVATAR_SKINS)[number]) ||
    !AVATAR_COLORS.includes(avatar.color as (typeof AVATAR_COLORS)[number]) ||
    !AVATAR_ACCESSORIES.includes(
      avatar.accessory as (typeof AVATAR_ACCESSORIES)[number],
    )
  )
    throw new AppError('AVATAR_INVALID', 'Nhân vật không thuộc danh mục.');
  return avatar;
}

/**
 * Use case live bằng PIN (E6, SCRUM-94). Đặc tả sống: hành động createLive, joinLive, updateAvatar,
 * kickParticipant, setHideAvatars, startLive, nextQuestion, endLive, answerLive, tickLive ở
 * apps/web/src/mock/store.ts và các hàm ở apps/web/src/mock/live.ts.
 *
 * - REST là nguồn sự thật. Mỗi thay đổi trạng thái gọi emitChanged sau khi ghi xong để Gateway Socket.IO
 *   báo trình duyệt gọi lại REST (ADR-0003). Hết giờ không phát tín hiệu và máy chủ không hẹn giờ: máy khách đã
 *   có questionEndsAt nên tự khoá giao diện và gọi lại REST đúng mốc; đúng sai vẫn do máy chủ quyết định.
 * - Không có tiến trình nền thay cho tickLive của mock: hết giờ và tiến độ chế độ tự động tính lười theo
 *   clock.now() mỗi lần đọc hoặc ghi. Không bao giờ dùng giờ máy khách (NFR-09).
 * - Chế độ tự động: trước khi đọc hay ghi, bù tiến độ (repo.moveParticipant theo autoAdvance.currentQuestion) và
 *   kết thúc phiên khi mọi người đã xong (RB-39). Màn chủ phiên (getHostView, listParticipants, end) bù cả phòng
 *   bằng syncAuto. Đường của người chơi (getMyState, answer) chỉ bù chính người gọi bằng syncAutoFor; việc cần cả
 *   phòng (mọi người đã xong chưa) dùng truy vấn đếm trong endIfAllDone, không tải danh sách (SCRUM-289).
 * - Ảnh trong câu hỏi (RB-155 đến RB-157): bản chụp chỉ có imageId, alt; mọi chỗ trả câu hỏi (REST lẫn tín hiệu) lấy
 *   URL qua imagesOf và không trả imageId. Lượt đọc trạng thái chỉ lấy ảnh của câu đang hiện. Kho ảnh lỗi hay treo
 *   không chặn thao tác nào (RB-156): QuestionImagesService.resolve không ném lỗi và có hạn chờ.
 * - Chuyển trạng thái phiên đi qua LIVE_TRANSITIONS (RB-05); khác biệt hai chế độ nằm trong ADVANCE_STRATEGIES.
 *
 * Mẫu đã làm: findHostedSession, findMe, emitChanged (dòng đầu các hàm TODO đã gọi sẵn).
 */
@Injectable()
export class LiveService {
  private readonly logger = new Logger(LiveService.name);

  /** GET /live-avatars — danh mục nhân vật cố định (RB-35), cùng nguồn với resolveAvatar. */
  getAvatarCatalog(): LiveAvatarCatalog {
    return AVATAR_CATALOG;
  }

  constructor(
    @Inject(LIVE_REPOSITORY) private readonly repo: LiveRepository,
    private readonly policy: LivePolicy,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
    private readonly plans: PlansService,
    private readonly images: QuestionImagesService,
  ) {}

  // ---------- Chủ phiên ----------

  /**
   * POST /live-sessions — tạo phiên (T-04).
   * Quy tắc:
   * - Quiz phải có (QUIZ_NOT_FOUND), đã xuất bản và không phải bản sửa (QUIZ_NOT_PUBLISHED, RB-03).
   * - Quiz của người gọi: như trước (RB-19). Quiz của người khác (RB-128): chỉ live mở, CLASS thì NOT_OWNER; tài
   *   khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY (RB-43); quiz phải đang công khai (đã xuất bản, PUBLIC, không
   *   bị ẩn, tác giả không bị khoá), không thì QUIZ_NOT_PUBLIC (policy.assertCanHostPublicQuiz). Phiên thuộc người
   *   gọi (ownerId), tác giả không thấy phiên hay báo cáo; không tăng plays của quiz (RB-45).
   * - Bấm Chơi lại (RB-129): người gọi đã có phiên OPEN còn WAITING từ quiz công khai của người khác này thì trả
   *   phiên đó với resumed = true, không tạo phiên mới, không đổi cài đặt (controller trả 200, không tính vào
   *   RATE_LIMITS.createLive). Chỉ áp cho quiz của người khác: giảng viên mở live từ quiz của mình ở màn Tổ chức live
   *   chọn cài đặt mỗi lần nên luôn nhận phòng mới đúng cài đặt vừa chọn.
   * - OPEN: policy.assertCanCreateOpen (tài khoản quản trị tổ chức không mở live, RB-43); bỏ qua dto.classId.
   * - CLASS: lớp phải có (CLASS_NOT_FOUND), chưa lưu trữ (CLASS_ARCHIVED); policy.assertCanCreateForClass
   *   (chủ lớp; RB-21, RB-46). Gói của chỗ chứa lớp: thiếu CLASS_LIVE thì PLAN_FEATURE_REQUIRED (RB-134), READ_ONLY thì PLAN_READ_ONLY, đủ
   *   số phiên live lớp đang mở (WAITING, RUNNING) thì PLAN_LIMIT_REACHED (RB-117).
   * - Chụp câu hỏi theo position thành QuestionSnapshot[] (RB-04); sửa quiz sau đó không đổi phiên. Ảnh chụp theo
   *   imageId, alt (RB-157), kể cả quiz công khai của người khác; lựa chọn có ảnh được để trống chữ. Tạo xong thì nạp
   *   trước URL ảnh ở nền (warmImages), không giữ response.
   * - questionDuration 10 đến 300 giây đã kiểm ở DTO (RB-25), mặc định 30; advanceMode mặc định TEACHER (RB-37,
   *   RB-38); speedScoring mặc định false (RB-110). Ba giá trị này đổi được trong sảnh khi còn WAITING (update).
   * - PIN: newPin() lặp tới khi repo.isPinInUse trả false (RB-06). Phiên mới ở WAITING, resumed = false.
   */
  async create(
    user: AuthUser,
    dto: CreateLiveDto,
  ): Promise<CreateLiveResponse> {
    const quiz = await this.repo.findQuizForSnapshot(dto.quizId);
    if (!quiz) throw new AppError('QUIZ_NOT_FOUND', 'Không tìm thấy quiz.');
    const ownQuiz = quiz.ownerId === user.id;
    if (!ownQuiz) {
      if (dto.kind === 'OPEN') this.policy.assertCanCreateOpen(user);
      this.policy.assertCanHostPublicQuiz(user, quiz, dto.kind);
    }
    if (quiz.status !== 'PUBLISHED' || quiz.revisionOfId)
      throw new AppError(
        'QUIZ_NOT_PUBLISHED',
        'Chỉ mở live từ quiz đã xuất bản.',
      );
    if (!ownQuiz) {
      const waiting = await this.repo.findWaitingOpenSession(user.id, quiz.id);
      if (waiting) return { id: waiting.id, pin: waiting.pin, resumed: true };
    }
    let classId: string | null = null;
    let joinForm: LiveForm | null = null;
    if (dto.kind === 'CLASS') {
      if (!dto.classId) throw new AppError('CLASS_NOT_FOUND', 'Chưa chọn lớp.');
      const classroom = await this.repo.findClass(dto.classId);
      if (!classroom)
        throw new AppError('CLASS_NOT_FOUND', 'Không tìm thấy lớp.');
      if (classroom.archivedAt)
        throw new AppError('CLASS_ARCHIVED', 'Lớp đã được lưu trữ.');
      this.policy.assertCanCreateForClass(user, classroom);
      await this.plans.requireFeature(classroom.orgId, 'CLASS_LIVE');
      await this.plans.assertCanCreate(classroom.orgId, 'live');
      classId = classroom.id;
      joinForm =
        dto.form ?? (classroom.liveForm as LiveForm | null) ?? LIVE_FORM_PRESET;
      if (joinForm) {
        const issues = validateLiveForm(joinForm);
        if (issues.length)
          throw new AppError(
            'VALIDATION_FAILED',
            'Biểu mẫu chưa hợp lệ.',
            issues,
          );
      }
    } else this.policy.assertCanCreateOpen(user);
    const sourceQuestions = quiz.questions;
    const snapshot = sourceQuestions.map((question) =>
      toQuestionSnapshot(question),
    );
    if (
      !snapshot.length ||
      sourceQuestions.some(
        (question) =>
          question.type === 'SINGLE_CHOICE' && question.correctIndex === null,
      )
    )
      throw new AppError('QUIZ_INVALID', 'Quiz chưa có câu hỏi hợp lệ.');
    for (let attempt = 0; attempt < 20; attempt++) {
      const pin = newPin();
      if (await this.repo.isPinInUse(pin)) continue;
      try {
        const session = await this.repo.createSession({
          title: quiz.title,
          ownerId: user.id,
          quizId: quiz.id,
          classId,
          joinForm,
          kind: dto.kind,
          advanceMode: dto.advanceMode ?? 'TEACHER',
          questionDuration: dto.questionDuration ?? 30,
          speedScoring: dto.speedScoring ?? false,
          pin,
          questions: snapshot,
        });
        this.audit(
          user.id,
          'live.create',
          session.id,
          session.classroom?.orgId ?? null,
        );
        this.warmImages(snapshot);
        return { id: session.id, pin, resumed: false };
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'PIN_IN_USE')
          throw error;
      }
    }
    throw new AppError(
      'INTERNAL_ERROR',
      'Không tạo được PIN phòng. Vui lòng thử lại.',
    );
  }

  /**
   * GET /live-sessions/{id} — trạng thái cho màn host (T-05 đến T-07).
   * Quy tắc:
   * - Chủ phiên (findHostedSession: LIVE_NOT_FOUND, NOT_OWNER).
   * - Chế độ tự động đang chạy: bù tiến độ trước; mọi người xong thì phiên tự kết thúc (RB-39).
   * - TEACHER: answeredCount là số người chưa bị loại đã trả lời câu currentIndex (repo.countAnswers).
   *   AUTO: không có câu chung (currentQuestion null); answeredCount là số người đã làm xong.
   * - questionEndsAt = questionStartedAt + questionDuration (RB-26). correctIndex của câu hiện tại chỉ hiện khi
   *   câu đã khoá hoặc phiên đã kết thúc (RB-16).
   * - serverTime = clock.now() (NFR-09), lấy TRƯỚC mọi lượt đọc: dữ liệu trong phản hồi không bao giờ cũ hơn
   *   serverTime, nên phản hồi đọc trước một thay đổi luôn có serverTime nhỏ hơn tín hiệu của thay đổi đó và máy
   *   khách bỏ được theo thứ tự serverTime (ADR-0003 mục 2, ADR-0016). Dựng bằng toLiveHostView. Vì mốc lấy trước,
   *   ảnh chỉ được chờ LIVE_READ_IMAGE_WAIT_MS: chờ lâu thì đồng hồ của máy khách lệch.
   * - currentQuestion có ảnh của đúng câu đang hiện, không có imageId (RB-157).
   */
  async getHostView(user: AuthUser, sessionId: string): Promise<LiveHostView> {
    const now = this.clock.now();
    let session = await this.findHostedSession(user, sessionId);
    if (session.advanceMode === 'AUTO') session = await this.syncAuto(session);
    // Hai truy vấn đếm và lượt lấy ảnh độc lập: chạy song song để bớt lượt đi về database.
    const [participants, counted, images] = await Promise.all([
      this.repo.countActiveParticipants(session.id),
      session.advanceMode === 'AUTO'
        ? this.repo.countUnfinished(session.id)
        : session.currentIndex === null
          ? 0
          : this.repo.countAnswers(session.id, session.currentIndex),
      this.imagesOf(
        session,
        session.advanceMode === 'TEACHER' ? session.currentIndex : null,
        LIVE_READ_IMAGE_WAIT_MS,
      ),
    ]);
    const answeredCount =
      session.advanceMode === 'AUTO' ? participants - counted : counted;
    const endsAt =
      session.advanceMode === 'TEACHER' && session.questionStartedAt
        ? new Date(
            session.questionStartedAt.getTime() +
              session.questionDuration * 1000,
          )
        : null;
    return toLiveHostView(
      session,
      {
        participantCount: participants,
        answeredCount,
        questionEndsAt: endsAt,
        revealAnswer: session.status === 'ENDED' || (!!endsAt && now >= endsAt),
      },
      now,
      images,
    );
  }

  /**
   * PATCH /live-sessions/{id} — cài đặt phiên trong sảnh (T-05, RB-42, RB-132).
   * Quy tắc:
   * - Chủ phiên (findHostedSession). Gửi trường nào đổi trường đó; không gửi trường nào thì VALIDATION_FAILED.
   * - hideAvatars đổi được ở mọi trạng thái (sảnh chờ và bảng xếp hạng cuối phiên); chỉ đổi cờ, không đổi dữ liệu
   *   nhân vật, không ảnh hưởng điện thoại người chơi (RB-42).
   * - advanceMode, questionDuration (10 đến 300 giây, kiểm ở DTO), speedScoring, themeChoice (AUTO hoặc chủ đề đã phát
   *   hành, kiểm ở DTO) chỉ đổi khi phiên còn WAITING (RB-25, RB-37, RB-110, RB-132, RB-139): đang chạy thì
   *   LIVE_ALREADY_STARTED, đã kết thúc thì LIVE_ENDED, và không ghi trường nào của request (kể cả hideAvatars).
   *   repo.updateLobbySettings ghi có điều kiện status = WAITING nên bấm Bắt đầu cùng lúc cũng không lọt cài đặt vào
   *   phiên đang chạy.
   * - emitChanged 'session.updated' (màn chủ phòng ở tab khác cũng cập nhật); request có themeChoice thì phát
   *   'session.theme_changed' cho cả phòng để màn người tham gia cũng đổi (RB-139). Trả như getHostView.
   */
  async update(
    user: AuthUser,
    sessionId: string,
    dto: UpdateLiveDto,
  ): Promise<LiveHostView> {
    const session = await this.findHostedSession(user, sessionId);
    const lobbyOnly = {
      ...(dto.advanceMode !== undefined && { advanceMode: dto.advanceMode }),
      ...(dto.questionDuration !== undefined && {
        questionDuration: dto.questionDuration,
      }),
      ...(dto.speedScoring !== undefined && { speedScoring: dto.speedScoring }),
      ...(dto.themeChoice !== undefined && { themeChoice: dto.themeChoice }),
    };
    const hasLobbyOnly = Object.keys(lobbyOnly).length > 0;
    if (!hasLobbyOnly && dto.hideAvatars === undefined)
      throw new AppError('VALIDATION_FAILED', 'Chưa có cài đặt nào để đổi.');
    if (hasLobbyOnly) {
      const written =
        session.status === 'WAITING' &&
        (await this.repo.updateLobbySettings(sessionId, {
          ...lobbyOnly,
          ...(dto.hideAvatars !== undefined && {
            hideAvatars: dto.hideAvatars,
          }),
        }));
      if (!written) {
        const current =
          session.status === 'WAITING'
            ? ((await this.repo.findSessionById(sessionId))?.status ?? 'ENDED')
            : session.status;
        if (current === 'ENDED')
          throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
        throw new AppError(
          'LIVE_ALREADY_STARTED',
          'Phòng đã bắt đầu, không đổi được cài đặt này.',
        );
      }
    } else if (dto.hideAvatars !== undefined)
      await this.repo.setHideAvatars(sessionId, dto.hideAvatars);
    this.emitChanged(
      sessionId,
      dto.themeChoice === undefined
        ? 'session.updated'
        : 'session.theme_changed',
    );
    return this.getHostView(user, sessionId);
  }

  /**
   * POST /live-sessions/{id}/start — bắt đầu (T-05).
   * Quy tắc:
   * - Chủ phiên. assertTransition sang RUNNING (RB-05): đang chạy thì LIVE_ALREADY_STARTED, đã kết thúc thì LIVE_ENDED.
   * - Cần ít nhất một người chưa bị loại (repo.countActiveParticipants, LIVE_NO_PARTICIPANTS, RB-08).
   * - repo.startSession(id, advanceMode, clock.now()): TEACHER mở câu 0; AUTO giao câu 0 cho từng người cùng
   *   mốc (RB-38). Trả false (bấm lặp đồng thời) thì LIVE_ALREADY_STARTED.
   * - Câu 0 có ảnh: lấy URL sau khi qua các kiểm tra và TRƯỚC khi lấy mốc bắt đầu, để thời gian ký không ăn vào giờ làm
   *   bài. Lượt ký có thể tới vài giây khi kho chậm nên đọc lại phiên sau đó: cài đặt vừa đổi ở tab khác (chế độ, thời
   *   lượng) phải được dùng. Ảnh các câu sau nạp ở nền sau khi ghi (warmImages).
   * - Từ đây không nhận người mới (RB-07), không đổi nhân vật (RB-36), không loại người (RB-41).
   * - emitChanged 'session.started' (TEACHER thêm 'question.opened'), kèm trạng thái chung của câu 0 vừa mở để cả
   *   phòng đổi màn ngay (ADR-0016). Trả như getHostView.
   */
  async start(user: AuthUser, sessionId: string): Promise<LiveHostView> {
    let session = await this.findHostedSession(user, sessionId);
    if (session.status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
    assertTransition(
      LIVE_TRANSITIONS,
      session.status,
      'RUNNING',
      'LIVE_ALREADY_STARTED',
    );
    if ((await this.repo.countActiveParticipants(sessionId)) === 0)
      throw new AppError(
        'LIVE_NO_PARTICIPANTS',
        'Cần ít nhất một người tham gia.',
      );
    const images = await this.imagesOf(session, 0);
    if (images.size > 0) {
      session = await this.findHostedSession(user, sessionId);
      this.assertWaiting(session.status);
    }
    const startedAt = this.clock.now();
    if (
      !(await this.repo.startSession(sessionId, session.advanceMode, startedAt))
    )
      throw new AppError('LIVE_ALREADY_STARTED', 'Phiên đã bắt đầu.');
    this.audit(
      user.id,
      'live.start',
      sessionId,
      session.classroom?.orgId ?? null,
    );
    this.warmImages(readSnapshot(session));
    // Cả hai chế độ đều mở câu 0 cho mọi người cùng mốc startedAt (RB-38), nên trạng thái chung đúng với cả phòng.
    const state = toOpenedSignalState(session, 0, startedAt, images);
    this.emitChanged(sessionId, 'session.started', undefined, { state });
    if (session.advanceMode === 'TEACHER')
      this.emitChanged(sessionId, 'question.opened', undefined, { state });
    return this.getHostView(user, sessionId);
  }

  /**
   * POST /live-sessions/{id}/next-question — chuyển câu (T-06).
   * Quy tắc:
   * - Chủ phiên; chỉ chế độ TEACHER: phiên AUTO thì LIVE_MODE_MISMATCH (không có chuyển câu thủ công, RB-39).
   * - Chỉ khi RUNNING: WAITING thì LIVE_NOT_RUNNING, ENDED thì LIVE_ENDED.
   * - Chuyển được cả khi câu chưa hết giờ; câu cũ khoá ngay (RB-27). Hết giờ hệ thống không tự chuyển (RB-08, RB-26).
   * - Đang ở câu cuối thì kết thúc phiên như end() với endedEarly false (giống mock).
   * - dto.fromIndex khác currentIndex (bấm lặp, gửi lại) thì trả trạng thái hiện tại, không chuyển (AC-03).
   * - repo.openNextQuestion(id, fromIndex, clock.now()) so sánh rồi ghi; false (hai lần bấm đồng thời) thì cũng trả
   *   trạng thái hiện tại.
   * - URL ảnh của câu sắp mở lấy sau khi qua các kiểm tra và TRƯỚC khi lấy mốc mở câu, để thời gian ký không ăn vào giờ
   *   làm bài. Phiên đổi trong lúc ký (bấm lặp, kết thúc) thì lượt ghi so sánh ở trên trượt nên vẫn chỉ chuyển một câu.
   * - emitChanged 'question.opened' (hoặc 'session.ended'), kèm trạng thái chung của câu vừa mở (ADR-0016). Trả như
   *   getHostView.
   */
  async nextQuestion(
    user: AuthUser,
    sessionId: string,
    dto: NextQuestionDto,
  ): Promise<LiveHostView> {
    const session = await this.findHostedSession(user, sessionId);
    if (session.advanceMode !== 'TEACHER')
      throw new AppError(
        'LIVE_MODE_MISMATCH',
        'Chế độ tự động không chuyển câu thủ công.',
      );
    if (session.status === 'WAITING')
      throw new AppError('LIVE_NOT_RUNNING', 'Phiên chưa bắt đầu.');
    if (session.status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
    if (dto.fromIndex !== session.currentIndex)
      return this.getHostView(user, sessionId);
    if (session.currentIndex === null)
      throw new AppError('LIVE_NOT_RUNNING', 'Chưa mở câu hỏi.');
    if (session.currentIndex + 1 >= readSnapshot(session).length)
      return this.end(user, sessionId);
    const images = await this.imagesOf(session, dto.fromIndex + 1);
    const openedAt = this.clock.now();
    if (await this.repo.openNextQuestion(sessionId, dto.fromIndex, openedAt)) {
      this.audit(
        user.id,
        'live.next_question',
        sessionId,
        session.classroom?.orgId ?? null,
      );
      this.emitChanged(sessionId, 'question.opened', undefined, {
        state: toOpenedSignalState(
          session,
          dto.fromIndex + 1,
          openedAt,
          images,
        ),
      });
    }
    return this.getHostView(user, sessionId);
  }

  /**
   * POST /live-sessions/{id}/end — kết thúc phiên (T-06).
   * Quy tắc:
   * - Chủ phiên. WAITING hoặc RUNNING sang ENDED theo LIVE_TRANSITIONS (RB-05); đã ENDED thì trả trạng thái hiện
   *   tại (idempotent, giống mock).
   * - endedEarly: TEACHER còn câu chưa mở (currentIndex + 1 < số câu) hoặc chưa bắt đầu; AUTO còn người chưa xong.
   * - Câu đang mở khoá ngay; đáp án đã có giữ nguyên, câu chưa làm tính là chưa trả lời (RB-18, RB-27).
   * - endedAt = clock.now(); emitChanged 'session.ended'. Bảng xếp hạng và báo cáo thuộc mô-đun reports.
   */
  async end(user: AuthUser, sessionId: string): Promise<LiveHostView> {
    let session = await this.findHostedSession(user, sessionId);
    if (session.advanceMode === 'AUTO') session = await this.syncAuto(session);
    if (session.status === 'ENDED') return this.getHostView(user, sessionId);
    assertTransition(LIVE_TRANSITIONS, session.status, 'ENDED', 'LIVE_ENDED');
    const early =
      session.advanceMode === 'AUTO'
        ? (await this.repo.countUnfinished(sessionId)) > 0
        : session.currentIndex === null ||
          session.currentIndex + 1 < readSnapshot(session).length;
    if (await this.repo.endSession(sessionId, early, this.clock.now())) {
      this.audit(
        user.id,
        'live.end',
        sessionId,
        session.classroom?.orgId ?? null,
      );
      this.emitChanged(sessionId, 'session.ended', undefined, {
        state: ENDED_SIGNAL_STATE,
      });
    }
    return this.getHostView(user, sessionId);
  }

  /**
   * POST /live-sessions/{id}/questions/{index}/accepted-answers — thêm đáp án chấp nhận cho một câu điền của phiên đã
   * kết thúc rồi chấm lại (BR-25, RB-104). Trả AcceptedAnswerRegradeResult.
   * Quy tắc:
   * - Chủ phiên (findHostedSession: LIVE_NOT_FOUND, NOT_OWNER). Phiên chưa ENDED thì LIVE_NOT_ENDED "Chỉ chấm lại
   *   được sau khi phiên kết thúc.".
   * - index ngoài bản chụp thì VALIDATION_FAILED; câu không phải FILL_IN thì QUESTION_NOT_FILL_IN.
   * - repo.applyAcceptedAnswer: trong `mutate`, đáp án trùng theo cách so của câu (normalizeFillIn, parseNumericAnswer
   *   khi numeric) thì ACCEPTED_ANSWER_EXISTS; câu numeric mà đáp án không phải số hoặc đã đủ
   *   QUESTION_LIMITS.fillInAnswers.max đáp án thì VALIDATION_FAILED. Chỉ nối vào acceptedAnswers, không xoá (điểm chỉ
   *   tăng); quiz gốc không đổi (RB-04).
   * - `regrade`: chấm lại câu trả lời của câu đó bằng defaultScorer/gradeAnswer với bản chụp mới (correct, points
   *   POINTS_PER_CORRECT, RB-17); live_answers lưu sẵn điểm nên phải ghi lại để bảng xếp hạng, báo cáo, bảng điểm lớp
   *   (gradebook đọc live_answers.correct) và lịch sử đổi theo.
   * - changedCount = số người tham gia vừa đổi từ sai sang đúng. Phát EVENTS.activityRegraded (type 'LIVE',
   *   recipientIds là linkedAccountId hoặc accountId của họ, bỏ khách không có tài khoản) và emitChanged
   *   'session.updated' để màn chủ phiên tải lại. Ghi nhật ký 'live.regrade' (RB-69), không ghi đáp án.
   */
  async addAcceptedAnswer(
    user: AuthUser,
    sessionId: string,
    index: number,
    dto: AddLiveAcceptedAnswerDto,
  ): Promise<AcceptedAnswerRegradeResult> {
    const session = await this.findHostedSession(user, sessionId);
    if (session.status !== 'ENDED')
      throw new AppError(
        'LIVE_NOT_ENDED',
        'Chỉ chấm lại được sau khi phiên kết thúc.',
      );
    const snapshot = readSnapshot(session);
    if (!Number.isInteger(index) || index < 0 || index >= snapshot.length)
      throw new AppError(
        'VALIDATION_FAILED',
        'Chỉ số câu hỏi phải nằm trong phạm vi của bài.',
      );
    if (questionTypeOf(snapshot[index]) !== 'FILL_IN')
      throw new AppError(
        'QUESTION_NOT_FILL_IN',
        'Chỉ thêm được đáp án cho câu điền.',
      );

    const { questions, improved } = await this.repo.applyAcceptedAnswer(
      sessionId,
      index,
      (current) =>
        appendFillInAcceptedAnswer(current, index, dto.answer).nextQuestions,
      (question, answer) => {
        if (answer.correct === true)
          return { correct: true, points: answer.points };
        const value =
          readAnswerValue(answer.response) ??
          (answer.choice !== null ? { choice: answer.choice } : null);
        const grade = gradeAnswer(question, value);
        if (grade === 'UNGRADED') return { correct: null, points: 0 };
        if (grade === 'CORRECT')
          return { correct: true, points: POINTS_PER_CORRECT };
        return { correct: false, points: 0 };
      },
    );

    this.audit(
      user.id,
      'live.regrade',
      sessionId,
      session.classroom?.orgId ?? null,
    );
    const recipientIds = [
      ...new Set(
        improved
          .map((item) => item.accountId)
          .filter((id): id is string => id !== null),
      ),
    ];
    if (recipientIds.length > 0) {
      const event: ActivityRegradedEvent = {
        type: 'LIVE',
        activityId: sessionId,
        title: session.title,
        recipientIds,
      };
      this.events.emit(EVENTS.activityRegraded, event);
    }
    this.emitChanged(sessionId, 'session.updated');

    const updatedQuestion = questions[index];
    const acceptedAnswers =
      updatedQuestion.type === 'FILL_IN'
        ? [...updatedQuestion.acceptedAnswers]
        : [];
    return {
      activityId: sessionId,
      type: 'LIVE',
      questionIndex: index,
      acceptedAnswers,
      changedCount: improved.length,
    };
  }

  /**
   * GET /live-sessions/{id}/participants — người trong sảnh và tiến độ (T-05, T-06).
   * Quy tắc: chủ phiên; chỉ người chưa bị loại, theo thứ tự vào phòng (repo.listActiveParticipants); chế độ tự
   * động bù tiến độ trước rồi lấy câu đang làm của từng người từ strategy (RB-38); không có đúng sai hay điểm
   * khi phiên còn chạy (RB-16, RB-39). Dựng bằng toParticipantView.
   */
  async listParticipants(
    user: AuthUser,
    sessionId: string,
  ): Promise<ParticipantView[]> {
    const session = await this.findHostedSession(user, sessionId);
    if (session.advanceMode === 'AUTO') await this.syncAuto(session);
    const current = await this.repo.listActiveParticipants(sessionId);
    const now = this.clock.now();
    const students = session.classId
      ? await this.repo.listStudents(session.classId)
      : [];
    return current.map((person) => {
      const question = ADVANCE_STRATEGIES[session.advanceMode].currentQuestion(
        session,
        person,
        now,
      );
      return {
        ...toParticipantView(person, {
          currentIndex: question?.index ?? person.currentIndex,
          finished: !!person.finishedAt,
        }),
        formAnswers:
          (person.formAnswers as LiveFormAnswers | null) ?? undefined,
        ...(session.kind === 'CLASS'
          ? {
              linkedStudent: person.linkedAccountId
                ? {
                    accountId: person.linkedAccountId,
                    name:
                      students.find(
                        (student) =>
                          student.accountId === person.linkedAccountId,
                      )?.name ?? person.name,
                    studentId:
                      person.linkedStudentId ??
                      students.find(
                        (student) =>
                          student.accountId === person.linkedAccountId,
                      )?.studentId ??
                      null,
                    manual: person.linkedManually,
                  }
                : null,
              studentLink: {
                accountId: person.linkedAccountId ?? null,
                studentId: person.linkedStudentId ?? null,
                status: person.linkedAccountId
                  ? ('MATCHED' as const)
                  : person.matchIgnored
                    ? ('IGNORED' as const)
                    : ('UNMATCHED' as const),
              },
              rejoinAllowed: !!person.rejoinAllowedAt,
            }
          : {}),
      };
    });
  }

  /**
   * DELETE /live-sessions/{id}/participants/{participantId} — loại người tham gia (T-05).
   * Quy tắc:
   * - Chủ phiên; chỉ khi WAITING (RB-41): RUNNING thì LIVE_ALREADY_STARTED, ENDED thì LIVE_ENDED.
   * - Người phải thuộc phiên (repo.findParticipant, PARTICIPANT_NOT_FOUND); đã bị loại thì thôi (idempotent).
   * - repo.kickParticipant(id, clock.now()): ghi kickedAt, không xoá dòng. Người bị loại thấy kicked = true ở
   *   GET me và vào lại được bằng tên khác.
   * - emitChanged 'participant.left' kèm participantId: Gateway báo riêng người bị loại rồi ngắt kết nối của họ.
   */
  async kick(
    user: AuthUser,
    sessionId: string,
    participantId: string,
  ): Promise<void> {
    const session = await this.findHostedSession(user, sessionId);
    this.assertWaiting(session.status);
    const person = await this.repo.findParticipant(sessionId, participantId);
    if (!person)
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Không tìm thấy người tham gia.',
      );
    if (person.kickedAt) return;
    try {
      await this.repo.kickParticipant(participantId, this.clock.now());
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'LIVE_KICK_CLOSED')
        throw error;
      const current = await this.repo.findSessionById(sessionId);
      this.assertWaiting(current?.status ?? 'ENDED');
      return;
    }
    this.audit(
      user.id,
      'live.participant_kick',
      participantId,
      session.classroom?.orgId ?? null,
    );
    this.emitChanged(sessionId, 'participant.left', participantId);
  }

  // ---------- Người chơi (khách hoặc tài khoản) ----------

  /**
   * DELETE /live-sessions/{id}/participants/me — người tham gia tự rời phòng CHỜ (bấm "Về trang đầu" ở sảnh).
   * Quy tắc:
   * - findMe (PARTICIPANT_NOT_FOUND). Người đã bị loại thì thôi (idempotent): họ đã ra khỏi danh sách (RB-41).
   * - Chỉ khi WAITING: RUNNING thì LIVE_ALREADY_STARTED, ENDED thì LIVE_ENDED; kết quả đã có giữ nguyên (RB-41).
   * - repo.removeParticipant xoá dòng: số người và danh sách của chủ phiên giảm, tên được trả lại cho người sau
   *   (RB-40). Token cũ hết hiệu lực; muốn vào lại thì nhập PIN như người mới.
   * - Đóng tab hay mất mạng không gọi hàm này nên vẫn giữ chỗ và vào lại được (NFR-04).
   * - emitChanged 'participant.left' kèm participantId: chủ phiên tải lại danh sách, các tab khác của người này
   *   bị ngắt kết nối.
   */
  async leave(sessionId: string, token: string): Promise<void> {
    const me = await this.findMe(sessionId, token);
    if (me.kickedAt) return;
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    this.assertWaiting(session.status);
    try {
      await this.repo.removeParticipant(me.id);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'LIVE_LEAVE_CLOSED')
        throw error;
      const current = await this.repo.findSessionById(sessionId);
      this.assertWaiting(current?.status ?? 'ENDED');
      return;
    }
    this.emitChanged(sessionId, 'participant.left', me.id);
  }

  /**
   * GET /live-sessions/{id}/questions/{index}/results — thống kê một câu cho host (F19).
   * Quy tắc: chủ phiên; index ngoài bản chụp thì NOT_FOUND; câu còn nhận đáp án của bất kỳ ai thì ANSWER_LOCKED
   * (assertQuestionLocked); chỉ đọc đáp án của câu này (repo.listAnswers), không kèm tên người gửi.
   */
  async questionResults(
    user: AuthUser,
    sessionId: string,
    index: number,
  ): Promise<LiveQuestionResults> {
    const session = await this.findHostedSession(user, sessionId);
    const question = readSnapshot(session)[index];
    if (!question) throw new AppError('NOT_FOUND', 'Không tìm thấy câu hỏi.');
    await this.assertQuestionLocked(session, index);
    const answers = await this.repo.listAnswers(sessionId, index);
    const counts = Array.from(
      {
        length:
          question.type === 'TRUE_FALSE'
            ? 2
            : 'options' in question
              ? question.options.length
              : 0,
      },
      () => 0,
    );
    const distribution = new Map<string, number>();
    const displayed = questionForPlayer(question, index);
    for (const answer of answers) {
      const response = answer.response as AnswerValue | null;
      const choices =
        response && 'choices' in response ? response.choices : [answer.choice];
      for (const choice of choices)
        if (choice !== null && counts[choice] !== undefined) counts[choice]++;
      let label: string | undefined;
      if (question.type === 'FILL_IN' && response && 'text' in response)
        label = response.text;
      if (displayed.type === 'ORDERING' && response && 'order' in response)
        label = response.order
          .map((position) => displayed.items[position])
          .join(' → ');
      if (displayed.type === 'MATCHING' && response && 'matches' in response)
        label = response.matches
          .map(
            (position, left) =>
              `${displayed.left[left]} → ${position === null ? '—' : displayed.right[position]}`,
          )
          .join('; ');
      if (label !== undefined)
        distribution.set(label, (distribution.get(label) ?? 0) + 1);
    }
    return {
      index,
      type: question.type ?? 'SINGLE_CHOICE',
      counts,
      total: answers.length,
      distribution: [...distribution].map(([label, count]) => ({
        label,
        count,
      })),
      responses:
        question.type === 'OPEN_ENDED'
          ? answers.flatMap((answer) => {
              const response = answer.response as { text?: string } | null;
              return typeof response?.text === 'string'
                ? [
                    {
                      participantId: answer.participantId,
                      text: response.text,
                      hidden: !!answer.hiddenAt,
                    },
                  ]
                : [];
            })
          : [],
    };
  }

  async moderateAnswer(
    user: AuthUser,
    sessionId: string,
    index: number,
    participantId: string,
    hidden: boolean,
  ): Promise<void> {
    const session = await this.findHostedSession(user, sessionId);
    if (readSnapshot(session)[index]?.type !== 'OPEN_ENDED')
      throw new AppError('VALIDATION_FAILED', 'Chỉ duyệt câu trả lời mở.');
    await this.assertQuestionLocked(session, index);
    if (
      !(await this.repo.hideAnswer(
        sessionId,
        participantId,
        index,
        hidden ? this.clock.now() : null,
      ))
    )
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Không tìm thấy câu trả lời.',
      );
    this.emitChanged(sessionId, 'session.updated');
  }

  async getJoinProfile(
    user: AuthUser,
    sessionId: string,
  ): Promise<LiveJoinProfile> {
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    const student = session.classId
      ? await this.repo.findStudent(session.classId, { accountId: user.id })
      : null;
    return {
      name: user.name,
      email: user.email,
      studentId: student?.studentId ?? null,
    };
  }

  async allowRejoin(
    user: AuthUser,
    sessionId: string,
    participantId: string,
  ): Promise<void> {
    const session = await this.findHostedSession(user, sessionId);
    if (session.kind !== 'CLASS')
      throw new AppError('LIVE_MODE_MISMATCH', 'Chỉ áp dụng cho live của lớp.');
    if (session.status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
    if (
      !(await this.repo.allowRejoin(sessionId, participantId, this.clock.now()))
    )
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Không tìm thấy người tham gia đang hoạt động.',
      );
  }

  async matchParticipant(
    user: AuthUser,
    sessionId: string,
    participantId: string,
    accountId: string | null,
  ): Promise<void> {
    const session = await this.findHostedSession(user, sessionId);
    if (session.kind !== 'CLASS' || !session.classId)
      throw new AppError('LIVE_MODE_MISMATCH', 'Chỉ áp dụng cho live của lớp.');
    if (session.status !== 'ENDED')
      throw new AppError(
        'LIVE_NOT_ENDED',
        'Chỉ ghép kết quả sau khi phiên kết thúc.',
      );
    const person = await this.repo.findParticipant(sessionId, participantId);
    if (!person || person.kickedAt)
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Không tìm thấy người tham gia.',
      );
    const student = accountId
      ? await this.repo.findStudent(session.classId, { accountId })
      : null;
    if (accountId && !student)
      throw new AppError(
        'NOT_IN_CLASS_ROSTER',
        'Người này không có trong danh sách lớp.',
      );
    try {
      await this.repo.matchParticipant(
        sessionId,
        participantId,
        student?.accountId ?? null,
        student?.studentId ?? null,
        this.clock.now(),
      );
    } catch (error) {
      // Repository báo trùng unique bằng Error('STUDENT_LINKED'); service không đọc mã lỗi Prisma.
      if (error instanceof Error && error.message === 'STUDENT_LINKED')
        throw new AppError(
          'STUDENT_ALREADY_LINKED',
          'Sinh viên này đã có kết quả trong phiên. Hãy bỏ liên kết cũ trước.',
        );
      throw error;
    }
  }

  /**
   * GET /live-rooms/{pin} — tìm phòng theo PIN (G-01, G-07). Route mở.
   * Quy tắc: PIN 6 chữ số (DTO); repo.findSessionByPin; không có thì ROOM_NOT_FOUND. Trả trạng thái để màn khách
   * báo đúng: đang chờ (joinable), đã chạy, đã kết thúc (RB-06, RB-07); live lớp trả biểu mẫu để khách nhập thông tin.
   * Dựng bằng toRoomLookup.
   */
  async lookupRoom(pin: string): Promise<LiveRoomLookup> {
    const session = await this.repo.findSessionByPin(pin);
    if (!session)
      throw new AppError('ROOM_NOT_FOUND', 'Không tìm thấy phòng với PIN này.');
    return toRoomLookup(session);
  }

  /**
   * POST /live-sessions/{id}/participants — vào phòng với tên và nhân vật, nhận participantToken (G-01, G-02, S-10).
   * Quy tắc:
   * - Phiên phải có (LIVE_NOT_FOUND); ENDED thì LIVE_ENDED (RB-06).
   * - CLASS (F14): khách điền form; mã định danh khớp MSSV trong lớp thì gắn kết quả, không khớp vẫn chơi.
   *   Token cùng trình duyệt giữ nguyên người chơi; thiết bị khác cần quyền vào lại một lần do host cấp.
   * - Người mới chỉ vào khi WAITING; RUNNING thì LIVE_ALREADY_STARTED (RB-07, Q12).
   * - Tên: trim, bắt buộc 1 đến 16 ký tự cho cả live mở và live lớp (NAME_INVALID, RB-40).
   *   Live lớp lấy tên từ trường hiển thị của biểu mẫu; nếu không có thì dùng tên tài khoản hoặc tên đã nhập.
   * - uniqueName với repo.listNames (RB-29, RB-40): chỉ đếm người còn trong phòng, người đã rời hay bị loại không
   *   giữ tên. addParticipant lỗi trùng tên do ghi đồng thời thì sinh tên lại.
   * - Nhân vật từ danh mục cố định (RB-35); chỉ thuộc phiên này, không lưu vào hồ sơ tài khoản (RB-36).
   * - Token: newToken(), chỉ lưu hashToken(token), trả token gốc một lần (DR-04). accountId = user?.id ?? null.
   * - emitChanged 'participant.joined'.
   */
  async join(
    user: AuthUser | undefined,
    sessionId: string,
    dto: JoinLiveDto,
  ): Promise<JoinLiveResponse> {
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    if (session.status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
    const form = session.joinForm as LiveForm | null;
    if (session.kind === 'CLASS' && dto.participantToken) {
      const existing = await this.repo.findParticipantByTokenHash(
        hashToken(dto.participantToken),
      );
      if (existing?.sessionId === sessionId) {
        this.policy.assertNotKicked(existing);
        return {
          participant: toParticipantView(existing, {
            currentIndex: existing.currentIndex,
            finished: !!existing.finishedAt,
          }),
          participantToken: dto.participantToken,
        };
      }
      throw new AppError(
        'PARTICIPANT_NOT_FOUND',
        'Phiên trên thiết bị này đã hết hiệu lực. Hãy báo giảng viên để vào lại.',
      );
    }
    if (session.kind === 'CLASS' && form) {
      const issues = validateLiveFormAnswers(form, dto.formAnswers ?? {});
      if (issues.length)
        throw new AppError(
          'VALIDATION_FAILED',
          'Dữ liệu biểu mẫu chưa hợp lệ.',
          issues,
        );
    } else if (dto.formAnswers && Object.keys(dto.formAnswers).length) {
      throw new AppError('VALIDATION_FAILED', 'Phòng này không dùng biểu mẫu.');
    }
    const displayField = form?.fields.find((field) => field.displayName);
    const identifierField = form?.fields.find((field) => field.identifier);
    const identifierValue = identifierField
      ? dto.formAnswers?.[identifierField.id]?.trim() || undefined
      : undefined;
    if (session.kind === 'CLASS' && identifierValue) {
      const existing = await this.repo.findParticipantByIdentifier(
        sessionId,
        identifierValue,
      );
      if (existing && !existing.kickedAt) {
        const participantToken = newToken();
        const resumed = await this.repo.consumeRejoin(
          existing.id,
          hashToken(participantToken),
        );
        if (!resumed)
          throw new AppError(
            'STUDENT_ALREADY_JOINED',
            'MSSV này đã vào phòng, nếu bạn bị mất kết nối hãy báo giảng viên',
          );
        // Vé cũ hết hiệu lực: kết nối của thiết bị cũ phải rời phòng trước khi thiết bị mới nhận vé.
        this.emitTokenIssued(
          sessionId,
          resumed.id,
          hashToken(participantToken),
        );
        return {
          participant: toParticipantView(resumed, {
            currentIndex: resumed.currentIndex,
            finished: !!resumed.finishedAt,
          }),
          participantToken,
        };
      }
    }
    this.assertWaiting(session.status);
    let tournamentPlayerName: string | null = null;
    if (session.tournamentRound) {
      if (!user) {
        throw new AppError(
          'UNAUTHENTICATED',
          'Cần đăng nhập để tham gia vòng giải đấu.',
        );
      }
      const tp = await this.repo.findTournamentParticipant(
        session.tournamentRound.tournamentId,
        user.id,
      );
      if (!tp) {
        throw new AppError(
          'NOT_A_TOURNAMENT_PLAYER',
          'Bạn không phải người chơi của giải đấu này.',
        );
      }
      if (tp.eliminatedAfterRound !== null) {
        throw new AppError(
          'TOURNAMENT_ELIMINATED',
          'Bạn đã bị loại khỏi giải đấu.',
        );
      }
      tournamentPlayerName = tp.name;
    }
    const student =
      session.kind === 'CLASS' && session.classId && identifierValue
        ? await this.repo.findStudent(session.classId, {
            studentId: identifierValue,
          })
        : null;
    const name = (
      tournamentPlayerName?.trim().slice(0, 16) ??
      (session.kind === 'CLASS'
        ? ((displayField ? dto.formAnswers?.[displayField.id] : user?.name) ??
          user?.name ??
          dto.name ??
          '')
        : (dto.name ?? ''))
    ).trim();
    if (!name || name.length > 16)
      throw new AppError(
        'NAME_INVALID',
        'Tên hiển thị phải có từ 1 đến 16 ký tự.',
      );
    const avatar = resolveAvatar(dto.avatar);
    const participantToken = newToken();
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = uniqueName(await this.repo.listNames(sessionId), name);
      try {
        const participant = await this.repo.addParticipant({
          sessionId,
          accountId: user?.id ?? null,
          name: candidate,
          avatar,
          tokenHash: hashToken(participantToken),
          formAnswers: dto.formAnswers,
          identifierValue,
          linkedAccountId: student?.accountId,
          linkedStudentId: student?.studentId ?? undefined,
          linkedAt: student ? this.clock.now() : undefined,
        });
        // Cùng tài khoản vào lại thì repository thay vé của người đã có: kết nối còn dùng vé cũ phải rời phòng.
        this.emitTokenIssued(
          sessionId,
          participant.id,
          hashToken(participantToken),
        );
        this.emitChanged(sessionId, 'participant.joined');
        return {
          participant: toParticipantView(participant, {
            currentIndex: 0,
            finished: false,
          }),
          participantToken,
        };
      } catch (error) {
        // Repository dịch lỗi unique của Prisma thành Error có message cố định (như PIN_IN_USE ở createSession).
        const reason = error instanceof Error ? error.message : '';
        if (reason === 'STUDENT_LINKED')
          throw new AppError(
            'STUDENT_ALREADY_LINKED',
            'Sinh viên này đã có kết quả trong phiên. Hãy báo giảng viên.',
          );
        if (reason === 'IDENTIFIER_IN_USE')
          throw new AppError(
            'STUDENT_ALREADY_JOINED',
            'MSSV này đã vào phòng, nếu bạn bị mất kết nối hãy báo giảng viên',
            [
              {
                field: `formAnswers.${identifierField?.id}`,
                message: 'Mã định danh đã có trong phiên.',
              },
            ],
          );
        if (reason === 'LIVE_JOIN_CLOSED')
          throw new AppError('LIVE_ALREADY_STARTED', 'Phiên đã bắt đầu.');
        // NAME_IN_USE: tên vừa bị người khác lấy giữa listNames và addParticipant; sinh tên khác rồi thử lại.
        if (reason !== 'NAME_IN_USE') throw error;
      }
    }
    throw new AppError(
      'NAME_INVALID',
      'Không thể tạo tên riêng cho người tham gia.',
    );
  }

  /**
   * GET /live-sessions/{id}/participants/me/result — kết quả từng câu của tôi sau khi phiên kết thúc (BR-GST-04,
   * BR-24, RB-16, RB-103). Trả LiveParticipantResult.
   * Quy tắc:
   * - findMe (PARTICIPANT_NOT_FOUND); người đã bị loại thì PARTICIPANT_KICKED (policy.assertNotKicked).
   * - Phiên chưa ENDED thì LIVE_NOT_ENDED "Kết quả chỉ có sau khi phiên kết thúc." (không lộ đáp án, giải thích, đúng
   *   sai trước công bố, RB-16).
   * - Mỗi câu của bản chụp một item như AttemptResult.items: câu trả lời đã gửi (null nếu chưa trả lời), grade theo
   *   live_answers.correct (đã chấm lại nếu có, RB-104), correctAnswer (correctAnswerOf), explanation của bản chụp
   *   (null nếu không có). score, correctCount theo live_answers (RB-17), khớp hàng của tôi ở bảng xếp hạng.
   * - Câu có ảnh thì item kèm ảnh của câu và lựa chọn, không có imageId (RB-157); lấy một lượt cho cả bản chụp.
   */
  async getMyResult(
    sessionId: string,
    token: string,
  ): Promise<LiveParticipantResult> {
    const me = await this.findMe(sessionId, token);
    this.policy.assertNotKicked(me);
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    if (session.status !== 'ENDED')
      throw new AppError(
        'LIVE_NOT_ENDED',
        'Kết quả chỉ có sau khi phiên kết thúc.',
      );

    const questions = readSnapshot(session);
    const images = await this.images.resolve(questionImageIds(questions));
    const answers = new Map(
      me.answers.map((answer) => [answer.questionIndex, answer]),
    );
    const items = questions.map((question, index) => {
      const stored = answers.get(index);
      const answer = stored
        ? stored.response !== null
          ? (stored.response as unknown as AnswerValue)
          : stored.choice !== null
            ? { choice: stored.choice }
            : null
        : null;
      const explanation = question.explanation ?? null;
      const media = toPlayerMedia(question, images);
      const legacy = questionTypeOf(question) === 'SINGLE_CHOICE';
      if (legacy && 'options' in question && 'correctIndex' in question) {
        return {
          index,
          text: question.text,
          options: question.options,
          choice: stored?.choice ?? null,
          answer,
          grade: stored
            ? stored.correct === null
              ? ('UNGRADED' as const)
              : stored.correct
                ? ('CORRECT' as const)
                : ('WRONG' as const)
            : ('BLANK' as const),
          correctIndex: question.correctIndex,
          correctAnswer: correctAnswerOf(question),
          explanation,
          ...media,
        };
      }
      return {
        index,
        text: question.text,
        type: question.type,
        answer,
        grade: stored
          ? stored.correct === null
            ? ('UNGRADED' as const)
            : stored.correct
              ? ('CORRECT' as const)
              : ('WRONG' as const)
          : ('BLANK' as const),
        correctAnswer: correctAnswerOf(question),
        explanation,
        ...media,
      };
    });

    return {
      sessionId,
      title: session.title,
      score: me.answers.reduce((total, answer) => total + answer.points, 0),
      correctCount: me.answers.filter((answer) => answer.correct === true)
        .length,
      questionCount: questions.length,
      gradedQuestionCount: questions.filter((question) =>
        isGradedType(questionTypeOf(question)),
      ).length,
      items,
    };
  }

  /**
   * GET /live-sessions/{id}/participants/me — trạng thái của tôi, dùng khi vào lại hoặc refresh (G-02 đến G-06, NFR-04).
   * Quy tắc:
   * - findMe (PARTICIPANT_NOT_FOUND). Người đã bị loại vẫn đọc được, kicked = true để màn hình báo (RB-41).
   * - Chế độ tự động bù tiến độ theo giờ máy chủ; refresh không đặt lại timer (RB-26, RB-38).
   * - question từ strategy.currentQuestion, không có correctIndex (RB-16), có ảnh của đúng câu đó, không có imageId
   *   (RB-157; cả phòng dùng chung URL trong đệm); questionEndsAt theo mốc máy chủ.
   * - myChoice: lựa chọn đã gửi cho câu hiện tại, không kèm đúng sai. serverTime = clock.now() (NFR-09), lấy TRƯỚC
   *   mọi lượt đọc như getHostView: phản hồi đọc trước một lần chuyển câu luôn có serverTime nhỏ hơn tín hiệu của
   *   lần chuyển câu đó, nên không đè được trạng thái mới ở máy khách (ADR-0016). Ảnh cũng chỉ chờ như getHostView.
   * - lastResult (ngoại lệ RB-16, AC-58): chỉ khi strategy.revealsOutcome (TEACHER: có câu hiện tại và câu đó đã
   *   khoá theo isLocked, RB-26; AUTO luôn false, RB-39). Không kèm điểm, hạng hay giải thích (RB-28, RB-103).
   * - Dựng bằng toParticipantState.
   */
  async getMyState(
    sessionId: string,
    token: string,
  ): Promise<ParticipantStateView> {
    const now = this.clock.now();
    let me = await this.findMe(sessionId, token);
    let session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    ({ session, me } = await this.syncAutoFor(session, me, token));
    const strategy = ADVANCE_STRATEGIES[session.advanceMode];
    const current = strategy.currentQuestion(session, me, now);
    const images = await this.imagesOf(
      session,
      current?.index,
      LIVE_READ_IMAGE_WAIT_MS,
    );
    return toParticipantState(
      session,
      me,
      {
        currentIndex: current?.index ?? me.currentIndex,
        finished: !!me.finishedAt,
      },
      current,
      now,
      images,
      strategy.revealsOutcome(session, me, now),
    );
  }

  /**
   * PATCH /live-sessions/{id}/participants/me — đổi nhân vật (G-02).
   * Quy tắc:
   * - findMe; policy.assertNotKicked (PARTICIPANT_KICKED, RB-41).
   * - Chỉ khi WAITING (RB-36): RUNNING thì LIVE_ALREADY_STARTED, ENDED thì LIVE_ENDED.
   * - Nhân vật từ danh mục cố định (RB-35); không lưu vào hồ sơ tài khoản (RB-36).
   * - emitChanged 'participant.updated' để sảnh của chủ phiên tải lại.
   * - Trả như getMyState.
   */
  async updateMyAvatar(
    sessionId: string,
    token: string,
    dto: UpdateParticipantDto,
  ): Promise<ParticipantStateView> {
    const me = await this.findMe(sessionId, token);
    this.policy.assertNotKicked(me);
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    this.assertWaiting(session.status);
    let avatar = resolveAvatar(dto.avatar);
    if (!dto.avatar) {
      const previous = me.avatar as unknown as AvatarInput;
      while (
        avatar.skin === previous.skin &&
        avatar.color === previous.color &&
        avatar.accessory === previous.accessory
      )
        avatar = resolveAvatar();
    }
    try {
      await this.repo.updateAvatar(me.id, avatar);
    } catch (error) {
      if (error instanceof Error && error.message === 'LIVE_AVATAR_CLOSED') {
        const current = await this.repo.findSessionById(sessionId);
        this.assertWaiting(current?.status ?? 'ENDED');
      }
      throw error;
    }
    this.emitChanged(sessionId, 'participant.updated');
    return this.getMyState(sessionId, token);
  }

  /**
   * PUT /live-sessions/{id}/participants/me/answers/{questionIndex} — trả lời một câu (G-03, G-04). Idempotent.
   * Quy tắc (theo đúng thứ tự):
   * - findMe (PARTICIPANT_NOT_FOUND); policy.assertNotKicked (PARTICIPANT_KICKED, RB-41).
   * - Đã có đáp án cho câu này (me.answers) thì trả DUPLICATE với lựa chọn cũ, kể cả khi phiên vừa chuyển câu
   *   hoặc đã kết thúc; không ghi đè, không cộng điểm (RB-09, RB-10, RB-27).
   * - Phiên WAITING thì LIVE_NOT_RUNNING, ENDED thì LIVE_ENDED.
   * - Chế độ tự động bù tiến độ của riêng người gọi trước (hết giờ tự sang câu, RB-38; không đụng người khác).
   * - strategy.isLocked(session, me, questionIndex, clock.now()) thì ANSWER_LOCKED: câu khác câu đang mở (đã qua,
   *   chưa tới, ngoài khoảng) hoặc tại hay sau mốc hết giờ theo giờ máy chủ (RB-26, NFR-09).
   * - Chấm: correct = choice === snapshot.correctIndex; points = POINTS_PER_CORRECT hoặc 0 (RB-17). Phiên bật
   *   speedScoring thì câu đúng được speedPoints(now − mốc mở câu của người này, questionDuration) (RB-110).
   * - Gửi cả choice và response mà choice khác response.choice (kể cả response không phải dạng chọn một) thì
   *   VALIDATION_FAILED; choice lưu luôn lấy từ câu trả lời được chấm (SCRUM-289).
   * - repo.insertAnswerIfAbsent; created = false (gửi đồng thời) thì trả DUPLICATE với bản đã lưu.
   * - Ghi lần đầu: strategy.afterAnswer. ADVANCE thì repo.moveParticipant; chế độ tự động mà người này vừa xong và
   *   mọi người đã xong (endIfAllDone, chỉ truy vấn đếm) thì repo.endSession(endedEarly false) và emitChanged
   *   'session.ended' (RB-39).
   *   Không thì emitChanged 'answer.received' (chỉ chủ phiên nhận: số người đã trả lời, tiến độ). DUPLICATE không phát.
   *   Chế độ giáo viên kèm số người đã trả lời câu này (emitAnswered) để màn chủ phiên tăng số ngay (ADR-0016).
   * - Không trả đúng sai (RB-16). answeredAt là ISO của bản đã lưu.
   * - Trả kèm `state` như getMyState ngay sau khi ghi (cả ACCEPTED lẫn DUPLICATE) để máy khách không phải gọi thêm
   *   GET …/participants/me; chế độ tự động nhờ đó nhận luôn câu kế tiếp (RB-38, ADR-0016). Chế độ giáo viên ghi lần
   *   đầu thì dựng `state` từ dữ liệu vừa đọc cộng đáp án vừa ghi, không đọc lại phiên hay người chơi (chỉ lấy ảnh của
   *   câu, thường đã có trong đệm); các trường hợp còn lại (tự động, DUPLICATE) gọi getMyState. Đáp án đã ghi rồi nên
   *   đọc trạng thái lỗi thì bỏ `state`, không làm hỏng response: máy khách tự gọi GET như trước.
   */
  async answer(
    sessionId: string,
    token: string,
    questionIndex: number,
    dto: LiveAnswerDto,
  ): Promise<LiveAnswerResponse> {
    const {
      response,
      notifyHost,
      readState = () => this.getMyState(sessionId, token),
    } = await this.recordAnswer(sessionId, token, questionIndex, dto);
    // Báo chủ phiên (một truy vấn đếm ở chế độ giáo viên) chạy song song với lượt lấy trạng thái: kho ảnh chậm không giữ
    // lại tín hiệu của chủ phiên. Chờ cả hai để tín hiệu luôn phát trước khi response về: thứ tự xác định, đổi lại một lượt đi về database.
    const [state] = await Promise.all([
      readState().catch((e: unknown) => {
        this.logger.warn(
          `Đã ghi đáp án nhưng không đọc được trạng thái sau khi ghi (phiên ${sessionId}): ${errorLabel(e)}`,
        );
        return undefined;
      }),
      notifyHost?.(),
    ]);
    return state ? { ...response, state } : response;
  }

  /**
   * Phần kiểm tra và ghi của answer(). Trả response chưa kèm `state` và việc báo chủ phiên còn phải làm (null khi
   * không phát answer.received: DUPLICATE, hoặc phiên vừa tự kết thúc và đã phát session.ended). `readState` chỉ có khi
   * dựng được trạng thái từ dữ liệu trong bộ nhớ (chế độ giáo viên, ghi lần đầu); không có thì answer() gọi getMyState.
   */
  private async recordAnswer(
    sessionId: string,
    token: string,
    questionIndex: number,
    dto: LiveAnswerDto,
  ): Promise<{
    response: LiveAnswerResponse;
    notifyHost: (() => Promise<void>) | null;
    readState?: () => Promise<ParticipantStateView>;
  }> {
    // Mốc trước mọi lượt đọc: serverTime của `state` dựng trong bộ nhớ, để dữ liệu không bao giờ cũ hơn mốc (getMyState).
    const readAt = this.clock.now();
    let me = await this.findMe(sessionId, token);
    this.policy.assertNotKicked(me);
    const duplicate = me.answers.find((a) => a.questionIndex === questionIndex);
    if (duplicate)
      return {
        response: {
          outcome: 'DUPLICATE',
          choice: duplicate.choice,
          ...(duplicate.response !== null && duplicate.response !== undefined
            ? { response: duplicate.response as AnswerValue }
            : {}),
          answeredAt: duplicate.answeredAt.toISOString(),
        },
        notifyHost: null,
      };
    let session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    if (session.status === 'WAITING')
      throw new AppError('LIVE_NOT_RUNNING', 'Phiên chưa bắt đầu.');
    if (session.status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
    ({ session, me } = await this.syncAutoFor(session, me, token));
    if (session.status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
    const now = this.clock.now();
    const strategy = ADVANCE_STRATEGIES[session.advanceMode];
    const current = strategy.currentQuestion(session, me, now);
    if (
      strategy.isLocked(session, me, questionIndex, now) ||
      !current ||
      current.index !== questionIndex
    )
      throw new AppError('ANSWER_LOCKED', 'Câu hỏi đã khoá hoặc chưa được mở.');
    const snapshot = readSnapshot(session)[questionIndex];
    // Có `response` thì bỏ qua `choice` (hợp đồng LiveAnswerRequest: client mới gửi response, bỏ choice); cột
    // choice lưu theo đúng câu trả lời đã chấm để thống kê, myChoice và DUPLICATE khớp với điểm.
    const answer: AnswerValue | null =
      dto.response ??
      (dto.choice === undefined ? null : { choice: dto.choice });
    // choice lưu lấy từ chính câu trả lời được chấm để thống kê theo choice khớp điểm (SCRUM-289).
    const choice = answer && 'choice' in answer ? answer.choice : null;
    if (
      dto.choice !== undefined &&
      dto.response !== undefined &&
      dto.response !== null &&
      dto.choice !== choice
    )
      throw new AppError('VALIDATION_FAILED', 'Câu trả lời chưa hợp lệ.', [
        { field: 'choice', message: 'Lựa chọn không khớp với câu trả lời.' },
      ]);
    if (!snapshot)
      throw new AppError('ANSWER_LOCKED', 'Lựa chọn không hợp lệ.');
    // Lựa chọn phải thuộc câu: một đáp án và khảo sát theo số lựa chọn, Đúng/Sai 2, dạng khác không nhận choice số.
    if (choice !== null && (choice < 0 || choice >= choiceCount(snapshot)))
      throw new AppError('VALIDATION_FAILED', 'Câu trả lời chưa hợp lệ.', [
        { field: 'choice', message: 'Lựa chọn không thuộc câu hỏi này.' },
      ]);
    // Thiếu câu trả lời hoặc sai cấu trúc so với dạng câu hỏi thì từ chối, không ghi (không lộ đáp án đúng).
    const issues = validateAnswerValue(snapshot, answer);
    if (!answer || issues.length)
      throw new AppError(
        'VALIDATION_FAILED',
        'Câu trả lời chưa hợp lệ.',
        issues.map((message) => ({ field: 'response', message })),
      );
    const score = defaultScorer.score([snapshot], [answer]);
    const points =
      score.correct === 1
        ? session.speedScoring
          ? speedPoints(
              now.getTime() - current.startedAt.getTime(),
              session.questionDuration,
            )
          : score.points
        : 0;
    const result = await this.repo.insertAnswerIfAbsent({
      participantId: me.id,
      questionIndex,
      choice,
      response: dto.response ?? null,
      correct: score.total === 0 ? null : score.correct === 1,
      points,
      answeredAt: now,
    });
    const response: LiveAnswerResponse = {
      outcome: result.created ? 'ACCEPTED' : 'DUPLICATE',
      choice: result.answer.choice,
      ...(result.answer.response !== null &&
      result.answer.response !== undefined
        ? { response: result.answer.response as AnswerValue }
        : {}),
      answeredAt: result.answer.answeredAt.toISOString(),
    };
    if (!result.created) return { response, notifyHost: null };
    const action = ADVANCE_STRATEGIES[session.advanceMode].afterAnswer(
      session,
      me,
      questionIndex,
      now,
    );
    if (action.kind === 'ADVANCE')
      await this.repo.moveParticipant(me.id, me.currentIndex, action.progress);
    // Chỉ người vừa làm xong câu cuối mới có thể là người cuối cùng xong; kiểm cả phòng bằng truy vấn đếm (RB-39).
    const ended =
      action.kind === 'ADVANCE' &&
      !!action.progress.finishedAt &&
      (await this.endIfAllDone(session, now));
    const answeredIn = session;
    // Chế độ giáo viên (STAY): câu đang mở không đổi sau khi ghi, nên trạng thái sau khi ghi là dữ liệu vừa đọc cộng
    // đáp án vừa ghi. Dựng bằng đúng mapper và strategy của getMyState, khỏi đọc lại người tham gia kèm mọi đáp án.
    const answered: ParticipantWithAnswers = {
      ...me,
      answers: [...me.answers, result.answer],
    };
    return {
      response,
      notifyHost: ended
        ? null
        : () => this.emitAnswered(answeredIn, questionIndex),
      ...(action.kind === 'STAY'
        ? {
            readState: async () =>
              toParticipantState(
                answeredIn,
                answered,
                {
                  currentIndex: current.index,
                  finished: !!answered.finishedAt,
                },
                current,
                readAt,
                await this.imagesOf(answeredIn, current.index),
                strategy.revealsOutcome(answeredIn, answered, now),
              ),
          }
        : {}),
    };
  }

  /**
   * Báo chủ phiên có đáp án mới. Chế độ giáo viên kèm số người chưa bị loại đã trả lời câu đang mở (một truy vấn đếm)
   * để màn chủ phiên tăng số ngay, không phải gọi lại hai endpoint cho mỗi đáp án (ADR-0016). Chế độ tự động màn chủ
   * phiên cần tiến độ từng người nên vẫn gọi lại REST. Đếm lỗi thì phát không kèm số: đáp án đã ghi không bị ảnh hưởng.
   */
  private async emitAnswered(
    session: LiveSession,
    questionIndex: number,
  ): Promise<void> {
    if (session.advanceMode !== 'TEACHER') {
      this.emitChanged(session.id, 'answer.received');
      return;
    }
    let answered: LiveSignalAnswered | undefined;
    try {
      answered = {
        questionIndex,
        count: await this.repo.countAnswers(session.id, questionIndex),
      };
    } catch (e) {
      this.logger.warn(
        `Không đếm được số đã trả lời (phiên ${session.id}, câu ${questionIndex}), phát tín hiệu không kèm số: ${errorLabel(e)}`,
      );
      answered = undefined;
    }
    this.emitChanged(session.id, 'answer.received', undefined, { answered });
  }

  // ---------- Hàm dùng chung ----------

  /** URL ảnh của câu `index` trong bản chụp; không có câu đó hay câu không có ảnh thì Map rỗng, không gọi database. */
  private imagesOf(
    session: Pick<LiveSession, 'questions'>,
    index: number | null | undefined,
    maxWaitMs?: number,
  ): Promise<QuestionImageMap> {
    const snapshot =
      index === null || index === undefined
        ? undefined
        : readSnapshot(session)[index];
    return this.images.resolve(
      snapshot ? questionImageIds([snapshot]) : [],
      maxWaitMs,
    );
  }

  /** Nạp trước URL ảnh của cả bản chụp vào đệm dùng chung ở nền: chuyển câu không phải chờ ký. Không ai chờ, không ném. */
  private warmImages(snapshot: readonly AnyQuestionSnapshot[]): void {
    this.images.resolve(questionImageIds(snapshot)).catch(() => undefined);
  }

  private assertWaiting(status: LiveSessionStatus): void {
    if (status === 'RUNNING')
      throw new AppError('LIVE_ALREADY_STARTED', 'Phiên đã bắt đầu.');
    if (status === 'ENDED')
      throw new AppError('LIVE_ENDED', 'Phiên đã kết thúc.');
  }

  /**
   * Câu còn nhận đáp án của bất kỳ ai thì ANSWER_LOCKED (thống kê và duyệt câu mở chỉ khi câu đã khoá, RB-16).
   * TEACHER: câu chung chưa mở tới, hoặc đang mở và chưa tới hạn. AUTO: còn người chưa làm xong mà câu đang mở
   * theo strategy (đã bù hết giờ theo giờ máy chủ) chưa vượt qua `index`; chỉ đọc cột tiến độ (repo.listActiveProgress).
   */
  private async assertQuestionLocked(
    session: LiveSessionWithQuiz,
    index: number,
  ): Promise<void> {
    if (session.status === 'ENDED') return;
    const now = this.clock.now();
    let unlocked: boolean;
    if (session.status === 'WAITING') unlocked = true;
    else if (session.advanceMode === 'TEACHER')
      unlocked =
        session.currentIndex === null ||
        index > session.currentIndex ||
        (index === session.currentIndex &&
          (!session.questionStartedAt ||
            now.getTime() <
              session.questionStartedAt.getTime() +
                session.questionDuration * 1000));
    else {
      const rows = await this.repo.listActiveProgress(session.id);
      // currentQuestion đã trừ các chu kỳ hết giờ nên câu nó trả luôn còn hạn tại `now`.
      unlocked = rows.some((row) => {
        const current = autoAdvance.currentQuestion(session, row, now);
        return !!current && current.index <= index;
      });
    }
    if (unlocked)
      throw new AppError(
        'ANSWER_LOCKED',
        'Thống kê chỉ hiển thị khi câu đã khoá.',
      );
  }

  /**
   * Màn chủ phiên: bù các câu hết hạn của cả phòng theo đồng hồ máy chủ, không tạo timer nền. Một request của chủ
   * phiên mỗi lần làm mới nên tải cả phòng ở đây không nhân theo số người chơi; chỉ đọc cột tiến độ
   * (repo.listActiveProgress), không tải đáp án.
   */
  private async syncAuto(
    session: LiveSessionWithQuiz,
  ): Promise<LiveSessionWithQuiz> {
    if (session.advanceMode !== 'AUTO' || session.status !== 'RUNNING')
      return session;
    const now = this.clock.now();
    // Chỉ đọc cột tiến độ, không tải đáp án của cả phòng.
    for (const participant of await this.repo.listActiveProgress(session.id)) {
      const next = this.overdueProgress(session, participant, now);
      if (next)
        await this.repo.moveParticipant(
          participant.id,
          participant.currentIndex,
          next,
        );
    }
    if ((await this.repo.countUnfinished(session.id)) === 0) {
      await this.endAuto(session, now);
      return (await this.repo.findSessionById(session.id)) ?? session;
    }
    return session;
  }

  /**
   * Đường của một người chơi (getMyState, answer) ở chế độ tự động: chỉ bù tiến độ của chính người gọi, một lệnh ghi
   * theo participant, không tải hay cập nhật người khác (SCRUM-289). Người gọi đã xong (hoặc bị loại) thì mới có thể
   * là lúc cả phòng xong: kiểm bằng endIfAllDone. Trả phiên (có thể vừa ENDED) và người gọi sau khi bù.
   */
  private async syncAutoFor(
    session: LiveSessionWithQuiz,
    me: ParticipantWithAnswers,
    token: string,
  ): Promise<{ session: LiveSessionWithQuiz; me: ParticipantWithAnswers }> {
    if (session.advanceMode !== 'AUTO' || session.status !== 'RUNNING')
      return { session, me };
    const now = this.clock.now();
    const next = me.kickedAt ? null : this.overdueProgress(session, me, now);
    // Ghi thành công thì dùng ngay tiến độ vừa ghi; ghi trượt (yêu cầu khác của cùng người vừa ghi) thì đọc lại.
    if (next)
      me = (await this.repo.moveParticipant(me.id, me.currentIndex, next))
        ? { ...me, ...next }
        : await this.findMe(session.id, token);
    if (!me.finishedAt && !me.kickedAt) return { session, me };
    if (await this.endIfAllDone(session, now))
      session = (await this.repo.findSessionById(session.id)) ?? session;
    return { session, me };
  }

  /** Tiến độ cần ghi khi người này đã qua mốc hết giờ của câu đang ghi trong database; null nếu không đổi. */
  private overdueProgress(
    session: LiveSessionWithQuiz,
    participant: ParticipantForAdvance,
    now: Date,
  ): ParticipantProgress | null {
    if (participant.finishedAt || !participant.questionStartedAt) return null;
    const current = autoAdvance.currentQuestion(session, participant, now);
    if (!current)
      return {
        currentIndex: readSnapshot(session).length,
        questionStartedAt: null,
        finishedAt: now,
      };
    if (current.index > participant.currentIndex)
      return {
        currentIndex: current.index,
        questionStartedAt: current.startedAt,
        finishedAt: null,
      };
    return null;
  }

  /**
   * Chế độ tự động: mọi người chưa bị loại đã xong thì kết thúc phiên (RB-39). Chỉ dùng truy vấn đếm: người chưa ghi
   * xong mà đã hết giờ mọi câu còn lại (repo.countTimedOut) được ghi xong hàng loạt (repo.finishTimedOut) rồi mới kết
   * thúc, để số người đã xong và cờ finished ở màn chủ phiên đúng như khi bù từng người. Trả true khi cả phòng đã xong.
   */
  private async endIfAllDone(
    session: LiveSessionWithQuiz,
    now: Date,
  ): Promise<boolean> {
    const unfinished = await this.repo.countUnfinished(session.id);
    if (unfinished > 0) {
      const duration = session.questionDuration * 1000;
      const total = readSnapshot(session).length;
      // Người ở câu i hết giờ mọi câu còn lại khi bắt đầu câu i từ (total - i) × questionDuration trước trở về trước.
      const startedBefore = Array.from(
        { length: total },
        (_, index) => new Date(now.getTime() - (total - index) * duration),
      );
      if (
        (await this.repo.countTimedOut(session.id, startedBefore)) < unfinished
      )
        return false;
      await this.repo.finishTimedOut(session.id, startedBefore, now);
      if ((await this.repo.countUnfinished(session.id)) > 0) return false;
    }
    await this.endAuto(session, now);
    return true;
  }

  /** Kết thúc phiên tự động khi mọi người đã xong; chỉ lần ghi thành công mới ghi nhật ký và phát tín hiệu. */
  private async endAuto(
    session: LiveSessionWithQuiz,
    now: Date,
  ): Promise<void> {
    if (await this.repo.endSession(session.id, false, now)) {
      this.audit(
        null,
        'live.end',
        session.id,
        session.classroom?.orgId ?? null,
      );
      this.emitChanged(session.id, 'session.ended', undefined, {
        state: ENDED_SIGNAL_STATE,
      });
    }
  }

  /** Mẫu đã làm: tìm phiên, không có thì 404 LIVE_NOT_FOUND, không phải chủ phiên thì 403 NOT_OWNER. */
  private async findHostedSession(
    user: AuthUser,
    sessionId: string,
  ): Promise<LiveSessionWithQuiz> {
    const session = await this.repo.findSessionById(sessionId);
    if (!session)
      throw new AppError('LIVE_NOT_FOUND', 'Không tìm thấy phiên live.');
    this.policy.assertHost(user, session);
    return session;
  }

  /**
   * Mẫu đã làm: người tham gia theo X-Participant-Token, phải thuộc đúng phiên (PARTICIPANT_NOT_FOUND).
   * Chưa chặn người bị loại: hàm nào cần thì gọi thêm policy.assertNotKicked.
   */
  private async findMe(
    sessionId: string,
    token: string,
  ): Promise<ParticipantWithAnswers> {
    const me = await this.repo.findParticipantByTokenHash(hashToken(token));
    this.policy.assertParticipantOf(me, sessionId);
    return me;
  }

  /**
   * Mẫu đã làm: báo có thay đổi để Gateway (SCRUM-94, ADR-0003) đẩy tín hiệu cho trình duyệt. Gọi sau khi ghi xong.
   * participantId chỉ truyền với participant.left (chủ phiên loại người hoặc người tham gia tự rời).
   * extra: bản sao sớm của trạng thái mà người nhận đằng nào cũng đọc được qua REST (ADR-0016): `state` cho tín hiệu
   * cả phòng (session.started, question.opened, session.ended), `answered` cho answer.received của chủ phiên. Không
   * đưa đáp án, điểm hay dữ liệu của riêng ai vào đây (RB-16, RISK-04); Gateway cũng chỉ chuyển tiếp đúng trường
   * hợp với từng lý do.
   */
  private emitChanged(
    sessionId: string,
    reason: LiveChangedEvent['reason'],
    participantId?: string,
    extra: Pick<LiveChangedEvent, 'state' | 'answered'> = {},
  ): void {
    const event: LiveChangedEvent = {
      sessionId,
      reason,
      ...(participantId ? { participantId } : {}),
      ...(extra.state ? { state: extra.state } : {}),
      ...(extra.answered ? { answered: extra.answered } : {}),
    };
    this.events.emit(EVENTS.liveChanged, event);
  }

  /**
   * Báo Gateway vé đang có hiệu lực của một người tham gia, sau khi vé được cấp hoặc thay. Gateway ngắt kết nối của
   * người đó còn dùng vé khác (ADR-0016: tín hiệu cả phòng mang nội dung câu hỏi nên vé cũ không được ở lại phòng).
   */
  private emitTokenIssued(
    sessionId: string,
    participantId: string,
    tokenHash: string,
  ): void {
    const event: LiveParticipantTokenEvent = {
      sessionId,
      participantId,
      tokenHash,
    };
    this.events.emit(EVENTS.liveParticipantToken, event);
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
