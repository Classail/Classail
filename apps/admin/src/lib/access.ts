import type { MeResponse } from '@aquora/contracts';

/**
 * Tài khoản có cờ quản trị nền tảng (RB-98): người duy nhất dùng được trang quản trị Aquora. Chỉ để chọn màn hiện;
 * quyền thật do API kiểm. Quản trị tổ chức (RB-43) vẫn làm việc ở web, không dùng trang này.
 */
export const isPlatformAdmin = (me: MeResponse | null | undefined) =>
  !!me?.isPlatformAdmin;
