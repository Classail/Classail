import type { MeResponse } from '@classail/contracts';
import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { api, ApiError, NETWORK_ERROR } from './api';
import { readCachedMe } from './local-cache';
import { SessionProvider, useSession } from './session';

// Mở app khi mất mạng (SCRUM-183, RB-73): token hết hạn, supabase-js không làm mới được thì getSession() trả
// { session: null, error }; app phải dùng hồ sơ đã lưu chứ không đăng xuất.

const mockAuth = {
  getSession: jest.fn(),
  onAuthStateChange: jest.fn(() => ({
    data: { subscription: { unsubscribe: jest.fn() } },
  })),
  signOut: jest.fn(async () => ({ error: null })),
};
jest.mock('./supabase', () => ({
  getSupabase: () => ({ auth: mockAuth }),
  getAccessToken: jest.fn(async () => null),
}));
jest.mock('./env', () => ({
  isAuthConfigured: () => true,
  env: { apiUrl: 'http://localhost:3333/api/v1' },
}));
jest.mock('./api', () => {
  const actual = jest.requireActual('./api');
  return { ...actual, api: jest.fn() };
});
jest.mock('./local-cache', () => ({
  readCachedMe: jest.fn(async () => null),
  writeCachedMe: jest.fn(async () => undefined),
  clearLocalCache: jest.fn(async () => undefined),
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true })),
}));

const teacher = {
  id: 'gv-1',
  email: 'ha.nt@hcmus.edu.vn',
  name: 'Nguyễn Thu Hà',
  modes: ['teacher'],
  canTeachClasses: true,
} as unknown as MeResponse;

const mockApi = api as jest.MockedFunction<typeof api>;
const mockReadCachedMe = readCachedMe as jest.MockedFunction<
  typeof readCachedMe
>;

function Probe() {
  const { status, offline, me } = useSession();
  return (
    <Text testID="state">{`${status}|${offline}|${me?.email ?? ''}`}</Text>
  );
}

const renderSession = () =>
  render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );

const stateIs = (expected: string) =>
  waitFor(() =>
    expect(screen.getByTestId('state').props.children).toBe(expected),
  );

describe('SessionProvider khi mở app (SCRUM-183)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReadCachedMe.mockResolvedValue(null);
  });

  it('token hết hạn, không làm mới được vì mất mạng: dùng hồ sơ đã lưu, không đăng xuất', async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: null },
      error: new Error('Network request failed'),
    });
    mockApi.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR));
    mockReadCachedMe.mockResolvedValue(teacher);
    renderSession();
    await stateIs('signedIn|true|ha.nt@hcmus.edu.vn');
    expect(mockApi).toHaveBeenCalledWith('/me', { token: null });
  });

  it('phiên không còn mà máy chủ trả 401 thật: đăng xuất', async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: null },
      error: new Error('Invalid Refresh Token'),
    });
    mockApi.mockRejectedValue(
      new ApiError(401, 'UNAUTHENTICATED', 'Cần đăng nhập'),
    );
    mockReadCachedMe.mockResolvedValue(teacher);
    renderSession();
    await stateIs('signedOut|false|');
  });

  it('chưa từng đăng nhập (không phiên, không lỗi, không hồ sơ lưu): đăng xuất, không gọi /me', async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    renderSession();
    await stateIs('signedOut|false|');
    expect(mockApi).not.toHaveBeenCalled();
  });

  it('có phiên: nạp hồ sơ bằng access token', async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: { access_token: 'tok' } },
      error: null,
    });
    mockApi.mockResolvedValue(teacher);
    renderSession();
    await stateIs('signedIn|false|ha.nt@hcmus.edu.vn');
    expect(mockApi).toHaveBeenCalledWith('/me', { token: 'tok' });
  });

  it('getSession() ném lỗi: về màn đăng nhập, không kẹt ở màn chờ', async () => {
    mockAuth.getSession.mockRejectedValue(new Error('SecureStore hỏng'));
    renderSession();
    await stateIs('signedOut|false|');
  });
});
