// Nhóm live (SCRUM-94). REST là nguồn sự thật; Socket.IO chỉ báo có thay đổi (docs/adr/0003-realtime-live.md).
import type { AttemptResult } from './assignments';
import type { Id, IsoDate, WithServerTime } from './http';
import type {
  AnswerValue,
  AnyQuestionForPlayer,
  CorrectAnswer,
} from './question-types';
import type { LiveAdvanceMode, LiveKind, LiveSessionStatus } from './statuses';

/**
 * Mã chủ đề Phòng Live (BRD mục 7.11, BR-45): bốn mùa, ngày lễ Việt Nam, ngày lễ quốc tế, nhóm quanh năm. Bộ màu và
 * icon của từng chủ đề nằm ở web.
 */
export const LIVE_THEMES = [
  'SPRING',
  'SUMMER',
  'AUTUMN',
  'WINTER',
  'TET',
  'HUNG_KINGS',
  'NATIONAL_DAYS',
  'MID_AUTUMN',
  'TEACHERS_DAY',
  'CHRISTMAS',
  'NEW_YEAR',
  'WOMENS_DAY',
  'CHILDRENS_DAY',
  'HALLOWEEN',
  'DEEP_SEA',
  'SPACE',
  'NIGHT_FOREST',
  'LABORATORY',
  'BLACKBOARD',
] as const;
export type LiveTheme = (typeof LIVE_THEMES)[number];

/**
 * Chủ đề đã phát hành: chủ phòng chọn được và tự bật được theo ngày. Làm xong giao diện một chủ đề ở web thì thêm mã vào
 * đây trong cùng PR; trước đó dịp lễ của nó dùng chủ đề của mùa (RB-140).
 */
export const LIVE_THEMES_RELEASED: readonly LiveTheme[] = [
  'SPRING',
  'SUMMER',
  'AUTUMN',
  'WINTER',
  'TET',
  'HUNG_KINGS',
  'NATIONAL_DAYS',
  'MID_AUTUMN',
  'TEACHERS_DAY',
  'CHRISTMAS',
  'NEW_YEAR',
  'WOMENS_DAY',
  'CHILDRENS_DAY',
  'HALLOWEEN',
  'DEEP_SEA',
  'SPACE',
  'NIGHT_FOREST',
  'LABORATORY',
  'BLACKBOARD',
];

/** Tự động theo ngày: theo ngày lễ, không có thì theo mùa (RB-140). Mặc định của mọi phiên. */
export const LIVE_THEME_AUTO = 'AUTO';
export type LiveThemeChoice = typeof LIVE_THEME_AUTO | LiveTheme;

export function isLiveTheme(value: unknown): value is LiveTheme {
  return (LIVE_THEMES as readonly unknown[]).includes(value);
}

/** Biểu mẫu vào live lớp. ID ổn định để câu trả lời không phụ thuộc thứ tự trường. */
export type LiveFormFieldType =
  'NUMBER' | 'LETTERS' | 'TEXT' | 'EMAIL' | 'SELECT';
export interface LiveFormField {
  id: string;
  type: LiveFormFieldType;
  label: string;
  placeholder?: string;
  required: boolean;
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  options?: string[];
  identifier?: boolean;
  displayName?: boolean;
}
export interface LiveForm {
  fields: LiveFormField[];
}
export type LiveFormAnswers = Record<string, string>;
export interface UpdateLiveFormRequest {
  form: LiveForm;
}

/** Nhân vật chọn từ danh mục cố định (RB-35). */
export interface AvatarInput {
  /** Con vật, cùng tên trường với AvatarConfig ở apps/web/src/ui/Character.tsx. */
  skin: string;
  color: string;
  accessory: string;
}

/** GET /live-avatars: danh mục nhân vật cố định do API công bố (RB-35). */
export interface LiveAvatarCatalog {
  animals: { id: string; label: string }[];
  colors: { hex: string; label: string }[];
  accessories: { id: string; label: string }[];
}

/**
 * POST /live-sessions. Live mở (OPEN) tạo được từ quiz của mình hoặc từ quiz công khai của người khác (RB-128); live
 * lớp (CLASS) chỉ từ quiz của mình.
 */
export interface CreateLiveRequest {
  quizId: Id;
  kind: LiveKind;
  /** Bắt buộc khi kind = CLASS. */
  classId?: Id;
  advanceMode?: LiveAdvanceMode;
  /** Giây mỗi câu, 10 đến 300, mặc định 30 (RB-25). */
  questionDuration?: number;
  /** Bỏ trống để chụp mẫu mặc định của lớp. */
  form?: LiveForm;
  /** Điểm theo tốc độ (RB-110), mặc định false; đổi được trong sảnh khi phòng còn CHỜ (RB-132). */
  speedScoring?: boolean;
}

