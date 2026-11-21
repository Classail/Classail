import { Injectable, NotImplementedException } from '@nestjs/common';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';

export const PAPER_SHEET_IMAGE_STORE = Symbol('PAPER_SHEET_IMAGE_STORE');

/** Bucket riêng tư trên Supabase Storage, chỉ API đọc ghi bằng secret key (RB-53). */
export const PAPER_SHEET_BUCKET = 'paper-sheets';

/** Thời hạn của URL ký trả cho giảng viên xem ảnh phiếu. */
export const PAPER_SHEET_URL_TTL_SECONDS = 10 * 60;

/**
 * Lưu ảnh phiếu. Ảnh có MSSV và chữ viết của sinh viên: không công khai, không gửi ra ngoài, xoá theo thời hạn
 * giữ ảnh của BRD (RB-53, [Cần chốt] thời hạn).
 */
export interface PaperSheetImageStore {
  /** Lưu ảnh, trả đường dẫn trong bucket dạng `<examId>/<uuid>.<jpg|png>`. */
  put(examId: string, image: Buffer, contentType: string): Promise<string>;
  signedUrl(path: string): Promise<{ url: string; expiresAt: Date }>;
  remove(paths: string[]): Promise<void>;
}

/** Cài đặt Supabase Storage (F22). Tạo bucket riêng tư `paper-sheets` trên Supabase trước (docs/backend/paper-exams.md). */
@Injectable()
export class SupabasePaperSheetImageStore implements PaperSheetImageStore {
  constructor(private readonly supabase: SupabaseAdminService) {}

  async put(
    examId: string,
    image: Buffer,
    contentType: string,
  ): Promise<string> {
    throw new NotImplementedException(
      `TODO(SCRUM-157): tải ${image.length} byte (${contentType}) lên ${PAPER_SHEET_BUCKET}/${examId}/… qua Supabase Storage (cấu hình: ${this.supabase.isConfigured})`,
    );
  }

  async signedUrl(path: string): Promise<{ url: string; expiresAt: Date }> {
    throw new NotImplementedException(
      `TODO(SCRUM-157): createSignedUrl(${path}, ${PAPER_SHEET_URL_TTL_SECONDS} giây)`,
    );
  }

  async remove(paths: string[]): Promise<void> {
    throw new NotImplementedException(
      `TODO(SCRUM-157): xoá ${paths.length} ảnh khỏi ${PAPER_SHEET_BUCKET}`,
    );
  }
}
