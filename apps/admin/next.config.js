//@ts-check

// Build trên Vercel mà chưa đặt địa chỉ web thì dừng, không để nút "Mở Classail", quên mật khẩu trỏ về localhost.
if (process.env.VERCEL && !process.env.NEXT_PUBLIC_WEB_URL) {
  throw new Error(
    'Thiếu NEXT_PUBLIC_WEB_URL: đặt địa chỉ web cho project trang quản trị (docs/staging.md mục 1.4b).',
  );
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Các lib dùng chung xuất mã TypeScript gốc (libs/shared/*), Next.js biên dịch cùng ứng dụng.
  transpilePackages: [
    '@classail/contracts',
    '@classail/web-core',
    '@classail/ui',
  ],
};

module.exports = nextConfig;
