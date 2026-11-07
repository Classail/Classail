import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  CreateLiveResponse,
  JoinLiveResponse,
  LiveAnswerResponse,
  LiveHostView,
  LiveRoomLookup,
  LiveSessionStatus,
  ParticipantStateView,
  ParticipantView,
} from '@aquora/contracts';
import type { AuthUser } from '../../common/auth/auth-user';
import { hashToken } from '../../common/auth/participant-token.decorator';
import { AppError } from '../../common/errors/app-error';
import { EVENTS, type LiveChangedEvent } from '../../common/events';
import type { Transitions } from '../../common/state-machine';
import type {
  LiveAdvanceMode,
  LiveParticipant,
  LiveSession,
} from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import type {
  CreateLiveDto,
  JoinLiveDto,
  LiveAnswerDto,
  NextQuestionDto,
  UpdateLiveDto,
  UpdateParticipantDto,
} from './live.dto';
import { LivePolicy } from './live.policy';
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

/**
 * Cách chuyển câu, chọn theo session.advanceMode qua ADVANCE_STRATEGIES. Hàm thuần: chỉ tính, không ghi
 * database, không tự đọc giờ (service truyền `now = clock.now()`). Thêm chế độ mới chỉ thêm một đối tượng.
 */
export interface AdvanceStrategy {
  /** Câu người này đang làm tại `now`; null khi phiên không RUNNING hoặc người này đã làm hết câu. */
  currentQuestion(
    session: LiveSession,
    participant: LiveParticipant,
    now: Date,
  ): OpenQuestion | null;

  /** Câu questionIndex có bị khoá với người này tại `now`: không phải câu đang mở, hoặc đã tới mốc hết giờ (RB-26). */
  isLocked(
    session: LiveSession,
    participant: LiveParticipant,
    questionIndex: number,
    now: Date,
  ): boolean;

  /** Việc làm sau khi nhận đáp án lần đầu cho câu questionIndex. */
  afterAnswer(
    session: LiveSession,
    participant: LiveParticipant,
    questionIndex: number,
    now: Date,
  ): AfterAnswer;
}

/**
 * Giáo viên chuyển câu (RB-08). Câu chung cho cả phòng: session.currentIndex, mở lúc session.questionStartedAt.
 * Hết giờ thì khoá nhận nhưng không tự chuyển (RB-26); giáo viên chuyển sớm thì câu cũ khoá ngay (RB-27).
 */
export const teacherAdvance: AdvanceStrategy = {
  currentQuestion(session, participant, now) {
    throw new NotImplementedException(
      `TODO(SCRUM-94): phiên ${session.id} RUNNING thì trả câu ${session.currentIndex} của ${participant.id}, startedAt = questionStartedAt, endsAt = startedAt + ${session.questionDuration} giây (lúc ${now.toISOString()})`,
    );
  },
  isLocked(session, participant, questionIndex, now) {
    throw new NotImplementedException(
      `TODO(SCRUM-94): câu ${questionIndex} khoá với ${participant.id} khi khác currentIndex ${session.currentIndex} hoặc ${now.toISOString()} >= endsAt`,
    );
  },
  // Mẫu đã làm: chế độ giáo viên không làm gì thêm sau khi nhận đáp án.
  afterAnswer: () => ({ kind: 'STAY' }),
};

/**
 * Tự động (RB-38, RB-39): mỗi người có câu và đồng hồ riêng (participant.currentIndex, questionStartedAt).
 * Câu hiện tại tính lười theo giờ máy chủ: đã qua k lần questionDuration kể từ questionStartedAt thì câu hiện
 * tại là currentIndex + k, mở lúc questionStartedAt + k × questionDuration (hết giờ tự sang câu; refresh không
 * đặt lại timer). Chỉ số từ readSnapshot(session).length trở đi là đã làm hết.
 */
