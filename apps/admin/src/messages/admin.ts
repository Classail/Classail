import { defineMessages } from '@classail/web-core/i18n';

/**
 * Chữ riêng của trang quản trị Classail (quản trị nền tảng, ADR-0009): khung, đăng nhập, trang không có quyền, đồng ý
 * điều khoản (chép từ g-privacy của web). Tên mục thanh bên, chữ đăng nhập
 * chung (ô email, mật khẩu, lỗi Supabase) lấy từ nhóm dùng chung a-shell, a-auth ở @classail/web-core.
 */
export const admin = defineMessages(
  {
    product: 'Quản trị Classail',
    groupPlatform: 'Nền tảng',
    openWeb: 'Mở Classail',
    openWebHint: 'Sang trang học và dạy (đăng nhập riêng)',
    login: {
      title: 'Đăng nhập quản trị Classail',
      sub: 'Dành cho đội vận hành Classail (quản trị nền tảng). Dùng tài khoản Classail đã được cấp quyền.',
      notAdminHint:
        'Giảng viên, người học và quản trị tổ chức dùng trang Classail, không đăng nhập ở đây.',
      toWeb: 'Sang trang Classail',
    },
    noAccess: {
      title: 'Tài khoản này không có quyền quản trị Classail',
      text: 'Hàng chờ duyệt, báo cáo và nhật ký chỉ đội vận hành Classail dùng được; tài khoản {email} chưa được cấp quyền này. Quản trị tổ chức quản lý thành viên ngay trên trang Classail.',
      toWeb: 'Sang trang Classail',
      switchAccount: 'Đăng nhập tài khoản khác',
      home: 'Về trang quản trị',
    },
    consent: {
      newTitle: 'Đồng ý điều khoản sử dụng',
      updatedTitle: 'Điều khoản đã được cập nhật',
      body: 'Để tiếp tục sử dụng Classail, vui lòng xem Điều khoản sử dụng và Chính sách quyền riêng tư phiên bản {version}.',
      terms: 'Điều khoản sử dụng',
      privacy: 'Chính sách quyền riêng tư',
      accept: 'Tôi đã đọc và đồng ý',
      failed: 'Chưa thể ghi nhận đồng ý.',
    },
  },
  {
    product: 'Classail admin',
    groupPlatform: 'Platform',
    openWeb: 'Open Classail',
    openWebHint: 'Go to the learning and teaching site (separate sign-in)',
    login: {
      title: 'Sign in to Classail admin',
      sub: 'For the Classail operations team (platform admins). Use an Classail account that has been granted access.',
      notAdminHint:
        'Teachers, learners and organization admins use the Classail site and do not sign in here.',
      toWeb: 'Go to Classail',
    },
    noAccess: {
      title: 'This account has no Classail admin access',
      text: 'Only the Classail operations team can use the review queues, reports and audit log; {email} does not have this access. Organization admins manage members on the Classail site.',
      toWeb: 'Go to Classail',
      switchAccount: 'Sign in with another account',
      home: 'Back to admin home',
    },
    consent: {
      newTitle: 'Agree to the terms of use',
      updatedTitle: 'The terms have changed',
      body: 'To continue using Classail, review the Terms of use and Privacy policy, version {version}.',
      terms: 'Terms of use',
      privacy: 'Privacy policy',
      accept: 'I have read and agree',
      failed: 'We could not record your consent.',
    },
  },
);
