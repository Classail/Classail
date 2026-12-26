import { ApiError } from '@classail/web-core/api';
import { tr } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import {
  LiveApiError,
  clearParticipantToken,
  getParticipantToken,
  getRoomInfo,
  liveApi,
  liveErrorText,
  saveParticipantToken,
  saveRoomInfo,
} from './api';

const getSession = jest.fn();
jest.mock('@classail/web-core/supabase', () => ({
  getSupabase: () => ({ auth: { getSession } }),
}));

const fetchMock = jest.fn();
const json = (status: number, body: unknown, headers?: HeadersInit) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }) as unknown as Response;

beforeEach(() => {
  fetchMock.mockReset();
  getSession.mockReset().mockResolvedValue({ data: { session: null } });
  global.fetch = fetchMock as unknown as typeof fetch;
});

const sentHeaders = (call = 0) =>
  new Headers(fetchMock.mock.calls[call][1].headers as HeadersInit);

describe('liveApi qua lớp gọi REST chung (SCRUM-289)', () => {
  it('người chơi gửi X-Participant-Token, không kèm Bearer của tài khoản đang đăng nhập', async () => {
    getSession.mockResolvedValue({
      data: { session: { access_token: 'jwt-ha' } },
    });
    fetchMock.mockResolvedValue(
      json(200, { outcome: 'ACCEPTED', choice: 1, answeredAt: 'x' }),
    );
    const result = await liveApi.answer('s-1', 'tok-an', 0, 1);
    expect(result.outcome).toBe('ACCEPTED');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(
      /\/live-sessions\/s-1\/participants\/me\/answers\/0$/,
    );
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ choice: 1 });
    expect(sentHeaders().get('X-Participant-Token')).toBe('tok-an');
    expect(sentHeaders().get('Authorization')).toBeNull();
  });

  it('request live có hạn chờ: treo quá hạn thì báo lỗi mạng thay vì đứng mãi', async () => {
    fetchMock.mockResolvedValue(json(200, { sessionId: 's-1' }));
    await liveApi.me('s-1', 'tok-an');
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal?.aborted).toBe(false);

    // Tra PIN, vào phòng, tạo phiên không có hạn chờ: máy chủ đang khởi động lại trả lời chậm, và huỷ một POST vào
    // phòng đã tới máy chủ rồi bấm lại sẽ tạo người trùng.
    fetchMock.mockResolvedValue(json(200, { sessionId: 's-1' }));
    await liveApi.lookup('123456');
    await liveApi.join('s-1', { name: 'Minh Anh' });
    expect(fetchMock.mock.calls[1][1].signal).toBeUndefined();
    expect(fetchMock.mock.calls[2][1].signal).toBeUndefined();

    // fetch bị huỷ vì quá hạn ném TimeoutError: nơi gọi nhận ApiError NETWORK như khi mất mạng.
    fetchMock.mockRejectedValueOnce(
      new DOMException('The operation timed out.', 'TimeoutError'),
    );
    await expect(liveApi.me('s-1', 'tok-an')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK',
    });
  });

  it('chủ phiên gửi Bearer; chưa đăng nhập thì báo 401 mà không gọi máy chủ', async () => {
    await expect(liveApi.host('s-1')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
      message: tr(bLivePlayer, 'api.signInRequired'),
    });
    expect(fetchMock).not.toHaveBeenCalled();

    getSession.mockResolvedValue({
      data: { session: { access_token: 'jwt-ha' } },
    });
    fetchMock.mockResolvedValue(json(200, { id: 's-1' }));
    await liveApi.host('s-1');
    expect(sentHeaders().get('Authorization')).toBe('Bearer jwt-ha');
    expect(sentHeaders().get('X-Participant-Token')).toBeNull();
  });

  it('lỗi máy chủ là ApiError của lib/api (LiveApiError) giữ mã, câu lỗi và lỗi từng trường; mất mạng là status 0', async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, {
        code: 'VALIDATION_FAILED',
        detail: 'Câu trả lời chưa hợp lệ.',
        errors: [{ field: 'response', message: 'Sai định dạng.' }],
      }),
    );
    const failure = await liveApi
      .answer('s-1', 'tok-an', 0, { choices: [0] })
      .catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(LiveApiError);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Câu trả lời chưa hợp lệ.',
      fieldErrors: [{ field: 'response', message: 'Sai định dạng.' }],
    });

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(liveApi.lookup('123456')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK',
    });
  });

  it('429 kèm Retry-After thành ApiError RATE_LIMITED có retryAfter; liveErrorText giữ câu lỗi', async () => {
    fetchMock.mockResolvedValue(
      json(429, { code: 'RATE_LIMITED' }, { 'Retry-After': '7' }),
    );
    const failure = await liveApi.lookup('123456').catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status: 429, retryAfter: 7 });
    expect(liveErrorText(failure, 'dự phòng')).toBe(
      (failure as ApiError).message,
    );
  });

  it('liveErrorText: lỗi khác ApiError giữ message, không phải Error thì dùng câu dự phòng', () => {
    expect(liveErrorText(new Error('socket đóng'), 'dự phòng')).toBe(
      'socket đóng',
    );
    expect(liveErrorText('x', 'dự phòng')).toBe('dự phòng');
  });

  it('204 trả undefined', async () => {
    fetchMock.mockResolvedValue(json(204, undefined));
    await expect(liveApi.leave('s-1', 'tok-an')).resolves.toBeUndefined();
  });
});

describe('lưu token và thông tin phòng khi trình duyệt chặn localStorage (SCRUM-289)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
  });

  it('không ném lỗi; vé và phòng còn giữ trong tab này, xoá rồi thì đọc lại trả null', () => {
    const blocked = () => {
      throw new DOMException('Bị chặn', 'SecurityError');
    };
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(saveParticipantToken('s-1', 'tok-an')).toBe(false);
    expect(saveRoomInfo('s-1', '123456', 'CSC10004')).toBe(false);
    expect(getParticipantToken('s-1')).toBe('tok-an');
    expect(getRoomInfo('s-1')).toEqual({ pin: '123456', title: 'CSC10004' });
    expect(() => clearParticipantToken('s-1')).not.toThrow();
    expect(getParticipantToken('s-1')).toBeNull();
  });

  it('setItem ném lỗi: báo không lưu được nhưng tab này vẫn đọc lại được vé và phòng', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(saveParticipantToken('live-1', 'tok-1')).toBe(false);
    expect(saveRoomInfo('live-1', '123456', 'CSC10004 · Ôn tập')).toBe(false);
    expect(getParticipantToken('live-1')).toBe('tok-1');
    expect(getRoomInfo('live-1')).toEqual({
      pin: '123456',
      title: 'CSC10004 · Ôn tập',
    });
  });

  it('lưu được thì trả true và đọc từ localStorage', () => {
    expect(saveParticipantToken('live-2', 'tok-2')).toBe(true);
    expect(localStorage.getItem('aq-live-token-live-2')).toBe('tok-2');
    expect(getParticipantToken('live-2')).toBe('tok-2');
  });
});