export const autoAdvance: AdvanceStrategy = {
  currentQuestion(session, participant, now) {
    throw new NotImplementedException(
      `TODO(SCRUM-94): tính câu hiện tại của ${participant.id} (lưu câu ${participant.currentIndex} từ ${participant.questionStartedAt?.toISOString() ?? 'null'}, mỗi câu ${session.questionDuration} giây) tại ${now.toISOString()}`,
    );
  },
  isLocked(session, participant, questionIndex, now) {
    throw new NotImplementedException(
      `TODO(SCRUM-94): câu ${questionIndex} khoá với ${participant.id} nếu khác câu hiện tại của autoAdvance.currentQuestion (phiên ${session.id}, lúc ${now.toISOString()}); câu đã qua bị chặn (RB-38)`,
    );
  },
  afterAnswer(session, participant, questionIndex, now) {
    throw new NotImplementedException(
      `TODO(SCRUM-94): ADVANCE ${participant.id} sang câu ${questionIndex + 1}, questionStartedAt ${now.toISOString()}; hết câu của phiên ${session.id} thì questionStartedAt null, finishedAt ${now.toISOString()}`,
    );
  },
};

/** Bảng chọn strategy theo chế độ chuyển câu của phiên: ADVANCE_STRATEGIES[session.advanceMode]. */
export const ADVANCE_STRATEGIES: Readonly<
  Record<LiveAdvanceMode, AdvanceStrategy>
> = {
  TEACHER: teacherAdvance,
  AUTO: autoAdvance,
};

// ---------- Hàm phụ ----------

/** PIN 6 chữ số ngẫu nhiên, 100000 đến 999999 (RB-06). Service gọi lặp tới khi repo.isPinInUse trả false. */
export function newPin(): string {
  throw new NotImplementedException(
    'TODO(SCRUM-94): sinh chuỗi 6 chữ số bằng randomInt(100000, 1000000) của node:crypto',
  );
}

/**
 * Tên trùng thêm hậu tố: "Minh Anh", "Minh Anh (2)", "Minh Anh (3)" nhưng vẫn là người riêng (RB-29, RB-40).
 * `name` đã trim. Giống uniqueName ở apps/web/src/mock/live.ts.
 */
