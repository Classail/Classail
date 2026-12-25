import type {
  ErrorCode,
  FieldError,
  ProblemDetails,
} from '@classail/contracts';
import { getSupabase } from './supabase';
import { tr, useLocale } from './i18n/core';
import { ERROR_MESSAGES_EN } from './i18n/errors';
import { common } from './i18n/messages/common';

/**
 * Lớp gọi REST dùng chung cho mọi màn (ADR-0002): web chỉ hiển thị, mọi quy tắc và kiểm tra quyền ở NestJS.
 * Đăng nhập gửi Bearer token của Supabase. Khi phát triển trên máy không có Supabase, bật
 * NEXT_PUBLIC_AUTH_DEV_BYPASS=true (API cũng bật AUTH_DEV_BYPASS=true) rồi chọn tài khoản mẫu ở trang đăng nhập:
 * yêu cầu gửi X-Dev-Account-Id thay token. Không bật cờ này ở staging hay production.
 */
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api/v1';

const DEV_BYPASS = process.env.NEXT_PUBLIC_AUTH_DEV_BYPASS === 'true';
const DEV_KEY = 'aq-dev-account';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors: FieldError[] = [],
    /** Giây phải chờ theo Retry-After khi 429; null khi máy chủ không gửi. */
    public retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Xử lý chung theo mã lỗi, gọi ở bất kỳ request nào trước khi ném lỗi cho nơi gọi. Phiên đăng nhập (session.ts) đăng
 * ký: ACCOUNT_SUSPENDED (tài khoản bị quản trị nền tảng khoá, RB-118) đăng xuất và báo lý do ở trang đăng nhập;
 * TERMS_NOT_ACCEPTED (chưa đồng ý điều khoản, RB-62) đánh dấu hồ sơ để màn chặn hiện trang điều khoản.
 */
const apiErrorHandlers = new Map<ErrorCode, (error: ApiError) => void>();

export function setApiErrorHandler(
  code: ErrorCode,
  handler: ((error: ApiError) => void) | null,
) {
  if (handler) apiErrorHandlers.set(code, handler);
  else apiErrorHandlers.delete(code);
}

/** Câu lỗi mất kết nối theo ngôn ngữ đang chọn. */
export const networkErrorText = () => tr(common, 'error.network');

/** Có đang dùng chế độ đăng nhập dev (tài khoản mẫu, không cần Supabase) không. */
export const devBypassEnabled = () => DEV_BYPASS;

export function getDevAccountId(): string | null {
  if (!DEV_BYPASS) return null;
  try {
    return localStorage.getItem(DEV_KEY);
  } catch {
    return null;
  }
}

export function setDevAccountId(id: string | null) {
  try {
    if (id) localStorage.setItem(DEV_KEY, id);
    else localStorage.removeItem(DEV_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ ảnh hưởng chế độ dev.
  }
}

/** Header xác thực của người đang đăng nhập; rỗng khi chưa đăng nhập. */
export async function authHeaders(): Promise<Record<string, string>> {
  const dev = getDevAccountId();
  if (dev) return { 'X-Dev-Account-Id': dev };
  const sb = getSupabase();
  if (!sb) return {};
  const { data } = await sb.auth.getSession();
  return data.session
    ? { Authorization: `Bearer ${data.session.access_token}` }
    : {};
}

export type QueryParams = Record<
  string,
  string | number | boolean | null | undefined
>;

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: QueryParams;
  /** Mặc định gửi header xác thực nếu đã đăng nhập; false cho route công khai. */
  auth?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export function apiPath(path: string, query?: QueryParams) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {}))
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const s = qs.toString();
  return `${API_URL}${path}${s ? `?${s}` : ''}`;
}

