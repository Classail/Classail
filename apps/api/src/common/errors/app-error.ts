import { HttpStatus } from '@nestjs/common';
import type { ErrorCode, FieldError } from '@aquora/contracts';

/** HTTP status của từng mã lỗi (docs/backend/rest-api.md mục 1, bảng Lỗi). */
export const ERROR_HTTP_STATUS: Record<ErrorCode, HttpStatus> = {
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  UNAUTHENTICATED: HttpStatus.UNAUTHORIZED,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  NOT_IMPLEMENTED: HttpStatus.NOT_IMPLEMENTED,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
  DATABASE_NOT_CONFIGURED: HttpStatus.SERVICE_UNAVAILABLE,
  AUTH_NOT_CONFIGURED: HttpStatus.SERVICE_UNAVAILABLE,

  NOT_OWNER: HttpStatus.FORBIDDEN,
  ADMIN_ACCOUNT_ONLY: HttpStatus.FORBIDDEN,
  REGULAR_ACCOUNT_ONLY: HttpStatus.FORBIDDEN,
  ORG_ROLE_REQUIRED: HttpStatus.FORBIDDEN,

  ACCOUNT_NOT_FOUND: HttpStatus.NOT_FOUND,
  ACCOUNT_IN_USE: HttpStatus.UNPROCESSABLE_ENTITY,
  ORGANIZATION_NOT_FOUND: HttpStatus.NOT_FOUND,
  MEMBER_NOT_FOUND: HttpStatus.NOT_FOUND,
  ROLE_CHANGE_NOT_ALLOWED: HttpStatus.UNPROCESSABLE_ENTITY,
  LAST_ADMIN: HttpStatus.UNPROCESSABLE_ENTITY,
  ORG_MEMBER_LIMIT: HttpStatus.UNPROCESSABLE_ENTITY,
  INVITATION_NOT_FOUND: HttpStatus.NOT_FOUND,
  INVITATION_EXPIRED: HttpStatus.GONE,
  INVITATION_ALREADY_ANSWERED: HttpStatus.CONFLICT,
  ACTIVATION_EXPIRED: HttpStatus.GONE,

  QUIZ_NOT_FOUND: HttpStatus.NOT_FOUND,
  QUIZ_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  QUIZ_NOT_PUBLISHED: HttpStatus.CONFLICT,
  QUIZ_NOT_PUBLIC: HttpStatus.NOT_FOUND,
  QUIZ_HAS_ACTIVITIES: HttpStatus.CONFLICT,
  REVISION_NOT_FOUND: HttpStatus.NOT_FOUND,
  VERSION_CONFLICT: HttpStatus.CONFLICT,

  CLASS_NOT_FOUND: HttpStatus.NOT_FOUND,
  CLASS_ARCHIVED: HttpStatus.CONFLICT,
  CLASS_CODE_INVALID: HttpStatus.NOT_FOUND,

  ASSIGNMENT_NOT_FOUND: HttpStatus.NOT_FOUND,
  ASSIGNMENT_CLOSED: HttpStatus.CONFLICT,
  NOT_A_RECIPIENT: HttpStatus.FORBIDDEN,
  ATTEMPT_NOT_FOUND: HttpStatus.NOT_FOUND,
  ATTEMPT_SUBMITTED: HttpStatus.CONFLICT,
  RESULT_NOT_PUBLISHED: HttpStatus.CONFLICT,

  ROOM_NOT_FOUND: HttpStatus.NOT_FOUND,
  LIVE_NOT_FOUND: HttpStatus.NOT_FOUND,
  LIVE_ALREADY_STARTED: HttpStatus.CONFLICT,
  LIVE_NOT_RUNNING: HttpStatus.CONFLICT,
  LIVE_NOT_ENDED: HttpStatus.CONFLICT,
  LIVE_MODE_MISMATCH: HttpStatus.CONFLICT,
  LIVE_ENDED: HttpStatus.CONFLICT,
  LIVE_NO_PARTICIPANTS: HttpStatus.UNPROCESSABLE_ENTITY,
  NOT_IN_CLASS_ROSTER: HttpStatus.FORBIDDEN,
  PARTICIPANT_NOT_FOUND: HttpStatus.NOT_FOUND,
  PARTICIPANT_KICKED: HttpStatus.FORBIDDEN,
  NAME_INVALID: HttpStatus.BAD_REQUEST,
  AVATAR_INVALID: HttpStatus.BAD_REQUEST,
  ANSWER_LOCKED: HttpStatus.CONFLICT,
};

/**
 * Lỗi nghiệp vụ. Service ném lỗi này; ProblemDetailsFilter đổi thành response RFC 9457.
 *
 * @example throw new AppError('ASSIGNMENT_CLOSED', 'Bài đã đóng, không lưu thêm được.');
 */
export class AppError extends Error {
  readonly status: HttpStatus;

  constructor(
    readonly code: ErrorCode,
    readonly detail?: string,
    readonly fieldErrors?: FieldError[],
  ) {
    super(detail ?? code);
    this.name = 'AppError';
    this.status = ERROR_HTTP_STATUS[code];
  }
}
