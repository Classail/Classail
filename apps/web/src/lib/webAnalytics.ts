/**
 * Đếm lượt mở web bằng Cloudflare Web Analytics (F87): không cookie, không nhận diện qua IP. Chỉ chạy khi đặt
 * NEXT_PUBLIC_CF_ANALYTICS_TOKEN (bản production). Script của Cloudflare tự bỏ query và hash nhưng gửi nguyên đường
 * dẫn, mà đường dẫn của Classail có thể chứa token kích hoạt hay mã lớp, phiên live, người học. Vì vậy:
 * - chỉ đếm lần mở trang (`spa: false`) ở trang có đường dẫn không chứa mã;
 * - bỏ gói đo tốc độ script gửi bằng sendBeacon lúc đóng trang: gói đó mang đường dẫn hiện tại, có thể là trang khác
 *   trang đã mở, và địa chỉ ảnh ký có hạn.
 */
const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
const REPORT_URL = 'https://cloudflareinsights.com/';

/**
 * Đường dẫn chỉ gồm tên trang cố định (`/`, `/forgot-password`), không có mã hay token. Trang tự chơi có tên quiz trong
 * đường dẫn (RB-152), trông như tên trang nhưng là nội dung người dùng đặt nên cũng không gửi.
 */
export function hasNoCode(pathname: string): boolean {
  if (pathname.startsWith('/practice/')) return false;
  return /^(\/[a-z]+(-[a-z]+)*)*\/?$/.test(pathname);
}

/** Trang trước cùng web cũng được gửi kèm nguyên đường dẫn; trang ngoài thì trình duyệt chỉ cho biết tên miền. */
function referrerIsSafe(referrer: string, origin: string): boolean {
  if (!referrer) return true;
  const url = new URL(referrer);
  return url.origin !== origin || hasNoCode(url.pathname);
}

function canCount(): boolean {
  return (
    hasNoCode(window.location.pathname) &&
    referrerIsSafe(document.referrer, window.location.origin)
  );
}

function dropClosingReport() {
  const send = navigator.sendBeacon?.bind(navigator);
  if (!send) return;
  navigator.sendBeacon = (url, data) =>
    String(url).startsWith(REPORT_URL) || send(url, data);
}

/** Tải sẵn script rồi mới gắn: lúc script chạy, đường dẫn vừa được kiểm lại, người dùng chưa kịp sang trang khác. */
function load(token: string) {
  if (!canCount()) return;
  const preload = document.createElement('link');
  preload.rel = 'preload';
  preload.as = 'script';
  preload.crossOrigin = 'anonymous';
  preload.href = BEACON_SRC;
  preload.onload = () => {
    if (!canCount()) return;
    dropClosingReport();
    const script = document.createElement('script');
    script.type = 'module';
    script.src = BEACON_SRC;
    script.dataset.cfBeacon = JSON.stringify({ token, spa: false });
    document.head.append(script);
  };
  document.head.append(preload);
}

/** Gọi một lần khi mở web. Chờ trang tải xong để không làm chậm lần mở đầu. */
export function startWebAnalytics(token: string | undefined) {
  if (!token || !canCount()) return;
  if (document.readyState === 'complete') load(token);
  else window.addEventListener('load', () => load(token), { once: true });
}
