import type {
  AvatarInput,
  AnswerValue,
  AnyQuestionSnapshot,
  LiveForm,
  LiveFormAnswers,
  LiveThemeChoice,
} from '@classail/contracts';
import type { ClassAccessRef } from '../../common/access/org-access';
import type {
  Account,
  Classroom,
  LiveAdvanceMode,
  LiveAnswer,
  LiveKind,
  LiveParticipant,
  LiveSession,
  Question,
  Quiz,
} from '../../generated/prisma/client';

/** Phiên live kèm tên quiz (LiveHostView.title, LiveRoomLookup.title). */
export type LiveSessionWithQuiz = LiveSession & {
  quiz: Pick<Quiz, 'title'>;
  classroom?: { orgId: string } | null;
  tournamentRound?: { tournamentId: string } | null;
};

/** Người tham gia kèm các đáp án đã ghi nhận (answeredCurrent, myChoice, kiểm tra gửi lặp). */
export type ParticipantWithAnswers = LiveParticipant & {
  answers: LiveAnswer[];
};

/** Chỉ cột tiến độ của người chưa bị loại, để bù tiến độ chế độ tự động mà không tải đáp án (RB-38). */
export type ParticipantProgressRow = Pick<
  LiveParticipant,
  'id' | 'currentIndex' | 'questionStartedAt' | 'finishedAt' | 'kickedAt'
>;

/**
 * Quiz kèm câu hỏi đã sắp theo position, để chụp bản câu hỏi khi mở live (RB-04), và mốc khoá của tác giả để xét
 * quiz công khai còn chơi được không khi người khác mở phòng (RB-118, RB-128).
 */
export type QuizForSnapshot = Quiz & {
  questions: Question[];
  owner: Pick<Account, 'suspendedAt'>;
};

/** Cài đặt phiên sửa được trong sảnh (RB-42, RB-132, RB-139). Trường không có thì giữ nguyên. */
export interface LobbySettingsData {
  hideAvatars?: boolean;
  advanceMode?: LiveAdvanceMode;
  questionDuration?: number;
  speedScoring?: boolean;
  themeChoice?: LiveThemeChoice;
}

/** Phần của lớp cần để kiểm tra quyền mở và quản lý live lớp (RB-21, RB-46, RB-143) và lớp lưu trữ. */
export type ClassForLive = Pick<
  Classroom,
  'id' | 'orgId' | 'ownerId' | 'archivedAt' | 'liveForm'
> &
  ClassAccessRef;

export interface CreateLiveData {
  /** Tên quiz chụp lúc tạo phiên (RB-04). */
  title: string;
  ownerId: string;
  quizId: string;
  /** null khi kind = OPEN. */
  classId: string | null;
  joinForm?: LiveForm | null;
  kind: LiveKind;
  advanceMode: LiveAdvanceMode;
  questionDuration: number;
  /** Điểm theo tốc độ (RB-110), mặc định false. */
  speedScoring?: boolean;
  pin: string;
  /** Bản chụp câu hỏi lúc mở (RB-04), ghi vào cột Json questions. */
  questions: AnyQuestionSnapshot[];
}

export interface NewParticipantData {
  linkedAt?: Date;
  linkedAccountId?: string;
  linkedStudentId?: string;
  sessionId: string;
  /** null: khách không đăng nhập. */
  accountId: string | null;
  /** Tên đã chuẩn hoá và đã thêm hậu tố (2), (3) nếu trùng (RB-29, RB-40). */
  name: string;
  avatar: AvatarInput;
  /** hashToken(participantToken); token gốc không lưu (DR-04). */
  tokenHash: string;
  formAnswers?: LiveFormAnswers;
  identifierValue?: string;
}

/** Tiến độ riêng của một người ở chế độ tự động (RB-38). */
export interface ParticipantProgress {
  currentIndex: number;
  /** Mốc máy chủ giao câu currentIndex cho người này; null khi đã làm hết câu. */
  questionStartedAt: Date | null;
  /** Có giá trị khi người này đã làm hết câu. */
  finishedAt: Date | null;
}

