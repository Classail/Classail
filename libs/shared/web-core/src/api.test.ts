import {
  api,
  ApiError,
  isTransientError,
  retryTransient,
  setApiErrorHandler,
} from './api';

const network = () => new ApiError(0, 'NETWORK', 'mất kết nối');
const noWait = (_ms: number) => Promise.resolve();

describe('isTransientError', () => {
  it('lỗi mạng (CORS khi máy chủ ngủ) và 502, 503, 504 là tạm thời', () => {
    expect(isTransientError(network())).toBe(true);
    for (const status of [502, 503, 504])
      expect(isTransientError(new ApiError(status, 'HTTP_ERROR', ''))).toBe(
        true,
      );
  });

  it('lỗi nghiệp vụ, 401, 500 và lỗi không phải ApiError thì không', () => {
    for (const status of [400, 401, 403, 404, 429, 500])
      expect(isTransientError(new ApiError(status, 'X', ''))).toBe(false);
    expect(isTransientError(new Error('x'))).toBe(false);
  });
});

describe('retryTransient', () => {
  it('máy chủ đang khởi động: thử lại với thời gian chờ giãn dần rồi trả kết quả', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(network())
      .mockRejectedValueOnce(new ApiError(503, 'HTTP_ERROR', ''))
      .mockResolvedValue('ok');
    const wait = jest.fn(noWait);
    const onRetry = jest.fn();

    await expect(
      retryTransient(fn, { delays: [10, 20, 40], wait, onRetry }),
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls.map(([ms]) => ms)).toEqual([10, 20]);
    expect(onRetry.mock.calls.map(([n]) => n)).toEqual([1, 2]);
  });

  it('hết lượt thử thì ném lỗi của lần cuối', async () => {
    const last = network();
    const fn = jest
      .fn()
      .mockRejectedValueOnce(network())
      .mockRejectedValueOnce(network())
      .mockRejectedValue(last);

    await expect(
      retryTransient(fn, { delays: [1, 1], wait: noWait }),
    ).rejects.toBe(last);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('lỗi không tạm thời (401) ném ngay, không thử lại', async () => {
    const unauthorized = new ApiError(401, 'UNAUTHENTICATED', '');
    const fn = jest.fn().mockRejectedValue(unauthorized);
    const wait = jest.fn(noWait);

    await expect(retryTransient(fn, { wait })).rejects.toBe(unauthorized);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });
});

describe('fetch của lớp gọi API', () => {
  it("không đặt cache: 'no-store': chế độ đó làm Chromium hỏi preflight lại ở mọi request khác origin", async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"ok":true}',
      headers: new Headers(),
    } as Response);
    global.fetch = fetchMock as typeof fetch;

    await expect(api('/health', { auth: false })).resolves.toEqual({
      ok: true,
    });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    // API tự gửi Cache-Control: no-store (apps/api/src/main.ts) nên response vẫn không bị lưu.
    expect(init.cache).toBeUndefined();
  });

  it('đứt mạng hoặc hết hạn chờ giữa lúc đọc thân response là lỗi mạng (ApiError NETWORK), thử lại được', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError');
      },
      headers: new Headers(),
    } as unknown as Response) as typeof fetch;
    const failure = await api('/health', { auth: false }).catch((e) => e);
    expect(failure).toMatchObject({ status: 0, code: 'NETWORK' });
    expect(isTransientError(failure)).toBe(true);
  });
});

describe('xử lý chung theo mã lỗi: ACCOUNT_SUSPENDED (RB-118), TERMS_NOT_ACCEPTED (RB-62)', () => {
  afterEach(() => {
    setApiErrorHandler('ACCOUNT_SUSPENDED', null);
    setApiErrorHandler('TERMS_NOT_ACCEPTED', null);
  });

  it('báo cho phiên đăng nhập rồi vẫn ném lỗi cho nơi gọi', async () => {
    const detail = 'Tài khoản đã bị khoá. Liên hệ đội vận hành Classail.';
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ code: 'ACCOUNT_SUSPENDED', detail }),
      headers: new Headers(),
    } as Response) as typeof fetch;
    const handler = jest.fn();
    setApiErrorHandler('ACCOUNT_SUSPENDED', handler);

    await expect(api('/classes')).rejects.toMatchObject({
      status: 403,
      code: 'ACCOUNT_SUSPENDED',
      message: detail,
    });
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'ACCOUNT_SUSPENDED' }),
    );
  });

  it('TERMS_NOT_ACCEPTED ở request bất kỳ gọi handler đã đăng ký rồi vẫn ném lỗi', async () => {
    const detail =
      'Bạn cần đồng ý Điều khoản sử dụng và Chính sách quyền riêng tư trước khi tiếp tục.';
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ code: 'TERMS_NOT_ACCEPTED', detail }),
      headers: new Headers(),
    } as Response) as typeof fetch;
    const suspended = jest.fn();
    const terms = jest.fn();
    setApiErrorHandler('ACCOUNT_SUSPENDED', suspended);
    setApiErrorHandler('TERMS_NOT_ACCEPTED', terms);

    await expect(
      api('/live-sessions/join', { method: 'POST' }),
    ).rejects.toMatchObject({
      status: 403,
      code: 'TERMS_NOT_ACCEPTED',
      message: detail,
    });
    expect(terms).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'TERMS_NOT_ACCEPTED' }),
    );
    expect(suspended).not.toHaveBeenCalled();
  });

  it('lỗi khác không gọi', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ code: 'NOT_OWNER', detail: 'Không có quyền.' }),
      headers: new Headers(),
    } as Response) as typeof fetch;
    const handler = jest.fn();
    setApiErrorHandler('ACCOUNT_SUSPENDED', handler);
    await expect(api('/classes')).rejects.toMatchObject({ code: 'NOT_OWNER' });
    expect(handler).not.toHaveBeenCalled();
  });
});