export interface CreateLiveResponse {
  id: Id;
  pin: string;
  /**
   * true: người gọi đã có phòng CHỜ mở từ quiz công khai này nên máy chủ trả lại phòng đó, không tạo phòng mới
   * (RB-129). Trả 200 thay vì 201 và không tính vào giới hạn mở phòng (RATE_LIMITS.createLive).
   */
  resumed: boolean;
}

/**
 * POST /live-sessions/{id}/next-question — câu đang mở mà host nhìn thấy khi bấm. Máy chủ chỉ chuyển khi khớp
 * currentIndex; bấm lặp (gửi lại cùng fromIndex) không bỏ qua câu (AC-03).
 */
export interface NextQuestionRequest {
  fromIndex: number;
}

/**
 * PATCH /live-sessions/{id}: gửi trường nào đổi trường đó, cần ít nhất một trường.
 * hideAvatars đổi được ở mọi trạng thái (RB-42). advanceMode, questionDuration, speedScoring, themeChoice chỉ đổi khi phòng còn CHỜ (RB-132); phòng đã bắt đầu thì LIVE_ALREADY_STARTED, đã kết thúc thì LIVE_ENDED.
 */
export interface UpdateLiveRequest {
  hideAvatars?: boolean;
  /** RB-37. */
  advanceMode?: LiveAdvanceMode;
  /** Giây mỗi câu, 10 đến 300 (RB-25). */
  questionDuration?: number;
  /** RB-110. */
  speedScoring?: boolean;
  /** AUTO hoặc một mã trong LIVE_THEMES_RELEASED (RB-139). */
  themeChoice?: LiveThemeChoice;
}

export interface ParticipantView {
  /** Chỉ host nhận thông tin gắn kết quả với danh sách lớp. */
  studentLink?: {
    accountId: Id | null;
    studentId: string | null;
    status: 'MATCHED' | 'UNMATCHED' | 'IGNORED';
  };
  rejoinAllowed?: boolean;
  id: Id;
  name: string;
  avatar: AvatarInput;
  joinedAt: IsoDate;
  /** Chế độ tự động: câu người này đang làm (RB-38). */
  currentIndex: number;
  answeredCurrent: boolean;
  finished: boolean;
  /** Chỉ endpoint của host trả giá trị biểu mẫu. */
  formAnswers?: LiveFormAnswers;
  /**
   * Live lớp, chỉ host thấy (F14, RB-58): sinh viên được gắn kết quả. null là "Ngoài danh sách".
   * Live mở: không có trường này.
   */
  linkedStudent?: LinkedStudent | null;
}

/** Sinh viên trong danh sách lớp được gắn với một người tham gia live lớp (RB-58). */
export interface LinkedStudent {
  accountId: Id;
  name: string;
  studentId: string | null;
  /** true: giảng viên ghép tay; false: tự gắn vì mã định danh khớp MSSV. */
  manual: boolean;
}

/** PATCH /live-sessions/{id}/participants/{participantId}/link: ghép tay sau phiên; null là bỏ gắn (F14, RB-58). */
export interface LinkParticipantRequest {
  accountId: Id | null;
}

/** GET /live-sessions/{id}/roster: đối chiếu người tham gia với danh sách lớp (F14). Chỉ live lớp, chỉ host. */
export interface LiveRosterView {
  sessionId: Id;
  classId: Id;
  /** Người tham gia đã gắn sinh viên. */
  linked: (ParticipantView & { linkedStudent: LinkedStudent })[];
  /** Người tham gia "Ngoài danh sách": mã định danh không khớp MSSV nào trong lớp. */
  outsideRoster: ParticipantView[];
  /** Sinh viên trong lớp chưa có người tham gia nào được gắn. */
  absent: { accountId: Id; name: string; studentId: string | null }[];
}

