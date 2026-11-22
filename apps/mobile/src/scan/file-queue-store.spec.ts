import type { QueueItem, QueueStore } from './queue';

// Bản web của expo-file-system không có Directory, File: tạo đối tượng là ném lỗi như trình duyệt báo
// ("this.validatePath is not a function"). Trên web, hàng đợi phải chạy mà không đụng tới expo-file-system.

const webError = () => {
  throw new TypeError('this.validatePath is not a function');
};

function loadStore(os: 'web' | 'ios', fs: Record<string, unknown>): QueueStore {
  let store: QueueStore | undefined;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    jest.doMock('expo-file-system', () => fs);
    store = (
      require('./file-queue-store') as typeof import('./file-queue-store')
    ).fileQueueStore;
  });
  return store as QueueStore;
}

const item = (id: string): QueueItem =>
  ({
    id,
    fileUri: `blob:http://localhost:8081/${id}`,
    status: 'pending',
  }) as unknown as QueueItem;

describe('fileQueueStore (SCRUM-190)', () => {
  afterEach(() => jest.resetModules());

  it('bản web: không gọi expo-file-system, hàng đợi giữ trong bộ nhớ', async () => {
    const Directory = jest.fn(webError);
    const File = jest.fn(webError);
    const store = loadStore('web', { Directory, File, Paths: {} });
    await expect(store.load()).resolves.toEqual([]);
    await store.save([item('a')]);
    await expect(store.load()).resolves.toEqual([item('a')]);
    await expect(
      store.adopt('blob:http://localhost:8081/a', 'a'),
    ).resolves.toBe('blob:http://localhost:8081/a');
    await expect(store.deleteFile('blob:x')).resolves.toBeUndefined();
    expect(Directory).not.toHaveBeenCalled();
    expect(File).not.toHaveBeenCalled();
  });

  it('iOS, Android: vẫn đọc hàng đợi từ thư mục tài liệu của app', async () => {
    const Directory = jest.fn(() => ({ exists: true }));
    const File = jest.fn(() => ({ exists: false }));
    const store = loadStore('ios', {
      Directory,
      File,
      Paths: { document: {} },
    });
    await expect(store.load()).resolves.toEqual([]);
    expect(Directory).toHaveBeenCalledWith({}, 'scan-queue');
    expect(File).toHaveBeenCalled();
  });
});
