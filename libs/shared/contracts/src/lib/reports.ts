// Nhóm báo cáo (SCRUM-95). Điểm và hạng tính ở máy chủ (RB-17, RB-18, RB-28).
import type { Id, IsoDate } from './http';
import type {
  AssignmentStatus,
  CompletionStatus,
  LiveAdvanceMode,
  LiveSessionStatus,
} from './statuses';
import type { AvatarInput } from './live';
import type { AssignmentDue } from './assignments';
import type {
  AnswerGrade,
  QuestionImage,
  QuestionType,
} from './question-types';

export const ACTIVITY_TYPES = ['LIVE', 'ASSIGNMENT'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface ActivityQuery {
  type?: ActivityType;
  /** Chỉ hoạt động của nhóm (lớp) này: tab Bài tập của trang nhóm (RB-149). */
  classId?: Id;
  page?: number;
  pageSize?: number;
}

/** GET /activities (T-10). Hạn nộp chỉ có ở bài giao. */
export interface ActivityView extends AssignmentDue {
  id: Id;
  type: ActivityType;
  title: string;
  className: string | null;
  /** Live: WAITING/RUNNING/ENDED. Bài giao: OPEN/CLOSED. */
  status: LiveSessionStatus | AssignmentStatus;
  /** Chỉ live: chế độ chuyển câu (BR-TEA-08). */
  advanceMode: LiveAdvanceMode | null;
  /** Live: số người tham gia. Bài giao: số lượt chốt. */
  participantCount: number;
  /** Chỉ bài giao: số người được giao (T-10 "x/y đã nộp"); live là null. */
  recipientCount: number | null;
  createdAt: IsoDate;
  endedAt: IsoDate | null;
  /** Người giao bài hoặc mở phiên; null khi là chính người gọi (nhóm đợt 2, RB-143). */
  assignedByName?: string | null;
}

/** Một dòng bảng xếp hạng; đồng điểm đồng hạng 1, 1, 3 (RB-28). */
export interface LeaderboardRow {
  rank: number;
  participantId: Id;
  /** Tên trùng đã có hậu tố (2), (3) (RB-29). */
  name: string;
  /** Chỉ ẩn trên màn chủ phiên khi bật hideAvatars (RB-42); người chơi giữ nhân vật. Thiếu dữ liệu thì null. */
  avatar: AvatarInput | null;
  score: number;
  correctCount: number;
}

/** GET /live-sessions/{id}/leaderboard: host thấy toàn bộ; người chơi thấy top 10 và hạng mình (RB-29). */
export interface LeaderboardView {
  sessionId: Id;
  /** Số câu có chấm điểm; chỉ có khi phiên chứa câu khảo sát hoặc trả lời mở. */
  gradedQuestionCount?: number;
  rows: LeaderboardRow[];
  me: LeaderboardRow | null;
  total: number;
}

export interface QuestionStat {
  index: number;
  text: string;
  type?: QuestionType;
  correctIndex?: number;
  /** Số người chọn từng lựa chọn A, B, C, D. */
  choiceCounts: [number, number, number, number];
  answeredCount: number;
  correctCount: number;
  /** Tỷ lệ đúng = đúng / mẫu số (RB-18, RB-30). */
  accuracy: number;
  answerDistribution?: { label: string; count: number; percentage: number }[];
  openEndedAnswers?: string[];
  grade?: AnswerGrade;
  /** Ảnh của câu và của từng lựa chọn trong bản chụp (RB-155). */
  image?: QuestionImage | null;
  optionImages?: (QuestionImage | null)[] | null;
  /** Giải thích của câu trong bản chụp (RB-103), báo cáo chỉ dành cho chủ hoạt động; thiếu hoặc null khi không có. */
  explanation?: string | null;
}

export interface ParticipantResultRow {
  studentLink?: {
    accountId: Id | null;
    studentId: string | null;
    status: 'MATCHED' | 'UNMATCHED' | 'IGNORED';
  };
  id: Id;
  /** Live: hạng theo điểm (RB-28). Bài giao: null. */
  rank: number | null;
  name: string;
  status: CompletionStatus | null;
  correctCount: number;
  /** Sai và bỏ trống tính riêng (RB-18). */
  wrongCount: number;
  blankCount: number;
  score: number;
  accuracy: number;
}

/**
 * GET /live-sessions/{id}/report, GET /assignments/{id}/report (T-09).
 * Chỉ chủ hoạt động, sau ENDED hoặc CLOSED; bài OPEN trả RESULT_NOT_PUBLISHED.
 */
export interface ActivityReport {
  activityId: Id;
  type: ActivityType;
  title: string;
  className: string | null;
  advanceMode: LiveAdvanceMode | null;
  questionCount: number;
  gradedQuestionCount?: number;
  /**
   * Bài giao: số lượt chốt; live: số người tham gia được tính.
   * Bằng 0 nghĩa là chưa có dữ liệu: UI không diễn giải accuracy = 0 như tỷ lệ đúng có mẫu số.
   */
  denominator: number;
  /** Chỉ bài giao: số người được giao; hoàn tất = denominator / recipientCount (RB-30, AC-12). */
  recipientCount: number | null;
  averageScore: number;
  averageAccuracy: number;
  participants: ParticipantResultRow[];
  questions: QuestionStat[];
  /** false: Admin xem báo cáo của người khác, không chấm lại được (nhóm đợt 2, RB-143). Thiếu thì là true. */
  canManage?: boolean;
  createdAt: IsoDate;
  endedAt: IsoDate | null;
}

/** GET /me/history (S-09) */
export interface HistoryItem {
  type: ActivityType;
  activityId: Id;
  title: string;
  className: string | null;
  /** null khi kết quả chưa công bố (RB-16). */
  score: number | null;
  correctCount: number | null;
  questionCount: number;
  /** Chỉ live: hạng của tôi và số người tham gia (S-09 "hạng x/y"). */
  rank: number | null;
  participantTotal: number | null;
  finishedAt: IsoDate | null;
  /** Bài giao: mở được trang kết quả. */
  attemptId: Id | null;
}

// ---------- Thêm đáp án chấp nhận cho câu điền rồi chấm lại (BRD v1.0 BR-25, RB-104) ----------

/**
 * POST /assignments/{id}/questions/{questionIndex}/accepted-answers,
 * POST /live-sessions/{id}/questions/{questionIndex}/accepted-answers.
 * Chỉ câu FILL_IN; chỉ thêm, không xoá đáp án (điểm chỉ tăng). Sửa bản chụp của hoạt động, không sửa quiz gốc.
 */
export interface AddAcceptedAnswerRequest {
  /** 1 đến QUESTION_LIMITS.fillInAnswers.maxLength ký tự sau khi trim. */
  answer: string;
}

export interface AcceptedAnswerRegradeResult {
  activityId: Id;
  type: ActivityType;
  questionIndex: number;
  /** Đáp án chấp nhận của câu sau khi thêm. */
  acceptedAnswers: string[];
  /** Số bài làm (lượt đã chốt của bài giao, người tham gia live) vừa được tăng điểm. */
  changedCount: number;
}