async function send(path: string, opts: ApiOptions): Promise<Response> {
  const headers: Record<string, string> = {
    ...(opts.auth === false ? {} : await authHeaders()),
    ...opts.headers,
  };
  // FormData (tải tệp): để trình duyệt tự đặt Content-Type multipart kèm boundary.
  const form = opts.body instanceof FormData;
  if (opts.body !== undefined && !form)
    headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(apiPath(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body:
        opts.body === undefined
          ? undefined
          : form
            ? (opts.body as FormData)
            : JSON.stringify(opts.body),
      // Không đặt `cache: 'no-store'`: ở chế độ đó Chromium bỏ qua cache preflight, request khác origin nào cũng tốn
      // thêm một lượt OPTIONS dù API đã gửi Access-Control-Max-Age. API tự gửi `Cache-Control: no-store` nên response
      // vẫn không bị lưu; API bản cũ chưa có header đó thì response chỉ có ETag, trình duyệt luôn hỏi lại máy chủ.
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', networkErrorText());
  }
  if (!response.ok) {
    const problem = (await response
      .json()
      .catch(() => null)) as Partial<ProblemDetails> | null;
    if (response.status === 429) {
      // Giới hạn tần suất (F37, RB-70): nói rõ phải chờ bao lâu theo Retry-After.
      const raw = Number(response.headers.get('Retry-After'));
      const wait = Number.isFinite(raw) && raw > 0 ? raw : null;
      throw new ApiError(
        429,
        'RATE_LIMITED',
        wait
          ? tr(common, 'error.rateLimitedWait', { seconds: wait })
          : tr(common, 'error.rateLimited'),
        [],
        wait,
      );
    }
    const error = new ApiError(
      response.status,
      problem?.code ?? 'HTTP_ERROR',
      problem?.detail ?? problem?.title ?? tr(common, 'error.server'),
      problem?.errors ?? [],
    );
    apiErrorHandlers.get(error.code as ErrorCode)?.(error);
    throw error;
  }
  return response;
}

/** Gọi API và trả JSON (204 trả undefined). Lỗi ném ApiError với `code` theo docs/backend/rest-api.md. */
export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const response = await send(path, opts);
  if (response.status === 204) return undefined as T;
  let text: string;
  try {
    text = await response.text();
  } catch (e) {
    // Đứt mạng hoặc hết hạn chờ giữa lúc đọc thân response: cũng là lỗi mạng như khi fetch không tới được máy chủ.
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', networkErrorText());
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Tải tệp (ví dụ báo cáo CSV) qua API rồi cho trình duyệt lưu với tên `filename`. */
export async function downloadFile(path: string, filename: string) {
  const response = await send(path, {});
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Lỗi tạm thời khi máy chủ đang ngủ hay đang khởi động lại (Render gói Free, docs/staging.md mục 4): không tới được
 * máy chủ (status 0) hoặc proxy trả 502, 503, 504. Trang lỗi của proxy không có header CORS nên trình duyệt thường
 * báo thành lỗi CORS, fetch ném lỗi mạng (status 0). Gọi lại sau ít giây thường được.
 */
export const isTransientError = (e: unknown): e is ApiError =>
  e instanceof ApiError &&
  (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504);

/** Thời gian chờ giữa các lần thử lại (ms), giãn dần, tổng khoảng 75 giây: đủ cho Render khởi động từ lúc ngủ. */
export const WAKE_RETRY_DELAYS_MS: readonly number[] = [
  2_000, 4_000, 8_000, 15_000, 15_000, 15_000, 15_000,
];

export interface RetryOptions {
  delays?: readonly number[];
  /** Gọi trước mỗi lần chờ để thử lại; `attempt` tính từ 1. */
  onRetry?: (attempt: number, error: ApiError) => void;
  /** Thay cách chờ (test). */
  wait?: (ms: number) => Promise<void>;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Chạy `fn`, gặp lỗi tạm thời (isTransientError) thì chờ rồi gọi lại theo `delays`; lỗi khác (401, 403, 4xx…)
 * ném ngay. Hết lượt thử thì ném lỗi của lần cuối. Chỉ dùng cho yêu cầu đọc (GET) để gọi lại không sinh dữ liệu trùng.
 */
export async function retryTransient<T>(
  fn: () => Promise<T>,
  { delays = WAKE_RETRY_DELAYS_MS, onRetry, wait = sleep }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!isTransientError(e) || attempt >= delays.length) throw e;
      onRetry?.(attempt + 1, e);
      await wait(delays[attempt]);
    }
  }
}

/**
 * Thông báo lỗi cho người dùng (RB-96). Tiếng Việt: câu máy chủ trả (cụ thể hơn). Tiếng Anh: câu theo mã lỗi ở
 * lib/i18n/errors.ts; mã chưa có câu thì dùng câu máy chủ. Lỗi không phải ApiError dùng câu dự phòng.
 */
export function errorMessage(e: unknown, fallback?: string) {
  if (e instanceof ApiError) {
    if (useLocale.getState().locale === 'en') {
      if (e.code === 'RATE_LIMITED' || e.code === 'NETWORK') return e.message;
      const en = (ERROR_MESSAGES_EN as Record<string, string>)[e.code];
      if (en) return en;
    }
    return e.message;
  }
  return fallback ?? tr(common, 'error.generic');
}

/** Lỗi theo trường (VALIDATION_FAILED) gom thành map `field → message` để hiện dưới ô nhập. */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError)) return {};
  return Object.fromEntries(e.fieldErrors.map((f) => [f.field, f.message]));
}

export const isApiError = (e: unknown, ...codes: string[]): e is ApiError =>
  e instanceof ApiError && (codes.length === 0 || codes.includes(e.code));
