import type {
  AnswerValue,
  AntiCheatSettings,
  AnyQuestionSnapshot,
  AttemptCloseReason,
  AttemptStatus,
  AttemptViolationType,
  ViolationCounts,
} from '@classail/contracts';
import type {
  ClassAccessRef,
  ClassMemberRef,
} from '../../common/access/org-access';
import type {
  Account,
  Assignment,
  AssignmentRecipient,
  AssignmentStatus,
  Attempt,
  AttemptAnswer,
  ClassMember,
  Classroom,
  Question,
  Quiz,
  OrgMember,
} from '../../generated/prisma/client';

/** Nhóm của bài: tên để hiển thị, orgId để xét chỗ chứa bị khoá, Chủ nhóm và các Admin để xét quyền (RB-143). */
export type AssignmentClassroom = Pick<
  Classroom,
  'name' | 'orgId' | 'ownerId'
> & { members: ClassMemberRef[] };

/** Vai trò của một tài khoản trong nhóm và lần đổi vai trò gần nhất (RB-142); có cả với người đã rời. */
export type ClassMembership = Pick<ClassMember, 'role' | 'roleSetAt'>;

/** Bài giao kèm nhóm (null khi giao bằng link). */
export type AssignmentRecord = Assignment & {
  classroom: AssignmentClassroom | null;
  /** Người giao, chỉ nạp ở danh sách và màn theo dõi. */
  owner?: Pick<Account, 'name'>;
  tournamentRound?: { tournamentId: string } | null;
};

/**
 * Một dòng danh sách T-10. `_count.recipients`: số người được giao;
 * `_count.attempts`: số lượt đã chốt (SUBMITTED hoặc AUTO_CLOSED, RB-30), đếm bằng _count có where.
 */
export type AssignmentListItem = AssignmentRecord & {
  _count: { recipients: number; attempts: number };
};

/** Lượt làm kèm các câu trả lời đã lưu (mỗi câu tối đa một dòng). */
export type AttemptWithAnswers = Attempt & { answers: AttemptAnswer[] };

/**
 * Lượt làm cho màn theo dõi T-08: không tải câu trả lời, chỉ đếm câu đã trả lời (`_count.answers`: choice khác null
 * hoặc response khác null, đếm bằng _count có where). Điểm không tính ở màn này (RB-16).
 */
export type AttemptProgress = Attempt & {
  _count: { answers: number };
  /** Số vi phạm theo từng loại (chỉ tải khi bài bật chống gian lận, RB-108). */
  violations?: ViolationCounts;
};

/** Bài giao kèm danh sách được giao và mọi lượt làm, cho màn theo dõi T-08 (RB-30). */
export type AssignmentWithProgress = AssignmentRecord & {
  recipients: AssignmentRecipientProgress[];
  attempts: AttemptProgress[];
};

export type AssignmentRecipientProgress = AssignmentRecipient & {
  account?: {
    memberships: Pick<OrgMember, 'orgId' | 'status'>[];
  };
};

/** Lượt làm kèm bài giao (bản chụp câu hỏi, trạng thái bài) cho S-04 đến S-07. */
export type AttemptWithAssignment = AttemptWithAnswers & {
  assignment: AssignmentRecord;
};

/** Câu trả lời cho một câu trong bài giao kèm trạng thái lượt (để đếm lượt tăng điểm khi chấm lại, RB-104). */
export interface AssignmentQuestionAnswer {
  accountId: string;
  attemptStatus: AttemptStatus;
  choice: number | null;
  response: AttemptAnswer['response'];
}

/** Câu trả lời đã lưu, chỉ các cột cần để chấm (toAnswerArray, scoreAnswers). */
export type StoredAttemptAnswer = Pick<
  AttemptAnswer,
  'questionIndex' | 'choice' | 'response'
>;

/**
 * Lượt của tôi trên thẻ S-01. `answeredCount` đếm ở database (choice khác null hoặc response khác null);
 * `answers` chỉ tải khi bài đã CLOSED để tính correctCount (RB-16), bài còn OPEN là null.
 */
