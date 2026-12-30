import type { ErrorCode } from '@classail/contracts';

/**
 * Thông báo lỗi tiếng Anh theo mã lỗi của máy chủ (RB-96). Tiếng Việt dùng thẳng `detail` máy chủ trả (cụ thể
 * hơn, có tên đối tượng); tiếng Anh dùng câu theo mã ở đây. Thêm mã ở contracts thì thêm câu ở đây
 * (TypeScript báo thiếu).
 */
export const ERROR_MESSAGES_EN: Record<
  ErrorCode | 'NETWORK' | 'HTTP_ERROR',
  string
> = {
  NETWORK: "Can't reach the server. Check your connection and try again.",
  HTTP_ERROR: "The server couldn't process the request.",
  VALIDATION_FAILED: 'Some fields are invalid. Check them and try again.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  NOT_FOUND: "We couldn't find what you're looking for.",
  NOT_IMPLEMENTED: "This feature isn't available yet.",
  RATE_LIMITED: "You're going too fast. Try again in a few minutes.",
  INTERNAL_ERROR: 'Something went wrong on the server. Try again later.',
  DATABASE_NOT_CONFIGURED: "The server's database isn't configured.",
  AUTH_NOT_CONFIGURED: "Sign-in isn't configured on the server.",
  EDGE_REQUIRED: 'Use the official Classail address to reach the server.',
  NOT_OWNER: 'Only the owner can do this.',
  ADMIN_ACCOUNT_ONLY: 'Only organization admin accounts can do this.',
  REGULAR_ACCOUNT_ONLY: "Organization admin accounts can't do this.",
  ORG_ROLE_REQUIRED: "Your role doesn't allow this.",
  ACCOUNT_NOT_FOUND: "We couldn't find this account.",
  ACCOUNT_IN_USE: 'This account is already in use.',
  ORGANIZATION_NOT_FOUND: "We couldn't find this organization.",
  ORG_NAME_EXISTS:
    'An organization with this name already exists. Choose another name.',
  MEMBER_NOT_FOUND: "We couldn't find this member.",
  ROLE_CHANGE_NOT_ALLOWED: "This member's role can't be changed.",
  LAST_ADMIN: 'An organization needs at least one admin.',
  ORG_MEMBER_LIMIT: 'The member limit has been reached.',
  INVITATION_NOT_FOUND: "We couldn't find this invitation.",
  INVITATION_EXPIRED: 'This invitation has expired. Ask for a new one.',
  INVITATION_ALREADY_ANSWERED: 'This invitation has already been answered.',
  ACTIVATION_EXPIRED: 'This activation link has expired. Ask for a new one.',
  TERMS_VERSION_OUTDATED:
    'The terms have changed. Reload the page to read them.',
  TERMS_NOT_ACCEPTED:
    'Accept the Terms of Use and Privacy Policy before continuing.',
  ACCOUNT_DELETE_CONFIRM_MISMATCH: "The email doesn't match your account.",
  ACCOUNT_DELETE_BLOCKED: "Your account can't be deleted yet.",
  QUIZ_NOT_FOUND: "We couldn't find this quiz.",
  QUIZ_INVALID: 'The quiz has questions that need fixing.',
  QUIZ_NOT_PUBLISHED: "This quiz isn't published yet.",
  QUIZ_NOT_PUBLIC: "This quiz isn't public.",
  QUIZ_HAS_ACTIVITIES: 'This quiz is used by activities and is locked.',
  REVISION_NOT_FOUND: "We couldn't find this revision.",
  VERSION_CONFLICT:
    'Someone else saved changes first. Reload to get the latest version.',
  QUIZ_REPORT_OWN: "You can't report your own quiz.",
  QUIZ_ALREADY_REPORTED: "You've already reported this quiz.",
  QUIZ_PUBLIC_BLOCKED: "This quiz has been hidden and can't be made public.",
  ACCOUNT_AVATAR_INVALID:
    'The profile photo must be a JPEG, PNG or WebP image up to 2 MB.',
  QUIZ_COVER_INVALID: 'The cover must be a JPEG, PNG or WebP image up to 2 MB.',
  QUESTION_IMAGE_INVALID:
    'The image must be a JPEG, PNG or WebP file up to 2 MB.',
  QUESTION_IMAGE_NOT_FOUND:
    'An image in this quiz is no longer available. Add it again.',
  QUIZ_RATING_NOT_ALLOWED: 'You can rate a public quiz only after playing it.',
  PLATFORM_ADMIN_ONLY: 'Only platform admins can do this.',
  MODERATION_NOT_FOUND: "We couldn't find this review.",
  MODERATION_ALREADY_DECIDED: 'This review has already been handled.',
  ORG_SUSPENDED:
    'This class or organization is suspended. Contact the Classail team for details.',
  ACCOUNT_SUSPENDED:
    'This account is suspended. Contact the Classail team for details.',
  CANNOT_SUSPEND_PLATFORM_ADMIN:
    "Platform admin accounts can't be suspended here.",
  ACCOUNT_HAS_NO_CLASSES:
    "This account hasn't created any classes, so there is nothing to suspend.",
  PLAN_NOT_FOUND: "We couldn't find this plan.",
  PLAN_CODE_EXISTS:
    'A plan with this code already exists. Choose another code.',
  PLAN_INACTIVE: "This plan is no longer offered and can't be assigned.",
  PLAN_LIMIT_REACHED:
    'The plan limit has been reached. Archive or finish something you no longer need, or upgrade the plan.',
  PLAN_READ_ONLY:
    "The plan has expired. You can view data but can't create anything new.",
  PLAN_FEATURE_REQUIRED: 'This feature needs the Personal Pro plan.',
  CLASS_FULL:
    "This class is full on its owner's plan. Let the class owner know.",
  NOTICE_NOT_FOUND: "We couldn't find this notice.",
  LTI_DISABLED: 'The LMS integration is turned off.',
  LTI_PLATFORM_NOT_FOUND: "We couldn't find this LMS.",
  LTI_PLATFORM_EXISTS:
    'An LMS with this Platform ID and Client ID is already registered.',
  LTI_PLATFORM_LOCKED: 'Classail turned this LMS off. Contact support.',
  LTI_ACCOUNT_MISMATCH:
    'This LMS user is linked to a different Classail account. Sign in with that account.',
  MODERATION_OUTDATED:
    'The quiz changed or is no longer pending, so this review no longer applies.',
  CLASS_NOT_FOUND: "We couldn't find this class.",
  CLASS_ARCHIVED: 'This class is archived.',
  CLASS_NOT_ARCHIVED: "This class isn't archived.",
  CLASS_CODE_INVALID: 'This class code is invalid or no longer open.',
  CLASS_PRIVATE: 'This group is private. Join it to see its content.',
  CLASS_HIDDEN:
    "This group is hidden, so it can't take new members or appear in Community.",
  CLASS_MEMBER_NOT_ACTIVATED:
    "This person hasn't activated their account yet, so they can't be an admin.",
  CLASS_JOIN_REQUEST_NOT_FOUND: 'This request is no longer waiting.',
  CLASS_JOIN_RETRY_LATER:
    'Your last request was declined. You can ask again 24 hours after that.',
  CLASS_REPORT_OWN: "You can't report your own group.",
  CLASS_ALREADY_REPORTED: "You've already reported this group.",
  CLASS_POST_NOT_FOUND: "We couldn't find this post.",
  ASSIGNMENT_NOT_FOUND: "We couldn't find this assignment.",
  ASSIGNMENT_CLOSED: 'This assignment is closed.',
  ASSIGNMENT_DUE_TOO_SOON: 'Choose a due date at least 5 minutes from now.',
  NOT_A_RECIPIENT: "This assignment wasn't given to you.",
  ATTEMPT_NOT_FOUND: "We couldn't find this attempt.",
  ATTEMPT_SUBMITTED: 'This attempt has already been submitted.',
  RESULT_NOT_PUBLISHED: "Results haven't been published yet.",
  ROOM_NOT_FOUND: 'No room has this PIN. Check the PIN and try again.',
  LIVE_NOT_FOUND: "We couldn't find this live session.",
  LIVE_ALREADY_STARTED: 'This live session has already started.',
  LIVE_NOT_RUNNING: "This live session isn't running.",
  LIVE_NOT_ENDED: "This live session hasn't ended yet.",
  LIVE_MODE_MISMATCH: "This action doesn't fit the session's mode.",
  LIVE_ENDED: 'This live session has ended.',
  LIVE_NO_PARTICIPANTS: 'No one has joined yet.',
  LIVE_ROOM_FULL: "The room is full (120 people). You can't join right now.",
  NOT_IN_CLASS_ROSTER: "You're not on this class's roster.",
  PARTICIPANT_NOT_FOUND: "We couldn't find this participant.",
  PARTICIPANT_KICKED: 'You were removed from this room.',
  NAME_INVALID: 'This name is invalid or already taken in the room.',
  AVATAR_INVALID: 'This character is invalid.',
  ANSWER_LOCKED: 'Answers are locked for this question.',
  PAPER_EXAM_NOT_FOUND: "We couldn't find this paper test.",
  PAPER_EXAM_LOCKED: 'This paper test is locked.',
  PAPER_EXAM_NOT_LOCKED: "This paper test isn't locked yet.",
  PAPER_EXAM_PUBLISHED: 'Scores for this paper test are already published.',
  PAPER_EXAM_NO_QUESTIONS: 'This paper test has no questions.',
  PAPER_EXAM_TOO_MANY_QUESTIONS: 'This paper test has too many questions.',
  PAPER_SHEET_NOT_FOUND: "We couldn't find this answer sheet.",
  PAPER_SHEET_IMAGE_INVALID: 'This image is invalid.',
  PAPER_SHEET_UNREADABLE: "The sheet couldn't be read. Retake the photo.",
  PAPER_SHEETS_NEED_REVIEW: 'Some sheets still need review.',
  FILE_STORAGE_UNAVAILABLE: 'File storage is unavailable. Try again later.',
  ESSAY_EXAM_NOT_FOUND: "We couldn't find this essay test.",
  ESSAY_EXAM_LOCKED: 'This essay test is locked.',
  ESSAY_EXAM_NOT_LOCKED: "This essay test isn't locked yet.",
  ESSAY_EXAM_PUBLISHED: 'Scores for this essay test are already published.',
  ESSAY_RUBRIC_INVALID: 'The rubric is invalid.',
  ESSAY_SCRIPT_NOT_FOUND: "We couldn't find this script.",
  ESSAY_PAGE_UNREADABLE: "This page couldn't be read.",
  ESSAY_SCRIPTS_NEED_REVIEW: 'Some scripts still need review.',
  ESSAY_SCORES_INVALID: 'Some scores are invalid.',
  ESSAY_SCRIPT_NOT_READY: "This script isn't ready yet.",
  ESSAY_PAGE_NOT_FOUND: "We couldn't find this page.",
  GAME_NOT_FOUND: "We couldn't find this game.",
  GAME_IMAGE_INVALID: 'This image is invalid.',
  EXAM_ROOM_NOT_FOUND: "We couldn't find this exam room.",
  EXAM_SEATING_NOT_FOUND: "We couldn't find this exam session.",
  SEATING_NOT_ENOUGH_SEATS: "The room doesn't have enough seats.",
  SEATING_STUDENT_TAKEN: 'This student is already seated in another session.',
  SEATING_FINISHED: 'This exam session has finished.',
  SEATING_REOPEN_EXPIRED: 'This exam session can no longer be reopened.',
  SUBJECT_NOT_FOUND: "We couldn't find this course.",
  SUBJECT_CODE_TAKEN: 'This course code is already in use.',
  SUBJECT_ARCHIVED: 'This course is archived.',
  ACTIVATION_RESEND_LIMIT: 'Activation email resend limit reached.',
  IMPORT_FILE_INVALID: "The file couldn't be read. Check the template.",
  IMPORT_FILE_TOO_LARGE: 'The file is too large.',
  STUDENT_ALREADY_LINKED: 'This student is already linked to an account.',
  STUDENT_ALREADY_JOINED: 'This student has already joined.',
  STUDENT_ID_CONFLICT:
    'This student ID or email is already used by another student.',
  CLASS_MEMBER_EXISTS: 'This student is already in the class.',
  QUESTION_NOT_FILL_IN:
    'Accepted answers can only be added to fill-in questions.',
  ACCEPTED_ANSWER_EXISTS: 'This answer is already accepted.',
  ATTEMPT_TIME_UP: "Time's up. Your saved answers have been submitted.",
  ATTEMPT_LOCKED_VIOLATIONS:
    'This attempt was locked after too many violations. Your saved answers have been submitted.',
  TOURNAMENT_NOT_FOUND: "We couldn't find this tournament.",
  TOURNAMENT_CODE_INVALID:
    'This tournament code is wrong or the tournament has ended.',
  TOURNAMENT_REGISTRATION_CLOSED:
    'This tournament has already started. You can no longer join.',
  TOURNAMENT_FULL: 'This tournament is full.',
  TOURNAMENT_ENDED: 'This tournament has ended.',
  TOURNAMENT_ROUND_RUNNING: 'Another round is still running.',
  TOURNAMENT_ROUND_NOT_ENDED: "This round's activity hasn't ended yet.",
  TOURNAMENT_ELIMINATED: "You've been eliminated from this tournament.",
  NOT_A_TOURNAMENT_PLAYER: "You're not a player in this tournament.",
  TOURNAMENT_OUT_OF_SCOPE:
    'This tournament is only for members of its organization or class.',
  TOURNAMENT_HOST_ONLY: 'Only the tournament creator or hosts can do this.',
};

export function rateLimitedEn(waitSeconds: number | null): string {
  return waitSeconds
    ? `You're going too fast. Try again in ${waitSeconds} seconds.`
    : ERROR_MESSAGES_EN.RATE_LIMITED;
}
