// Nhóm: vai trò, Công khai và Riêng tư, bảng tin, báo cáo (BRD v1.0 mục 7.12, ADR-0017). Tên kỹ thuật vẫn là class.
// Khung cho đợt 2 đến 4: endpoint tương ứng ở docs/backend/groups.md.
import type { AssignmentDue } from './assignments';
import type { AvatarView } from './accounts';
import type { ClassKind } from './classes';
import type { Id, IsoDate } from './http';
import type { QuizReportReason } from './quizzes';
import type {
  AssignmentStatus,
  CompletionStatus,
  LiveSessionStatus,
} from './statuses';

// ---------- Vai trò (đợt 2, RB-142, RB-143) ----------

/** Vai trò lưu ở thành viên. Chủ nhóm lấy từ chủ của lớp, không có dòng thành viên. */
export const CLASS_MEMBER_ROLES = ['ADMIN', 'MEMBER'] as const;
export type ClassMemberRole = (typeof CLASS_MEMBER_ROLES)[number];

/** Vai trò của người gọi trong một nhóm; người ngoài là null. */
export type ClassRole = 'OWNER' | ClassMemberRole;

/** PUT /classes/{classId}/members/{accountId}/role: đặt hoặc thôi Admin, chỉ Chủ nhóm. */
export interface SetClassMemberRoleRequest {
  role: ClassMemberRole;
}

/** Chủ nhóm và Admin hiện cho thành viên và cho người ngoài nhóm Công khai. Không có email. */
export interface ClassStaffView {
  name: string;
  role: Exclude<ClassRole, 'MEMBER'>;
  avatar: AvatarView | null;
}

/** Chủ nhóm trong danh sách thành viên, chỉ trả cho Chủ nhóm và Admin. */
export interface ClassOwnerView {
  name: string;
  email: string;
  avatar: AvatarView | null;
}

// ---------- Công khai, Riêng tư, Cộng đồng (đợt 3, RB-144, RB-145) ----------

export const CLASS_PRIVACIES = ['PUBLIC', 'PRIVATE'] as const;
export type ClassPrivacy = (typeof CLASS_PRIVACIES)[number];

export const CLASS_DESCRIPTION_MAX_LENGTH = 500;
/** Lời nhắn khi xin vào nhóm (RB-144). */
export const CLASS_JOIN_MESSAGE_MAX_LENGTH = 200;
/** Bị từ chối thì gửi lại được sau khoảng này (RB-144). */
export const CLASS_JOIN_RETRY_HOURS = 24;

/** GET /public-classes */
export interface PublicClassQuery {
  /** Tìm theo tên, mô tả, tên Chủ nhóm. */
  q?: string;
  privacy?: ClassPrivacy;
  page?: number;
  pageSize?: number;
}

/** Quan hệ của người gọi với nhóm. Khách: mọi trường đều null. */
export interface ClassViewerState {
  role: ClassRole | null;
  /** Đang có yêu cầu chờ duyệt, gửi lúc này. */
  pendingSince: IsoDate | null;
  /** Vừa bị từ chối: gửi lại được từ lúc này. */
  retryAt: IsoDate | null;
  /** Đã báo cáo nhóm lúc này; mỗi người một lần mỗi nhóm (RB-148). */
  reportedAt: IsoDate | null;
}

/** GET /public-classes: một nhóm trong Cộng đồng. Chỉ gồm các trường người ngoài được thấy (RB-145). */
export interface PublicClassSummary {
  id: Id;
  name: string;
  description: string;
  kind: ClassKind;
  privacy: ClassPrivacy;
  ownerName: string;
  memberCount: number;
  viewer: ClassViewerState;
}

/** GET /public-classes/{classId}: trang giới thiệu nhóm. */
export interface PublicClassDetail extends PublicClassSummary {
  /** Chỉ có ở nhóm Công khai; nhóm Riêng tư là null, không cho biết có hay không có Admin. */
  staff: ClassStaffView[] | null;
}

