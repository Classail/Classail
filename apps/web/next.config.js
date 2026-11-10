//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  // @aquora/contracts xuất mã TypeScript gốc (libs/shared/contracts), Next.js biên dịch cùng ứng dụng.
  transpilePackages: ['@aquora/contracts'],
};

module.exports = nextConfig;