export type MyAttemptItem = Pick<Attempt, 'id' | 'status'> & {
  answeredCount: number;
  answers: StoredAttemptAnswer[] | null;
};

/**
 * Một dòng S-01: bài có tôi trong danh sách được giao, `attempts` chỉ gồm lượt của tôi (0 hoặc 1 phần tử).
 * Không tải bản chụp câu hỏi cho mọi bài (mỗi bản chụp có thể hàng chục KB): `questionCount` đếm ở database;
 * `questions` chỉ có khi bài CLOSED và có lượt của tôi (để chấm), còn lại null.
 */
export type MyAssignmentItem = Pick<
  Assignment,
  | 'id'
  | 'title'
  | 'classId'
  | 'status'
  | 'openedAt'
  | 'timeLimitMinutes'
  | 'antiCheat'
> & {
  classroom: Pick<Classroom, 'name' | 'orgId'> | null;
  questionCount: number;
  questions: Assignment['questions'] | null;
  attempts: MyAttemptItem[];
  /** Vai trò của tôi trong nhóm của bài; thiếu khi giao bằng link hoặc chưa từng vào nhóm. */
  membership?: ClassMembership;
};

/** Quiz nguồn để kiểm tra và chụp nội dung khi giao bài (RB-03, RB-04); câu hỏi sắp theo position. */
export type QuizForSnapshot = Pick<
  Quiz,
  'id' | 'ownerId' | 'title' | 'status'
> & {
  questions: Question[];
};

/** Lớp đích khi giao bài, kèm thành viên còn trong lớp (removedAt null) và tên tài khoản của họ. */
export type ClassWithRoster = Pick<
  Classroom,
  'id' | 'orgId' | 'ownerId' | 'name' | 'archivedAt'
> & {
  members: (ClassMemberRef & {
    account: Pick<Account, 'name'>;
  })[];
};

/** Một người trong danh sách được giao, chụp tên lúc giao (RB-22, RB-23). */
export interface RecipientData {
  accountId: string;
  name: string;
}

export interface NewAssignment {
  ownerId: string;
  quizId: string;
  /** null: giao bằng link. */
  classId: string | null;
  title: string;
  /** Bản chụp câu hỏi lúc giao (RB-04), lưu vào cột Json questions. */
  questions: AnyQuestionSnapshot[];
  /** Danh sách được giao chốt lúc giao; rỗng khi giao bằng link. */
  recipients: RecipientData[];
  /** null: không giới hạn. */
  timeLimitMinutes: number | null;
  antiCheat: AntiCheatSettings | null;
  openedAt: Date;
}

export interface AssignmentListFilter {
  /** Người gọi. */
  ownerId: string;
  /** true: mọi bài của nhóm `classId`, không chỉ bài của người gọi (Chủ nhóm, Admin; RB-143). */
  wholeClass: boolean;
  classId?: string;
  status?: AssignmentStatus;
  q?: string;
  skip: number;
  take: number;
  orderBy: Partial<Record<'openedAt' | 'title', 'asc' | 'desc'>>;
}

export interface NewAttempt {
  assignmentId: string;
  accountId: string;
  /** Tên chụp vào danh sách được giao; chỉ dùng khi addRecipient. */
  name: string;
  /** true với bài giao bằng link: thêm người gọi vào danh sách được giao trong cùng giao dịch. */
  addRecipient: boolean;
  startedAt: Date;
  /** Hạn tính từ startedAt; null khi bài không giới hạn. */
  deadlineAt: Date | null;
}

export interface SavedAnswer {
  version: number;
  savedAt: Date;
}

/** Token để Nest tiêm cài đặt (AssignmentsPrismaRepository) vào service. */
export const ASSIGNMENTS_REPOSITORY = Symbol('ASSIGNMENTS_REPOSITORY');

/**
 * Truy cập dữ liệu bài giao, danh sách được giao, lượt làm. Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không quyết định nghiệp vụ (quyền, trạng thái) — việc đó ở service và policy. Các hàm ghi có điều kiện
 * (closeWithAttempts, startAttempt, saveAnswerIfVersion, submitIfInProgress) là chỗ giữ RB-20 khi ghi trùng lúc.
 */
