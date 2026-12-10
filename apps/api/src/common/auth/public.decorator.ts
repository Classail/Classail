import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const ALLOW_WITHOUT_TERMS = 'allowWithoutTerms';

/**
 * Route mở: không bắt buộc đăng nhập. Có token hợp lệ thì vẫn gắn người dùng (ví dụ vào live bằng tài khoản);
 * token sai vẫn trả 401. Trong controller nhận `@CurrentUser() user: AuthUser | undefined`.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Cho phép truy cập khi chưa đồng ý điều khoản: xem hồ sơ, đồng ý, xoá hoặc tải dữ liệu cá nhân (RB-62). */
export const AllowWithoutTerms = () => SetMetadata(ALLOW_WITHOUT_TERMS, true);
