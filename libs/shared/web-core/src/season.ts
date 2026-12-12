/**
 * Mùa của trang cho nền icon bốn mùa (DESIGN.md §5, chốt 12/12/2026): ô hoạ tiết ở mọi trang nền trắng và 12 icon quanh
 * form đăng nhập, đăng ký. Mùa tính một lần cho cả trang bằng script đầu trang (`SEASON_BOOT_SCRIPT`), đặt
 * `data-season` lên `<html>` trước khi vẽ, giống `THEME_BOOT_SCRIPT`. Trang dựng sẵn lúc build nên server không biết hôm
 * nay; HTML của server không có `data-season`, `<html>` có `suppressHydrationWarning` nên React không báo lệch.
 */
export type Season = 'xuan' | 'ha' | 'thu' | 'dong';

export const SEASONS: readonly Season[] = ['xuan', 'ha', 'thu', 'dong'];

/**
 * Mùa theo tháng dương lịch của ngày `date` tính theo giờ Việt Nam (UTC+7 quanh năm, không đổi giờ mùa hè), dù máy đặt
 * múi giờ nào: Xuân tháng 2–4, Hạ 5–7, Thu 8–10, Đông 11–1.
 *
 * Hàm phải tự đứng một mình (không dùng biến ngoài): `SEASON_BOOT_SCRIPT` chép nguyên mã của hàm vào script đầu trang.
 */
export function seasonOf(date: Date): Season {
  const month = new Date(date.getTime() + 7 * 60 * 60 * 1000).getUTCMonth() + 1;
  if (month >= 2 && month <= 4) return 'xuan';
  if (month >= 5 && month <= 7) return 'ha';
  if (month >= 8 && month <= 10) return 'thu';
  return 'dong';
}

/** Script chạy trong `<head>` trước khi vẽ: đặt `data-season` lên `<html>` bằng chính `seasonOf`. */
export const SEASON_BOOT_SCRIPT = `(function(){try{document.documentElement.dataset.season=(${seasonOf.toString()})(new Date());}catch(e){}})();`;

/** Mùa đã đặt trên `<html>`; chưa có (chạy ngoài trình duyệt, script bị chặn) thì tính lại bằng `seasonOf`. */
export function pageSeason(): Season {
  const v =
    typeof document === 'undefined'
      ? undefined
      : document.documentElement.dataset.season;
  return SEASONS.includes(v as Season) ? (v as Season) : seasonOf(new Date());
}