export function uniqueName(existing: readonly string[], name: string): string {
  throw new NotImplementedException(
    `TODO(SCRUM-94): trả "${name}" nếu chưa có trong ${existing.length} tên, không thì "${name} (n)" với n nhỏ nhất từ 2`,
  );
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
 * - Chế độ tự động: trước khi đọc hay ghi, bù tiến độ từng người (repo.moveParticipant theo
 *   autoAdvance.currentQuestion) và kết thúc phiên khi mọi người đã xong (repo.countUnfinished = 0, RB-39).
 *   Viết phần này thành một hàm private dùng chung cho getHostView, listParticipants, getMyState, answer.
 * - Chuyển trạng thái phiên đi qua LIVE_TRANSITIONS (RB-05); khác biệt hai chế độ nằm trong ADVANCE_STRATEGIES.
 *
 * Mẫu đã làm: findHostedSession, findMe, emitChanged (dòng đầu các hàm TODO đã gọi sẵn).
 */
@Injectable()
export class LiveService {
  constructor(
    @Inject(LIVE_REPOSITORY) private readonly repo: LiveRepository,
    private readonly policy: LivePolicy,
    private readonly clock: ClockService,
    private readonly events: EventEmitter2,
  ) {}

  // ---------- Chủ phiên ----------

  /**
   * POST /live-sessions — tạo phiên (T-04).
   * Quy tắc:
   * - Quiz phải có (QUIZ_NOT_FOUND), của người gọi (policy.assertQuizOwner, NOT_OWNER), đã xuất bản và không
   *   phải bản sửa (QUIZ_NOT_PUBLISHED, RB-03).
   * - OPEN: policy.assertCanCreateOpen (tài khoản quản trị tổ chức không mở live, RB-43); bỏ qua dto.classId.
   * - CLASS: lớp phải có (CLASS_NOT_FOUND), chưa lưu trữ (CLASS_ARCHIVED); policy.assertCanCreateForClass
   *   (Giảng viên trong tổ chức của lớp, chủ lớp; RB-21, RB-46).
   * - Chụp câu hỏi theo position thành QuestionSnapshot[] (RB-04); sửa quiz sau đó không đổi phiên.
   * - questionDuration 10 đến 300 giây đã kiểm ở DTO (RB-25); advanceMode cố định từ đây (RB-37, RB-38).
   * - PIN: newPin() lặp tới khi repo.isPinInUse trả false (RB-06). Phiên mới ở WAITING.
   */
  async create(
    user: AuthUser,
    dto: CreateLiveDto,
  ): Promise<CreateLiveResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): tạo phiên ${dto.kind}/${dto.advanceMode} từ quiz ${dto.quizId} (lớp ${dto.classId ?? 'không'}, ${dto.questionDuration} giây) cho ${user.id}`,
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
   * - serverTime = clock.now() (NFR-09). Dựng bằng toLiveHostView.
   */
  async getHostView(user: AuthUser, sessionId: string): Promise<LiveHostView> {
    const session = await this.findHostedSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-94): dựng màn host cho phiên ${session.id} (${session.status}, ${session.advanceMode}) lúc ${this.clock.now().toISOString()}`,
    );
  }

  /**
   * PATCH /live-sessions/{id} — ẩn hoặc hiện nhân vật trên màn chiếu (T-05, RB-42).
   * Quy tắc: chủ phiên; đổi được ở mọi trạng thái (sảnh chờ và bảng xếp hạng cuối phiên); chỉ đổi cờ
   * hideAvatars, không đổi dữ liệu nhân vật, không ảnh hưởng điện thoại người chơi. emitChanged 'session.updated'
   * (chủ phiên mở màn chiếu ở tab khác cũng cập nhật). Trả như getHostView.
   */
  async update(
    user: AuthUser,
    sessionId: string,
    dto: UpdateLiveDto,
  ): Promise<LiveHostView> {
    const session = await this.findHostedSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-94): đặt hideAvatars = ${dto.hideAvatars} cho phiên ${session.id}`,
    );
  }

  /**
   * POST /live-sessions/{id}/start — bắt đầu (T-05).
   * Quy tắc:
   * - Chủ phiên. assertTransition sang RUNNING (RB-05): đang chạy thì LIVE_ALREADY_STARTED, đã kết thúc thì LIVE_ENDED.
   * - Cần ít nhất một người chưa bị loại (repo.countActiveParticipants, LIVE_NO_PARTICIPANTS, RB-08).
   * - repo.startSession(id, advanceMode, clock.now()): TEACHER mở câu 0; AUTO giao câu 0 cho từng người cùng
   *   mốc (RB-38). Trả false (bấm lặp đồng thời) thì LIVE_ALREADY_STARTED.
   * - Từ đây không nhận người mới (RB-07), không đổi nhân vật (RB-36), không loại người (RB-41).
   * - emitChanged 'session.started' (TEACHER thêm 'question.opened'). Trả như getHostView.
   */
  async start(user: AuthUser, sessionId: string): Promise<LiveHostView> {
    const session = await this.findHostedSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-94): bắt đầu phiên ${session.id} (${session.status}) lúc ${this.clock.now().toISOString()}`,
    );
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
   * - emitChanged 'question.opened' (hoặc 'session.ended'). Trả như getHostView.
   */
  async nextQuestion(
    user: AuthUser,
    sessionId: string,
    dto: NextQuestionDto,
  ): Promise<LiveHostView> {
    const session = await this.findHostedSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-94): mở câu sau câu ${dto.fromIndex} (đang mở ${session.currentIndex}) của phiên ${session.id} lúc ${this.clock.now().toISOString()}`,
    );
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
    const session = await this.findHostedSession(user, sessionId);
    throw new NotImplementedException(
      `TODO(SCRUM-94): kết thúc phiên ${session.id} (${session.status}) lúc ${this.clock.now().toISOString()}`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-94): liệt kê người tham gia phiên ${session.id} (${session.advanceMode})`,
    );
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
    throw new NotImplementedException(
      `TODO(SCRUM-94): loại ${participantId} khỏi phiên ${session.id} (${session.status}) lúc ${this.clock.now().toISOString()}`,
    );
  }

  // ---------- Người chơi (khách hoặc tài khoản) ----------

  /**
   * GET /live-rooms/{pin} — tìm phòng theo PIN (G-01, G-07). Route mở.
   * Quy tắc: PIN 6 chữ số (DTO); repo.findSessionByPin; không có thì ROOM_NOT_FOUND. Trả trạng thái để màn khách
   * báo đúng: đang chờ (joinable), đã chạy, đã kết thúc (RB-06, RB-07); kind cho biết live lớp cần đăng nhập.
   * Dựng bằng toRoomLookup.
   */
  async lookupRoom(pin: string): Promise<LiveRoomLookup> {
    throw new NotImplementedException(`TODO(SCRUM-94): tìm phòng PIN ${pin}`);
  }

  /**
   * POST /live-sessions/{id}/participants — vào phòng với tên và nhân vật, nhận participantToken (G-01, G-02, S-10).
   * Quy tắc:
   * - Phiên phải có (LIVE_NOT_FOUND); ENDED thì LIVE_ENDED (RB-06).
   * - CLASS: policy.assertCanJoinClassLive với repo.isInClassRoster (UNAUTHENTICATED, NOT_IN_CLASS_ROSTER; RB-22,
   *   RB-46). Tài khoản đã có trong phiên và chưa bị loại (repo.findParticipantByAccount) thì cấp token mới cho
   *   chính dòng đó (repo.replaceToken), kể cả khi phiên đang chạy (nối lại, RB-07); không tạo người thứ hai (RB-09).
   * - Người mới chỉ vào khi WAITING; RUNNING thì LIVE_ALREADY_STARTED (RB-07, Q12).
   * - Tên: trim. Live mở bắt buộc 1 đến 16 ký tự, không chỉ khoảng trắng (NAME_INVALID, RB-40). Live lớp bỏ trống
   *   thì dùng tên tài khoản (BR-LRN-08).
   * - uniqueName với repo.listNames (RB-29, RB-40); addParticipant lỗi trùng tên do ghi đồng thời thì sinh tên lại.
   * - Nhân vật từ danh mục cố định (RB-35); chỉ thuộc phiên này, không lưu vào hồ sơ tài khoản (RB-36).
   * - Token: newToken(), chỉ lưu hashToken(token), trả token gốc một lần (DR-04). accountId = user?.id ?? null.
   * - emitChanged 'participant.joined'.
   */
  async join(
    user: AuthUser | undefined,
    sessionId: string,
    dto: JoinLiveDto,
  ): Promise<JoinLiveResponse> {
    throw new NotImplementedException(
      `TODO(SCRUM-94): ${user?.id ?? 'khách'} vào phiên ${sessionId} với tên "${dto.name ?? ''}" và nhân vật ${dto.avatar.skin}`,
    );
  }

  /**
   * GET /live-sessions/{id}/participants/me — trạng thái của tôi, dùng khi vào lại hoặc refresh (G-02 đến G-06, NFR-04).
   * Quy tắc:
   * - findMe (PARTICIPANT_NOT_FOUND). Người đã bị loại vẫn đọc được, kicked = true để màn hình báo (RB-41).
   * - Chế độ tự động bù tiến độ theo giờ máy chủ; refresh không đặt lại timer (RB-26, RB-38).
   * - question từ strategy.currentQuestion, không có correctIndex (RB-16); questionEndsAt theo mốc máy chủ.
   * - myChoice: lựa chọn đã gửi cho câu hiện tại, không kèm đúng sai. serverTime = clock.now() (NFR-09).
   * - Dựng bằng toParticipantState.
   */
  async getMyState(
    sessionId: string,
    token: string,
  ): Promise<ParticipantStateView> {
    const me = await this.findMe(sessionId, token);
    throw new NotImplementedException(
      `TODO(SCRUM-94): trạng thái của ${me.id} trong phiên ${sessionId} lúc ${this.clock.now().toISOString()}`,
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
    throw new NotImplementedException(
      `TODO(SCRUM-94): đổi nhân vật của ${me.id} trong phiên ${sessionId} thành ${dto.avatar.skin}/${dto.avatar.color}/${dto.avatar.accessory}`,
    );
  }

  /**
   * PUT /live-sessions/{id}/participants/me/answers/{questionIndex} — trả lời một câu (G-03, G-04). Idempotent.
   * Quy tắc (theo đúng thứ tự):
   * - findMe (PARTICIPANT_NOT_FOUND); policy.assertNotKicked (PARTICIPANT_KICKED, RB-41).
   * - Đã có đáp án cho câu này (me.answers) thì trả DUPLICATE với lựa chọn cũ, kể cả khi phiên vừa chuyển câu
   *   hoặc đã kết thúc; không ghi đè, không cộng điểm (RB-09, RB-10, RB-27).
   * - Phiên WAITING thì LIVE_NOT_RUNNING, ENDED thì LIVE_ENDED.
   * - Chế độ tự động bù tiến độ trước (hết giờ tự sang câu, RB-38).
   * - strategy.isLocked(session, me, questionIndex, clock.now()) thì ANSWER_LOCKED: câu khác câu đang mở (đã qua,
   *   chưa tới, ngoài khoảng) hoặc tại hay sau mốc hết giờ theo giờ máy chủ (RB-26, NFR-09).
   * - Chấm: correct = choice === snapshot.correctIndex; points = POINTS_PER_CORRECT hoặc 0, không điểm tốc độ (RB-17).
   * - repo.insertAnswerIfAbsent; created = false (gửi đồng thời) thì trả DUPLICATE với bản đã lưu.
   * - Ghi lần đầu: strategy.afterAnswer. ADVANCE thì repo.moveParticipant; chế độ tự động mà mọi người đã xong
   *   (repo.countUnfinished = 0) thì repo.endSession(endedEarly false) và emitChanged 'session.ended' (RB-39).
   *   Không thì emitChanged 'answer.received' (chỉ chủ phiên nhận: số người đã trả lời, tiến độ). DUPLICATE không phát.
   * - Không trả đúng sai (RB-16). answeredAt là ISO của bản đã lưu.
   */
  async answer(
    sessionId: string,
    token: string,
    questionIndex: number,
    dto: LiveAnswerDto,
  ): Promise<LiveAnswerResponse> {
    const me = await this.findMe(sessionId, token);
    throw new NotImplementedException(
      `TODO(SCRUM-94): ghi lựa chọn ${dto.choice} cho câu ${questionIndex} của ${me.id} trong phiên ${sessionId} lúc ${this.clock.now().toISOString()}`,
    );
  }

  // ---------- Hàm dùng chung ----------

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
   * participantId chỉ truyền khi loại người tham gia (participant.left).
   * Để protected (không private) vì khi các hàm gọi nó còn TODO, noUnusedLocals sẽ báo lỗi; đổi lại private khi đã dùng.
   */
  protected emitChanged(
    sessionId: string,
    reason: LiveChangedEvent['reason'],
    participantId?: string,
  ): void {
    const event: LiveChangedEvent = participantId
      ? { sessionId, reason, participantId }
      : { sessionId, reason };
    this.events.emit(EVENTS.liveChanged, event);
  }
}
