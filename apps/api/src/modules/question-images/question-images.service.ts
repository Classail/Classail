import { Inject, Injectable, Logger } from '@nestjs/common';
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
/** Ký lỗi thì không gọi lại kho trong bấy nhiêu. */
export const SIGN_FAILURE_MEMO_MS = 5_000;
/** Số mục tối đa của mỗi đệm (khoảng 1 MB URL). */
export const CACHE_MAX_ENTRIES = 2_000;

/** Tệp nhận từ multipart, trường `file`. */
export interface UploadedQuestionImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/**
 * Ảnh trong câu hỏi (RB-155 đến RB-157): lưu ảnh mới và đổi imageId thành URL ký. Đệm nằm trong tiến trình, dùng chung
 * cho cả API nên cả phòng live chỉ đọc database và ký một lần cho mỗi ảnh.
 */
@Injectable()
export class QuestionImagesService {
  private readonly logger = new Logger('QuestionImages');
  /** Theo imageId. */
  private readonly files = new BoundedCache<QuestionImageFile>();
  /** Theo đường dẫn: quiz nhân bản dùng chung tệp thì dùng chung URL. */
  private readonly urls = new BoundedCache<SignedQuestionImage>();
  /** Đường dẫn vừa ký lỗi, tới mốc thời gian (ms) nào thì được ký lại. */
  private readonly failedUntil = new BoundedCache<number>();
  private readonly reading: Pending<QuestionImageFile> = new Map();
  private readonly signing: Pending<SignedQuestionImage> = new Map();

  constructor(
    @Inject(QUESTION_IMAGES_REPOSITORY)
    private readonly repo: QuestionImagesRepository,
    private readonly store: QuestionImageStore,
    private readonly clock: ClockService,
  ) {}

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
   * - Ký lỗi hay quá SIGN_TIMEOUT_MS: URL cũ trong đệm nếu chưa hết hạn; không có thì địa chỉ thật của tệp không chữ ký,
   *   urlExpiresAt là mốc quá khứ để web tự xin lại. Phần trước `?` không đổi nên web nhận ra cùng một ảnh.
   * - Không còn dòng trong database (hay đọc database lỗi): UNAVAILABLE_QUESTION_IMAGE. Vẫn có trong Map để câu giữ
   *   imageId, alt: chủ quiz thấy ô ảnh hỏng thay vì mất ảnh khi lưu lại, người làm vẫn đọc được mô tả ảnh.
   */
  async resolve(imageIds: readonly string[]): Promise<QuestionImageMap> {
    const ids = [...new Set(imageIds)];
    if (ids.length === 0) return new Map();
    const files = await this.filesOf(ids);
    const urls = await this.urlsOf([
      ...new Set([...files.values()].map((file) => file.path)),
    ]);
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
    const signed = await joinPending(
      this.signing,
      paths.filter(
        (path) => !fresh(path) && (this.failedUntil.get(path) ?? 0) <= now,
      ),
      (stale) => this.sign(stale),
    );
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

  /** Ký một lượt, có hạn chờ. Lượt ký về sau hạn chờ vẫn vào đệm cho lần hỏi sau. */
  private async sign(
    paths: string[],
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
            () => reject(new Error(`quá ${SIGN_TIMEOUT_MS} ms`)),
            SIGN_TIMEOUT_MS,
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
