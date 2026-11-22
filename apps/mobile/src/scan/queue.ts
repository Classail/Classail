import type { EssayPageReceipt, PaperSheetView } from '@aquora/contracts';
import { ApiError } from '../lib/api';

// Hàng đợi ảnh phiếu trên máy (BRD v0.9 RB-73): chụp xong là vào hàng đợi, tải lên lần lượt khi có mạng, tắt app không
// mất ảnh. Ảnh xoá ngay khi tải lên xong, xoá sau 7 ngày nếu vẫn chưa tải được. Mỗi ảnh có một mã (clientUploadId)
// gửi kèm, nên gửi lại sau khi mất mạng giữa chừng không tạo phiếu trùng.

/** Ảnh phiếu trắc nghiệm (F27) hay trang phiếu tự luận (F30); ảnh lưu từ bản cũ không có trường này là `paper`. */
export type QueueKind = 'paper' | 'essay';

export interface QueueItem {
  /** clientUploadId: UUID sinh lúc chụp. */
  id: string;
  examId: string;
  kind?: QueueKind;
  /** Tài khoản đã chụp ảnh; chỉ gửi bằng phiên của chính tài khoản này. Ảnh từ bản cũ không có: coi là của người đang đăng nhập. */
  accountId?: string;
  fileUri: string;
  createdAt: string;
  attempts: number;
  /** Thời điểm sớm nhất được thử lại (sau lỗi mạng). */
  nextAttemptAt: string | null;
  lastError: string | null;
}

export interface QueueStore {
  load(): Promise<QueueItem[]>;
  save(items: QueueItem[]): Promise<void>;
  /** Chuyển ảnh vừa chụp vào thư mục của hàng đợi, trả đường dẫn mới. */
  adopt(sourceUri: string, id: string): Promise<string>;
  deleteFile(uri: string): Promise<void>;
}

export type Uploader = (
  item: QueueItem,
) => Promise<PaperSheetView | EssayPageReceipt>;

/** Kết quả một ảnh đã xử lý xong, hiện ngay ở màn quét. */
export type ScanOutcome =
  | { kind: 'uploaded'; id: string; examId: string; sheet: PaperSheetView }
  | {
      kind: 'essay-uploaded';
      id: string;
      examId: string;
      page: EssayPageReceipt;
    }
  | {
      kind: 'dropped';
      id: string;
      examId: string;
      message: string;
      code: string;
    }
  | { kind: 'expired'; id: string; examId: string };

export const QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const EXPIRY_WARNING_MS = 24 * 60 * 60 * 1000;

/** Chờ trước lần thử thứ n (n từ 1): 2 giây, 5, 15, 30, rồi 60 giây. */
export function retryDelayMs(attempts: number): number {
  const steps = [2_000, 5_000, 15_000, 30_000];
  return attempts >= 1 && attempts <= steps.length
    ? steps[attempts - 1]
    : 60_000;
}

/** Mã lỗi khiến thử lại cũng vô ích: ảnh hỏng hoặc bài không còn nhận phiếu. */
const DROP_CODES = new Set([
  'PAPER_SHEET_UNREADABLE',
  'PAPER_SHEET_IMAGE_INVALID',
  'PAPER_EXAM_NOT_LOCKED',
  'PAPER_EXAM_PUBLISHED',
  'PAPER_EXAM_NOT_FOUND',
  'ESSAY_PAGE_UNREADABLE',
  'ESSAY_EXAM_NOT_LOCKED',
  'ESSAY_EXAM_PUBLISHED',
  'ESSAY_EXAM_NOT_FOUND',
  'NOT_OWNER',
  'VALIDATION_FAILED',
]);

/** Bỏ ảnh (drop) hay giữ lại để thử lại (retry). Mất mạng, lỗi máy chủ, hết phiên, quá tần suất: thử lại. */
export function classifyError(error: unknown): 'drop' | 'retry' {
  if (error instanceof ApiError && DROP_CODES.has(error.code)) return 'drop';
  return 'retry';
}

export function dropMessage(error: unknown): string {
  if (
    error instanceof ApiError &&
    (error.code === 'PAPER_SHEET_UNREADABLE' ||
      error.code === 'ESSAY_PAGE_UNREADABLE')
  )
    return 'Không thấy đủ bốn mốc góc của phiếu. Chụp lại cho phiếu nằm trọn trong khung.';
  if (error instanceof ApiError) return error.message;
  return 'Không gửi được ảnh này.';
}

export function isExpired(item: QueueItem, now: Date): boolean {
  return now.getTime() - new Date(item.createdAt).getTime() >= QUEUE_MAX_AGE_MS;
}

/** Ảnh sẽ bị xoá trong 24 giờ tới nếu vẫn chưa tải được (báo trước cho giảng viên). */
export function expiringSoon(items: QueueItem[], now: Date): QueueItem[] {
  return items.filter((i) => {
    const age = now.getTime() - new Date(i.createdAt).getTime();
    return (
      age < QUEUE_MAX_AGE_MS && age >= QUEUE_MAX_AGE_MS - EXPIRY_WARNING_MS
    );
  });
}

type Listener = (items: QueueItem[]) => void;
type OutcomeListener = (outcome: ScanOutcome) => void;

