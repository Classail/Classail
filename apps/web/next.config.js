//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  // @aquora/contracts xuất mã TypeScript gốc (libs/shared/contracts), Next.js biên dịch cùng ứng dụng.
  transpilePackages: ['@aquora/contracts'],
  // Trang Tài khoản (C-07) đã thành hộp Cài đặt (SCRUM-231), mở bằng `?settings=<mục>` trên trang vào.
  // Giữ liên kết cũ, kể cả trong email đã gửi. Chuyển hướng tạm (307), không lưu cứng trong trình duyệt.
  async redirects() {
    return [
      {
        source: '/account',
        destination: '/?settings=account',
        permanent: false,
      },
      {
        source: '/settings',
        destination: '/?settings=account',
        permanent: false,
      },
      {
        source: '/settings/:section',
        destination: '/?settings=:section',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
