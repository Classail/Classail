import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { AppError } from '../../common/errors/app-error';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';

export const PAPER_SHEET_IMAGE_STORE = Symbol('PAPER_SHEET_IMAGE_STORE');

/** Bucket riêng tư trên Supabase Storage, chỉ API đọc ghi bằng secret key (RB-53). */
export const PAPER_SHEET_BUCKET = 'paper-sheets';

/** Thời hạn của URL ký trả cho giảng viên xem ảnh phiếu. */
export const PAPER_SHEET_URL_TTL_SECONDS = 10 * 60;

/**
 * Lưu ảnh phiếu. Ảnh có MSSV và chữ viết của sinh viên: không công khai, không gửi ra ngoài, xoá 30 ngày sau khi bài
 * công bố (RB-53; PaperSheetsService.purgeExpiredImages, EssayGradingQueue.purgeExpiredImages).
 */
export interface PaperSheetImageStore {
  /** Lưu ảnh, trả đường dẫn trong bucket dạng `<examId>/<uuid>.jpg`. */
  put(examId: string, image: Buffer): Promise<string>;
  signedUrl(path: string): Promise<{ url: string; expiresAt: Date }>;
  remove(paths: string[]): Promise<void>;
  /** Đọc lại ảnh đã lưu (vùng trả lời tự luận gửi AI chấm, F29). */
  get(path: string): Promise<Buffer>;
}

/**
 * Cài đặt Supabase Storage (F22). Trước khi lưu: xoay theo EXIF, thu nhỏ cạnh dài về 2000 điểm ảnh, nén JPEG và
 * bỏ toàn bộ metadata (EXIF, vị trí GPS của điện thoại). Tạo bucket riêng tư `paper-sheets` trên Supabase trước
 * (docs/backend/paper-exams.md mục 5); chưa có bucket thì FILE_STORAGE_UNAVAILABLE.
 */
@Injectable()
export class SupabasePaperSheetImageStore implements PaperSheetImageStore {
  private readonly logger = new Logger('PaperSheetImages');

  constructor(
    private readonly supabase: SupabaseAdminService,
    private readonly clock: ClockService,
  ) {}

  async put(examId: string, image: Buffer): Promise<string> {
    const jpeg = await sharp(image)
      .rotate()
      .resize({
        width: 2000,
        height: 2000,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    const path = `${examId}/${randomUUID()}.jpg`;
    const { error } = await this.supabase
      .bucket(PAPER_SHEET_BUCKET)
      .upload(path, jpeg, { contentType: 'image/jpeg', upsert: false });
    if (error) throw this.unavailable('lưu', error.message);
    return path;
  }

  async signedUrl(path: string): Promise<{ url: string; expiresAt: Date }> {
    const { data, error } = await this.supabase
      .bucket(PAPER_SHEET_BUCKET)
      .createSignedUrl(path, PAPER_SHEET_URL_TTL_SECONDS);
    if (error || !data)
      throw this.unavailable('đọc', error?.message ?? 'không có URL');
    return {
      url: data.signedUrl,
      expiresAt: new Date(
        this.clock.now().getTime() + PAPER_SHEET_URL_TTL_SECONDS * 1000,
      ),
    };
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.supabase
      .bucket(PAPER_SHEET_BUCKET)
      .remove(paths);
    // Xoá ảnh lỗi không làm hỏng thao tác xoá phiếu: ghi log để dọn sau.
    if (error)
      this.logger.warn(
        `Không xoá được ${paths.length} ảnh phiếu: ${error.message}`,
      );
  }

  async get(path: string): Promise<Buffer> {
    const { data, error } = await this.supabase
      .bucket(PAPER_SHEET_BUCKET)
      .download(path);
    if (error || !data)
      throw this.unavailable('đọc', error?.message ?? 'không có dữ liệu');
    return Buffer.from(await data.arrayBuffer());
  }

  private unavailable(action: string, detail: string): AppError {
    this.logger.error(
      `Không ${action} được ảnh phiếu trên bucket ${PAPER_SHEET_BUCKET}: ${detail}`,
    );
    return new AppError(
      'FILE_STORAGE_UNAVAILABLE',
      'Chưa lưu được ảnh phiếu. Thử lại sau hoặc báo quản trị kiểm tra kho ảnh.',
    );
  }
}
