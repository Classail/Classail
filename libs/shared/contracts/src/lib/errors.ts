// Định dạng lỗi RFC 9457 kèm mã máy đọc được (SCRUM-89, docs/backend/rest-api.md mục 1).
// Frontend hiện thông báo theo `code`; thêm mã mới thì thêm vào đây và vào ERROR_HTTP_STATUS ở apps/api.

export const ERROR_CODES = [
  // Chung
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'NOT_FOUND',
  'NOT_IMPLEMENTED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'DATABASE_NOT_CONFIGURED',
  'AUTH_NOT_CONFIGURED',
  // Quyền (RB-19, RB-43, RB-44, RB-46)
  'NOT_OWNER',
  'ADMIN_ACCOUNT_ONLY',
  'REGULAR_ACCOUNT_ONLY',
  'ORG_ROLE_REQUIRED',
  // Tài khoản, tổ chức, lời mời
  'ACCOUNT_NOT_FOUND',
  'ACCOUNT_IN_USE',
  'ORGANIZATION_NOT_FOUND',
  'MEMBER_NOT_FOUND',
  'ROLE_CHANGE_NOT_ALLOWED',
  'LAST_ADMIN',
  'ORG_MEMBER_LIMIT',
  'INVITATION_NOT_FOUND',
  'INVITATION_EXPIRED',
  'INVITATION_ALREADY_ANSWERED',
  'ACTIVATION_EXPIRED',
  // Quiz
  'QUIZ_NOT_FOUND',
  'QUIZ_INVALID',
  'QUIZ_NOT_PUBLISHED',
  'QUIZ_NOT_PUBLIC',
  'QUIZ_HAS_ACTIVITIES',
  'REVISION_NOT_FOUND',
  'VERSION_CONFLICT',
  // Lớp
  'CLASS_NOT_FOUND',
  'CLASS_ARCHIVED',
  'CLASS_CODE_INVALID',
  // Bài tự làm
  'ASSIGNMENT_NOT_FOUND',
  'ASSIGNMENT_CLOSED',
  'NOT_A_RECIPIENT',
  'ATTEMPT_NOT_FOUND',
  'ATTEMPT_SUBMITTED',
  'RESULT_NOT_PUBLISHED',
  // Live
  'ROOM_NOT_FOUND',
  'LIVE_NOT_FOUND',
  'LIVE_ALREADY_STARTED',
  'LIVE_NOT_RUNNING',
  'LIVE_NOT_ENDED',
  'LIVE_MODE_MISMATCH',
  'LIVE_ENDED',
  'LIVE_NO_PARTICIPANTS',
  'NOT_IN_CLASS_ROSTER',
  'PARTICIPANT_NOT_FOUND',
  'PARTICIPANT_KICKED',
  'NAME_INVALID',
  'AVATAR_INVALID',
  'ANSWER_LOCKED',
  // Kiểm tra giấy (RB-47 đến RB-53)
  'PAPER_EXAM_NOT_FOUND',
  'PAPER_EXAM_LOCKED',
  'PAPER_EXAM_NOT_LOCKED',
  'PAPER_EXAM_PUBLISHED',
  'PAPER_EXAM_NO_QUESTIONS',
  'PAPER_EXAM_TOO_MANY_QUESTIONS',
  'PAPER_SHEET_NOT_FOUND',
  'PAPER_SHEET_IMAGE_INVALID',
  'PAPER_SHEET_UNREADABLE',
  'PAPER_SHEETS_NEED_REVIEW',
  'FILE_STORAGE_UNAVAILABLE',
  // Môn học, danh sách lớp, nhập file (RB-54 đến RB-61)
  'SUBJECT_NOT_FOUND',
  'SUBJECT_CODE_TAKEN',
  'SUBJECT_ARCHIVED',
  'ACTIVATION_RESEND_LIMIT',
  'IMPORT_FILE_INVALID',
  'IMPORT_FILE_TOO_LARGE',
  'STUDENT_ALREADY_LINKED',
  'STUDENT_ALREADY_JOINED',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface FieldError {
  /** Đường dẫn trường, ví dụ "questions[2].options[3]". */
  field: string;
  message: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  errors?: FieldError[];
}
