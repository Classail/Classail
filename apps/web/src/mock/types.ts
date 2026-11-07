import type { AvatarConfig } from '../ui/Character';

export type Id = string;

export type Question = {
  id: Id;
  text: string;
  options: [string, string, string, string];
  /** Chỉ số đáp án đúng (0–3) hoặc null khi chưa chọn (quiz nháp). */
  correct: number | null;
};

export type Quiz = {
  id: Id;
  /** Tài khoản soạn quiz; chỉ chủ sở hữu sửa, xuất bản, tổ chức (RB-19). */
  ownerId: Id;
  /** Công khai: hiện ở trang chủ để mọi người xem và tự chơi; mặc định riêng tư. */
  visibility: 'private' | 'public';
  /** Số lượt tự chơi quiz công khai. */
  plays: number;
  title: string;
  description: string;
  status: 'draft' | 'published';
  updatedAt: number;
  questions: Question[];
  /** Số lần đã tổ chức/giao (hiển thị trên thẻ quiz). */
  runs: number;
  /** Bản sửa của một quiz đã xuất bản (T-02). */
  revisionOf?: Id;
};

export type OrgRole = 'admin' | 'teacher' | 'learner';
export const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  admin: 'Quản trị',
  teacher: 'Giảng viên',
  learner: 'Người học',
};

export type Account = {
  id: Id;
  name: string;
  email: string;
  initials: string;
  memberships: { orgId: Id; role: OrgRole }[];
  activeOrgId: Id | null;
  emailVerified: boolean;
};

export type Org = {
  id: Id;
  name: string;
  domain?: string;
  plan: 'enterprise';
  maxMembers: number;
};

export type MemberStatus = 'joined' | 'pending' | 'inactive' | 'declined';
export type OrgMember = {
  id: Id;
  orgId: Id;
  name: string;
  email: string;
  role: OrgRole;
  status: MemberStatus;
  invitedBy: string;
  invitedAt: number;
  expiresAt: number;
  accountId?: Id;
  /** Token kích hoạt (TH2): dùng một lần, hạn 7 ngày. */
  token?: string;
};

export type ClassMember = {
  accountId: Id;
  name: string;
  email: string;
  joinedAt: number;
};
export type Classroom = {
  id: Id;
  name: string;
  code: string;
  archived: boolean;
  ownerId: Id;
  createdAt: number;
  members: ClassMember[];
};

export type AttemptStatus =
  'not_started' | 'in_progress' | 'submitted' | 'auto_closed';
export type Attempt = {
  accountId: Id;
  status: AttemptStatus;
  answers: (number | null)[];
  index: number;
  savedAt?: number;
  submittedAt?: number;
  /** Tăng mỗi lần ghi để phát hiện xung đột nhiều thiết bị (S-08). */
  version: number;
};

export type Assignment = {
  id: Id;
  quizId: Id;
  title: string;
  classId: Id | null;
  className?: string;
  status: 'open' | 'closed';
  createdAt: number;
  closedAt?: number;
  ownerId: Id;
  /** Danh sách được giao, chốt khi mở (RB-22/23). */
  roster: { accountId: Id; name: string }[];
  attempts: Record<Id, Attempt>;
  questions: Question[];
};

export type Participant = {
  id: Id;
  name: string;
  avatar: AvatarConfig;
  accountId?: Id;
  joinedAt: number;
  kicked?: boolean;
  bot?: boolean;
};

export type LiveSession = {
  id: Id;
  pin: string;
  quizId: Id;
  title: string;
  kind: 'open' | 'class';
  classId?: Id;
  className?: string;
  mode: 'teacher' | 'auto';
  /** Thời lượng mỗi câu (giây), 10–300, mặc định 30 (RB-25). */
  duration: number;
  status: 'waiting' | 'running' | 'ended';
  hideAvatars: boolean;
  index: number;
  questionStartedAt: number | null;
  participants: Participant[];
  /** answers[participantId][questionIndex] = chỉ số lựa chọn; thiếu = chưa trả lời. */
  answers: Record<Id, Record<number, number>>;
  /** Chế độ tự động: tiến độ riêng từng người (RB-38). */
  auto: Record<Id, { index: number; startedAt: number }>;
  questions: Question[];
  createdAt: number;
  endedAt?: number;
  ownerId: Id;
  endedEarly?: boolean;
};

export type AppNotification = {
  id: Id;
  accountId: Id;
  kind: 'invite' | 'system';
  title: string;
  text: string;
  createdAt: number;
  read: boolean;
  /** Dành cho thông báo lời mời (TH1): trỏ tới lời mời. */
  memberId?: Id;
};

/** Giao diện đang dùng. Tài khoản Quản trị chỉ có giao diện Quản trị, không dùng chung với Giáo viên. */
export type Mode = 'teacher' | 'learner' | 'admin';