export interface LiveAnswerData {
  participantId: string;
  questionIndex: number;
  choice: number | null;
  response?: AnswerValue | null;
  correct: boolean | null;
  /** POINTS_PER_CORRECT nếu đúng (hoặc speedPoints 50..100 khi bật speedScoring, RB-110); 0 nếu sai hoặc không chấm (RB-17). */
  points: number;
  answeredAt: Date;
}

/** Token để Nest tiêm cài đặt (LivePrismaRepository) vào service. */
export const LIVE_REPOSITORY = Symbol('LIVE_REPOSITORY');

/**
 * Truy cập dữ liệu live. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (quyền, trạng thái, khoá câu) — việc đó ở service, policy và strategy.
 * Hàm ghi có điều kiện (trả boolean) là "so sánh rồi ghi": trả false khi dữ liệu đã đổi, service tự xử lý.
 */
export interface LiveRepository {
  hideAnswer(
    sessionId: string,
    participantId: string,
    index: number,
    at: Date | null,
  ): Promise<boolean>;
  listStudents(
    classId: string,
  ): Promise<{ accountId: string; studentId: string | null; name: string }[]>;
  /**
   * Người đang học trong lớp, tìm theo MSSV trong danh bạ của chỗ chứa hoặc theo tài khoản. Người vào lớp bằng mã có thể
   * chưa có MSSV: tìm theo tài khoản vẫn ra, `studentId` là null (RB-46, RB-58).
   */
  findStudent(
    classId: string,
    filter: { studentId: string } | { accountId: string },
  ): Promise<{ accountId: string; studentId: string | null } | null>;
  /** Tìm người chưa bị loại (kickedAt: null) theo mã định danh trong phiên (RB-41, RB-58). */
  findParticipantByIdentifier(
    sessionId: string,
    identifier: string,
  ): Promise<ParticipantWithAnswers | null>;
  consumeRejoin(
    participantId: string,
    tokenHash: string,
  ): Promise<ParticipantWithAnswers | null>;
  allowRejoin(
    sessionId: string,
    participantId: string,
    at: Date,
  ): Promise<boolean>;
  /**
   * Ghép tay kết quả của một người với sinh viên (hoặc bỏ qua khi accountId null) sau khi phiên ENDED.
   * Sinh viên đã gắn với người khác trong phiên (unique sessionId + linkedAccountId) thì ném Error('STUDENT_LINKED').
   */
  matchParticipant(
    sessionId: string,
    participantId: string,
    accountId: string | null,
    studentId: string | null,
    at: Date,
  ): Promise<void>;
  // ---------- Dữ liệu của mô-đun khác (chỉ đọc) ----------

  /** Quiz kèm câu hỏi theo position; null nếu không có. */
  findQuizForSnapshot(quizId: string): Promise<QuizForSnapshot | null>;

  /** Lớp theo id; null nếu không có. */
  findClass(classId: string): Promise<ClassForLive | null>;

  /** Tài khoản đang có trong danh sách lớp (class_members, removedAt null) (RB-22). */
  isInClassRoster(classId: string, accountId: string): Promise<boolean>;

  /** Người chơi của giải đấu khi phiên live là một vòng giải (RB-112); không có thì null. */
  findTournamentParticipant(
    tournamentId: string,
    accountId: string,
  ): Promise<{ name: string; eliminatedAfterRound: number | null } | null>;

  // ---------- Phiên ----------

  /** PIN đang được một phiên chưa ENDED dùng (RB-06). */
  isPinInUse(pin: string): Promise<boolean>;

  /**
   * Tạo phiên WAITING kèm bản chụp câu hỏi. PIN trùng với phiên chưa ENDED do ghi đồng thời làm lỗi unique
   * (P2002, index live_sessions_active_pin_key); service sinh PIN khác rồi thử lại.
   */
  createSession(data: CreateLiveData): Promise<LiveSessionWithQuiz>;

  /** Phiên theo id, kèm tên quiz; null nếu không có. */
  findSessionById(id: string): Promise<LiveSessionWithQuiz | null>;

  /** Phiên theo PIN: ưu tiên phiên chưa ENDED, không có thì phiên ENDED tạo gần nhất. */
  findSessionByPin(pin: string): Promise<LiveSessionWithQuiz | null>;

