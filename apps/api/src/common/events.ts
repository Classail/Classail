// Domain event giữa các mô-đun (@nestjs/event-emitter). Mô-đun phát sự kiện không gọi trực tiếp mô-đun nghe.
// Phát: this.events.emit(EVENTS.invitationCreated, payload). Nghe: @OnEvent(EVENTS.invitationCreated) trong service.
import type {
  AuditAction,
  Id,
  LiveSignalReason,
  OrgRole,
} from '@classail/contracts';

export const EVENTS = {
  /** organizations, classes phát; notifications tạo thông báo (TH1), organizations nhờ Supabase gửi email kích hoạt (TH2, RB-95). */
  invitationCreated: 'invitation.created',
  /** assignments phát khi đóng bài; notifications báo kết quả cho người học. */
  assignmentClosed: 'assignment.closed',
  /** live phát mỗi khi trạng thái phiên đổi; live.gateway.ts (SCRUM-99, ADR-0003) đẩy tín hiệu cho trình duyệt. */
  liveChanged: 'live.changed',
  /** Mọi mô-đun phát sau thao tác quan trọng (RB-69); infrastructure/audit/audit.listener.ts ghi audit_logs (F38). */
  auditAction: 'audit.action',
  /** essay-exams phát khi chạm hạn mức chi phí AI (RB-81); notifications báo chủ bài. */
  essayAiBudgetReached: 'essay.ai-budget-reached',
  /** classes phát khi thêm sinh viên đã có tài khoản vào lớp (nhập danh sách); notifications báo người đó (RB-56, RB-95). */
  classMemberAdded: 'class.member-added',
  /** assignments, live phát sau khi thêm đáp án chấp nhận và chấm lại; notifications báo người có điểm tăng (RB-104). */
  activityRegraded: 'activity.regraded',
} as const;

export interface InvitationCreatedEvent {
  memberId: Id;
  orgId: Id;
  /** Tên tổ chức; sinh viên nhập vào lớp trong không gian cá nhân thì là tên lớp (RB-122). */
  orgName: string;
  email: string;
  role: OrgRole;
  /** null ở TH2 (tài khoản chưa kích hoạt): chưa tạo thông báo trong ứng dụng, chỉ gửi email kích hoạt qua Supabase. */
  accountId: Id | null;
  invitedByName: string;
  /** Chỉ có ở TH2: token gốc để ghép liên kết kích hoạt trong email. */
  activationToken: string | null;
}

export interface ClassMemberAddedEvent {
  /** Tài khoản đã có (đã kích hoạt) vừa được thêm vào lớp. */
  recipientIds: Id[];
  classId: Id;
  className: string;
  /** null khi lớp nằm trong không gian cá nhân của chủ lớp (RB-122). */
  orgName: string | null;
  teacherName: string;
}

export interface AssignmentClosedEvent {
  assignmentId: Id;
  title: string;
  recipientIds: Id[];
}

/** Chấm lại sau khi thêm đáp án chấp nhận cho câu điền (RB-104). Không kèm đáp án hay điểm. */
export interface ActivityRegradedEvent {
  type: 'LIVE' | 'ASSIGNMENT';
  activityId: Id;
  title: string;
  /** Tài khoản có điểm vừa tăng và đã được công bố kết quả; khách live không có tài khoản thì không có ở đây. */
  recipientIds: Id[];
}

export interface LiveChangedEvent {
  sessionId: Id;
  /** Danh sách và người nhận từng lý do: LIVE_SIGNAL_REASONS ở @classail/contracts, bảng ở ADR-0003. */
  reason: LiveSignalReason;
  /** Chỉ có ở participant.left khi chủ phiên loại một người: Gateway báo riêng người đó rồi ngắt kết nối (RB-41). */
  participantId?: Id;
}

/** Phát sau khi thao tác đã ghi thành công vào database, không phát khi thao tác lỗi. Không kèm email, tên, đáp án. */
export interface AuditActionEvent {
  /** Người thực hiện; null khi hệ thống tự làm (ví dụ tự kết thúc live) hoặc script vận hành. */
  actorId: Id | null;
  action: AuditAction;
  /** Đối tượng chính: quiz, lớp, bài giao, phiên live, thành viên, tài khoản. */
  targetId: Id | null;
  orgId: Id | null;
}

/** Hàng đợi gợi ý điểm dừng gọi AI vì chạm hạn mức; mỗi bài báo tối đa một lần mỗi tháng (giờ Việt Nam). */
export interface EssayAiBudgetReachedEvent {
  /** Chủ bài tự luận. */
  accountId: Id;
  examId: Id;
  examTitle: string;
  /** EXAM: hạn mức của bài; MONTH: hạn mức chung của tháng. */
  scope: 'EXAM' | 'MONTH';
}
