import type { MeResponse } from '@classail/contracts';

// App chỉ dành cho giảng viên (E13): cần vai trò Giảng viên ở ít nhất một tổ chức để mở lớp và bài kiểm tra giấy
// (RB-46). Tài khoản quản trị tổ chức chỉ dùng cổng quản trị trên web (RB-43).

export const NOT_TEACHER_MESSAGE =
  'Ứng dụng chỉ dành cho giảng viên trong một tổ chức. Tài khoản của bạn chưa có vai trò Giảng viên; dùng trang web Classail cho các việc khác.';

export function canUseTeacherApp(me: MeResponse): boolean {
  if (me.modes.length === 1 && me.modes[0] === 'admin') return false;
  return me.canTeachClasses;
}