  /** Bật hoặc tắt ẩn nhân vật trên màn chiếu (RB-42). */
  setHideAvatars(id: string, hideAvatars: boolean): Promise<void>;

  /**
   * Phiên live mở (OPEN) còn WAITING mới nhất của người này từ quiz này; null nếu không có. Dùng để bấm Chơi lại
   * thì vào phòng CHỜ cũ, không tạo phòng mới (RB-129).
   */
  findWaitingOpenSession(
    ownerId: string,
    quizId: string,
  ): Promise<Pick<LiveSession, 'id' | 'pin'> | null>;

  /**
   * Ghi cài đặt sảnh chỉ khi phiên còn WAITING, trong một câu lệnh có điều kiện status (bấm Bắt đầu cùng lúc không
   * lọt cài đặt vào phiên đang chạy, RB-132). Trả false nếu phiên không còn WAITING, không ghi gì.
   */
  updateLobbySettings(id: string, data: LobbySettingsData): Promise<boolean>;

  /**
   * Trong một giao dịch: WAITING → RUNNING nếu status vẫn WAITING, ghi startedAt; TEACHER mở câu 0;
   * AUTO giao câu 0 cho mọi người chưa bị loại. Trả false nếu phiên không còn WAITING.
   */
  startSession(id: string, mode: LiveAdvanceMode, at: Date): Promise<boolean>;

  /** Chế độ giáo viên: mở câu fromIndex + 1 nếu currentIndex vẫn là fromIndex (bấm lặp không bỏ câu, AC-03). */
  openNextQuestion(id: string, fromIndex: number, at: Date): Promise<boolean>;

  /** WAITING hoặc RUNNING → ENDED, ghi endedAt và endedEarly. Trả false nếu đã ENDED. */
  endSession(id: string, endedEarly: boolean, at: Date): Promise<boolean>;

  // ---------- Người tham gia ----------

  /** Người chưa bị loại, theo joinedAt tăng dần, kèm đáp án. */
  listActiveParticipants(sessionId: string): Promise<ParticipantWithAnswers[]>;

  /** Chỉ cột tiến độ của người chưa bị loại (bù tiến độ chế độ tự động, kiểm tra câu đã khoá), không tải đáp án. */
  listActiveProgress(sessionId: string): Promise<ParticipantProgressRow[]>;

  /** Số người chưa bị loại (RB-08). */
  countActiveParticipants(sessionId: string): Promise<number>;

  /**
   * Tên người còn trong phòng (chưa bị loại; người tự rời đã bị xoá dòng), để đánh số tên trùng (RB-40).
   * Khớp ràng buộc unique sessionId + name chỉ áp cho người chưa bị loại (live_participants_active_name_key).
   */
  listNames(sessionId: string): Promise<string[]>;

  /** Một người của phiên theo id (kể cả đã bị loại); null nếu không có. */
  findParticipant(
    sessionId: string,
    participantId: string,
  ): Promise<LiveParticipant | null>;

  /** Người tham gia theo bản băm token (X-Participant-Token), kèm đáp án. */
  findParticipantByTokenHash(
    tokenHash: string,
  ): Promise<ParticipantWithAnswers | null>;

  /** Người chưa bị loại của phiên gắn với tài khoản (live lớp vào lại, RB-07, RB-09). */
  findParticipantByAccount(
    sessionId: string,
    accountId: string,
  ): Promise<ParticipantWithAnswers | null>;

  /**
   * Thêm người tham gia. Phiên không còn WAITING thì ném Error('LIVE_JOIN_CLOSED'). Vi phạm unique do ghi đồng thời
   * dịch thành Error có message cố định, service không đọc mã Prisma: 'NAME_IN_USE' (tên, service sinh tên lại),
   * 'IDENTIFIER_IN_USE' (mã định danh), 'STUDENT_LINKED' (sinh viên đã gắn với người khác trong phiên).
   */
  addParticipant(data: NewParticipantData): Promise<ParticipantWithAnswers>;