export class UploadQueue {
  private items: QueueItem[] = [];
  private loaded: Promise<void> | null = null;
  private running = false;
  private listeners = new Set<Listener>();
  private outcomeListeners = new Set<OutcomeListener>();
  /**
   * Tài khoản đang đăng nhập: chỉ gửi ảnh của tài khoản này (máy dùng chung, đổi tài khoản). null là chưa đăng nhập,
   * không gửi gì; undefined là chưa đặt (không lọc).
   */
  private account: string | null | undefined = undefined;

  constructor(
    private readonly store: QueueStore,
    private readonly upload: Uploader,
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string,
  ) {}

  /** Đọc hàng đợi đã lưu (một lần) và xoá ảnh quá hạn. */
  load(): Promise<void> {
    this.loaded ??= (async () => {
      this.items = await this.store.load();
      await this.purgeExpired();
    })();
    return this.loaded;
  }

  snapshot(): QueueItem[] {
    return [...this.items];
  }

  /** Đặt tài khoản đang đăng nhập (null khi đăng xuất). Ảnh của tài khoản khác giữ nguyên, chờ chủ của nó đăng nhập. */
  setAccount(accountId: string | null): void {
    this.account = accountId;
  }

  /** Ảnh này được gửi bằng phiên hiện tại không. */
  ownedByCurrent(item: QueueItem): boolean {
    if (this.account === undefined) return true;
    if (this.account === null) return false;
    return (item.accountId ?? this.account) === this.account;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onOutcome(listener: OutcomeListener): () => void {
    this.outcomeListeners.add(listener);
    return () => this.outcomeListeners.delete(listener);
  }

  /** Thêm ảnh vừa chụp; lưu hàng đợi trước khi trả để tắt app ngay sau đó cũng không mất. */
  async enqueue(
    examId: string,
    photoUri: string,
    kind: QueueKind = 'paper',
  ): Promise<QueueItem> {
    await this.load();
    const id = this.newId();
    const fileUri = await this.store.adopt(photoUri, id);
    const item: QueueItem = {
      id,
      examId,
      kind,
      ...(this.account ? { accountId: this.account } : {}),
      fileUri,
      createdAt: this.now().toISOString(),
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    };
    this.items = [...this.items, item];
    await this.persist();
    return item;
  }

  /**
   * Tải lên lần lượt các ảnh đến hạn. Gọi khi có mạng, khi app trở lại, sau mỗi lần chụp. Gọi chồng lúc đang chạy thì
   * bỏ qua. Mất mạng giữa chừng thì dừng, giữ nguyên các ảnh còn lại.
   */
  async process(): Promise<void> {
    await this.load();
    if (this.running) return;
    this.running = true;
    try {
      await this.purgeExpired();
      for (const item of [...this.items]) {
        if (!this.ownedByCurrent(item)) continue;
        const due =
          !item.nextAttemptAt || new Date(item.nextAttemptAt) <= this.now();
        if (!due) continue;
        try {
          const result = await this.upload(item);
          await this.finish(item);
          this.emit(
            item.kind === 'essay'
              ? {
                  kind: 'essay-uploaded',
                  id: item.id,
                  examId: item.examId,
                  page: result as EssayPageReceipt,
                }
              : {
                  kind: 'uploaded',
                  id: item.id,
                  examId: item.examId,
                  sheet: result as PaperSheetView,
                },
          );
        } catch (error) {
          if (classifyError(error) === 'drop') {
            await this.finish(item);
            this.emit({
              kind: 'dropped',
              id: item.id,
              examId: item.examId,
              message: dropMessage(error),
              code: error instanceof ApiError ? error.code : 'UNKNOWN',
            });
            continue;
          }
          const attempts = item.attempts + 1;
          this.replace({
            ...item,
            attempts,
            lastError: error instanceof Error ? error.message : 'Lỗi không rõ',
            nextAttemptAt: new Date(
              this.now().getTime() + retryDelayMs(attempts),
            ).toISOString(),
          });
          await this.persist();
          // Mất mạng thì các ảnh sau cũng sẽ lỗi: dừng, chờ lần gọi tiếp.
          if (error instanceof ApiError && error.code === 'NETWORK_ERROR')
            break;
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Thời điểm sớm nhất cần chạy lại process() (ms tính từ bây giờ); null khi hàng đợi rỗng. */
  nextWakeMs(): number | null {
    const mine = this.items.filter((i) => this.ownedByCurrent(i));
    if (!mine.length) return null;
    const now = this.now().getTime();
    return Math.max(
      0,
      Math.min(
        ...mine.map((i) =>
          i.nextAttemptAt ? new Date(i.nextAttemptAt).getTime() - now : 0,
        ),
      ),
    );
  }

  private async purgeExpired(): Promise<void> {
    const now = this.now();
    const expired = this.items.filter((i) => isExpired(i, now));
    if (!expired.length) return;
    for (const item of expired) {
      await this.finish(item);
      this.emit({ kind: 'expired', id: item.id, examId: item.examId });
    }
  }

  private async finish(item: QueueItem): Promise<void> {
    this.items = this.items.filter((i) => i.id !== item.id);
    await this.persist();
    await this.store.deleteFile(item.fileUri).catch(() => undefined);
  }

  private replace(item: QueueItem): void {
    this.items = this.items.map((i) => (i.id === item.id ? item : i));
  }

  private async persist(): Promise<void> {
    await this.store.save(this.items);
    const copy = this.snapshot();
    this.listeners.forEach((l) => l(copy));
  }

  private emit(outcome: ScanOutcome): void {
    this.outcomeListeners.forEach((l) => l(outcome));
  }
}
