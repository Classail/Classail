import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { R2StorageService } from '../../infrastructure/r2/r2-storage.service';
import {
  SupabaseAdminService,
  type StorageBucket,
} from '../../infrastructure/supabase/supabase-admin.service';

export const QUIZ_COVER_IMAGE_STORE = Symbol('QUIZ_COVER_IMAGE_STORE');

/**
 * Tên bucket riêng tư trên Supabase Storage, đồng thời là tiền tố khoá trong bucket R2 (`quiz-covers/<quizId>/...`).
 * Chỉ API đọc ghi, bằng secret key của Supabase hoặc khoá API của R2 (RB-101).
 */
export const QUIZ_COVER_BUCKET = 'quiz-covers';

/**
 * Thời hạn URL ký trả cho web. Dài hơn ảnh phiếu (10 phút) vì ảnh bìa hiện ở danh sách công khai và thư viện,
 * trình duyệt giữ trang lâu; hết hạn thì web tải lại danh sách để có URL mới.
 */
export const QUIZ_COVER_URL_TTL_SECONDS = 60 * 60;

/** Cạnh dài tối đa sau khi thu nhỏ: đủ nét cho thẻ quiz và đầu trang tự chơi trên màn hình rộng. */
export const QUIZ_COVER_MAX_EDGE = 1600;

/** Thông báo lỗi chung khi ảnh bìa sai định dạng hoặc vượt quá 2 MB (RB-101). */
export const QUIZ_COVER_INVALID_MESSAGE =
  'Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB.';

/** Định dạng ảnh thật mà sharp đọc từ nội dung tệp được phép làm ảnh bìa, ảnh câu hỏi (RB-101, RB-155). */
const QUIZ_COVER_FORMATS = new Set(['jpeg', 'png', 'webp']);

/** Ảnh đã xử lý, kèm kích thước sau khi xoay và thu nhỏ. */
export interface WebpImage {
  data: Buffer;
  width: number;
  height: number;
}

/**
 * Xoay theo EXIF, thu cạnh dài về QUIZ_COVER_MAX_EDGE, nén WebP, bỏ metadata. Dùng chung cho ảnh bìa (RB-101) và ảnh
 * câu hỏi (RB-155). Trả null khi nội dung thật không phải JPEG, PNG, WebP; tệp hỏng thì sharp ném lỗi.
 * `limitInputPixels`: số điểm ảnh tối đa được giải mã, bỏ trống là mức mặc định của sharp.
 */