export interface AssignmentsRepository {
  /** Quiz nguồn kèm câu hỏi theo position, để kiểm tra chủ sở hữu, trạng thái và chụp nội dung. */
  findQuizForSnapshot(quizId: string): Promise<QuizForSnapshot | null>;

  /** Lớp đích kèm thành viên còn trong lớp (removedAt null). */
  findClassWithRoster(classId: string): Promise<ClassWithRoster | null>;

  /** Chủ nhóm và các Admin của nhóm, để xét quyền xem cả nhóm. */
  findClassAccess(classId: string): Promise<ClassAccessRef | null>;

  /** Dòng thành viên của một tài khoản, kể cả đã rời; null khi chưa từng vào nhóm. */
  findMembership(
    classId: string,
    accountId: string,
  ): Promise<ClassMembership | null>;

  /** Trong một giao dịch: tạo bài giao (bản chụp câu hỏi) và danh sách được giao. */
  create(data: NewAssignment): Promise<AssignmentWithProgress>;

  /**
   * Bài của người gọi, hoặc mọi bài của nhóm khi `wholeClass`; có lọc, phân trang, đếm tổng. Bài của nhóm mà người gọi
   * không còn là Admin thì không có trong danh sách (RB-143).
   */
  listByOwner(
    filter: AssignmentListFilter,
  ): Promise<{ items: AssignmentListItem[]; total: number }>;

  /** Bài giao kèm lớp, không kèm lượt làm. */
  findById(id: string): Promise<AssignmentRecord | null>;

  /** Bài giao kèm danh sách được giao và mọi lượt làm (chỉ đếm câu đã trả lời, không tải câu trả lời). */
  findWithProgress(id: string): Promise<AssignmentWithProgress | null>;

  /**
   * Trong một giao dịch: OPEN → CLOSED (closedAt = at) và chốt mọi lượt IN_PROGRESS thành AUTO_CLOSED (RB-15).
   * Trả null khi bài không còn OPEN (một yêu cầu đóng khác vừa thắng, RB-20).
   */
  closeWithAttempts(
    assignmentId: string,
    at: Date,
  ): Promise<AssignmentWithProgress | null>;

  /**
   * Bài có `accountId` trong danh sách được giao, kèm lượt của chính người đó. Tải nhẹ: số câu và số câu đã trả
   * lời đếm ở database; bản chụp và câu trả lời chỉ tải cho bài CLOSED có lượt (xem MyAssignmentItem).
   */
  listForRecipient(accountId: string): Promise<MyAssignmentItem[]>;

  /** Dòng danh sách được giao của một tài khoản trong một bài, nếu có. */
  findRecipient(
    assignmentId: string,
    accountId: string,
  ): Promise<AssignmentRecipientProgress | null>;

  /** Lượt của một tài khoản trong một bài (tối đa một, RB-11). */
  findAttemptOf(
    assignmentId: string,
    accountId: string,
  ): Promise<AttemptWithAnswers | null>;

  /**
   * Trong một giao dịch có khoá dòng bài giao: tạo lượt IN_PROGRESS (và dòng danh sách được giao nếu addRecipient).
   * Trùng khoá (assignmentId, accountId) thì trả lượt đã có (RB-11). Trả null khi bài không còn OPEN (RB-20).
   * Người gọi vừa được đặt Admin thì ném NOT_A_RECIPIENT (RB-142).
   */
  startAttempt(data: NewAttempt): Promise<AttemptWithAnswers | null>;

  /** Lượt làm kèm câu trả lời và bài giao. */
  findAttemptById(attemptId: string): Promise<AttemptWithAssignment | null>;

