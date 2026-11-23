/**
 * Tài khoản mẫu của seed (apps/api/prisma/seed.ts) khi chạy không có Supabase: id cố định theo thứ tự trong seed.
 * Chỉ hiện ở trang đăng nhập khi bật NEXT_PUBLIC_AUTH_DEV_BYPASS=true (xem lib/api.ts). Chỉ dùng khi phát triển nên tên
 * và ghi chú giữ tiếng Việt (i18n-ignore).
 */
const fixedId = (i: number) =>
  `0b000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

export const DEV_ACCOUNTS = [
  {
    id: fixedId(1),
    name: 'Nguyễn Thu Hà', // i18n-ignore
    email: 'ha.nt@hcmus.edu.vn',
    note: 'Giảng viên HCMUS, có lớp và quiz', // i18n-ignore
  },
  {
    id: fixedId(4),
    name: 'Phạm Quang Huy', // i18n-ignore
    email: 'huy.pq@hcmus.edu.vn',
    note: 'Giảng viên HCMUS', // i18n-ignore
  },
  {
    id: fixedId(2),
    name: 'Lê Quang Vinh', // i18n-ignore
    email: 'vinh.lq@hcmus.edu.vn',
    note: 'Quản trị tổ chức HCMUS', // i18n-ignore
  },
  {
    id: fixedId(3),
    name: 'Trần Minh', // i18n-ignore
    email: 'minh.tran@hcmus.edu.vn',
    note: 'Người học HCMUS, có lời mời tổ chức khác', // i18n-ignore
  },
  {
    id: fixedId(6),
    name: 'Lê Thu Trang', // i18n-ignore
    email: 'trang.lt@hcmus.edu.vn',
    note: 'Người học HCMUS', // i18n-ignore
  },
  {
    id: fixedId(5),
    name: 'Lương Hải Yến', // i18n-ignore
    email: 'yen.lh@csc.hcmus.edu.vn',
    note: 'Giảng viên tổ chức Khoa CNTT', // i18n-ignore
  },
  {
    id: fixedId(35),
    name: 'Nguyễn Minh Anh', // i18n-ignore
    email: 'outside@hcmus.edu.vn',
    note: 'Người học không thuộc lớp nào', // i18n-ignore
  },
] as const;
