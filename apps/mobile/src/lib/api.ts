import type { FieldError, ProblemDetails } from '@classail/contracts';
import { env } from './env';
import { getAccessToken } from './supabase';

// Lớp gọi REST của app (ADR-0002): kiểu request và response lấy từ @classail/contracts, lỗi theo RFC 9457.

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors: FieldError[] = [],
    /** Giây phải chờ theo Retry-After khi 429; null khi máy chủ không gửi. */
    public readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const NETWORK_ERROR =
  'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
export const TIMEOUT_ERROR =
  'Máy chủ không phản hồi. Kiểm tra mạng rồi thử lại.';

/** Thời gian chờ tối đa một request: gửi ảnh (multipart) 60 giây, JSON 20 giây. */
export const FORM_TIMEOUT_MS = 60_000;
export const JSON_TIMEOUT_MS = 20_000;

/** Giây phải chờ theo Retry-After (chỉ dạng số giây); null khi thiếu hay không hợp lệ. */
export function parseRetryAfter(raw: string | null | undefined): number | null {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Đọc lỗi RFC 9457 của API; body lạ thì dùng thông báo chung. */
export function toApiError(status: number, body: unknown): ApiError {
  const p = (body ?? {}) as Partial<ProblemDetails>;
  const message =
    p.detail || p.title || `Máy chủ trả lỗi ${status}. Thử lại sau.`;
  return new ApiError(
    status,
    p.code ?? 'INTERNAL_ERROR',
    message,
    p.errors ?? [],
  );
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** multipart/form-data (ảnh phiếu); không đặt Content-Type để fetch tự thêm boundary. */
  form?: FormData;
  /** Truyền token sẵn có (ví dụ ngay sau khi đăng nhập); bỏ trống thì lấy từ phiên Supabase. */
  token?: string | null;
  fetchImpl?: typeof fetch;
  /** Ghi đè thời gian chờ (ms); mặc định theo loại request. */
  timeoutMs?: number;
}

export async function api<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const token =
    options.token === undefined ? await getAccessToken() : options.token;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.body !== undefined && !options.form)
    headers['Content-Type'] = 'application/json';

  // Request treo (mạng chập chờn khi tải ảnh) thì huỷ sau thời gian chờ, để hàng đợi không kẹt mãi ở một ảnh.
  const controller = new AbortController();
  const timeoutMs =
    options.timeoutMs ?? (options.form ? FORM_TIMEOUT_MS : JSON_TIMEOUT_MS);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let res: Response;
  try {
    res = await (options.fetchImpl ?? fetch)(`${env.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.form ??
        (options.body === undefined ? undefined : JSON.stringify(options.body)),
      signal: controller.signal,
    });
  } catch (e) {
    // Hết giờ hay AbortError đều coi là lỗi mạng: hàng đợi giữ ảnh và thử lại sau.
    const aborted = timedOut || (e instanceof Error && e.name === 'AbortError');
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      aborted ? TIMEOUT_ERROR : NETWORK_ERROR,
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const base = toApiError(res.status, data);
    if (res.status === 429) {
      // Giới hạn tần suất (RB-70): hàng đợi chờ đúng số giây máy chủ yêu cầu.
      const wait = parseRetryAfter(res.headers?.get('Retry-After'));
      throw new ApiError(
        429,
        base.code === 'INTERNAL_ERROR' ? 'RATE_LIMITED' : base.code,
        wait
          ? `Gọi quá nhiều lần. Chờ ${wait} giây rồi thử lại.`
          : base.message,
        base.fieldErrors,
        wait,
      );
    }
    throw base;
  }
  return data as T;
}
