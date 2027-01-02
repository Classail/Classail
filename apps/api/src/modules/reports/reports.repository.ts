import type { ActivityType, ViolationCounts } from '@classail/contracts';
import type { ClassAccessRef } from '../../common/access/org-access';
import type {
  Account,
  Assignment,
  AssignmentRecipient,
  Attempt,
  AttemptAnswer,
  Classroom,
  LiveAnswer,
  LiveParticipant,
  LiveSession,
  Quiz,
} from '../../generated/prisma/client';

// Mô-đun reports chỉ đọc: các kiểu dưới đây là "read model" ghép từ bảng live và bảng bài giao.
// Không lấy email ở bất kỳ quan hệ nào (RB-29); tên người lấy từ LiveParticipant.name, AssignmentRecipient.name, Account.name.

/** Một dòng T-10 kiểu live: kèm tên quiz, tên lớp và số người chưa bị mời ra (kickedAt null). */
export type LiveActivityRecord = LiveSession & {
  quiz: Pick<Quiz, 'title'>;
  classroom: Pick<Classroom, 'name'> | null;
  /** Người mở phiên (RB-143). */
  owner?: Pick<Account, 'name'>;
  _count: { participants: number };
};

/** Một dòng T-10 kiểu bài giao: kèm tên lớp và số lượt đã chốt (SUBMITTED, AUTO_CLOSED, RB-30). */
export type AssignmentActivityRecord = Assignment & {
  classroom: Pick<Classroom, 'name'> | null;
  /** Người giao bài (RB-143). */
  owner?: Pick<Account, 'name'>;
  _count: { attempts: number };
};

/** Một dòng danh sách hoạt động; live và bài giao nằm ở hai bảng nên gắn nhãn `type`. */
export type ActivityRecord =
  | { type: 'LIVE'; live: LiveActivityRecord }
  | { type: 'ASSIGNMENT'; assignment: AssignmentActivityRecord };

export interface ActivityListFilter {
  /** Người gọi. */
  ownerId: string;
  type?: ActivityType;
  /**
   * Mọi hoạt động của lớp này, khi người gọi là Chủ nhóm hoặc Admin (RB-143); không phải thì danh sách rỗng (RB-19).
   * Không truyền: chỉ hoạt động của người gọi, trừ hoạt động ở nhóm họ không còn là Chủ nhóm hay Admin.
   */
  classId?: string;
  /** Tìm theo tên bản chụp: LiveSession.title hoặc Assignment.title (RB-04). */
  q?: string;
  skip: number;
  take: number;
}

/** Người tham gia live kèm các đáp án đã gửi (một đáp án mỗi câu, RB-09). */
export type LiveParticipantWithAnswers = LiveParticipant & {
  answers: LiveAnswer[];
};

/** Phiên live đủ dữ liệu cho leaderboard và báo cáo: tên quiz, tên lớp, mọi người tham gia (cả người bị mời ra) kèm đáp án. */
export type LiveSessionWithResults = LiveSession & {
  quiz: Pick<Quiz, 'title'>;
  classroom: (Pick<Classroom, 'name' | 'orgId'> & ClassAccessRef) | null;
  participants: LiveParticipantWithAnswers[];
};

/** Lượt làm kèm đáp án đã lưu. */
export type AttemptWithAnswers = Attempt & {
  answers: AttemptAnswer[];
  /** Số vi phạm theo loại (chỉ tải khi bài bật chống gian lận, RB-108). */
  violations?: ViolationCounts;
};

/** Bài giao đủ dữ liệu cho báo cáo: tên lớp, danh sách được giao, mọi lượt làm kèm đáp án và tên tài khoản. */
export type AssignmentWithResults = Assignment & {
  classroom: (Pick<Classroom, 'name' | 'orgId'> & ClassAccessRef) | null;
  recipients: AssignmentRecipient[];
  attempts: (AttemptWithAnswers & { account: Pick<Account, 'name'> })[];
};

/** Lịch sử, dòng bài giao: lượt làm của tôi kèm đáp án, bài giao (bản chụp câu hỏi, trạng thái) và tên lớp. */
export type HistoryAttemptRecord = AttemptWithAnswers & {
  assignment: Pick<
    Assignment,
    'id' | 'title' | 'questions' | 'status' | 'closedAt'
  > & {
    classroom: Pick<Classroom, 'name'> | null;
  };
};

/** Lịch sử, dòng live: lần tham gia của tôi kèm đáp án, phiên (bản chụp tên và câu hỏi), tên quiz nguồn và tên lớp. */
export type HistoryLiveRecord = LiveParticipantWithAnswers & {
  session: Pick<
    LiveSession,
    'id' | 'title' | 'questions' | 'status' | 'endedAt'
  > & {
    speedScoring?: boolean;
    quiz: Pick<Quiz, 'title'>;
    classroom: Pick<Classroom, 'name'> | null;
  };
};

/** Một dòng lịch sử S-09, gắn nhãn `type` như ActivityRecord. */
export type HistoryRecord =
  | { type: 'ASSIGNMENT'; attempt: HistoryAttemptRecord }
  | { type: 'LIVE'; participation: HistoryLiveRecord };

export interface HistoryFilter {
  accountId: string;
  skip: number;
  take: number;
}

/** Token để Nest tiêm cài đặt (ReportsPrismaRepository) vào service. */
export const REPORTS_REPOSITORY = Symbol('REPORTS_REPOSITORY');

/**
 * Truy cập dữ liệu báo cáo (chỉ đọc). Service chỉ biết interface này; test thay bằng đối tượng giả.
 * Repository không tính điểm, không xếp hạng, không quyết định quyền — việc đó ở service (Scorer) và policy.
 */
export interface ReportsRepository {
  /** Live và bài giao của một chủ sở hữu, trộn chung, mới nhất trước (live theo createdAt, bài giao theo openedAt). */
  listActivitiesByOwner(
    filter: ActivityListFilter,
  ): Promise<{ items: ActivityRecord[]; total: number }>;

  /** Phiên live kèm tên quiz, tên lớp, mọi người tham gia (cả người bị mời ra) và đáp án của họ. */
  findLiveWithResults(
    sessionId: string,
  ): Promise<LiveSessionWithResults | null>;

  /** Bài giao kèm tên lớp, danh sách được giao, mọi lượt làm kèm đáp án và tên tài khoản. */
  findAssignmentWithResults(
    assignmentId: string,
  ): Promise<AssignmentWithResults | null>;

  /** Lượt làm bài giao và live đã kết thúc có tham gia bằng tài khoản này, mới nhất trước. */
  listHistoryByAccount(
    filter: HistoryFilter,
  ): Promise<{ items: HistoryRecord[]; total: number }>;
}
