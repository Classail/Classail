import {
  CHUNK_SIZE,
  safeKey,
  secureStorage,
  splitIntoChunks,
} from './secure-storage';

const mockStore = new Map<string, string>();
/** Khoá mà Keystore "không giải mã được": đọc là ném lỗi (Android cài lại app, khôi phục bản sao lưu). */
const mockCorrupt = new Set<string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => {
    if (mockCorrupt.has(k))
      throw new Error('Could not decrypt the item in SecureStore');
    return mockStore.get(k) ?? null;
  }),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockStore.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockStore.delete(k);
  }),
}));

const KEY = 'sb-abc-auth-token';

describe('secureStorage', () => {
  beforeEach(() => {
    mockStore.clear();
    mockCorrupt.clear();
  });

  it('đổi ký tự SecureStore không nhận thành gạch dưới', () => {
    expect(safeKey('sb:abc/auth token')).toBe('sb_abc_auth_token');
  });

  it('chia chuỗi dài thành phần không quá CHUNK_SIZE', () => {
    const parts = splitIntoChunks('x'.repeat(CHUNK_SIZE * 2 + 5));
    expect(parts.map((p) => p.length)).toEqual([CHUNK_SIZE, CHUNK_SIZE, 5]);
  });

  it('ghi rồi đọc lại đúng phiên dài nhiều phần, kể cả chữ có dấu', async () => {
    const value = JSON.stringify({
      token: 'a'.repeat(3000),
      name: 'Nguyễn Thu Hà',
    });
    await secureStorage.setItem(KEY, value);
    expect(Number(mockStore.get(`${KEY}.n`))).toBeGreaterThan(1);
    expect(await secureStorage.getItem(KEY)).toBe(value);
  });

  it('ghi giá trị ngắn hơn thì xoá các phần thừa của lần trước', async () => {
    await secureStorage.setItem(KEY, 'b'.repeat(CHUNK_SIZE * 3));
    await secureStorage.setItem(KEY, 'ngắn');
    expect(mockStore.has(`${KEY}.1`)).toBe(false);
    expect(await secureStorage.getItem(KEY)).toBe('ngắn');
  });

  it('chưa có gì hoặc thiếu một phần thì trả null', async () => {
    expect(await secureStorage.getItem(KEY)).toBeNull();
    await secureStorage.setItem(KEY, 'c'.repeat(CHUNK_SIZE * 2));
    mockStore.delete(`${KEY}.1`);
    expect(await secureStorage.getItem(KEY)).toBeNull();
  });

  it('Keystore không giải mã được một phần: trả null và xoá dữ liệu hỏng, không ném lỗi', async () => {
    await secureStorage.setItem(KEY, 'e'.repeat(CHUNK_SIZE * 2));
    mockCorrupt.add(`${KEY}.1`);
    await expect(secureStorage.getItem(KEY)).resolves.toBeNull();
    expect(mockStore.has(`${KEY}.n`)).toBe(false);
    expect(mockStore.has(`${KEY}.0`)).toBe(false);
    expect(mockStore.has(`${KEY}.1`)).toBe(false);
  });

  it('Keystore không giải mã được khoá đếm: trả null và vẫn xoá được các phần', async () => {
    await secureStorage.setItem(KEY, 'f'.repeat(CHUNK_SIZE * 3));
    mockCorrupt.add(`${KEY}.n`);
    await expect(secureStorage.getItem(KEY)).resolves.toBeNull();
    expect(mockStore.size).toBe(0);
  });

  it('removeItem xoá hết các phần', async () => {
    await secureStorage.setItem(KEY, 'd'.repeat(CHUNK_SIZE * 2));
    await secureStorage.removeItem(KEY);
    expect(mockStore.size).toBe(0);
  });
});
