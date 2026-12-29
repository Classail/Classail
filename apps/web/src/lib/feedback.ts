import { create } from 'zustand';
import { tr } from '@classail/web-core/i18n';
import { gFeedback } from './i18n/messages/g-feedback';
import { routePattern } from './pageTitle';
import { SUPPORT_EMAIL, supportMailto } from './support';
import { APP_VERSION_LABEL } from './version';

/**
 * Góp ý, báo lỗi (GY-01 đến GY-10): gửi thẳng tới User Feedback của Sentry, không qua API của Classail. Chỉ gửi những gì
 * hộp góp ý đã ghi cho người dùng thấy: nội dung, email họ tự điền, và `FeedbackContext`.
 */
export const FEEDBACK_MAX_LENGTH = 1000;

export type FeedbackKind = 'bug' | 'idea';

export interface FeedbackContext {
  /** Đường dẫn đã bỏ mã và tham số: `/groups/…`. */
  path: string;
  version: string;
  browser: string | null;
  os: string | null;
  width: number;
  height: number;
  /** Tên nhóm khi mở từ một nhóm bị ẩn: đường dẫn đã bỏ mã nên không cho biết là nhóm nào. */
  group?: string;
}

/**
 * Gửi bằng cách nào ở môi trường này: hộp góp ý khi có Sentry; mở ứng dụng thư khi chỉ có email hỗ trợ; null thì ẩn mục
 * Góp ý, báo lỗi.
 */
export function feedbackChannel(): 'form' | 'email' | null {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) return 'form';
  return SUPPORT_EMAIL ? 'email' : null;
}

type Opening = { kind: FeedbackKind; context: FeedbackContext };

/** Hộp góp ý đang mở cho trang nào; null là đang đóng. */
export const useFeedbackDialog = create<{ opening: Opening | null }>(() => ({
  opening: null,
}));

export function openFeedback({
  kind = 'bug',
  group,
}: { kind?: FeedbackKind; group?: string } = {}) {
  const context = readContext(group);
  if (feedbackChannel() === 'form')
    useFeedbackDialog.setState({ opening: { kind, context } });
  else window.location.href = feedbackMailto('', context);
}

export const closeFeedback = () =>
  useFeedbackDialog.setState({ opening: null });

/** Bỏ mã trong đường dẫn theo mẫu của trang: `/activate/abc` thành `/activate/…`. Trang lạ chỉ còn `/…`. */
export function safePath(pathname: string): string {
  return routePattern(pathname)?.replace(/\[[^\]]+\]/g, '…') ?? '/…';
}

function readContext(group?: string): FeedbackContext {
  return {
    path: safePath(window.location.pathname),
    version: `Classail ${APP_VERSION_LABEL}`.trim(),
    ...parseUserAgent(navigator.userAgent, navigator.maxTouchPoints),
    width: window.innerWidth,
    height: window.innerHeight,
    ...(group ? { group } : {}),
  };
}

