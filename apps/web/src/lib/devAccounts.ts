/**
 * Tài khoản mẫu của seed (apps/api/prisma/seed.ts) khi chạy không có Supabase: id cố định theo thứ tự trong seed.
 * Chỉ hiện ở trang đăng nhập khi bật NEXT_PUBLIC_AUTH_DEV_BYPASS=true (xem lib/api.ts).
 */
const fixedId = (i: number) =>
  `0b000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

export const DEV_ACCOUNTS = [
  {
    id: fixedId(1),
    name: 'Nguyễn Thu Hà',
    email: 'ha.nt@hcmus.edu.vn',
    note: 'Giảng viên HCMUS, có lớp và quiz',
  },
  {
    id: fixedId(4),
    name: 'Phạm Quang Huy',
    email: 'huy.pq@hcmus.edu.vn',
    note: 'Giảng viên HCMUS',
  },
  {
    id: fixedId(2),
    name: 'Lê Quang Vinh',
    email: 'vinh.lq@hcmus.edu.vn',
    note: 'Quản trị tổ chức HCMUS',
  },
  {
    id: fixedId(3),
    name: 'Trần Minh',
    email: 'minh.tran@hcmus.edu.vn',
    note: 'Người học HCMUS, có lời mời tổ chức khác',
  },
  {
    id: fixedId(6),
    name: 'Lê Thu Trang',
    email: 'trang.lt@hcmus.edu.vn',
    note: 'Người học HCMUS',
  },
  {
    id: fixedId(5),
    name: 'Lương Hải Yến',
    email: 'yen.lh@csc.hcmus.edu.vn',
    note: 'Giảng viên tổ chức Khoa CNTT',
  },
  {
    id: fixedId(35),
    name: 'Nguyễn Minh Anh',
    email: 'outside@hcmus.edu.vn',
    note: 'Người học không thuộc lớp nào',
  },
] as const;