/** GET /live-sessions/{id} (T-05 đến T-07) */
export interface LiveHostView extends WithServerTime {
  id: Id;
  pin: string;
  title: string;
  kind: LiveKind;
  classId: Id | null;
  form: LiveForm | null;
  advanceMode: LiveAdvanceMode;
  questionDuration: number;
  status: LiveSessionStatus;
  hideAvatars: boolean;
  /** Điểm theo tốc độ (RB-110). */
  speedScoring?: boolean;
  /** Chủ đề chủ phòng chọn; AUTO là tự động theo ngày (RB-139). */
  themeChoice: LiveThemeChoice;
  /** Chủ đề đang dùng, luôn là một chủ đề cụ thể; chốt từ lúc bắt đầu (RB-140). */
  theme: LiveTheme;
  questionCount: number;
  /** Chế độ giáo viên chuyển câu: câu đang mở. */
  currentIndex: number | null;
  /** Host thấy đáp án sau khi câu khoá (không chiếu trước, RB-16). */
  currentQuestion:
    | (AnyQuestionForPlayer & {
        correctIndex?: number | null;
      })
    | null;
  questionStartedAt: IsoDate | null;
  /** Mốc khoá câu theo giờ máy chủ (RB-26). */
  questionEndsAt: IsoDate | null;
  answeredCount: number;
  participantCount: number;
  startedAt: IsoDate | null;
  endedAt: IsoDate | null;
}

/** GET /live-rooms/{pin} (G-01, G-07) */
export interface LiveRoomLookup {
  sessionId: Id;
  status: LiveSessionStatus;
  kind: LiveKind;
  title: string;
  /** false khi phòng đã chạy hoặc đã kết thúc (RB-06, RB-07). */
  joinable: boolean;
  form: LiveForm | null;
}

/** POST /live-sessions/{id}/participants */
export interface JoinLiveRequest {
  /** Token đã lưu trên cùng trình duyệt, dùng để khôi phục đúng người chơi. */
  participantToken?: string;
  /** 1 đến 16 ký tự (RB-40); live lớp dùng tên tài khoản nếu bỏ trống. */
  name?: string;
  /** Bỏ trống để máy chủ gán ngẫu nhiên (RB-35). */
  avatar?: AvatarInput;
  formAnswers?: LiveFormAnswers;
}

/** Host chỉ đọc thống kê khi câu đã khoá. Không trả danh tính người gửi câu mở. */
export interface LiveQuestionResults {
  index: number;
  type: import('./question-types').QuestionType;
  counts: number[];
  total: number;
  distribution: { label: string; count: number }[];
  responses: { participantId: Id; text: string; hidden: boolean }[];
}

export interface LiveJoinProfile {
  name: string;
  email: string;
  studentId: string | null;
}

export interface JoinLiveResponse {
  participant: ParticipantView;
  /** Gửi kèm header X-Participant-Token cho các lời gọi sau. */
  participantToken: string;
}

/** PATCH /live-sessions/{id}/participants/me (G-02, RB-36) */
export interface UpdateParticipantRequest {
  /** Bỏ trống để máy chủ chọn nhân vật ngẫu nhiên khác (RB-35). */
  avatar?: AvatarInput;
}

/** GET /live-sessions/{id}/participants/me (G-02 đến G-06, kết nối lại) */
export interface ParticipantStateView extends WithServerTime {
  sessionId: Id;
  status: LiveSessionStatus;
  /** Chủ đề đang dùng của phiên, giống màn chủ phòng (BR-45). */
  theme: LiveTheme;
  participant: ParticipantView;
  questionCount: number;
  /** Câu hiện tại của người này, không có đáp án (RB-16). */
  question: AnyQuestionForPlayer | null;
  questionEndsAt: IsoDate | null;
  /** Lựa chọn đã gửi cho câu hiện tại; không tự nói đúng sai (xem lastResult). */
  myChoice: number | null;
  /** Câu trả lời dạng khác choice, nếu có. */
  myResponse?: AnswerValue | null;
  /**
   * Kết quả câu hiện tại sau khi câu khoá, chỉ ở chế độ giáo viên chuyển câu (ngoại lệ của RB-16): có khi phiên
   * RUNNING, advanceMode TEACHER, đã tới mốc questionEndsAt và giáo viên chưa chuyển câu. null trong mọi trường hợp
   * khác: câu chưa khoá, chế độ tự động (RB-39), phiên chưa chạy hoặc đã kết thúc, người bị loại.
   */
  lastResult: LiveQuestionOutcome | null;
  kicked: boolean;
}

/**
 * Đúng sai của chính người chơi ở câu vừa khoá (RB-16, AC-58). Không có điểm, hạng (RB-28, RB-29) hay giải thích
 * (RB-103, chỉ có ở LiveParticipantResult sau khi phiên kết thúc).
 */
