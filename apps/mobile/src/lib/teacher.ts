import type { MeResponse } from '@classail/contracts';

// App dành cho người dạy (E13): mọi tài khoản thường mở được lớp và bài kiểm tra giấy của mình (RB-46). Tài khoản quản
// trị tổ chức chỉ dùng cổng quản trị trên web (RB-43).

export const NOT_TEACHER_MESSAGE =
  'Tài khoản quản trị tổ chức không dùng được ứng dụng này. Hãy dùng trang web Classail.';

export function canUseTeacherApp(me: MeResponse): boolean {
  if (me.modes.length === 1 && me.modes[0] === 'admin') return false;
  return me.canTeachClasses;
}
