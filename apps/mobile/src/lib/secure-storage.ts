import * as SecureStore from 'expo-secure-store';

// Lưu phiên Supabase trong Keychain (iOS) và Keystore (Android) qua expo-secure-store. Một giá trị SecureStore nên
// dưới 2048 byte, còn phiên Supabase (access token, refresh token, hồ sơ) thường dài hơn, nên chia thành nhiều phần.

/** Độ dài mỗi phần, để dưới giới hạn 2048 byte kể cả khi chữ có dấu chiếm nhiều byte. */
export const CHUNK_SIZE = 600;

/** SecureStore chỉ nhận khoá gồm chữ, số, ".", "-", "_". */
export function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

const countKey = (key: string) => `${safeKey(key)}.n`;
const partKey = (key: string, i: number) => `${safeKey(key)}.${i}`;

export function splitIntoChunks(value: string, size = CHUNK_SIZE): string[] {
  if (value.length === 0) return [''];
  const parts: string[] = [];
  for (let i = 0; i < value.length; i += size) {
    parts.push(value.slice(i, i + size));
  }
  return parts;
}

/** Bộ lưu trữ cho tuỳ chọn `auth.storage` của supabase-js. */
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = Number(await SecureStore.getItemAsync(countKey(key)));
    if (!Number.isInteger(count) || count <= 0) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(partKey(key, i));
      // Thiếu một phần là dữ liệu hỏng: coi như chưa đăng nhập.
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    const parts = splitIntoChunks(value);
    const old = Number(await SecureStore.getItemAsync(countKey(key))) || 0;
    for (let i = 0; i < parts.length; i += 1) {
      await SecureStore.setItemAsync(partKey(key, i), parts[i]);
    }
    for (let i = parts.length; i < old; i += 1) {
      await SecureStore.deleteItemAsync(partKey(key, i));
    }
    await SecureStore.setItemAsync(countKey(key), String(parts.length));
  },

  async removeItem(key: string): Promise<void> {
    const count = Number(await SecureStore.getItemAsync(countKey(key))) || 0;
    for (let i = 0; i < count; i += 1) {
      await SecureStore.deleteItemAsync(partKey(key, i));
    }
    await SecureStore.deleteItemAsync(countKey(key));
  },
};