export interface LiveQuestionOutcome {
  questionIndex: number;
  /** false khi người chơi không gửi đáp án trước khi câu khoá. */
  answered: boolean;
  /**
   * true đúng, false sai hoặc chưa trả lời. null: câu không chấm điểm (POLL, OPEN_ENDED, RB-17a), màn hình chỉ báo
   * "đã ghi nhận".
   */
  correct: boolean | null;
  /** Đáp án đúng theo vị trí trên màn hình người chơi, như AttemptResult.items[].correctAnswer; null khi correct null. */
  correctAnswer: CorrectAnswer | null;
}

/** PUT /live-sessions/{id}/participants/me/answers/{questionIndex} */
export interface LiveAnswerRequest {
  /** SINGLE_CHOICE, TRUE_FALSE (0 Đúng, 1 Sai), POLL. */
  choice?: number;
  /** Dạng khác (F19 chuyển sang: gửi response, bỏ choice). Đặc tả: docs/backend/question-types.md mục 4. */
  response?: AnswerValue;
}

export interface LiveAnswerResponse {
  /** ACCEPTED: ghi nhận lần đầu. DUPLICATE: đã ghi nhận trước đó, giữ đáp án cũ (RB-09, RB-10). */
  outcome: 'ACCEPTED' | 'DUPLICATE';
  /** null khi câu không phải dạng chọn một (dạng mới, F19): khi đó đọc response. */
  choice: number | null;
  /** Dạng khác SINGLE_CHOICE, TRUE_FALSE, POLL (F19); null với câu chọn một. */
  response?: AnswerValue | null;
  answeredAt: IsoDate;
  /**
   * Trạng thái của người chơi ngay sau khi ghi đáp án, cùng dạng GET …/participants/me, để máy khách không phải gọi
   * thêm một lượt REST (ADR-0016): chế độ giáo viên là câu đang mở kèm lựa chọn đã ghi; chế độ tự động là câu kế
   * tiếp (RB-38). Đúng sai chỉ có trong `lastResult`, theo đúng điều kiện của GET …/participants/me (câu đã khoá ở
   * chế độ giáo viên, AC-58): lần ghi đầu luôn `lastResult: null`; gửi lặp (DUPLICATE) sau khi câu khoá thì có.
   * Tuỳ chọn: thiếu thì máy khách gọi GET …/participants/me như trước.
   */
  state?: ParticipantStateView;
}

/**
 * GET /live-sessions/{id}/participants/me/result — kết quả từng câu của chính người chơi sau khi phiên kết thúc (RB-16):
 * câu trả lời, chấm, đáp án đúng và giải thích (RB-103). Phiên chưa ENDED thì 409 LIVE_NOT_ENDED.
 */
export interface LiveParticipantResult {
  sessionId: Id;
  title: string;
  /** POINTS_PER_CORRECT x số câu đúng (RB-17), như hàng của tôi ở bảng xếp hạng. */
  score: number;
  correctCount: number;
  questionCount: number;
  /** Số câu có chấm; POLL và OPEN_ENDED không tính (RB-17a). */
  gradedQuestionCount: number;
  /** Cùng dạng AttemptResult.items: index, text, type, answer, grade, correctAnswer, explanation. */
  items: AttemptResult['items'];
}

/**
 * Giới hạn phòng live (RB-100, chủ sản phẩm chốt 23/11/2026): tối đa 120 người tham gia chưa bị loại mỗi phòng; người
 * thứ 121 nhận 409 LIVE_ROOM_FULL. Toàn hệ thống phục vụ 1000 người cùng lúc (NFR-17).
 */
export const LIVE_LIMITS = {
  maxParticipants: 120,
} as const;

// ---------- Realtime (ADR-0003) ----------

/**
 * Kết nối Socket.IO: `io(API_ORIGIN + LIVE_SOCKET.namespace, { path: LIVE_SOCKET.path, auth })`.
 * Máy khách chỉ nghe sự kiện `LIVE_SOCKET.event`, không emit gì: mọi thao tác đi qua REST.
 */
export const LIVE_SOCKET = {
  namespace: '/live',
  path: '/api/socket.io',
  event: 'live.changed',
} as const;

/**
 * Trường `auth` khi bắt tay. Chủ phiên gửi JWT Supabase, người tham gia gửi participantToken nhận khi vào phòng.
 * Không đặt token trên URL. Máy chủ tự cho kết nối vào phòng; máy khách không chọn phòng (RB-19).
 */
export type LiveSocketAuth =
  | { sessionId: Id; token: string }
  | { sessionId: Id; participantToken: string };

