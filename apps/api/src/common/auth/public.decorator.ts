import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/**
 * Route mở: không bắt buộc đăng nhập. Có token hợp lệ thì vẫn gắn người dùng (ví dụ vào live bằng tài khoản);
 * token sai vẫn trả 401. Trong controller nhận `@CurrentUser() user: AuthUser | undefined`.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
