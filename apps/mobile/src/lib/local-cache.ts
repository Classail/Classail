import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { MeResponse } from '@classail/contracts';
import { secureStorage } from './secure-storage';

// Bộ nhớ đệm để mở được app khi mất mạng (SCRUM-183): danh sách lớp, bài, chi tiết đề ở thư mục riêng của app; hồ sơ
// `/me` (có email) ở Keychain/Keystore. Không lưu dữ liệu sinh viên (phiếu, bài làm, MSSV, họ tên). Xoá hết khi đăng
// xuất. Bản web không có hai kho này nên bỏ qua.

const supported = Platform.OS !== 'web';
const dir = () => new Directory(Paths.document, 'api-cache');
const fileOf = (key: string) =>
  new File(dir(), `${key.replace(/[^A-Za-z0-9._-]/g, '_')}.json`);
const ME_KEY = 'classail.me';

export async function readCache<T>(key: string): Promise<T | null> {
  if (!supported) return null;
  try {
    const f = fileOf(key);
    return f.exists ? (JSON.parse(await f.text()) as T) : null;
  } catch {
    return null;
  }
}

export async function writeCache(key: string, value: unknown): Promise<void> {
  if (!supported) return;
  try {
    const d = dir();
    if (!d.exists) d.create({ intermediates: true });
    const f = fileOf(key);
    if (!f.exists) f.create();
    f.write(JSON.stringify(value));
  } catch {
    // Không lưu được bộ nhớ đệm thì thôi, app vẫn chạy khi có mạng.
  }
}

export async function readCachedMe(): Promise<MeResponse | null> {
  if (!supported) return null;
  try {
    const raw = await secureStorage.getItem(ME_KEY);
    return raw ? (JSON.parse(raw) as MeResponse) : null;
  } catch {
    return null;
  }
}

export async function writeCachedMe(me: MeResponse): Promise<void> {
  if (!supported) return;
  await secureStorage
    .setItem(ME_KEY, JSON.stringify(me))
    .catch(() => undefined);
}

export async function clearLocalCache(): Promise<void> {
  if (!supported) return;
  await secureStorage.removeItem(ME_KEY).catch(() => undefined);
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {
    // bỏ qua
  }
}
