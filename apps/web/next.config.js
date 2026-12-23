//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Phiên bản hiện ở chân trang và hộp Cài đặt (src/lib/version.ts). Vercel cấp mã commit lúc build; máy dev để trống.
  env: {
    APP_VERSION: require('./package.json').version,
    APP_COMMIT: process.env.VERCEL_GIT_COMMIT_SHA ?? '',
  },
  // Các lib dùng chung xuất mã TypeScript gốc (libs/shared/*), Next.js biên dịch cùng ứng dụng.
  transpilePackages: [
    '@classail/contracts',
    '@classail/web-core',
    '@classail/ui',
  ],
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
      // Quiz và Hoạt động dùng chung cho mọi tài khoản thường nên đã ra khỏi /teacher (routes.ts). Giữ liên kết cũ
      // đã lưu hay đã gửi, kể cả đường dẫn báo cáo và trang soạn của một quiz.
      {
        source: '/teacher/quizzes/:path*',
        destination: '/quizzes/:path*',
        permanent: false,
      },
      {
        source: '/teacher/activities/:path*',
        destination: '/activities/:path*',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
