import { startWebAnalytics } from '@/lib/webAnalytics';

// Theo dõi lỗi trình duyệt bằng Sentry (F37, NFR-11). Chỉ bật khi có NEXT_PUBLIC_SENTRY_DSN; tải SDK sau để không làm
// nặng lần mở trang đầu. Không gửi email, tên, đáp án hay token: tắt thu thập dữ liệu người dùng, bỏ query và hash
// của mọi URL (liên kết kích hoạt, đặt lại mật khẩu mang token trong URL).
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Bỏ query và hash: `https://x/a?token=1#b` thành `https://x/a`. */
export function stripUrl(url: string | undefined): string | undefined {
  return url?.split(/[?#]/)[0];
}

if (dsn) {
  void import('@sentry/nextjs').then((Sentry) => {
    Sentry.init({
      dsn,
      environment:
        process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
      tracesSampleRate: 0,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
      beforeSend(event) {
        delete event.user;
        if (event.request) {
          event.request.url = stripUrl(event.request.url);
          delete event.request.query_string;
          delete event.request.cookies;
          delete event.request.headers;
          delete event.request.data;
        }
        return event;
      },
      beforeBreadcrumb(crumb) {
        // Ô nhập có thể chứa đáp án hay email: không ghi nội dung console và thao tác trên ô nhập.
        if (crumb.category === 'console' || crumb.category === 'ui.input')
          return null;
        if (crumb.data) {
          for (const key of ['url', 'from', 'to'])
            if (typeof crumb.data[key] === 'string')
              crumb.data[key] = stripUrl(crumb.data[key] as string);
        }
        return crumb;
      },
    });
  });
}

startWebAnalytics(process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN);
