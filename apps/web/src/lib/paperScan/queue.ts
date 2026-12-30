import type { PaperSheetSource, PaperSheetView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';

/**
 * Hàng đợi ảnh phiếu chờ gửi (RB-73). Ảnh vừa chụp được cất trong trình duyệt trước rồi mới gửi, nên mất mạng hay lỡ
 * đóng trang không mất ảnh. Gửi xong thì xoá ngay; ảnh chưa gửi được sau 7 ngày cũng xoá. Mã `id` gửi kèm làm
 * `clientUploadId` nên gửi lại không tạo phiếu thứ hai.
 */
export interface PaperScanItem {
  id: string;
  examId: string;
  /** Ảnh chỉ được gửi bằng phiên của người đã chụp (máy dùng chung, đổi tài khoản). */
  accountId: string;
  source: PaperSheetSource;
  /** Tên tệp gốc khi chọn từ máy; rỗng khi chụp. */
  name: string;
  type: string;
  bytes: ArrayBuffer;
  /** Ảnh thu nhỏ (data URL) để nhận ra phiếu trong danh sách. */
  thumb: string;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
}

export type ScanOutcome =
  | { kind: 'uploaded'; item: PaperScanItem; sheet: PaperSheetView }
  | { kind: 'dropped'; item: PaperScanItem; error: unknown }
  | { kind: 'expired'; item: PaperScanItem };

export interface PaperScanStore {
  /** false khi trình duyệt không cho lưu (ẩn danh, chặn lưu trữ): ảnh chỉ còn trong trang đang mở. */
  readonly persistent: boolean;
  all(): Promise<PaperScanItem[]>;
  /** Ảnh còn trong kho không: tab khác có thể đã gửi hoặc xoá. */
  has(id: string): Promise<boolean>;
  put(item: PaperScanItem): Promise<void>;
  remove(id: string): Promise<void>;
}

export const QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

/** Lỗi do chính ảnh hoặc bài kiểm tra: gửi lại cũng vậy nên bỏ khỏi hàng đợi và báo người dùng. */
const FINAL_CODES = new Set([
  'PAPER_SHEET_UNREADABLE',
  'PAPER_SHEET_IMAGE_INVALID',
  'PAPER_EXAM_NOT_LOCKED',
  'PAPER_EXAM_PUBLISHED',
  'NOT_FOUND',
  'PAPER_EXAM_NOT_FOUND',
  'NOT_OWNER',
  'VALIDATION_FAILED',
]);

export const isFinal = (e: unknown) =>
  e instanceof ApiError && (e.status === 413 || FINAL_CODES.has(e.code));

export const retryWait = (e: unknown, attempts: number) =>
  e instanceof ApiError && e.retryAfter
    ? e.retryAfter * 1000
    : RETRY_MS[Math.min(attempts, RETRY_MS.length) - 1];

export class PaperScanQueue {
  private items: PaperScanItem[] = [];
  private loading: Promise<void> | null = null;
  private running = false;
  /** Có lần gọi tới khi đang chạy: chạy tiếp ngay sau lượt này. */
  private again: 'due' | 'all' | null = null;
  /** Mất mạng hay quá nhiều lượt: trước mốc này không gửi ảnh nào. */
  private holdUntil = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private outcomes = new Set<(o: ScanOutcome) => void>();

  constructor(
    private readonly store: PaperScanStore,
    private readonly upload: (item: PaperScanItem) => Promise<PaperSheetView>,
    /** Tài khoản đang đăng nhập; null thì không gửi gì. */
    private readonly account: () => string | null,
    private readonly now: () => number = Date.now,
  ) {}

  get persistent() {
    return this.store.persistent;
  }

  /** Ảnh đang chờ của tài khoản hiện tại (mảng giữ nguyên tới khi có thay đổi, dùng được với useSyncExternalStore). */
  snapshot = (): PaperScanItem[] => this.items;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  onOutcome(fn: (o: ScanOutcome) => void): () => void {
    this.outcomes.add(fn);
    return () => this.outcomes.delete(fn);
  }

  /** Đọc ảnh đã cất và xoá ảnh quá hạn. Gọi nhiều lần chỉ đọc một lần. */
  load(): Promise<void> {
    this.loading ??= this.store.all().then(async (saved) => {
      const known = new Set(this.items.map((i) => i.id));
      this.items = [...saved.filter((i) => !known.has(i.id)), ...this.items];
      this.changed();
      await this.purge();
    });
    return this.loading;
  }

  async add(
    item: Omit<
      PaperScanItem,
      'accountId' | 'createdAt' | 'attempts' | 'nextAttemptAt'
    >,
  ): Promise<void> {
    const accountId = this.account();
    if (!accountId) return;
    const full: PaperScanItem = {
      ...item,
      accountId,
      createdAt: this.now(),
      attempts: 0,
      nextAttemptAt: 0,
    };
    await this.load();
    await this.store.put(full);
    this.items = [...this.items, full];
    this.changed();
    void this.kick();
  }

  /** Bỏ một ảnh đang chờ (người dùng xoá). */
  async discard(id: string): Promise<void> {
    await this.store.remove(id);
    this.items = this.items.filter((i) => i.id !== id);
    this.changed();
  }

  /**
   * Gửi các ảnh đến hạn, rồi tự hẹn lần sau theo ảnh cần thử lại sớm nhất. Gọi khi thêm ảnh, khi có mạng lại, khi mở lại
   * trang. `force` bỏ qua giờ hẹn (người dùng bấm Gửi lại, có mạng lại).
   */
  async kick(force = false): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.running) {
      this.again = force || this.again === 'all' ? 'all' : 'due';
      return;
    }
    this.running = true;
    try {
      await this.load();
      await this.purge();
      await this.drain(force);
    } finally {
      this.running = false;
    }
    if (this.again) {
      const all = this.again === 'all';
      this.again = null;
      return this.kick(all);
    }
    const mine = this.mine();
    if (!mine.length) return;
    const next = Math.max(
      this.holdUntil,
      Math.min(...mine.map((i) => i.nextAttemptAt)),
    );
    this.timer = setTimeout(
      () => void this.kick(),
      Math.max(1000, next - this.now()),
    );
  }

  private mine() {
    const me = this.account();
    return me ? this.items.filter((i) => i.accountId === me) : [];
  }

  private async drain(force: boolean) {
    if (!force && this.holdUntil > this.now()) return;
    this.holdUntil = 0;
    for (const { id } of this.mine()) {
      // Mỗi tab giữ danh sách riêng: ảnh tab khác đã gửi hoặc xoá thì không gửi nữa.
      if (!(await this.store.has(id))) {
        this.items = this.items.filter((i) => i.id !== id);
        this.changed();
        continue;
      }
      // Đọc lại từng ảnh: người dùng có thể vừa xoá ảnh, đăng xuất hay đổi tài khoản trong lúc gửi ảnh trước.
      const item = this.mine().find((i) => i.id === id);
      if (!item || (!force && item.nextAttemptAt > this.now())) continue;
      try {
        const sheet = await this.upload(item);
        await this.discard(item.id);
        this.emit({ kind: 'uploaded', item, sheet });
      } catch (error) {
        if (isFinal(error)) {
          await this.discard(item.id);
          this.emit({ kind: 'dropped', item, error });
          continue;
        }
        const attempts = item.attempts + 1;
        const later = {
          ...item,
          attempts,
          nextAttemptAt: this.now() + retryWait(error, attempts),
        };
        const kept = await this.store.has(id);
        if (kept && this.items.some((i) => i.id === id)) {
          this.items = this.items.map((i) => (i.id === id ? later : i));
          this.changed();
          await this.store.put(later);
        }
        // Mất mạng hoặc quá nhiều lượt: các ảnh sau cũng sẽ lỗi như vậy, chờ lần hẹn tiếp.
        if (
          error instanceof ApiError &&
          (error.status === 0 || error.status === 429 || error.status === 401)
        ) {
          this.holdUntil = later.nextAttemptAt;
          return;
        }
      }
    }
  }

  private async purge() {
    const limit = this.now() - QUEUE_MAX_AGE_MS;
    for (const item of this.items.filter((i) => i.createdAt <= limit)) {
      await this.discard(item.id);
      if (item.accountId === this.account())
        this.emit({ kind: 'expired', item });
    }
  }

  private changed() {
    this.listeners.forEach((fn) => fn());
  }

  private emit(o: ScanOutcome) {
    this.outcomes.forEach((fn) => fn(o));
  }
}

