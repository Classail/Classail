// Domain event giữa các mô-đun (@nestjs/event-emitter). Mô-đun phát sự kiện không gọi trực tiếp mô-đun nghe.
// Phát: this.events.emit(EVENTS.invitationCreated, payload). Nghe: @OnEvent(EVENTS.invitationCreated) trong service.
import type { Id, LiveSignalReason, OrgRole } from '@aquora/contracts';

export const EVENTS = {
  /** organizations phát; notifications tạo thông báo, organizations gửi email. */
  invitationCreated: 'invitation.created',
  /** assignments phát khi đóng bài; notifications báo kết quả cho người học. */
  assignmentClosed: 'assignment.closed',
  /** live phát mỗi khi trạng thái phiên đổi; Gateway Socket.IO (SCRUM-94, ADR-0003) đẩy tín hiệu cho trình duyệt. */
  liveChanged: 'live.changed',
} as const;

export interface InvitationCreatedEvent {
  memberId: Id;
  orgId: Id;
  orgName: string;
  email: string;
  role: OrgRole;
  /** null ở TH2 (tài khoản chưa kích hoạt): chưa tạo thông báo trong ứng dụng, chỉ gửi email. */
  accountId: Id | null;
  invitedByName: string;
  /** Chỉ có ở TH2: token gốc để ghép liên kết kích hoạt trong email. */
  activationToken: string | null;
}

export interface AssignmentClosedEvent {
  assignmentId: Id;
  title: string;
  recipientIds: Id[];
}

export interface LiveChangedEvent {
  sessionId: Id;
  /** Danh sách và người nhận từng lý do: LIVE_SIGNAL_REASONS ở @aquora/contracts, bảng ở ADR-0003. */
  reason: LiveSignalReason;
  /** Chỉ có ở participant.left khi chủ phiên loại một người: Gateway báo riêng người đó rồi ngắt kết nối (RB-41). */
  participantId?: Id;
}
