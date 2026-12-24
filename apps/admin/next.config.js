//@ts-check

// Build trên Vercel mà chưa đặt địa chỉ web thì dừng, không để nút "Mở Classail", quên mật khẩu trỏ về localhost.
if (process.env.VERCEL && !process.env.NEXT_PUBLIC_WEB_URL) {
  throw new Error(
    'Thiếu NEXT_PUBLIC_WEB_URL: đặt địa chỉ web cho project trang quản trị (docs/staging.md mục 1.4b).',
  );
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next.js 16.4 mặc định kiểm kiểu bằng lệnh tsc, lệnh này đòi dist/*.d.ts của các lib trong "references" (TS6305).
  // Vercel chạy thẳng next build, không build lib trước, nên kiểm kiểu qua API của TypeScript như các bản trước.
  experimental: { useTypeScriptCli: false },
  // Các lib dùng chung xuất mã TypeScript gốc (libs/shared/*), Next.js biên dịch cùng ứng dụng.
  transpilePackages: [
    '@classail/contracts',
    '@classail/web-core',
    '@classail/ui',
  ],
};

module.exports = nextConfig;
