import type { FieldError, ProblemDetails } from '@aquora/contracts';
import { getSupabase } from './supabase';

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
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const NETWORK_ERROR =
  'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';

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
      cache: 'no-store',
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', NETWORK_ERROR);
  }
  if (!response.ok) {
    const problem = (await response
      .json()
      .catch(() => null)) as Partial<ProblemDetails> | null;
    if (response.status === 429) {
      // Giới hạn tần suất (F37, RB-70): nói rõ phải chờ bao lâu theo Retry-After.
      const wait = Number(response.headers.get('Retry-After'));
      throw new ApiError(
        429,
        'RATE_LIMITED',
        Number.isFinite(wait) && wait > 0
          ? `Bạn thao tác quá nhanh, thử lại sau ${wait} giây.`
          : 'Bạn thao tác quá nhanh, thử lại sau ít phút.',
      );
    }
    throw new ApiError(
      response.status,
      problem?.code ?? 'HTTP_ERROR',
      problem?.detail ?? problem?.title ?? 'Máy chủ không xử lý được yêu cầu.',
      problem?.errors ?? [],
    );
  }
  return response;
}

/** Gọi API và trả JSON (204 trả undefined). Lỗi ném ApiError với `code` theo docs/backend/rest-api.md. */
export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const response = await send(path, opts);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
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

/** Thông báo lỗi cho người dùng: lỗi API đã là tiếng Việt; lỗi khác dùng câu dự phòng. */
export function errorMessage(e: unknown, fallback = 'Đã có lỗi xảy ra.') {
  if (e instanceof ApiError) return e.message;
  return fallback;
}

/** Lỗi theo trường (VALIDATION_FAILED) gom thành map `field → message` để hiện dưới ô nhập. */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError)) return {};
  return Object.fromEntries(e.fieldErrors.map((f) => [f.field, f.message]));
}

export const isApiError = (e: unknown, ...codes: string[]): e is ApiError =>
  e instanceof ApiError && (codes.length === 0 || codes.includes(e.code));
