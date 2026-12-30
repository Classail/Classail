import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  QUESTION_IMAGE_MAX_BYTES,
  QUESTION_IMAGE_MIME_TYPES,
  type QuestionImageOwnerView,
} from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import {
  UNAVAILABLE_QUESTION_IMAGE,
  toOwnerImage,
  type QuestionImageMap,
  type ResolvedQuestionImage,
} from '../../common/questions';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  QUESTION_IMAGE_INVALID_MESSAGE,
  QUESTION_IMAGE_URL_MIN_SECONDS,
  QuestionImageStore,
  type SignedQuestionImage,
} from './question-images.image-store';
import {
  QUESTION_IMAGES_REPOSITORY,
  type QuestionImageFile,
  type QuestionImagesRepository,
} from './question-images.repository';

/** Chờ kho ký tối đa bấy nhiêu, để kho treo không làm treo nút chuyển câu của phòng live. */
export const SIGN_TIMEOUT_MS = 3_000;
/** Hạn chờ khi URL cũ trong đệm còn dùng được: kho treo thì trả URL cũ sớm. */
export const RENEW_TIMEOUT_MS = 500;
/**
 * Hạn chờ ảnh của hai lượt đọc trạng thái phòng live. Web tính độ lệch đồng hồ từ điểm giữa của lượt gọi, nên chờ bao
 * lâu thì đồng hồ đếm ngược chậm đi một nửa chừng đó (NFR-09).
 */
export const LIVE_READ_IMAGE_WAIT_MS = 500;
/** Ký lỗi thì không gọi lại kho trong bấy nhiêu. */
export const SIGN_FAILURE_MEMO_MS = 5_000;
/** Số mục tối đa của mỗi đệm (khoảng 1 MB URL). */
export const CACHE_MAX_ENTRIES = 2_000;

/** Dọn ảnh lúc khởi động và lặp lại theo khoảng này, như ảnh phiếu bài giấy. */
export const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** Số dòng mỗi lượt, cũng là số tệp xoá cùng lúc trên R2. */
export const CLEANUP_BATCH_SIZE = 50;
/** Chặn lặp mãi; còn dư thì lần dọn sau làm tiếp. */
export const CLEANUP_MAX_BATCHES = 200;

/** Tệp nhận từ multipart, trường `file`. */
export interface UploadedQuestionImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/**
 * Ảnh trong câu hỏi (RB-155 đến RB-157): lưu ảnh mới, đổi imageId thành URL ký và dọn ảnh thừa. Đệm nằm trong tiến trình, dùng chung
 * cho cả API nên cả phòng live chỉ đọc database và ký một lần cho mỗi ảnh.
 */
