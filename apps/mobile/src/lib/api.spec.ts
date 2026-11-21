import { api, ApiError, NETWORK_ERROR, toApiError } from './api';

jest.mock('./supabase', () => ({
  getAccessToken: jest.fn(async () => 'token-ha'),
}));

const json = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }) as Response;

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
