import type { PaperSheetView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import {
  PaperScanQueue,
  QUEUE_MAX_AGE_MS,
  browserStore,
  type PaperScanItem,
  type PaperScanStore,
  type ScanOutcome,
} from './queue';

const memory = (seed: PaperScanItem[] = []) => {
  const map = new Map(seed.map((i) => [i.id, i]));
  const store: PaperScanStore = {
    persistent: true,
    all: async () => [...map.values()],
    has: async (id) => map.has(id),
    put: async (i) => void map.set(i.id, i),
    remove: async (id) => void map.delete(id),
  };
  return { map, store };
};

const shot = (id: string) => ({
  id,
  examId: 'exam',
  source: 'CAMERA' as const,
  name: '',
  type: 'image/jpeg',
  bytes: new ArrayBuffer(4),
  thumb: '',
});
const sheet = (id: string) => ({ id: `sheet-${id}` }) as PaperSheetView;

function setup(
  upload: (i: PaperScanItem) => Promise<PaperSheetView>,
  seed: PaperScanItem[] = [],
) {
  const { map, store } = memory(seed);
  const clock = { now: 1_000_000_000_000, account: 'ha' as string | null };
  const queue = new PaperScanQueue(
    store,
    upload,
    () => clock.account,
    () => clock.now,
  );
  const outcomes: ScanOutcome[] = [];
  queue.onOutcome((o) => outcomes.push(o));
  return { queue, map, clock, outcomes };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('PaperScanQueue', () => {
  it('cất ảnh trước khi gửi, gửi xong thì xoá', async () => {
    const seen: boolean[] = [];
    const s = setup(async (i) => {
      seen.push(s.map.has(i.id));
      return sheet(i.id);
    });
    await s.queue.add(shot('a'));
    await s.queue.kick();
    await jest.runAllTimersAsync();
    expect(seen).toEqual([true]);
    expect(s.map.size).toBe(0);
    expect(s.outcomes).toMatchObject([
      { kind: 'uploaded', sheet: { id: 'sheet-a' } },
    ]);
  });

  it('mất mạng thì giữ ảnh, thử lại cùng mã; có mạng thì gửi hết', async () => {
    let online = false;
    const ids: string[] = [];
    const s = setup(async (i) => {
      ids.push(i.id);
      if (!online) throw new ApiError(0, 'NETWORK', 'mất mạng');
      return sheet(i.id);
    });
    await s.queue.add(shot('a'));
    await s.queue.add(shot('b'));
    await jest.advanceTimersByTimeAsync(0);
    expect(s.map.size).toBe(2);
    // Đang mất mạng: ảnh đầu lỗi thì không thử tiếp ảnh sau.
    ids.length = 0;
    await s.queue.kick(true);
    expect(ids).toEqual(['a']);
    online = true;
    await s.queue.kick(true);
    expect(s.map.size).toBe(0);
    expect(s.outcomes.map((o) => o.item.id).sort()).toEqual(['a', 'b']);
  });

  it('tự thử lại khi đến giờ hẹn', async () => {
    let calls = 0;
    const s = setup(async (i) => {
      if (++calls === 1) throw new ApiError(503, 'HTTP_ERROR', 'lỗi máy chủ');
      return sheet(i.id);
    });
    await s.queue.add(shot('a'));
    await jest.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);
    s.clock.now += 2_000;
    await jest.advanceTimersByTimeAsync(2_000);
    expect(calls).toBe(2);
    expect(s.map.size).toBe(0);
  });

  it('máy chủ bảo chờ thì không gửi ảnh nào trước giờ đó', async () => {
    let limited = true;
    const ids: string[] = [];
    const s = setup(async (i) => {
      ids.push(i.id);
      if (limited) throw new ApiError(429, 'RATE_LIMITED', 'chờ', [], 60);
      return sheet(i.id);
    });
    await s.queue.add(shot('a'));
    await s.queue.add(shot('b'));
    await s.queue.add(shot('c'));
    for (let i = 0; i < 59; i++) {
      s.clock.now += 1_000;
      await jest.advanceTimersByTimeAsync(1_000);
    }
    expect(ids).toEqual(['a']);
    limited = false;
    s.clock.now += 2_000;
    await jest.advanceTimersByTimeAsync(2_000);
    expect(ids).toEqual(['a', 'a', 'b', 'c']);
    expect(s.map.size).toBe(0);
  });

  it('ảnh đã xoá ở tab khác thì không gửi, cũng không ghi lại vào kho', async () => {
    const { map, store } = memory();
    let online = false;
    const upload = jest.fn(async (i: PaperScanItem) => {
      if (!online) throw new ApiError(0, 'NETWORK', 'mất mạng');
      return sheet(i.id);
    });
    const tab = () =>
      new PaperScanQueue(
        store,
        upload,
        () => 'ha',
        () => 1_000_000_000_000,
      );
    const first = tab();
    await first.add(shot('a'));
    await jest.advanceTimersByTimeAsync(0);
    const second = tab();
    await second.kick();
    await first.discard('a');
    upload.mockClear();
    online = true;
    await second.kick(true);
    expect(upload).not.toHaveBeenCalled();
    expect(second.snapshot()).toEqual([]);
    expect(map.size).toBe(0);
  });

  it('ảnh không đọc được thì bỏ và báo, không gửi lại mãi', async () => {
    const s = setup(async (i) => {
      if (i.id === 'a')
        throw new ApiError(422, 'PAPER_SHEET_UNREADABLE', 'không thấy mốc');
      return sheet(i.id);
    });
    await s.queue.add(shot('a'));
    await s.queue.add(shot('b'));
    await jest.runAllTimersAsync();
    expect(s.outcomes.map((o) => o.kind)).toEqual(['dropped', 'uploaded']);
    expect(s.map.size).toBe(0);
  });

  it('không gửi ảnh của người khác trên máy dùng chung', async () => {
    const sent: string[] = [];
    const s = setup(
      async (i) => {
        sent.push(i.id);
        return sheet(i.id);
      },
      [
        {
          ...shot('cu'),
          accountId: 'vinh',
          createdAt: 999_999_999_000,
          attempts: 0,
          nextAttemptAt: 0,
        },
      ],
    );
    await s.queue.kick();
    expect(sent).toEqual([]);
    expect(s.map.has('cu')).toBe(true);
    s.clock.account = null;
    await s.queue.kick();
    expect(sent).toEqual([]);
    s.clock.account = 'vinh';
    await s.queue.kick();
    expect(sent).toEqual(['cu']);
  });

  it('xoá ảnh quá 7 ngày của mọi tài khoản', async () => {
    const old = (id: string, accountId: string): PaperScanItem => ({
      ...shot(id),
      accountId,
      createdAt: 1_000_000_000_000 - QUEUE_MAX_AGE_MS,
      attempts: 9,
      nextAttemptAt: 0,
    });
    const upload = jest.fn(async (i: PaperScanItem) => sheet(i.id));
    const s = setup(upload, [old('a', 'ha'), old('v', 'vinh')]);
    await s.queue.kick();
    expect(s.map.size).toBe(0);
    expect(upload).not.toHaveBeenCalled();
    // Chỉ báo cho chủ của ảnh.
    expect(s.outcomes.map((o) => o.item.id)).toEqual(['a']);
  });
});

describe('browserStore', () => {
  const item: PaperScanItem = {
    ...shot('a'),
    accountId: 'ha',
    createdAt: 1,
    attempts: 0,
    nextAttemptAt: 0,
  };
  const later = (fn: () => void) => void Promise.resolve().then(fn);

  /** IndexedDB giả: request nào cũng thành công, giao dịch thì xong hoặc bị huỷ vì hết chỗ. */
  function fakeIndexedDb(full: boolean) {
    const rows = new Map<string, PaperScanItem>();
    const request = (result: unknown) => {
      const r = { result } as { result: unknown; onsuccess?: () => void };
      later(() => r.onsuccess?.());
      return r;
    };
    const transaction = (_: string, mode: string) => {
      const tx = {
        error: null as unknown,
        oncomplete: undefined as (() => void) | undefined,
        onabort: undefined as (() => void) | undefined,
        objectStore: () => ({
          getAll: () => request([...rows.values()]),
          count: (id: string) => request(rows.has(id) ? 1 : 0),
          put: (i: PaperScanItem) => {
            if (!full) rows.set(i.id, i);
            return request(i.id);
          },
          delete: (id: string) => {
            rows.delete(id);
            return request(undefined);
          },
        }),
      };
      setTimeout(() => {
        if (full && mode === 'readwrite') {
          tx.error = new DOMException('hết chỗ', 'QuotaExceededError');
          tx.onabort?.();
        } else tx.oncomplete?.();
      }, 5);
      return tx;
    };
    return { open: () => request({ transaction }) };
  }
  const use = (full: boolean) =>
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      value: fakeIndexedDb(full),
    });
  afterEach(() => Reflect.deleteProperty(globalThis, 'indexedDB'));

  it('ghi xong giao dịch mới coi là đã cất', async () => {
    use(false);
    const store = browserStore();
    const put = store.put(item);
    await jest.advanceTimersByTimeAsync(10);
    await put;
    expect(store.persistent).toBe(true);
    expect(await store.has('a')).toBe(true);
    expect(await store.has('b')).toBe(false);
  });

  it('hết chỗ lúc kết thúc giao dịch thì giữ trong trang và nói là chưa cất được', async () => {
    use(true);
    const store = browserStore();
    const put = store.put(item);
    await jest.advanceTimersByTimeAsync(10);
    await put;
    expect(store.persistent).toBe(false);
    expect(await store.has('a')).toBe(true);
    expect(await store.all()).toEqual([item]);
  });
});