/** GET /public-classes/{classId}/assignments, chỉ nhóm Công khai. Không có câu hỏi, đáp án, điểm hay tên người làm. */
export interface PublicClassAssignment {
  id: Id;
  title: string;
  status: AssignmentStatus;
  questionCount: number;
  timeLimitMinutes: number | null;
  submittedCount: number;
  openedAt: IsoDate;
  closedAt: IsoDate | null;
}

/** POST /public-classes/{classId}/join: Tham gia hoặc Xin vào nhóm, máy chủ quyết định theo loại nhóm lúc nhận. */
export interface JoinClassRequest {
  /** Chỉ dùng khi phải chờ duyệt, tối đa CLASS_JOIN_MESSAGE_MAX_LENGTH ký tự sau khi trim. */
  message?: string;
}

export interface JoinClassResponse {
  /** JOINED: đã là thành viên. PENDING: chờ Chủ nhóm hoặc Admin duyệt. */
  outcome: 'JOINED' | 'PENDING';
  viewer: ClassViewerState;
}

/** GET /classes/{classId}/join-requests: yêu cầu đang chờ, cũ nhất trước, cho Chủ nhóm và Admin. */
export interface ClassJoinRequestView {
  id: Id;
  name: string;
  email: string;
  avatar: AvatarView | null;
  message: string | null;
  requestedAt: IsoDate;
}

/** POST /classes/{classId}/join-requests/approve-all */
export interface ApproveAllJoinRequestsResponse {
  approvedCount: number;
  /** Còn chờ vì nhóm hết chỗ theo gói của Chủ nhóm (RB-125). */
  remainingCount: number;
}

// ---------- Báo cáo và ẩn nhóm (đợt 3, RB-148) ----------

/** POST /public-classes/{classId}/reports: cùng lý do và ghi chú với báo cáo quiz (RB-67). */
export interface ReportClassRequest {
  reason: QuizReportReason;
  /** Tuỳ chọn, tối đa QUIZ_REPORT_NOTE_MAX_LENGTH ký tự sau khi trim. */
  note?: string;
}

export interface ClassReportReceipt {
  reportedAt: IsoDate;
}