@Injectable()
export class QuestionImagesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('QuestionImages');
  /** Theo imageId. */
  private readonly files = new BoundedCache<QuestionImageFile>();
  /** Theo đường dẫn: quiz nhân bản dùng chung tệp thì dùng chung URL. */
  private readonly urls = new BoundedCache<SignedQuestionImage>();
  /** Đường dẫn vừa ký lỗi, tới mốc thời gian (ms) nào thì được ký lại. */
  private readonly failedUntil = new BoundedCache<number>();
  private readonly reading: Pending<QuestionImageFile> = new Map();
  private readonly signing: Pending<SignedQuestionImage> = new Map();
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @Inject(QUESTION_IMAGES_REPOSITORY)
    private readonly repo: QuestionImagesRepository,
    private readonly store: QuestionImageStore,
    private readonly clock: ClockService,
  ) {}

  /** Không chờ lượt dọn đầu tiên: kho ảnh hay database chậm không làm API chậm khởi động. */
  onModuleInit(): void {
    const cleanUp = () =>
      void this.removeUnused().catch((error) =>
        this.logger.warn(`Không dọn được ảnh câu hỏi: ${String(error)}`),
      );
    cleanUp();
    this.cleanupTimer = setInterval(cleanUp, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.cleanupTimer = null;
  }

  /**
   * Xoá ảnh không còn ai dùng (RB-157), trả số dòng đã xoá.
   * Quy tắc:
   * - Chỉ xoá dòng đã quá 24 giờ không dùng, không có trong câu của quiz gốc, bản sửa hay bản chụp của hoạt động
   *   (repo.deleteUnused). Đây là nơi duy nhất xoá tệp của ảnh đã lưu.
   * - Xoá tệp sau khi giao dịch xong, chỉ đường dẫn không còn dòng nào (quiz nhân bản dùng chung tệp).
   * - Chưa cấu hình kho thì không dọn: xoá dòng mà không xoá được tệp thì tệp nằm lại mãi (máy dev dùng chung database).
   * - Kho lỗi: store.remove đã ghi log đường dẫn để vận hành xoá tay; dừng lại, phần còn dòng để lần dọn sau.
   */
  async removeUnused(): Promise<number> {
    if (!this.store.isConfigured) return 0;
    let total = 0;
    for (let batch = 0; batch < CLEANUP_MAX_BATCHES; batch++) {
      const { deleted, orphanPaths } =
        await this.repo.deleteUnused(CLEANUP_BATCH_SIZE);
      if (deleted === 0) break;
      total += deleted;
      if (!(await this.store.remove(orphanPaths))) break;
    }
    if (total > 0)
      this.logger.log(`Đã dọn ${total} ảnh câu hỏi không còn dùng.`);
    return total;
  }

  /**
   * Lưu một ảnh cho quiz gốc `quizId`; nơi gọi đã kiểm tra quyền và trạng thái quiz. Trả ảnh với `alt` rỗng.
   * Quy tắc:
   * - Thiếu tệp, sai loại, quá QUESTION_IMAGE_MAX_BYTES hay không đọc được: QUESTION_IMAGE_INVALID.
   * - Kho lỗi: FILE_STORAGE_UNAVAILABLE, chưa ghi database. Ghi database lỗi: xoá tệp vừa lưu rồi ném lại.
   */
  async upload(
    quizId: string,
    file: UploadedQuestionImage | undefined,
  ): Promise<QuestionImageOwnerView> {
    if (
      !file ||
      !(QUESTION_IMAGE_MIME_TYPES as readonly string[]).includes(
        file.mimetype,
      ) ||
      file.size > QUESTION_IMAGE_MAX_BYTES
    )
      throw new AppError(
        'QUESTION_IMAGE_INVALID',
        QUESTION_IMAGE_INVALID_MESSAGE,
      );
    const stored = await this.store.put(file.buffer);
    let imageId: string;
    try {
      ({ id: imageId } = await this.repo.create(quizId, stored));
    } catch (error) {
      await this.store.remove([stored.path]);
      throw error;
    }
    this.files.set(imageId, stored);
    return toOwnerImage({ imageId, alt: '' }, await this.resolve([imageId]));
  }

  /**
   * Đổi imageId thành URL ký kèm kích thước. Map luôn có đủ mọi id đã hỏi và hàm không bao giờ ném lỗi: ảnh hỏng không
   * được chặn việc làm bài, chuyển câu live hay mở trình soạn (RB-156).
   * - URL ký còn hạn ít nhất QUESTION_IMAGE_URL_MIN_SECONDS.
   * - Ký lỗi hay quá SIGN_TIMEOUT_MS (RENEW_TIMEOUT_MS khi còn URL cũ dùng được): URL cũ trong đệm nếu chưa hết hạn; không có thì địa chỉ thật của tệp không chữ ký,
   *   urlExpiresAt là mốc quá khứ để web tự xin lại. Phần trước `?` không đổi nên web nhận ra cùng một ảnh.
   * - Không còn dòng trong database (hay đọc database lỗi): UNAVAILABLE_QUESTION_IMAGE. Vẫn có trong Map để câu giữ
   *   imageId, alt: chủ quiz thấy ô ảnh hỏng thay vì mất ảnh khi lưu lại, người làm vẫn đọc được mô tả ảnh.
   * - `maxWaitMs`: nơi gọi không chờ được lâu như vậy (LIVE_READ_IMAGE_WAIT_MS), kể cả khi lượt ký do nơi khác bắt
   *   đầu. Quá hạn thì trả như ký lỗi; lượt ký vẫn chạy tiếp và vào đệm cho lần hỏi sau.
   */
  async resolve(
    imageIds: readonly string[],
    maxWaitMs?: number,
  ): Promise<QuestionImageMap> {
    const ids = [...new Set(imageIds)];
    if (ids.length === 0) return new Map();
    const files = await this.filesOf(ids);
    const paths = [...new Set([...files.values()].map((file) => file.path))];
    const urls =
      maxWaitMs === undefined
        ? await this.urlsOf(paths)
        : await this.urlsWithin(paths, maxWaitMs);
    return new Map(
      ids.map((id): [string, ResolvedQuestionImage] => {
        const file = files.get(id);
        if (!file) return [id, UNAVAILABLE_QUESTION_IMAGE];
        const signed = urls.get(file.path) ?? this.bare(file.path);
        return [
          id,
          {
            url: signed.url,
            urlExpiresAt: signed.expiresAt.toISOString(),
            width: file.width,
            height: file.height,
          },
        ];
      }),
    );
  }

  private async filesOf(
    ids: string[],
  ): Promise<Map<string, QuestionImageFile>> {
    const known = this.files.pick(ids);
    const read = await joinPending(
      this.reading,
      ids.filter((id) => !known.has(id)),
      (missing) => this.readFiles(missing),
    );
    return new Map([...known, ...read]);
  }

  private async readFiles(
    ids: string[],
  ): Promise<Map<string, QuestionImageFile>> {
    try {
      const files = await this.repo.findFiles(ids);
      for (const [id, file] of files) this.files.set(id, file);
      if (files.size < ids.length)
        this.logger.warn(
          `Không còn dòng của ảnh câu hỏi ${ids.filter((id) => !files.has(id)).join(', ')}.`,
        );
      return files;
    } catch (error) {
      this.logger.error(
        `Không đọc được ảnh câu hỏi: ${(error as Error).message}`,
      );
      return new Map();
    }
  }

  /** URL còn hạn của các đường dẫn; ký lỗi mà không còn URL cũ dùng được thì không có trong Map. */
  private async urlsOf(
    paths: string[],
  ): Promise<Map<string, SignedQuestionImage>> {
    const now = this.clock.now().getTime();
    const cached = this.urls.pick(paths);
    const fresh = (path: string) =>
      (cached.get(path)?.expiresAt.getTime() ?? 0) - now >=
      QUESTION_IMAGE_URL_MIN_SECONDS * 1000;
    const usable = (path: string) =>
      (cached.get(path)?.expiresAt.getTime() ?? 0) > now;
    const stale = paths.filter(
      (path) => !fresh(path) && (this.failedUntil.get(path) ?? 0) <= now,
    );
    const batches = await Promise.all([
      joinPending(this.signing, stale.filter(usable), (batch) =>
        this.sign(batch, RENEW_TIMEOUT_MS),
      ),
      joinPending(
        this.signing,
        stale.filter((path) => !usable(path)),
        (batch) => this.sign(batch, SIGN_TIMEOUT_MS),
      ),
    ]);
    const signed = new Map(batches.flatMap((batch) => [...batch]));
    return new Map(
      paths.flatMap((path) => {
        const old = cached.get(path);
        const url =
          signed.get(path) ??
          (old && old.expiresAt > this.clock.now() ? old : undefined);
        return url ? [[path, url] as const] : [];
      }),
    );
  }

  /** Như urlsOf nhưng chờ tối đa `maxWaitMs`; quá hạn thì dùng URL trong đệm còn hạn. */
  private async urlsWithin(
    paths: string[],
    maxWaitMs: number,
  ): Promise<Map<string, SignedQuestionImage>> {
    let timer: NodeJS.Timeout | undefined;
    const cached = new Promise<Map<string, SignedQuestionImage>>((resolve) => {
      timer = setTimeout(() => {
        const now = this.clock.now();
        resolve(
          new Map(
            [...this.urls.pick(paths)].filter(([, url]) => url.expiresAt > now),
          ),
        );
      }, maxWaitMs);
    });
    try {
      return await Promise.race([this.urlsOf(paths), cached]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Ký một lượt, có hạn chờ. Lượt ký về sau hạn chờ vẫn vào đệm cho lần hỏi sau. */
  private async sign(
    paths: string[],
    timeoutMs: number,
  ): Promise<Map<string, SignedQuestionImage>> {
    let timer: NodeJS.Timeout | undefined;
    let signed = new Map<string, SignedQuestionImage>();
    try {
      const work = this.store.signedUrls(paths).then((urls) => {
        for (const [path, url] of urls) {
          this.urls.set(path, url);
          this.failedUntil.delete(path);
        }
        return urls;
      });
      signed = await Promise.race([
        work,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`quá ${timeoutMs} ms`)),
            timeoutMs,
          );
        }),
      ]);
    } catch (error) {
      this.logger.warn(
        `Không ký được ${paths.length} ảnh câu hỏi: ${(error as Error).message}`,
      );
    } finally {
      clearTimeout(timer);
    }
    const retryAt = this.clock.now().getTime() + SIGN_FAILURE_MEMO_MS;
    for (const path of paths)
      if (!signed.has(path)) this.failedUntil.set(path, retryAt);
    return signed;
  }

  /** Địa chỉ không chữ ký, đã quá hạn; chưa cấu hình kho ảnh (máy dev, e2e) thì không có địa chỉ nào. */
  private bare(path: string): SignedQuestionImage {
    let url = UNAVAILABLE_QUESTION_IMAGE.url;
    try {
      url = this.store.unsignedUrl(path);
    } catch {
      // Lỗi cấu hình đã ghi log ở lượt ký.
    }
    return { url, expiresAt: new Date(0) };
  }
}

