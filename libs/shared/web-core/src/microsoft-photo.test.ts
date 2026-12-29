import type { MeResponse } from '@classail/contracts';
import { api } from './api';
import { syncMicrosoftPhoto } from './microsoft-photo';
import { useSession } from './session';

jest.mock('./supabase', () => ({
  getSupabase: () => null,
  signOut: jest.fn(),
}));
jest.mock('./api', () => ({ ...jest.requireActual('./api'), api: jest.fn() }));

const apiMock = jest.mocked(api);
const fetchMock = jest.fn();
const realFetch = global.fetch;
const flush = () => new Promise((resolve) => setTimeout(resolve));

const me = {
  id: 'acc-1',
  name: 'Trần Minh Anh',
  mustAcceptTerms: false,
  avatar: null,
  avatarChoice: 'PROVIDER',
  providerAvatar: null,
} as unknown as MeResponse;
const image = { url: 'https://kho/ms.webp', expiresAt: '2099-01-01T00:00:00Z' };

beforeEach(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockReset().mockResolvedValue({
    ok: true,
    blob: async () => new Blob(['anh'], { type: 'image/jpeg' }),
  });
  apiMock.mockReset().mockResolvedValue({
    ...me,
    name: 'Tên cũ',
    avatar: { kind: 'IMAGE', ...image },
    providerAvatar: image,
  });
  useSession.setState({ me });
});
afterAll(() => {
  global.fetch = realFetch;
});

describe('syncMicrosoftPhoto (RB-150)', () => {
  it('lấy ảnh từ Microsoft Graph, gửi lên với source=MICROSOFT, chỉ ghép phần ảnh vào hồ sơ', async () => {
    syncMicrosoftPhoto('token-ms');
    await flush();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graph.microsoft.com/v1.0/me/photo/$value',
      { headers: { Authorization: 'Bearer token-ms' } },
    );
    expect(apiMock).toHaveBeenCalledWith(
      '/me/avatar/image',
      expect.objectContaining({
        method: 'PUT',
        query: { source: 'MICROSOFT' },
      }),
    );
    expect(useSession.getState().me).toMatchObject({
      name: 'Trần Minh Anh',
      providerAvatar: image,
    });
  });

  it('tài khoản mới: chờ đồng ý điều khoản rồi mới lấy ảnh, chỉ một lần', async () => {
    useSession.setState({ me: { ...me, mustAcceptTerms: true } });
    syncMicrosoftPhoto('token-ms');
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    useSession.setState({ me });
    useSession.setState({ unread: 1 });
    await flush();
    expect(apiMock).toHaveBeenCalledTimes(1);
  });

  it('đã có ảnh nhà cung cấp, hay đăng xuất trước khi đồng ý điều khoản: không làm gì', async () => {
    useSession.setState({ me: { ...me, providerAvatar: image } });
    syncMicrosoftPhoto('token-ms');
    useSession.setState({ me: { ...me, mustAcceptTerms: true } });
    syncMicrosoftPhoto('token-ms');
    useSession.setState({ me: null });
    useSession.setState({ me: { ...me, id: 'acc-2' } });
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['không có ảnh (404)', async () => ({ ok: false, status: 404 })],
    ['tổ chức hay mạng chặn', async () => Promise.reject(new TypeError('x'))],
  ])('%s: bỏ qua, không gửi, không báo lỗi', async (_, reply) => {
    fetchMock.mockImplementation(reply);
    syncMicrosoftPhoto('token-ms');
    await flush();
    expect(apiMock).not.toHaveBeenCalled();
    expect(useSession.getState().me).toBe(me);
  });
});
