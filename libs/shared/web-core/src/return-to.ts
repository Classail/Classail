// Kiểm returnTo sau đăng nhập (SCRUM-284), dùng chung cho apps/web và apps/admin.

/** Origin giả định khi chạy trên máy chủ (không có `window`); chỉ dùng để so khớp, không đi ra ngoài. */
const SERVER_ORIGIN = 'http://localhost';

/** Hai ký tự đầu là `/` rồi `/` hoặc `\`: trình duyệt hiểu là URL không scheme, sang tên miền khác. */
const PROTOCOL_RELATIVE = /^\/[/\\]/;

/** Ký tự điều khiển (kể cả tab, xuống dòng) bị trình phân tích URL bỏ đi, nên `/\t/evil.com` thành `//evil.com`. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/**
 * SCRUM-284: chỉ nhận `returnTo` là đường dẫn tương đối cùng origin, trả về `pathname + search + hash`.
 * Từ chối `//evil.com`, `/\evil.com`, scheme (`https:`, `javascript:`…), ký tự điều khiển, khoảng trắng đầu,
 * và đường dẫn mà sau khi chuẩn hoá lại thành `//…` (như `/.//evil.com`).
 */
export function safeReturnTo(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/')) return null;
  if (PROTOCOL_RELATIVE.test(raw) || CONTROL_CHARS.test(raw)) return null;
  const origin =
    typeof window !== 'undefined' ? window.location.origin : SERVER_ORIGIN;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname + url.search + url.hash;
  if (PROTOCOL_RELATIVE.test(path)) return null;
  return path;
}
