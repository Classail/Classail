import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import {
  R2StorageService,
  stableSigning,
} from '../../infrastructure/r2/r2-storage.service';
import {
  SupabaseAdminService,
  type StorageBucket,
} from '../../infrastructure/supabase/supabase-admin.service';
import { toWebp, type WebpImage } from '../quizzes/quiz-cover.image-store';
import type { QuestionImageFile } from './question-images.repository';

/** Tên bucket riêng tư trên Supabase Storage, đồng thời là tiền tố khoá trong bucket R2 (ADR-0012). */
export const QUESTION_IMAGE_BUCKET = 'question-images';

/** URL trả cho web còn hạn ít nhất bấy nhiêu giây, dài hơn một phiên live (RB-157). */
export const QUESTION_IMAGE_URL_MIN_SECONDS = 2 * 60 * 60;

/** Số điểm ảnh tối đa được giải mã, như ảnh đại diện: chặn tệp nhỏ bung thành ảnh khổng lồ. */
const MAX_INPUT_PIXELS = 50_000_000;

export const QUESTION_IMAGE_INVALID_MESSAGE =
  'Ảnh câu hỏi phải là JPEG, PNG hoặc WebP, tối đa 2 MB.';

export interface SignedQuestionImage {
  url: string;
  /** Không bao giờ muộn hơn hạn thật của chữ ký. */
  expiresAt: Date;
}

/**
 * Tệp ảnh câu hỏi (RB-155, RB-157): R2 khi đủ biến R2, không thì bucket riêng tư của Supabase, như ảnh bìa. Đường dẫn
 * `<uuid>.webp` không nói lên quiz, câu hay lựa chọn.
 */
@Injectable()
export class QuestionImageStore {
  private readonly logger = new Logger('QuestionImages');

  constructor(
    private readonly supabase: SupabaseAdminService,
    private readonly r2: R2StorageService,
    private readonly clock: ClockService,
  ) {}

  /**
   * Xử lý như ảnh bìa (toWebp) rồi lưu; trả đường dẫn và kích thước sau xử lý. Không phải JPEG, PNG, WebP, tệp hỏng hay
   * quá nhiều điểm ảnh thì QUESTION_IMAGE_INVALID; kho lỗi thì FILE_STORAGE_UNAVAILABLE.
   */
  async put(image: Buffer): Promise<QuestionImageFile> {
    const webp = await this.process(image);
    const path = `${randomUUID()}.webp`;
    let error: { message: string } | null;
    try {
      ({ error } = await this.bucket().upload(path, webp.data, {
        contentType: 'image/webp',
        upsert: false,
      }));
    } catch (e) {
      error = e as Error;
    }
    if (error) {
      this.logger.error(`Không lưu được ảnh câu hỏi: ${error.message}`);
      throw new AppError(
        'FILE_STORAGE_UNAVAILABLE',
        'Kho ảnh chưa sẵn sàng. Thử lại sau.',
      );
    }
    return { path, width: webp.width, height: webp.height };
  }

  /**
   * Ký nhiều ảnh một lượt; ảnh ký lỗi không có trong Map, cả lượt lỗi thì ném lỗi. R2 tự nhân đôi khung ký nên hạn thật
   * là 2 đến 4 giờ (stableSigning); Supabase ký 4 giờ.
   */
  async signedUrls(paths: string[]): Promise<Map<string, SignedQuestionImage>> {
    // Lấy giờ trước khi ký, bỏ phần lẻ của giây, để mốc trả ra không muộn hơn hạn ghi trong chữ ký.
    const now = new Date(Math.floor(this.clock.now().getTime() / 1000) * 1000);
    const window = QUESTION_IMAGE_URL_MIN_SECONDS;
    const onR2 = this.r2.isConfigured;
    const signedAt = onR2 ? stableSigning(now, window).signingDate : now;
    const expiresAt = new Date(signedAt.getTime() + window * 2 * 1000);
    const { data, error } = await this.bucket().createSignedUrls(
      paths,
      onR2 ? window : window * 2,
    );
    if (error || !data) throw new Error(error?.message ?? 'không có URL');
    return new Map(
      data.flatMap((item) =>
        item.path && !item.error && item.signedUrl
          ? [[item.path, { url: item.signedUrl, expiresAt }] as const]
          : [],
      ),
    );
  }

  /** Địa chỉ thật của tệp, không chữ ký; phần trước `?` của URL ký. Chưa cấu hình kho nào thì ném lỗi. */
  unsignedUrl(path: string): string {
    return this.r2.isConfigured
      ? this.r2.unsignedUrl(QUESTION_IMAGE_BUCKET, path)
      : this.supabase.unsignedUrl(QUESTION_IMAGE_BUCKET, path);
  }

  /** Xoá tệp; không ném lỗi. Trả false khi còn tệp chưa xoá được. */
  async remove(paths: string[]): Promise<boolean> {
    if (paths.length === 0) return true;
    try {
      const { error } = await this.bucket().remove(paths);
      if (error) throw new Error(error.message);
      return true;
    } catch (error) {
      this.logger.warn(
        `Không xoá được ảnh câu hỏi ${paths.join(', ')}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  /** Đã cấu hình R2 hoặc Supabase hay chưa; chỉ xét biến môi trường, không gọi mạng. */
  get isConfigured(): boolean {
    try {
      this.bucket();
      return true;
    } catch {
      return false;
    }
  }

  private bucket(): StorageBucket {
    return this.r2.isConfigured
      ? this.r2.bucket(QUESTION_IMAGE_BUCKET)
      : this.supabase.bucket(QUESTION_IMAGE_BUCKET);
  }

  private async process(image: Buffer): Promise<WebpImage> {
    try {
      const webp = await toWebp(image, { limitInputPixels: MAX_INPUT_PIXELS });
      if (webp) return webp;
    } catch {
      // Tệp hỏng hoặc quá nhiều điểm ảnh: báo như sai định dạng.
    }
    throw new AppError(
      'QUESTION_IMAGE_INVALID',
      QUESTION_IMAGE_INVALID_MESSAGE,
    );
  }
}
