/**
 * Phiên bản web đang chạy, hiện ở chân trang và cuối hộp Cài đặt để người dùng đọc khi báo lỗi.
 *
 * Số phiên bản là `version` trong `apps/web/package.json`, mã commit do Vercel cấp; next.config.js gắn cả hai lúc
 * build. Môi trường đọc từ biến đã đặt cho Sentry. Production chỉ hiện số phiên bản; nơi khác hiện thêm môi trường và
 * commit, vì staging đổi sau mỗi lần merge mà số phiên bản giữ nguyên tới bản phát hành sau.
 */
export function versionLabel({
  version,
  environment,
  commit,
}: {
  version?: string;
  environment?: string;
  commit?: string;
}): string {
  if (!version) return '';
  if (environment === 'production') return version;
  return [version, environment, commit?.slice(0, 7)]
    .filter(Boolean)
    .join(' · ');
}

export const APP_VERSION_LABEL = versionLabel({
  version: process.env.APP_VERSION,
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
  commit: process.env.APP_COMMIT,
});
