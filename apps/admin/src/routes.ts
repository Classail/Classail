/**
 * Đường dẫn của trang quản trị Classail (quản trị nền tảng, ADR-0009). Mọi liên kết trong app đi qua đây; mã màn hình theo docs/design/02 §4.
 */
export const P = {
  home: '/', // Sang tổng quan hệ thống (F67)
  login: (returnTo?: string) =>
    returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login',
  // Quản trị nền tảng (RB-98)
  platform: '/platform', // hàng chờ duyệt, báo cáo (F52)
  platformQuiz: (id: string) => `/platform/quizzes/${id}`, // xem, quyết định một quiz
  platformGroup: (id: string) => `/platform/groups/${id}`, // xem, quyết định một nhóm bị báo cáo (RB-148)
  platformAudit: '/platform/audit', // nhật ký thao tác (RB-69)
  // Quản trị hệ thống (E16, F67–F72)
  system: '/system', // tổng quan (F67)
  systemOrgs: '/system/organizations', // danh sách tổ chức (F68)
  systemOrg: (id: string) => `/system/organizations/${id}`, // chi tiết tổ chức (F68)
  systemPlans: '/system/plans', // gói dịch vụ (F69)
  systemAccounts: '/system/accounts', // tra cứu tài khoản (F70)
  systemAccount: (id: string) => `/system/accounts/${id}`, // chi tiết tài khoản (F70)
  systemAi: '/system/ai', // chi phí AI (F71)
  systemNotices: '/system/notices', // thông báo hệ thống (F72)
  systemLti: '/system/lti', // tích hợp LMS qua LTI 1.3 (F95)
} as const;

/** Địa chỉ web người học, giảng viên (apps/web). Máy dev chạy web ở cổng 3000. */
export const WEB_URL = (
  process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

/** Trang của apps/web mà trang quản trị dẫn sang (quên mật khẩu, điều khoản…). */
export const WEB = {
  home: `${WEB_URL}/`,
  forgot: `${WEB_URL}/forgot-password`,
  terms: `${WEB_URL}/terms`,
  privacy: `${WEB_URL}/privacy`,
  help: `${WEB_URL}/help`,
} as const;
