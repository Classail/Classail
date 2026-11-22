import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { QueueItem, QueueStore } from './queue';

// Lưu hàng đợi trong thư mục tài liệu riêng của app (không bị hệ điều hành dọn như thư mục cache, không lộ ra thư viện
// ảnh): ảnh ở scan-queue/<id>.jpg, danh sách ở scan-queue/queue.json.

const dir = () => new Directory(Paths.document, 'scan-queue');
const indexFile = () => new File(dir(), 'queue.json');

function ensureDir(): Directory {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

/**
 * Bản web (`expo start --web`, chỉ để xem giao diện khi phát triển) không có expo-file-system: hàng đợi giữ trong bộ
 * nhớ, đóng tab là mất; ảnh dùng thẳng đường dẫn tạm của trình duyệt.
 */
let memory: QueueItem[] = [];
const memoryQueueStore: QueueStore = {
  async load() {
    return memory;
  },
  async save(items) {
    memory = items;
  },
  async adopt(sourceUri) {
    return sourceUri;
  },
  async deleteFile() {
    return undefined;
  },
};

const nativeQueueStore: QueueStore = {
  async load() {
    const f = indexFile();
    if (!f.exists) return [];
    try {
      const items = JSON.parse(await f.text()) as QueueItem[];
      // Bỏ mục mà ảnh không còn (bị xoá ngoài ý muốn).
      return items.filter((i) => new File(i.fileUri).exists);
    } catch {
      return [];
    }
  },

  async save(items) {
    ensureDir();
    const f = indexFile();
    if (!f.exists) f.create();
    f.write(JSON.stringify(items));
  },

  async adopt(sourceUri, id) {
    const target = new File(ensureDir(), `${id}.jpg`);
    await new File(sourceUri).move(target);
    return target.uri;
  },

  async deleteFile(uri) {
    const f = new File(uri);
    if (f.exists) f.delete();
  },
};

export const fileQueueStore: QueueStore =
  Platform.OS === 'web' ? memoryQueueStore : nativeQueueStore;
