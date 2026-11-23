// Enum dùng chung. Giá trị trùng enum trong apps/api/prisma/schema.prisma.

// Vai trò trong một tổ chức; không có vai trò toàn hệ thống (RB-31). Khách live không phải vai trò.
export const ORG_ROLES = ['ADMIN', 'TEACHER', 'LEARNER'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

// JOINED: đã tham gia. PENDING: chờ chấp nhận (TH1). INACTIVE: chưa kích hoạt (TH2). DECLINED: đã từ chối.
export const MEMBER_STATUSES = [
  'JOINED',
  'PENDING',
  'INACTIVE',
  'DECLINED',
] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

// Giao diện tài khoản được dùng (RB-43, RB-46): soạn quiz, người học trong tổ chức, quản trị tổ chức.
export const MODES = ['teacher', 'learner', 'admin'] as const;
export type Mode = (typeof MODES)[number];

// Quiz chỉ mở được hoạt động khi đã xuất bản (RB-03).
export const QUIZ_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];

// Công khai: hiện ở trang chủ để tự chơi và nhân bản (RB-45). PENDING_REVIEW: đã bật Công khai nhưng AI nghi ngờ
// hoặc lỗi, chờ quản trị nền tảng duyệt, chưa hiện ở trang chủ (RB-99). Máy chủ đặt, client không gửi giá trị này.
export const QUIZ_VISIBILITIES = [
  'PRIVATE',
  'PUBLIC',
  'PENDING_REVIEW',
] as const;
export type QuizVisibility = (typeof QUIZ_VISIBILITIES)[number];

/** Giá trị client được gửi khi bật, tắt Công khai hoặc xuất bản. */
export const QUIZ_VISIBILITY_CHOICES = ['PRIVATE', 'PUBLIC'] as const;
export type QuizVisibilityChoice = (typeof QUIZ_VISIBILITY_CHOICES)[number];

// Vòng đời phiên live: CHỜ → ĐANG CHẠY → KẾT THÚC, không quay ngược (RB-05).
export const LIVE_SESSION_STATUSES = ['WAITING', 'RUNNING', 'ENDED'] as const;
export type LiveSessionStatus = (typeof LIVE_SESSION_STATUSES)[number];

// OPEN: ai có PIN cũng vào. CLASS: chỉ người trong danh sách lớp (RB-22).
export const LIVE_KINDS = ['OPEN', 'CLASS'] as const;
export type LiveKind = (typeof LIVE_KINDS)[number];

// TEACHER: giáo viên chuyển câu. AUTO: mỗi người tự sang câu tiếp (RB-38).
export const LIVE_ADVANCE_MODES = ['TEACHER', 'AUTO'] as const;
export type LiveAdvanceMode = (typeof LIVE_ADVANCE_MODES)[number];

// Vòng đời bài được giao: MỞ → ĐÓNG, giáo viên đóng thủ công (RB-12).
export const ASSIGNMENT_STATUSES = ['OPEN', 'CLOSED'] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

// Trạng thái lượt làm; AUTO_CLOSED là bị chốt khi giáo viên đóng bài (RB-15).
export const ATTEMPT_STATUSES = [
  'IN_PROGRESS',
  'SUBMITTED',
  'AUTO_CLOSED',
] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

// Trạng thái hoàn thành của người được giao (RB-15, RB-30).
// NOT_STARTED không có lượt làm nên không bị tính điểm 0.
export const COMPLETION_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'SUBMITTED',
  'AUTO_CLOSED',
] as const;
export type CompletionStatus = (typeof COMPLETION_STATUSES)[number];

// Điểm mỗi câu đúng; không có điểm tốc độ (RB-17).
export const POINTS_PER_CORRECT = 100;
