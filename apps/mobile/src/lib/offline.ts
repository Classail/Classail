import type { MeResponse } from '@classail/contracts';
import { ApiError } from './api';
import { canUseTeacherApp } from './teacher';

// Dùng app khi mất mạng (SCRUM-183, BR-16, NFR-13): giảng viên mở lại app ở phòng mất sóng vẫn vào được màn quét.
// Thuần, không đọc ghi bộ nhớ, để test được.

/** Lỗi do mạng hay máy chủ tạm hỏng: dùng dữ liệu đã lưu, không đăng xuất. Lỗi 401, 403 thì không. */
export function isOfflineError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'NETWORK_ERROR' || error.status >= 500)
  );
}

/**
 * Hồ sơ dùng khi `/me` lỗi: chỉ khi lỗi mạng và hồ sơ đã lưu còn dùng được app giảng viên; còn lại null (đăng xuất,
 * hiện lỗi). Máy chủ trả 401 hay tài khoản mất vai trò thì không giữ phiên cũ.
 */
export function profileWhenOffline(
  error: unknown,
  cached: MeResponse | null,
): MeResponse | null {
  if (!isOfflineError(error) || !cached) return null;
  return canUseTeacherApp(cached) ? cached : null;
}