export async function toWebp(
  image: Buffer,
  options: { limitInputPixels?: number } = {},
): Promise<WebpImage | null> {
  const { format } = await sharp(image, options).metadata();
  if (!format || !QUIZ_COVER_FORMATS.has(format)) return null;
  const { data, info } = await sharp(image, options)
    .rotate()
    .resize({
      width: QUIZ_COVER_MAX_EDGE,
      height: QUIZ_COVER_MAX_EDGE,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export interface SignedCoverUrl {
  url: string;
  expiresAt: Date;
}

/**
 * Lưu ảnh bìa quiz (BR-22, RB-101). Database chỉ giữ đường dẫn (`quizzes.cover_image_path`); web nhận URL ký có hạn.
 * Ảnh bìa không chứa dữ liệu cá nhân nhưng vẫn để riêng tư: quiz đổi sang riêng tư hay bị ẩn (RB-68) thì URL cũ hết
 * hạn, không còn ai xem được.
 */
export interface QuizCoverImageStore {
  /**
   * Kiểm tra định dạng thật từ nội dung ảnh (`jpeg`, `png`, `webp`), rồi xử lý (xoay EXIF, thu cạnh dài về
   * QUIZ_COVER_MAX_EDGE, nén WebP, bỏ metadata) và lưu; trả đường dẫn dạng `<quizId>/<uuid>.webp`. Định dạng ngoài
   * danh sách (GIF, SVG, TIFF...) ném `AppError('QUIZ_COVER_INVALID')`; ảnh hỏng hay không phải ảnh thì sharp ném
   * lỗi thường (không phải AppError): service đổi thành QUIZ_COVER_INVALID. Kho lỗi thì FILE_STORAGE_UNAVAILABLE.
   */
  put(quizId: string, image: Buffer): Promise<string>;
  signedUrl(path: string): Promise<SignedCoverUrl>;
  /** Ký nhiều ảnh một lượt; Map theo đường dẫn, đường dẫn ký lỗi thì không có trong Map (thẻ hiện không ảnh). */
  signedUrls(paths: string[]): Promise<Map<string, SignedCoverUrl>>;
  /** Chép ảnh sang quiz khác (nhân bản, RB-45); trả đường dẫn mới `<toQuizId>/<uuid>.webp`. */
  copy(fromPath: string, toQuizId: string): Promise<string>;
  /** Xoá ảnh; lỗi chỉ ghi log để thao tác chính (thay ảnh, xoá quiz) không hỏng vì kho ảnh. */
  remove(paths: string[]): Promise<void>;
}

/**
 * Cài đặt trên kho tệp, theo mẫu SupabasePaperSheetImageStore (F88). Ảnh bìa được tải nhiều lần nên lưu ở Cloudflare R2
 * khi API có đủ biến R2 (không tính phí băng thông tải xuống); thiếu biến R2 thì dùng bucket riêng tư `quiz-covers`
 * của Supabase Storage như trước (máy dev, e2e). Chưa có bucket thì FILE_STORAGE_UNAVAILABLE
 * (docs/production.md, docs/staging.md).
 */
@Injectable()
export class BucketQuizCoverImageStore implements QuizCoverImageStore {
  private readonly logger = new Logger('QuizCoverImages');

  constructor(
    private readonly supabase: SupabaseAdminService,
    private readonly r2: R2StorageService,
    private readonly clock: ClockService,
  ) {}

  /** Đổi biến R2 cần khởi động lại API; ảnh đã lưu ở kho cũ không tự chuyển sang (docs/production.md). */
  private bucket(): StorageBucket {
    return this.r2.isConfigured
      ? this.r2.bucket(QUIZ_COVER_BUCKET)
      : this.supabase.bucket(QUIZ_COVER_BUCKET);
  }

  async put(quizId: string, image: Buffer): Promise<string> {
    const webp = await toWebp(image);
    if (!webp)
      throw new AppError('QUIZ_COVER_INVALID', QUIZ_COVER_INVALID_MESSAGE);
    const path = `${quizId}/${randomUUID()}.webp`;
    const { error } = await this.bucket().upload(path, webp.data, {
      contentType: 'image/webp',
      upsert: false,
    });
    if (error) throw this.unavailable('lưu', error.message);
    return path;
  }

  async signedUrl(path: string): Promise<SignedCoverUrl> {
    const { data, error } = await this.bucket().createSignedUrl(
      path,
      QUIZ_COVER_URL_TTL_SECONDS,
    );
    if (error || !data)
      throw this.unavailable('đọc', error?.message ?? 'không có URL');
    return { url: data.signedUrl, expiresAt: this.expiresAt() };
  }

  async signedUrls(paths: string[]): Promise<Map<string, SignedCoverUrl>> {
    const result = new Map<string, SignedCoverUrl>();
    const unique = [...new Set(paths)];
    if (unique.length === 0) return result;
    const { data, error } = await this.bucket().createSignedUrls(
      unique,
      QUIZ_COVER_URL_TTL_SECONDS,
    );
    if (error || !data) {
      // Danh sách vẫn hiện được khi kho ảnh lỗi: thẻ quiz không có ảnh bìa thay vì cả trang lỗi.
      this.logger.warn(
        `Không ký được ${unique.length} ảnh bìa: ${error?.message ?? 'không có URL'}`,
      );
      return result;
    }
    const expiresAt = this.expiresAt();
    for (const item of data)
      if (item.path && !item.error && item.signedUrl)
        result.set(item.path, { url: item.signedUrl, expiresAt });
    return result;
  }

  async copy(fromPath: string, toQuizId: string): Promise<string> {
    const path = `${toQuizId}/${randomUUID()}.webp`;
    const { error } = await this.bucket().copy(fromPath, path);
    if (error) throw this.unavailable('chép', error.message);
    return path;
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.bucket().remove(paths);
    if (error)
      this.logger.warn(
        `Không xoá được ${paths.length} ảnh bìa: ${error.message}`,
      );
  }

  // Giờ hết hạn chỉ để web biết khi nào cần tải lại; hạn thật của chữ ký do kho tệp tính và không sớm hơn mốc này.
  private expiresAt(): Date {
    return new Date(
      this.clock.now().getTime() + QUIZ_COVER_URL_TTL_SECONDS * 1000,
    );
  }

  private unavailable(action: string, detail: string): AppError {
    this.logger.error(
      `Không ${action} được ảnh bìa trong kho ${this.r2.isConfigured ? 'R2' : 'Supabase'} ${QUIZ_COVER_BUCKET}: ${detail}`,
    );
    return new AppError(
      'FILE_STORAGE_UNAVAILABLE',
      'Kho ảnh bìa chưa sẵn sàng. Thử lại sau hoặc báo quản trị kiểm tra kho ảnh.',
    );
  }
}