const DB = 'classail-paper-scan';
const TABLE = 'items';

const settled = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Ghi chỉ chắc khi giao dịch kết thúc: hết chỗ thì trình duyệt huỷ giao dịch sau khi request đã báo thành công. */
const committed = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });

/** Cất ảnh ở IndexedDB; trình duyệt không cho thì giữ trong bộ nhớ của trang. */
export function browserStore(): PaperScanStore {
  let persistent = typeof indexedDB !== 'undefined';
  const memory = new Map<string, PaperScanItem>();
  let db: Promise<IDBDatabase> | null = null;
  const open = () => {
    db ??= (() => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () =>
        r.result.createObjectStore(TABLE, { keyPath: 'id' });
      return settled(r);
    })();
    return db;
  };
  /** Chạy trên IndexedDB; hỏng (ẩn danh, hết chỗ) thì chuyển sang bộ nhớ. */
  const run = async <T>(
    mode: IDBTransactionMode,
    act: (s: IDBObjectStore) => IDBRequest<T>,
    fallback: () => T,
  ): Promise<T> => {
    if (typeof indexedDB === 'undefined') return fallback();
    try {
      const tx = (await open()).transaction(TABLE, mode);
      const [value] = await Promise.all([
        settled(act(tx.objectStore(TABLE))),
        mode === 'readwrite' ? committed(tx) : undefined,
      ]);
      return value;
    } catch {
      persistent = false;
      return fallback();
    }
  };
  return {
    get persistent() {
      return persistent;
    },
    all: async () => {
      const saved = await run<PaperScanItem[]>(
        'readonly',
        (s) => s.getAll(),
        () => [],
      );
      return [...saved, ...memory.values()].sort(
        (a, b) => a.createdAt - b.createdAt,
      );
    },
    // Không đọc được kho thì coi như còn: thà gửi lại cùng mã còn hơn bỏ mất ảnh.
    has: async (id) =>
      memory.has(id) ||
      (await run<number>(
        'readonly',
        (s) => s.count(id),
        () => 1,
      )) > 0,
    put: async (item) => {
      await run<IDBValidKey>(
        'readwrite',
        (s) => s.put(item),
        () => {
          memory.set(item.id, item);
          return item.id;
        },
      );
    },
    remove: async (id) => {
      memory.delete(id);
      await run<undefined>(
        'readwrite',
        (s) => s.delete(id),
        () => undefined,
      );
    },
  };
}