  /** Thay token của người tham gia (vào lại từ thiết bị khác); token cũ hết hiệu lực. */
  replaceToken(participantId: string, tokenHash: string): Promise<void>;

  /** Đổi nhân vật (RB-36). */
  updateAvatar(
    participantId: string,
    avatar: AvatarInput,
  ): Promise<ParticipantWithAnswers>;

  /** Ghi kickedAt; không xoá dòng để giữ tên và lịch sử (RB-41). */
  kickParticipant(participantId: string, at: Date): Promise<void>;

  /**
   * Người tham gia tự rời phòng CHỜ: xoá dòng (chưa có đáp án nào), số người và danh sách của chủ phiên giảm theo.
   * Khoá phiên như kickParticipant; phiên không còn WAITING thì ném Error('LIVE_LEAVE_CLOSED'), không xoá.
   */
  removeParticipant(participantId: string): Promise<void>;

  /** Chế độ tự động: ghi tiến độ mới nếu currentIndex vẫn là fromIndex (RB-38). */
  moveParticipant(
    participantId: string,
    fromIndex: number,
    next: ParticipantProgress,
  ): Promise<boolean>;

  /** Chế độ tự động: số người chưa bị loại mà chưa làm xong (finishedAt null) (RB-39). */
  countUnfinished(sessionId: string): Promise<number>;

  /**
   * Chế độ tự động: số người chưa bị loại, chưa ghi xong (finishedAt null) nhưng đã hết giờ mọi câu còn lại. Người ở
   * câu i (currentIndex = i) hết giờ khi questionStartedAt <= startedBefore[i]; currentIndex từ startedBefore.length
   * trở đi (đã qua câu cuối) cũng tính là hết giờ. Một truy vấn đếm, không tải danh sách (RB-39, SCRUM-289).
   */
  countTimedOut(
    sessionId: string,
    startedBefore: readonly Date[],
  ): Promise<number>;

  /**
   * Chế độ tự động: ghi xong cho những người countTimedOut đếm được (currentIndex = startedBefore.length,
   * questionStartedAt null, finishedAt = at) bằng một lệnh cập nhật hàng loạt. Trả số dòng đã ghi.
   */
  finishTimedOut(
    sessionId: string,
    startedBefore: readonly Date[],
    at: Date,
  ): Promise<number>;

  // ---------- Đáp án ----------

  /** Số người chưa bị loại đã trả lời câu questionIndex (T-06). */
  countAnswers(sessionId: string, questionIndex: number): Promise<number>;

  /** Đáp án câu questionIndex của người chưa bị loại (thống kê theo câu cho host, F19). */
  listAnswers(sessionId: string, questionIndex: number): Promise<LiveAnswer[]>;

  /**
   * Idempotent: ghi đáp án nếu chưa có (khoá participantId + questionIndex). Đã có thì trả bản cũ với
   * created = false, không ghi đè, không cộng điểm (RB-09, RB-10).
   */
  insertAnswerIfAbsent(
    data: LiveAnswerData,
  ): Promise<{ answer: LiveAnswer; created: boolean }>;

  // ---------- Chấm lại sau khi thêm đáp án chấp nhận (RB-104) ----------

  /**
   * Trong một giao dịch: khoá dòng phiên (SELECT … FOR UPDATE), đọc bản chụp, gọi `mutate` (service thêm đáp án; ném
   * AppError thì huỷ giao dịch), ghi bản chụp mới, rồi đặt lại correct và points của mọi live_answers câu
   * `questionIndex` theo `regrade` (đáp án của câu đó và bản chụp mới). Trả bản chụp mới và người tham gia vừa đổi từ
   * sai sang đúng (kèm tài khoản để báo). Quiz gốc không đổi (RB-04).
   */
  applyAcceptedAnswer(
    sessionId: string,
    questionIndex: number,
    mutate: (questions: AnyQuestionSnapshot[]) => AnyQuestionSnapshot[],
    regrade: (
      question: AnyQuestionSnapshot,
      answer: LiveAnswer,
    ) => { correct: boolean | null; points: number },
  ): Promise<{
    questions: AnyQuestionSnapshot[];
    improved: { participantId: string; accountId: string | null }[];
  }>;
}
