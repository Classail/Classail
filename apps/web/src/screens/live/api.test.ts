import { tr } from '@aquora/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';
import {
  LiveApiError,
  clearParticipantToken,
  getParticipantToken,
  getRoomInfo,
  liveApi,
  saveParticipantToken,
  saveRoomInfo,
} from './api';

const getSession = jest.fn();
jest.mock('@aquora/web-core/supabase', () => ({
  getSupabase: () => ({ auth: { getSession } }),
}));

const fetchMock = jest.fn();
const json = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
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

  it('lỗi máy chủ thành LiveApiError giữ mã, câu lỗi và lỗi từng trường; mất mạng là status 0', async () => {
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
    expect(failure).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Câu trả lời chưa hợp lệ.',
      fieldErrors: [{ field: 'response', message: 'Sai định dạng.' }],
    });

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(liveApi.lookup('123456')).rejects.toMatchObject({
      status: 0,
      message: tr(bLivePlayer, 'api.network'),
    });
  });

  it('204 trả undefined', async () => {
    fetchMock.mockResolvedValue(json(204, undefined));
    await expect(liveApi.leave('s-1', 'tok-an')).resolves.toBeUndefined();
  });
});

describe('lưu token và thông tin phòng khi trình duyệt chặn localStorage (SCRUM-289)', () => {
  it('không ném lỗi; đọc lại trả null', () => {
    const blocked = () => {
      throw new DOMException('Bị chặn', 'SecurityError');
    };
    const spies = [
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked),
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked),
      jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked),
    ];
    try {
      expect(() => saveParticipantToken('s-1', 'tok-an')).not.toThrow();
      expect(getParticipantToken('s-1')).toBeNull();
      expect(() => clearParticipantToken('s-1')).not.toThrow();
      expect(() => saveRoomInfo('s-1', '123456', 'CSC10004')).not.toThrow();
      expect(getRoomInfo('s-1')).toBeNull();
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
  });
});
