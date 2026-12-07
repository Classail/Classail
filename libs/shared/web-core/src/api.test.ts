import { ApiError, isTransientError, retryTransient } from './api';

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