/** GET /platform-admin/class-report-queue */
export interface ClassReportQueueQuery {
  /** Vắng: nhóm có báo cáo chưa xử lý, nhiều báo cáo trước. true: nhóm đang bị ẩn, vừa ẩn trước. */
  hidden?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ClassReportQueueItem {
  classId: Id;
  className: string;
  ownerName: string;
  privacy: ClassPrivacy;
  memberCount: number;
  hiddenAt: IsoDate | null;
  /** Lý do ẩn đã gửi Chủ nhóm; null khi nhóm không bị ẩn. */
  hiddenReason: string | null;
  /** 0 ở nhóm đang bị ẩn: ẩn đã đóng mọi báo cáo. */
  openReports: number;
  /** Số báo cáo chưa xử lý theo lý do. */
  reasons: Partial<Record<QuizReportReason, number>>;
  /** Báo cáo gần nhất, kể cả đã xử lý; null khi nhóm chưa từng bị báo cáo. */
  lastReportedAt: IsoDate | null;
}

/** Một báo cáo nhóm; không có danh tính người báo cáo. */
export interface PlatformClassReportView {
  reason: QuizReportReason;
  note: string;
  createdAt: IsoDate;
  resolved: boolean;
}

/** Một quyết định của quản trị nền tảng với nhóm, lấy từ nhật ký thao tác (RB-69). */
export interface PlatformClassDecisionView {
  action: 'HIDE' | 'UNHIDE' | 'DISMISS_REPORTS';
  /** null khi tài khoản đã xoá. */
  decidedByName: string | null;
  decidedAt: IsoDate;
}

/** GET /platform-admin/classes/{classId}. Không có bài làm, điểm hay danh sách thành viên (RB-148). */
export interface PlatformClassView {
  id: Id;
  name: string;
  description: string;
  kind: ClassKind;
  privacy: ClassPrivacy;
  ownerName: string;
  memberCount: number;
  createdAt: IsoDate;
  hiddenAt: IsoDate | null;
  /** Lý do ẩn đã gửi Chủ nhóm; null khi nhóm không bị ẩn. */
  hiddenReason: string | null;
  /** Mới nhất trước. */
  reports: PlatformClassReportView[];
  /** Mới nhất trước. */
  decisions: PlatformClassDecisionView[];
}

// ---------- Bảng tin (đợt 4, RB-147) ----------

/** Thông báo và câu nhắn kèm khi giao bài, sau khi trim. */
export const CLASS_POST_MAX_LENGTH = 2000;

/** ANNOUNCEMENT do Chủ nhóm, Admin viết; ba loại còn lại hệ thống tự thêm. */
export const CLASS_POST_KINDS = [
  'ANNOUNCEMENT',
  'ASSIGNMENT',
  'LIVE',
  'RESULT',
] as const;
export type ClassPostKind = (typeof CLASS_POST_KINDS)[number];

/** Phần mọi người đọc được của một mục bảng tin, cả người ngoài nhóm Công khai. */
export interface PublicClassPostView {
  id: Id;
  kind: ClassPostKind;
  /** null khi tài khoản người viết đã xoá. */
  author: ClassPostAuthor | null;
  /** Nội dung thông báo hoặc câu nhắn kèm bài giao; null khi mục không có chữ. Chữ thuần, máy khách tự nhận liên kết. */
  text: string | null;
  createdAt: IsoDate;
  /** Có thì hiện nhãn "Đã sửa". */
  editedAt: IsoDate | null;
  /** Có ở ASSIGNMENT, RESULT của bài giao. Trạng thái đọc lúc trả về, không chép vào bảng tin. */
  assignment: ClassPostAssignment | null;
  /** Có ở LIVE, RESULT của phiên live. */
  live: ClassPostLive | null;
}

export interface ClassPostAuthor {
  name: string;
  /** Vai trò hiện tại; null khi người viết không còn quản lý nhóm. */
  role: Exclude<ClassRole, 'MEMBER'> | null;
  avatar: AvatarView | null;
}

export interface ClassPostAssignment extends AssignmentDue {
  id: Id;
  title: string;
  status: AssignmentStatus;
  questionCount: number;
  timeLimitMinutes: number | null;
  closedAt: IsoDate | null;
  /** Số người đã nộp, gồm lượt bị chốt khi đóng. */
  submittedCount: number;
}

/** Không có PIN: người ngoài cũng nhận kiểu này. */
export interface ClassPostLive {
  id: Id;
  title: string;
  status: LiveSessionStatus;
  participantCount: number;
  endedAt: IsoDate | null;
}

/** GET /classes/{classId}/posts: mục bảng tin cho người trong nhóm, mới nhất trước. */
export interface ClassPostView extends PublicClassPostView {
  /** Người viết thông báo, còn là Chủ nhóm hoặc Admin. */
  canEdit: boolean;
  /** Như canEdit, hoặc Chủ nhóm với thông báo của người khác. */
  canDelete: boolean;
  /** Người gọi là người giao bài hay mở phiên này: người mở phiên mới vào được màn điều khiển phòng. */
  isMine: boolean;
  /** Trạng thái làm bài của chính người gọi; null khi không được giao hoặc mục không gắn bài. */
  myAssignmentStatus: CompletionStatus | null;
  /** Số câu mình đã trả lời; null khi chưa bắt đầu hoặc không được giao. */
  myAnsweredCount: number | null;
  /** Điểm thang 10 của mình ở mục RESULT, sau khi công bố; null khi không có điểm. */
  myGrade10: number | null;
  /** Số người được giao, chỉ trả cho Chủ nhóm và Admin. */
  recipientCount: number | null;
  /** PIN để vào phòng, chỉ trả cho người trong nhóm khi phiên chưa kết thúc. */
  livePin: string | null;
}

/** POST /classes/{classId}/posts, PATCH /classes/{classId}/posts/{postId} */
export interface SaveClassPostRequest {
  /** 1 đến CLASS_POST_MAX_LENGTH ký tự sau khi trim. */
  text: string;
}
