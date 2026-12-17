import {
  ANTI_CHEAT_MAX_VIOLATIONS_MAX,
  ANTI_CHEAT_MAX_VIOLATIONS_MIN,
  ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
  ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
  type AntiCheatSettings,
  type CreateAssignmentRequest,
} from '@classail/contracts';

/** Các cờ bật tắt của AntiCheatSettings (RB-107 mục a đến e), theo thứ tự hiện trong hộp giao bài. */
export const ANTI_CHEAT_FLAGS = [
  'detectLeavePage',
  'requireFullscreen',
  'blockCopy',
  'blurOnLeave',
  'watermark',
] as const;
export type AntiCheatFlag = (typeof ANTI_CHEAT_FLAGS)[number];

/** Giá trị đang nhập trong hộp giao bài; ô số giữ chuỗi để giảng viên gõ dở không bị đổi. */
export interface AssignmentSettingsDraft {
  /** Trống: không giới hạn (RB-109). */
  timeLimit: string;
  /** Tắt: gửi antiCheat null (RB-107). */
  antiCheatOn: boolean;
  flags: Record<AntiCheatFlag, boolean>;
  /** Trống: chỉ ghi nhận, không tự nộp (RB-107 mục f). */
  maxViolations: string;
}

/** Mặc định: không giới hạn, chống gian lận tắt; bật lên thì sẵn ghi nhận rời trang và làm mờ đề (chốt 17/12). */
export const DEFAULT_ASSIGNMENT_SETTINGS: AssignmentSettingsDraft = {
  timeLimit: '',
  antiCheatOn: false,
  flags: {
    detectLeavePage: true,
    requireFullscreen: false,
    blockCopy: false,
    blurOnLeave: true,
    watermark: false,
  },
  maxViolations: '',
};

export interface AssignmentSettingsErrors {
  timeLimit?: boolean;
  maxViolations?: boolean;
}

/** Số nguyên trong [min, max] từ chuỗi đã trim; chuỗi rỗng là null; sai là undefined. */
function parseBoundedInt(
  raw: string,
  min: number,
  max: number,
): number | null | undefined {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n >= min && n <= max ? n : undefined;
}

/** Ô nào đang sai, cùng giới hạn với CreateAssignmentDto ở máy chủ. Chống gian lận tắt thì không kiểm số vi phạm. */
export function assignmentSettingsErrors(
  draft: AssignmentSettingsDraft,
): AssignmentSettingsErrors {
  const errors: AssignmentSettingsErrors = {};
  if (
    parseBoundedInt(
      draft.timeLimit,
      ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
      ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
    ) === undefined
  )
    errors.timeLimit = true;
  if (
    draft.antiCheatOn &&
    parseBoundedInt(
      draft.maxViolations,
      ANTI_CHEAT_MAX_VIOLATIONS_MIN,
      ANTI_CHEAT_MAX_VIOLATIONS_MAX,
    ) === undefined
  )
    errors.maxViolations = true;
  return errors;
}

/**
 * Hai trường cài đặt của POST /assignments (RB-107, RB-109) từ giá trị đang nhập; null khi còn ô sai.
 * Chống gian lận tắt gửi antiCheat null, kể cả khi các cờ bên trong còn bật từ lần trước.
 */
export function toAssignmentSettings(
  draft: AssignmentSettingsDraft,
): Pick<CreateAssignmentRequest, 'timeLimitMinutes' | 'antiCheat'> | null {
  const timeLimitMinutes = parseBoundedInt(
    draft.timeLimit,
    ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
    ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
  );
  if (timeLimitMinutes === undefined) return null;
  if (!draft.antiCheatOn) return { timeLimitMinutes, antiCheat: null };
  const maxViolations = parseBoundedInt(
    draft.maxViolations,
    ANTI_CHEAT_MAX_VIOLATIONS_MIN,
    ANTI_CHEAT_MAX_VIOLATIONS_MAX,
  );
  if (maxViolations === undefined) return null;
  const antiCheat: AntiCheatSettings = { ...draft.flags, maxViolations };
  return { timeLimitMinutes, antiCheat };
}