  /**
   * Ghi một câu trả lời nếu lượt còn IN_PROGRESS và version trên database bằng `expectedVersion`, rồi tăng version.
   * `choice` ghi đè cột choice (null là bỏ chọn). `response`: undefined (thiếu) là không đụng cột response; null là
   * xoá câu trả lời đã lưu (ghi NULL); có giá trị là ghi đè (RB-13). Trả null khi không khớp (thiết bị khác vừa
   * lưu, vừa nộp hoặc bài vừa đóng; RB-13, RB-20).
   */
  saveAnswerIfVersion(
    attemptId: string,
    questionIndex: number,
    choice: number | null,
    expectedVersion: number,
    at: Date,
    response?: AnswerValue | null,
  ): Promise<SavedAnswer | null>;

  /** Ghi câu đang xem của lượt còn IN_PROGRESS; không đổi version. */
  setCurrentIndex(attemptId: string, currentIndex: number): Promise<void>;

  /** IN_PROGRESS → SUBMITTED có điều kiện (submittedAt = at), tăng version; null nếu lượt không còn IN_PROGRESS. */
  submitIfInProgress(
    attemptId: string,
    at: Date,
  ): Promise<AttemptWithAssignment | null>;

  /**
   * Sửa cài đặt bài đã giao (RB-105): đổi `title` nếu có; `reopen` thì CLOSED → OPEN có điều kiện và đặt closedAt null.
   * Lượt đã chốt giữ nguyên. Trả bài kèm tiến độ sau khi ghi; null khi `reopen` mà bài không còn CLOSED (RB-20).
   */
  updateSettings(
    assignmentId: string,
    data: { title?: string; reopen: boolean },
  ): Promise<AssignmentWithProgress | null>;

  /**
   * Sửa bản chụp câu hỏi của bài (thêm đáp án chấp nhận cho một câu FILL_IN, RB-104). Trong một giao dịch: khoá dòng
   * bài giao (SELECT … FOR UPDATE), đọc bản chụp, gọi `mutate` (service kiểm tra và thêm đáp án; ném AppError thì huỷ
   * giao dịch), ghi kết quả; trả bản chụp mới. Khoá để hai lần thêm đồng thời không mất đáp án của nhau. Không đụng
   * quiz gốc hay câu trả lời: điểm bài giao tính lúc đọc từ bản chụp (scoreAnswers) nên đọc lại là đã chấm lại.
   */
  updateSnapshot(
    assignmentId: string,
    mutate: (questions: AnyQuestionSnapshot[]) => AnyQuestionSnapshot[],
  ): Promise<AnyQuestionSnapshot[]>;

  /** Câu trả lời của mọi lượt cho một câu trong bài giao (để đếm lượt đổi từ sai sang đúng khi chấm lại, RB-104). */
  listQuestionAnswers(
    assignmentId: string,
    questionIndex: number,
  ): Promise<AssignmentQuestionAnswer[]>;

  /**
   * Chốt lượt hết giờ (RB-109): IN_PROGRESS → AUTO_CLOSED, closeReason TIME_UP, closedAt = deadlineAt (không phải `at`,
   * để giờ chốt đúng hạn dù chốt muộn), version + 1, có điều kiện deadlineAt ≤ at. Trả lượt sau khi ghi; null khi lượt
   * không còn IN_PROGRESS hay chưa tới hạn.
   */
  closeAttemptIfExpired(
    attemptId: string,
    at: Date,
  ): Promise<AttemptWithAssignment | null>;

  /**
   * Ghi một vi phạm (RB-108) trong giao dịch có khoá dòng lượt (SELECT … FOR UPDATE): bỏ qua khi eventId đã có; tính
   * counted theo `isCounted(lastCountedSameTypeAt)` do service truyền; counted thì tăng violation_count; vượt
   * `maxViolations` thì chốt lượt AUTO_CLOSED, closeReason VIOLATIONS. Trả trạng thái lượt sau khi ghi.
   */
  recordViolation(data: {
    attemptId: string;
    eventId: string;
    type: AttemptViolationType;
    occurredAt: Date;
    clientAt: Date | null;
    maxViolations: number | null;
    isCounted: (lastCountedSameTypeAt: Date | null) => boolean;
  }): Promise<{
    duplicate: boolean;
    counted: boolean;
    violationCount: number;
    status: AttemptStatus;
    closeReason: AttemptCloseReason | null;
  }>;
}