/** Thứ tự quan trọng: trình duyệt dựa trên Chrome hay Safari cũng ghi "Chrome", "Safari" trong user agent. */
const BROWSERS: [string, RegExp][] = [
  ['Zalo', /Zalo[^\d]*(\d+)?/i],
  ['Facebook', /FBA[NV]/],
  ['Edge', /Edg(?:e|A|iOS)?\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Cốc Cốc' /* i18n-ignore */, /coc_coc_browser\/(\d+)/],
  ['Samsung Internet', /SamsungBrowser\/(\d+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari/],
];
const SYSTEMS: [string, RegExp][] = [
  ['iPadOS', /iPad/],
  ['iOS', /iPhone|iPod/],
  ['Android', /Android/],
  ['Windows', /Windows/],
  ['ChromeOS', /CrOS/],
  ['macOS', /Macintosh/],
  ['Linux', /Linux/],
];

/** Tên, phiên bản chính của trình duyệt và hệ điều hành; không gửi nguyên chuỗi user agent. */
export function parseUserAgent(ua: string, touchPoints = 0) {
  let browser: string | null = null;
  for (const [name, pattern] of BROWSERS) {
    const found = pattern.exec(ua);
    if (!found) continue;
    browser = found[1] ? `${name} ${found[1]}` : name;
    break;
  }
  const os = SYSTEMS.find(([, pattern]) => pattern.test(ua))?.[0] ?? null;
  // Safari trên iPad tự xưng là máy Mac; máy Mac thật không có màn hình cảm ứng.
  return { browser, os: os === 'macOS' && touchPoints > 1 ? 'iPadOS' : os };
}

/** Chrome trên Windows không mở liên kết thư dài hơn 2048 ký tự; một chữ có dấu thành tới 9 ký tự trong liên kết. */
const MAILTO_MAX_LENGTH = 2000;

/** Thư soạn sẵn gửi email hỗ trợ, dùng khi không gửi được qua Sentry. */
export function feedbackMailto(message: string, c: FeedbackContext): string {
  const lines = [
    message,
    '',
    '---',
    ...(c.group ? [c.group] : []),
    c.path,
    `${c.version}, ${c.browser ?? '?'}, ${c.os ?? '?'}, ${c.width} × ${c.height}`,
  ];
  return supportMailto(tr(gFeedback, 'mailSubject'), lines.join('\r\n'));
}

/** Thư cho nội dung đã viết; dài quá thì thư chỉ có chỗ dán (`paste`), hộp góp ý chép nội dung vào bộ nhớ tạm. */
export function failedMail(
  message: string,
  c: FeedbackContext,
): { href: string; paste: boolean } {
  const href = feedbackMailto(message, c);
  if (href.length <= MAILTO_MAX_LENGTH) return { href, paste: false };
  return { href: feedbackMailto(tr(gFeedback, 'mailPaste'), c), paste: true };
}

const SEND_TIMEOUT_MS = 15_000;

/**
 * Gửi góp ý; chỉ xong khi Sentry đã nhận, còn lại (mất mạng, bị chặn, quá 15 giây, hết hạn mức) đều báo lỗi.
 *
 * Dùng client riêng thay cho client báo lỗi: `beforeSend` không chạy với góp ý, và client báo lỗi gắn thêm địa chỉ trang
 * đầy đủ cùng các trang vừa mở (có thể chứa token kích hoạt, PIN). Bộ lọc cuối chỉ giữ đúng các trường cho phép.
 */
export async function sendFeedback({
  kind,
  message,
  email,
  context,
}: {
  kind: FeedbackKind;
  message: string;
  email?: string;
  context: FeedbackContext;
}): Promise<void> {
  const Sentry = await import('@sentry/nextjs');
  const client = new Sentry.BrowserClient({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment:
      process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    transport: Sentry.makeFetchTransport,
    stackParser: Sentry.defaultStackParser,
    integrations: [],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
  });
  const tags: Record<string, string> = {
    kind,
    page: context.path,
    web_version: context.version,
    device: `${context.browser ?? '?'}, ${context.os ?? '?'}`,
    viewport: `${context.width}x${context.height}`,
    // Sentry bỏ thẻ dài quá 200 ký tự hoặc có xuống dòng.
    ...(context.group
      ? { group: context.group.replace(/\s+/g, ' ').slice(0, 200) }
      : {}),
  };
  const scope = new Sentry.Scope();
  scope.setClient(client);
  scope.addEventProcessor((event) => ({
    event_id: event.event_id,
    type: event.type,
    timestamp: event.timestamp,
    level: event.level,
    platform: event.platform,
    environment: event.environment,
    contexts: { feedback: event.contexts?.feedback },
    tags,
  }));

  await new Promise<void>((resolve, reject) => {
    let eventId = '';
    const timeout = setTimeout(
      () => reject(new Error('feedback timeout')),
      SEND_TIMEOUT_MS,
    );
    client.on('afterSendEvent', (event, response) => {
      if (event.event_id !== eventId) return;
      clearTimeout(timeout);
      const status = response?.statusCode ?? 0;
      if (status >= 200 && status < 300) resolve();
      else reject(new Error(`feedback status ${status}`));
    });
    eventId = Sentry.captureFeedback(
      {
        message,
        ...(email ? { email } : {}),
        url: `${window.location.origin}${context.path}`,
        source: 'classail-web',
      },
      {},
      scope,
    );
  });
}
