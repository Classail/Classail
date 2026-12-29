//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next.js 16.4 mặc định kiểm kiểu bằng lệnh tsc, lệnh này đòi dist/*.d.ts của các lib trong "references" (TS6305).
  // Vercel chạy thẳng next build, không build lib trước, nên kiểm kiểu qua API của TypeScript như các bản trước.
  experimental: { useTypeScriptCli: false },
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
  // Luôn gửi đủ thẻ <title>, og:* trong <head> của HTML đầu tiên. Mặc định Next.js chỉ làm vậy với vài trình đọc link nó
  // biết tên, còn lại gửi sau ở <body>; trình đọc của Zalo không công bố tên nên có thể không thấy (SCRUM-445).
  htmlLimitedBots: /.*/,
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
      // Trang lớp của hai giao diện cũ gộp thành trang Nhóm và một trang cho mỗi nhóm (RB-149). `?new=1` là lối Tạo lớp
      // cũ ở thanh bên; người học từng mở lớp bằng `/learn/classes?id=`.
      {
        source: '/teacher/classes',
        has: [{ type: 'query', key: 'new' }],
        destination: '/groups/new',
        permanent: false,
      },
      {
        source: '/teacher/classes',
        destination: '/groups',
        permanent: false,
      },
      {
        source: '/teacher/classes/:path+',
        destination: '/groups/:path+',
        permanent: false,
      },
      {
        source: '/learn/classes',
        has: [{ type: 'query', key: 'id', value: '(?<id>[^/]+)' }],
        destination: '/groups/:id',
        permanent: false,
      },
      {
        source: '/learn/classes',
        missing: [{ type: 'query', key: 'id' }],
        destination: '/groups',
        permanent: false,
      },
      // Lịch sử của giao diện Người học cũ là mục Tôi tham gia của Hoạt động (RB-149).
      {
        source: '/learn/history',
        destination: '/activities?tab=joined',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
