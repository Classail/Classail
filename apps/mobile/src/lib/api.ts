import type { FieldError, ProblemDetails } from '@aquora/contracts';
import { env } from './env';
import { getAccessToken } from './supabase';

// Lớp gọi REST của app (ADR-0002): kiểu request và response lấy từ @aquora/contracts, lỗi theo RFC 9457.

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const NETWORK_ERROR =
  'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';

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

  let res: Response;
  try {
    res = await (options.fetchImpl ?? fetch)(`${env.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.form ??
        (options.body === undefined ? undefined : JSON.stringify(options.body)),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR);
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
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}
