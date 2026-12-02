import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { AppError } from '../../common/errors/app-error';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';

export const QUIZ_COVER_IMAGE_STORE = Symbol('QUIZ_COVER_IMAGE_STORE');

/** Bucket riêng tư trên Supabase Storage, chỉ API đọc ghi bằng secret key (RB-101). */
export const QUIZ_COVER_BUCKET = 'quiz-covers';

/**
 * Thời hạn URL ký trả cho web. Dài hơn ảnh phiếu (10 phút) vì ảnh bìa hiện ở danh sách công khai và thư viện,
 * trình duyệt giữ trang lâu; hết hạn thì web tải lại danh sách để có URL mới.
 */
export const QUIZ_COVER_URL_TTL_SECONDS = 60 * 60;

/** Cạnh dài tối đa sau khi thu nhỏ: đủ nét cho thẻ quiz và đầu trang tự chơi trên màn hình rộng. */
export const QUIZ_COVER_MAX_EDGE = 1600;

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
   * Xử lý (xoay EXIF, thu cạnh dài về QUIZ_COVER_MAX_EDGE, nén WebP, bỏ metadata) rồi lưu; trả đường dẫn dạng
   * `<quizId>/<uuid>.webp`. Ảnh hỏng hay không phải ảnh thì sharp ném lỗi thường (không phải AppError): service đổi
   * thành QUIZ_COVER_INVALID. Kho lỗi thì FILE_STORAGE_UNAVAILABLE.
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
 * Cài đặt Supabase Storage, theo mẫu SupabasePaperSheetImageStore. Tạo bucket riêng tư `quiz-covers` trên từng dự án
 * Supabase trước (docs/production.md, docs/staging.md); chưa có bucket thì FILE_STORAGE_UNAVAILABLE.
 */
@Injectable()
export class SupabaseQuizCoverImageStore implements QuizCoverImageStore {
  private readonly logger = new Logger('QuizCoverImages');

  constructor(private readonly supabase: SupabaseAdminService) {}

  async put(quizId: string, image: Buffer): Promise<string> {
    const webp = await sharp(image)
      .rotate()
      .resize({
        width: QUIZ_COVER_MAX_EDGE,
        height: QUIZ_COVER_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
    const path = `${quizId}/${randomUUID()}.webp`;
    const { error } = await this.supabase
      .bucket(QUIZ_COVER_BUCKET)
      .upload(path, webp, { contentType: 'image/webp', upsert: false });
    if (error) throw this.unavailable('lưu', error.message);
    return path;
  }

  async signedUrl(path: string): Promise<SignedCoverUrl> {
    const { data, error } = await this.supabase
      .bucket(QUIZ_COVER_BUCKET)
      .createSignedUrl(path, QUIZ_COVER_URL_TTL_SECONDS);
    if (error || !data)
      throw this.unavailable('đọc', error?.message ?? 'không có URL');
    return { url: data.signedUrl, expiresAt: this.expiresAt() };
  }

  async signedUrls(paths: string[]): Promise<Map<string, SignedCoverUrl>> {
    const result = new Map<string, SignedCoverUrl>();
    const unique = [...new Set(paths)];
    if (unique.length === 0) return result;
    const { data, error } = await this.supabase
      .bucket(QUIZ_COVER_BUCKET)
      .createSignedUrls(unique, QUIZ_COVER_URL_TTL_SECONDS);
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
    const { error } = await this.supabase
      .bucket(QUIZ_COVER_BUCKET)
      .copy(fromPath, path);
    if (error) throw this.unavailable('chép', error.message);
    return path;
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.supabase
      .bucket(QUIZ_COVER_BUCKET)
      .remove(paths);
    if (error)
      this.logger.warn(
        `Không xoá được ${paths.length} ảnh bìa: ${error.message}`,
      );
  }

  // Giờ hết hạn chỉ để web biết khi nào cần tải lại; Supabase tự tính hạn thật của chữ ký.
  private expiresAt(): Date {
    return new Date(Date.now() + QUIZ_COVER_URL_TTL_SECONDS * 1000);
  }

  private unavailable(action: string, detail: string): AppError {
    this.logger.error(
      `Không ${action} được ảnh bìa trên bucket ${QUIZ_COVER_BUCKET}: ${detail}`,
    );
    return new AppError(
      'FILE_STORAGE_UNAVAILABLE',
      'Kho ảnh bìa chưa sẵn sàng. Thử lại sau hoặc báo quản trị kiểm tra kho ảnh.',
    );
  }
}