/**
 * Lý do của tín hiệu. Người nhận và endpoint cần gọi lại xem bảng ở ADR-0003.
 * - participant.joined, participant.updated, answer.received, session.updated: chỉ chủ phiên.
 * - participant.left: chủ phiên, và riêng người bị loại hoặc tự rời phòng CHỜ (RB-41).
 * - session.started, question.opened, session.ended: cả phòng.
 * Hết giờ không có tín hiệu: máy khách đã có questionEndsAt nên tự khoá và gọi lại REST đúng mốc đó.
 */
export const LIVE_SIGNAL_REASONS = [
  'participant.joined',
  'participant.updated',
  'participant.left',
  'answer.received',
  'session.updated',
  'session.theme_changed',
  'session.started',
  'question.opened',
  'session.ended',
] as const;
export type LiveSignalReason = (typeof LIVE_SIGNAL_REASONS)[number];

/**
 * Phần trạng thái chung của cả phòng, gửi kèm tín hiệu cả phòng (session.started, question.opened, session.ended) để
 * máy khách đổi màn ngay khi nhận tín hiệu, không chờ một lượt gọi lại REST (ADR-0016).
 *
 * Chỉ gồm thứ mọi kết nối trong phòng đều được thấy đúng lúc đó qua GET …/participants/me: trạng thái phiên, câu vừa
 * mở ở dạng người chơi và mốc khoá câu. Không bao giờ có đáp án đúng, đúng sai, điểm, hạng, lựa chọn hay thông tin
 * của người khác (RB-16, RB-29, RISK-04): máy chủ dựng `question` bằng đúng mapper của REST (toQuestionForPlayer).
 */
export interface LiveSignalState {
  status: LiveSessionStatus;
  /**
   * Câu vừa mở cho cả phòng, không có đáp án (RB-16). Chế độ giáo viên: câu chung. Chế độ tự động: chỉ có ở
   * session.started (mọi người cùng bắt đầu câu 0 một mốc, RB-38); sau đó mỗi người một nhịp nên không có tín hiệu
   * cả phòng. null khi phiên đã kết thúc.
   */
  question: AnyQuestionForPlayer | null;
  /** Mốc khoá câu theo giờ máy chủ (RB-26); null khi không có câu. */
  questionEndsAt: IsoDate | null;
}

/** Số người chưa bị loại đã trả lời câu `questionIndex`, gửi kèm answer.received (chỉ chủ phiên nhận). */
export interface LiveSignalAnswered {
  questionIndex: number;
  count: number;
}

/**
 * Payload của sự kiện `live.changed`. REST vẫn là nguồn sự thật: `state` và `answered` chỉ là bản sao sớm của thứ
 * người nhận đằng nào cũng đọc được qua REST ngay sau đó (ADR-0016, bổ sung ADR-0003 mục 2). Máy khách không hiểu hai
 * trường này thì bỏ qua và gọi lại REST như trước.
 */
export interface LiveSignal {
  sessionId: Id;
  reason: LiveSignalReason;
  /**
   * Giờ máy chủ lúc phát, luôn sau lúc thay đổi đã ghi xong. So với serverTime của phản hồi REST để biết bên nào mới
   * hơn: phản hồi REST có serverTime cũ hơn tín hiệu đã áp thì bỏ.
   */
  serverTime: IsoDate;
  /** Chỉ có ở session.started, question.opened, session.ended. */
  state?: LiveSignalState;
  /** Chỉ có ở answer.received của chế độ giáo viên chuyển câu; chỉ phòng của chủ phiên nhận. */
  answered?: LiveSignalAnswered;
}

// ---------- Điểm theo tốc độ (BRD v1.0 RB-110, Q16) ----------

/** Câu đúng trả lời ở giây cuối vẫn được tỷ lệ này của POINTS_PER_CORRECT (RB-110). */
export const SPEED_SCORING_MIN_RATIO = 0.5;

/**
 * Điểm của một câu đúng khi phiên bật điểm tốc độ: round(basePoints × (1 − 0,5 × t / T)), t kẹp trong [0, T].
 * t tính từ lúc máy chủ mở câu cho người đó tới lúc máy chủ nhận đáp án đầu tiên (RB-110). Câu sai, trống hay không
 * chấm vẫn 0 điểm, hàm này không áp dụng.
 * @example speedPoints(6000, 30) → 90; speedPoints(30000, 30) → 50; speedPoints(0, 30) → 100
 */
export function speedPoints(
  elapsedMs: number,
  questionDurationSeconds: number,
  basePoints = 100,
): number {
  const total = questionDurationSeconds * 1000;
  if (!(total > 0)) return basePoints;
  const t = Math.min(Math.max(elapsedMs, 0), total);
  return Math.round(basePoints * (1 - SPEED_SCORING_MIN_RATIO * (t / total)));
}