/** Lượt đang chạy của từng khoá. */
type Pending<V> = Map<string, Promise<Map<string, V>>>;

/**
 * Chạy `run` một lượt cho các khoá chưa có ai đang lấy, chờ chung lượt đang chạy cho khoá còn lại. `run` không được ném
 * lỗi; khoá không có kết quả thì không có trong Map.
 */
async function joinPending<V>(
  pending: Pending<V>,
  keys: string[],
  run: (keys: string[]) => Promise<Map<string, V>>,
): Promise<Map<string, V>> {
  const idle = keys.filter((key) => !pending.has(key));
  if (idle.length > 0) {
    const batch = run(idle).finally(() =>
      idle.forEach((key) => pending.delete(key)),
    );
    idle.forEach((key) => pending.set(key, batch));
  }
  const batches = keys.map((key) => pending.get(key));
  const result = new Map<string, V>();
  for (const [i, key] of keys.entries()) {
    const value = (await batches[i])?.get(key);
    if (value !== undefined) result.set(key, value);
  }
  return result;
}

/** Map giữ tối đa CACHE_MAX_ENTRIES mục, đầy thì bỏ mục ghi sớm nhất. */
class BoundedCache<V> {
  private readonly entries = new Map<string, V>();

  get(key: string): V | undefined {
    return this.entries.get(key);
  }

  /** Các mục đang có trong số `keys`. */
  pick(keys: string[]): Map<string, V> {
    return new Map(
      keys.flatMap((key) => {
        const value = this.entries.get(key);
        return value === undefined ? [] : [[key, value] as const];
      }),
    );
  }

  set(key: string, value: V): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    if (this.entries.size > CACHE_MAX_ENTRIES)
      this.entries.delete(this.entries.keys().next().value as string);
  }

  delete(key: string): void {
    this.entries.delete(key);
  }
}
