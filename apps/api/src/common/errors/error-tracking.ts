import * as Sentry from '@sentry/node';

/** Header chứa token hay danh tính người dùng: không bao giờ gửi ra công cụ theo dõi lỗi (NFR-06, NFR-11). */
const SECRET_HEADERS = [
  'authorization',
  'cookie',
  'x-participant-token',
  'x-dev-account-id',
];

let enabled = false;

/**
 * Bật Sentry khi có SENTRY_DSN (F37, NFR-11). Gọi đầu tiên trong bootstrap. Không gửi IP, email, tên, đáp án hay
 * token: dataCollection tắt mọi thứ trừ user-agent; beforeSend vẫn bỏ body, cookie, query, header bí mật và thông tin người dùng trước khi gửi.
 */
export function initErrorTracking(env: NodeJS.ProcessEnv = process.env): void {
  const dsn = env['SENTRY_DSN'];
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: env['SENTRY_ENVIRONMENT'] ?? env['NODE_ENV'] ?? 'development',
    release: env['GIT_COMMIT'] || env['RENDER_GIT_COMMIT'] || undefined,
    // Sentry 11 thay sendDefaultPii bằng dataCollection: tắt hết, chỉ giữ user-agent để biết loại máy.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  });
  enabled = true;
}

/** Ghi lỗi 5xx (lỗi không lường trước). Lỗi nghiệp vụ 4xx không gửi. */
export function reportError(error: unknown): void {
  if (enabled) Sentry.captureException(error);
}

export function scrubEvent<T extends Sentry.ErrorEvent>(event: T): T {
  delete event.user;
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    const headers = event.request.headers;
    if (headers)
      for (const name of Object.keys(headers))
        if (SECRET_HEADERS.includes(name.toLowerCase())) delete headers[name];
  }
  return event;
}
