// Định danh cố định của dữ liệu e2e: tài khoản và nội dung từ apps/api/prisma/seed.ts (chạy không có Supabase Auth
// nên id tài khoản cố định), cộng phần bổ sung riêng cho e2e ở fixtures.ts (tiền tố 0e…).
// Chỉ dùng dữ liệu HCMUS (email @hcmus.edu.vn, mã môn CSC…).

/** Id tài khoản khi seed không có Supabase Auth: thứ tự giống mảng PEOPLE trong seed.ts. */
const seedAccount = (i: number) =>
  `0b000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const e2e = (n: number) =>
  `0e000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const ACCOUNTS = {
  /** Giảng viên A (HCMUS): chủ quiz 1–4, lớp A, bài giao A, các phiên live. */
  ha: seedAccount(1),
  /** Tài khoản quản trị HCMUS (RB-43). */
  vinh: seedAccount(2),
  /** Người học trong lớp A, có lượt làm đang dở. */
  minh: seedAccount(3),
  /** Giảng viên B (HCMUS): dùng để thử truy cập chéo. */
  huy: seedAccount(4),
  /** Giảng viên của Trung tâm Tin học: người ngoài tổ chức HCMUS. */
  yen: seedAccount(5),
  /** Người học trong lớp A, đã nộp bài. */
  trang: seedAccount(6),
  linh: seedAccount(7),
  manh: seedAccount(8),
  chi: seedAccount(9),
  /** Quản trị nền tảng, không thuộc tổ chức nào (RB-111). */
  vanhanh: seedAccount(37),
  /** Người học HCMUS không ở lớp A, không được giao bài (fixtures). */
  dat: e2e(1),
  /** Giảng viên HCMUS có quiz riêng, dùng cho thử loại thành viên (fixtures). */
  tuan: e2e(2),
  /** Tài khoản chưa thuộc tổ chức nào (fixtures). */
  khoa: e2e(3),
  /** Tài khoản riêng cho kiểm tra đồng ý điều khoản (RB-62). */
  terms: e2e(4),
} as const;

export type Who = keyof typeof ACCOUNTS;

export const EMAILS: Record<Who, string> = {
  ha: 'ha.nt@hcmus.edu.vn',
  vinh: 'vinh.lq@hcmus.edu.vn',
  minh: 'minh.tran@hcmus.edu.vn',
  huy: 'huy.pq@hcmus.edu.vn',
  yen: 'yen.lh@csc.hcmus.edu.vn',
  trang: 'trang.lt@hcmus.edu.vn',
  linh: 'linh.vm@hcmus.edu.vn',
  manh: 'manh.dd@hcmus.edu.vn',
  chi: 'chi.hl@hcmus.edu.vn',
  vanhanh: 'vanhanh@hcmus.edu.vn',
  dat: 'dat.kt@hcmus.edu.vn',
  tuan: 'tuan.ph@hcmus.edu.vn',
  khoa: 'khoa.nd@hcmus.edu.vn',
  terms: 'terms.e2e@hcmus.edu.vn',
};

export const ORGS = {
  hcmus: '0a000000-0000-4000-8000-000000000001',
  csc: '0a000000-0000-4000-8000-000000000002',
} as const;

export const QUIZZES = {
  /** Của Hà, đã xuất bản, công khai. */
  avlPublic: '0c000000-0000-4000-8000-000000000001',
  /** Của Hà, đã xuất bản, riêng tư. */
  cppPrivate: '0c000000-0000-4000-8000-000000000003',
  /** Của Hà, nháp. */
  graphDraft: '0c000000-0000-4000-8000-000000000004',
  /** Của Huy, đã xuất bản, công khai. */
  huyPublic: '0c000000-0000-4000-8000-000000000005',
  /** Của Tuấn, đã xuất bản, riêng tư (fixtures). */
  tuanPrivate: e2e(31),
} as const;

export const CLASSES = {
  /** Lớp của Hà (seed), mã K7M2QX, thành viên: minh, trang, linh, manh, chi. */
  haClass: '0d000000-0000-4000-8000-000000000001',
  haCode: 'K7M2QX',
  /** Lớp của Huy (fixtures), mã H8P3RT, thành viên: linh. */
  huyClass: e2e(41),
  huyCode: 'H8P3RT',
} as const;

export const ASSIGNMENTS = {
  /** Hà giao quiz C++ cho lớp A; được giao: minh, trang. Đang mở. */
  haOpen: e2e(51),
} as const;

export const ATTEMPTS = {
  /** Lượt làm đang dở của Minh. */
  minh: e2e(61),
  /** Lượt đã nộp của Trang. */
  trang: e2e(62),
} as const;

/** Phiên live của Hà và người tham gia (token gốc chỉ dùng trong test; database lưu băm SHA-256). */
export const LIVE = {
  /** Đã kết thúc, có kết quả. */
  ended: { id: e2e(71), pin: '615204' },
  /** Đang chờ, mở cho khách. */
  waiting: { id: e2e(72), pin: '482915' },
  /** Đang chạy, giáo viên chuyển câu, câu 0 đã mở 40 giây với thời lượng 30 giây: đã hết giờ. */
  expired: { id: e2e(73), pin: '358027' },
  /** Đang chạy, giáo viên chuyển câu, câu 0 mở 300 giây: còn giờ. */
  running: { id: e2e(74), pin: '927346' },
  /** Live lớp A, đang chờ. */
  classWaiting: { id: e2e(75), pin: '739264' },
} as const;

export const PARTICIPANTS = {
  /** Khách trong phiên đã kết thúc. */
  endedGuest: { id: e2e(81), token: 'e2e-participant-ended-guest-token' },
  /** Minh (có tài khoản) trong phiên đã kết thúc. */
  endedMinh: { id: e2e(82), token: 'e2e-participant-ended-minh-token' },
  /** Khách trong phiên đã hết giờ câu 0. */
  expiredGuest: { id: e2e(83), token: 'e2e-participant-expired-guest-token' },
  /** Khách trong phiên còn giờ: dùng thử trả lời lặp. */
  runningGuest: { id: e2e(84), token: 'e2e-participant-running-guest-token' },
  /** Khách thứ hai trong phiên còn giờ: dùng thử kết nối lại. */
  runningGuest2: { id: e2e(85), token: 'e2e-participant-running-guest2-token' },
  /** Khách trong sảnh của phiên đang chờ. */
  waitingGuest: { id: e2e(86), token: 'e2e-participant-waiting-guest-token' },
} as const;

/** Dòng org_members cố định cho kịch bản tổ chức và lời mời (SCRUM-66). */
export const MEMBERS = {
  /** Đạt, Người học HCMUS: đích đổi vai trò. */
  dat: e2e(11),
  /** Tuấn, Giảng viên HCMUS: đích loại thành viên (RB-34). */
  tuan: e2e(12),
  /** Lời mời HCMUS gửi Yến làm Giảng viên, đã hết hạn (RB-32). */
  yenExpiredInvite: e2e(21),
  /** Lời mời Trung tâm Tin học gửi Linh làm Người học, còn hạn: dùng thử từ chối. */
  linhPendingInvite: e2e(22),
  /** Tài khoản chưa kích hoạt (TH2), liên kết kích hoạt đã hết hạn. */
  inactiveExpired: e2e(23),
} as const;

/** Token kích hoạt gốc của MEMBERS.inactiveExpired (database lưu băm). */
export const EXPIRED_ACTIVATION_TOKEN = 'e2e-expired-activation-token';
