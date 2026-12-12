import {
  api,
  ApiError,
  FORM_TIMEOUT_MS,
  JSON_TIMEOUT_MS,
  NETWORK_ERROR,
  parseRetryAfter,
  TIMEOUT_ERROR,
  toApiError,
} from './api';

jest.mock('./supabase', () => ({
  getAccessToken: jest.fn(async () => 'token-ha'),
}));

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name] ?? null },
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }) as unknown as Response;

/** fetch giả không bao giờ trả lời; chỉ kết thúc khi bị huỷ qua signal. */
const hangingFetch = () =>
  jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const e = new Error('Aborted');
          e.name = 'AbortError';
          reject(e);
        });
      }),
  ) as unknown as jest.MockedFunction<typeof fetch>;

describe('api', () => {
  it('gửi Bearer token của phiên và trả JSON', async () => {
    const fetchImpl = jest.fn(async () => json(200, { id: 'x' }));
    await expect(api('/me', { fetchImpl })).resolves.toEqual({ id: 'x' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toMatch(/\/me$/);
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer token-ha',
    );
  });

  it('dùng token truyền vào thay cho phiên', async () => {
    const fetchImpl = jest.fn(async () => json(200, {}));
    await api('/me', { fetchImpl, token: 'moi-dang-nhap' });
    const init = (
      fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    )[1];
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer moi-dang-nhap',
    );
  });

  it('204 trả undefined', async () => {
    const fetchImpl = jest.fn(async () => json(204, undefined));
    await expect(
      api('/x', { fetchImpl, method: 'DELETE' }),
    ).resolves.toBeUndefined();
  });

  it('lỗi RFC 9457 thành ApiError giữ mã và thông báo', async () => {
    const fetchImpl = jest.fn(async () =>
      json(403, {
        status: 403,
        code: 'ORG_ROLE_REQUIRED',
        title: 'Không có quyền',
        detail: 'Cần vai trò Giảng viên.',
      }),
    );
    await expect(api('/classes', { fetchImpl })).rejects.toMatchObject({
      status: 403,
      code: 'ORG_ROLE_REQUIRED',
      message: 'Cần vai trò Giảng viên.',
    });
  });

  it('mất mạng thành ApiError NETWORK_ERROR', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(api('/me', { fetchImpl })).rejects.toEqual(
      new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR),
    );
  });

  it('body lạ thì dùng thông báo chung theo mã HTTP', () => {
    const e = toApiError(502, null);
    expect(e.code).toBe('INTERNAL_ERROR');
    expect(e.message).toContain('502');
  });

  it('429 đọc Retry-After để hàng đợi biết phải chờ bao lâu', async () => {
    const fetchImpl = jest.fn(async () =>
      json(
        429,
        { status: 429, code: 'RATE_LIMITED', title: 'Gọi quá nhiều lần' },
        { 'Retry-After': '7' },
      ),
    );
    await expect(api('/me', { fetchImpl })).rejects.toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      retryAfter: 7,
      message: expect.stringContaining('7 giây'),
    });
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('abc')).toBeNull();
    expect(parseRetryAfter('0')).toBeNull();
    expect(parseRetryAfter('12')).toBe(12);
  });
});

describe('api hết giờ chờ', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('request JSON treo quá 20 giây thì huỷ, thành NETWORK_ERROR để thử lại', async () => {
    const fetchImpl = hangingFetch();
    const pending = api('/me', { fetchImpl });
    const result = expect(pending).rejects.toEqual(
      new ApiError(0, 'NETWORK_ERROR', TIMEOUT_ERROR),
    );
    await jest.advanceTimersByTimeAsync(JSON_TIMEOUT_MS);
    await result;
    const init = (
      fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    )[1];
    expect(init.signal?.aborted).toBe(true);
  });

  it('gửi ảnh (multipart) chờ tới 60 giây; chưa hết giờ thì không huỷ', async () => {
    const fetchImpl = hangingFetch();
    const form = new FormData();
    const pending = api('/paper-exams/e1/sheets', {
      method: 'POST',
      form,
      fetchImpl,
    });
    const result = expect(pending).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
    await jest.advanceTimersByTimeAsync(JSON_TIMEOUT_MS);
    const init = (
      fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    )[1];
    expect(init.signal?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(FORM_TIMEOUT_MS - JSON_TIMEOUT_MS);
    expect(init.signal?.aborted).toBe(true);
    await result;
  });

  it('timeoutMs ghi đè thời gian chờ mặc định', async () => {
    const fetchImpl = hangingFetch();
    const result = expect(
      api('/me', { fetchImpl, timeoutMs: 500 }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    await jest.advanceTimersByTimeAsync(500);
    await result;
  });

  it('trả lời kịp thì huỷ hẹn giờ, không còn timer treo', async () => {
    const fetchImpl = jest.fn(async () => json(200, { ok: true }));
    await expect(api('/me', { fetchImpl })).resolves.toEqual({ ok: true });
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('api multipart', () => {
  it('gửi FormData nguyên vẹn và không tự đặt Content-Type', async () => {
    const fetchImpl = jest.fn(async () => json(201, { id: 's1' }));
    const form = new FormData();
    form.append('source', 'CAMERA');
    await api('/paper-exams/e1/sheets', { method: 'POST', form, fetchImpl });
    const init = (
      fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    )[1];
    expect(init.body).toBe(form);
    expect(
      (init.headers as Record<string, string>)['Content-Type'],
    ).toBeUndefined();
  });
});
