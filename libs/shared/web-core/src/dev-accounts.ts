/**
 * Tài khoản mẫu của seed (apps/api/prisma/seed.ts) cho khung "Đăng nhập nhanh" ở trang đăng nhập. Hai chế độ:
 * - NEXT_PUBLIC_DEV_LOGIN_PASSWORD đặt bằng mật khẩu seed: đăng nhập thật qua Supabase Auth bằng email bên dưới.
 * - NEXT_PUBLIC_AUTH_DEV_BYPASS=true (máy không có Supabase, xem lib/api.ts): dùng id cố định theo thứ tự trong seed.
 * Không đặt hai biến này ở bản Live: khung tự ẩn và mật khẩu không nằm trong bundle. Chỉ dùng khi phát triển nên tên
 * và ghi chú giữ tiếng Việt (i18n-ignore).
 */
const fixedId = (i: number) =>
  `0b000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

/** Mật khẩu seed cho đăng nhập nhanh; rỗng thì tắt. */
export const DEV_LOGIN_PASSWORD =
  process.env.NEXT_PUBLIC_DEV_LOGIN_PASSWORD ?? '';

export const DEV_ACCOUNTS = [
  {
    id: fixedId(36),
    name: 'Trịnh Bảo Châu', // i18n-ignore
    email: 'canhan@hcmus.edu.vn',
    note: 'Soạn quiz ngoài tổ chức, có sẵn 4 quiz', // i18n-ignore
  },
  {
    id: fixedId(37),
    name: 'Đội vận hành Classail', // i18n-ignore
    email: 'vanhanh@hcmus.edu.vn',
    note: 'Quản trị nền tảng, có quiz chờ duyệt và báo cáo', // i18n-ignore
  },
  {
    id: fixedId(2),
    name: 'Lê Quang Vinh', // i18n-ignore
    email: 'vinh.lq@hcmus.edu.vn',
    note: 'Quản trị tổ chức HCMUS', // i18n-ignore
  },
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
    id: fixedId(5),
    name: 'Lương Hải Yến', // i18n-ignore
    email: 'yen.lh@csc.hcmus.edu.vn',
    note: 'Giảng viên Trung tâm Tin học', // i18n-ignore
  },
  {
    id: fixedId(38),
    name: 'Ngô Thanh Phong', // i18n-ignore
    email: 'phong.nt@hcmus.edu.vn',
    note: 'Giảng viên Trung tâm Tin học, Người học HCMUS', // i18n-ignore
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
    id: fixedId(35),
    name: 'Nguyễn Minh Anh', // i18n-ignore
    email: 'outside@hcmus.edu.vn',
    note: 'Người học không thuộc lớp nào', // i18n-ignore
  },
] as const;
