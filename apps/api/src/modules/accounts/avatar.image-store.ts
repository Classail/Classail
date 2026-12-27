import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  AVATAR_PRESETS,
  type AvatarImage,
  type AvatarPreset,
  type AvatarView,
} from '@classail/contracts';
import sharp from 'sharp';
import { AppError } from '../../common/errors/app-error';
import type { Account } from '../../generated/prisma/client';
import { ClockService } from '../../infrastructure/clock/clock.service';
import { R2StorageService } from '../../infrastructure/r2/r2-storage.service';
import {
  SupabaseAdminService,
  type StorageBucket,
} from '../../infrastructure/supabase/supabase-admin.service';

/**
 * Tên bucket riêng tư trên Supabase Storage, đồng thời là tiền tố khoá trong bucket R2 (`avatars/<accountId>/...`),
 * như ảnh bìa quiz (ADR-0012).
 */
export const AVATAR_BUCKET = 'avatars';

/** Thời hạn URL ký, như ảnh bìa quiz: ảnh hiện ở danh sách, trình duyệt giữ trang lâu. */
export const AVATAR_URL_TTL_SECONDS = 60 * 60;

/** Cạnh của ảnh vuông sau khi cắt. */
export const AVATAR_EDGE = 512;

/** Số điểm ảnh tối đa được giải mã: đủ cho ảnh chụp điện thoại, chặn tệp nhỏ bung thành ảnh khổng lồ. */
const AVATAR_MAX_INPUT_PIXELS = 50_000_000;

export const AVATAR_INVALID_MESSAGE =
  'Ảnh đại diện phải là JPEG, PNG hoặc WebP, tối đa 2 MB.';

const AVATAR_FORMATS = new Set(['jpeg', 'png', 'webp']);

/** Các cột đủ để biết một tài khoản đang hiện ảnh nào; dùng làm `select` ở mọi truy vấn trả tên người. */
export const avatarSelect = {
  avatarChoice: true,
  avatarPreset: true,
  avatarImagePath: true,
  providerAvatarPath: true,
} as const;
export type AvatarFields = Pick<Account, keyof typeof avatarSelect>;

/** Đường dẫn ảnh đang hiện (RB-150); null khi dùng ảnh có sẵn hoặc chữ cái đầu của tên. */
export function shownAvatarPath(account: AvatarFields): string | null {
  if (account.avatarChoice === 'UPLOAD') return account.avatarImagePath;
  if (account.avatarChoice === 'PROVIDER') return account.providerAvatarPath;
  return null;
}

/**
 * Lưu ảnh đại diện (BR-50, RB-151) ở Cloudflare R2 khi đủ biến R2, không thì bucket riêng tư `avatars` của Supabase.
 * Ảnh là dữ liệu cá nhân: database chỉ giữ đường dẫn, web nhận URL ký có hạn.
 */
@Injectable()
export class AvatarImageStore {
  private readonly logger = new Logger('Avatars');

  constructor(
    private readonly supabase: SupabaseAdminService,
    private readonly r2: R2StorageService,
    private readonly clock: ClockService,
  ) {}

  /**
   * Kiểm định dạng thật từ nội dung, xoay theo hướng chụp, cắt vuông ở giữa, thu về AVATAR_EDGE, nén WebP. sharp không
   * chép metadata nên vị trí và thông tin máy chụp bị bỏ. Trả đường dẫn `<accountId>/<uuid>.webp`. Không đọc được ảnh
   * hay sai định dạng thì ACCOUNT_AVATAR_INVALID, kho lỗi thì FILE_STORAGE_UNAVAILABLE.
   */
  async put(accountId: string, image: Buffer): Promise<string> {
    const webp = await this.toSquareWebp(image);
    const path = `${accountId}/${randomUUID()}.webp`;
    const { error } = await this.bucket().upload(path, webp, {
      contentType: 'image/webp',
      upsert: false,
    });
    if (error) {
      this.logger.error(`Không lưu được ảnh đại diện: ${error.message}`);
      throw new AppError(
        'FILE_STORAGE_UNAVAILABLE',
        'Kho ảnh chưa sẵn sàng. Thử lại sau.',
      );
    }
    return path;
  }

  /** Ảnh để hiện của từng tài khoản, cùng thứ tự với `accounts`, ký một lượt. Kho lỗi thì null, không làm hỏng danh sách. */
  async views(
    accounts: readonly AvatarFields[],
  ): Promise<(AvatarView | null)[]> {
    const urls = await this.signedUrls(
      accounts.flatMap((account) => shownAvatarPath(account) ?? []),
    );
    return accounts.map((account) => {
      if (account.avatarChoice === 'PRESET')
        return isAvatarPreset(account.avatarPreset)
          ? { kind: 'PRESET', preset: account.avatarPreset }
          : null;
      const path = shownAvatarPath(account);
      const image = path ? urls.get(path) : undefined;
      return image ? { kind: 'IMAGE', ...image } : null;
    });
  }

  /** Ký nhiều ảnh; đường dẫn ký lỗi thì không có trong Map. */
  async signedUrls(
    paths: readonly string[],
  ): Promise<Map<string, AvatarImage>> {
    const result = new Map<string, AvatarImage>();
    const unique = [...new Set(paths)];
    if (unique.length === 0) return result;
    try {
      const { data, error } = await this.bucket().createSignedUrls(
        unique,
        AVATAR_URL_TTL_SECONDS,
      );
      if (error || !data) throw new Error(error?.message ?? 'không có URL');
      const expiresAt = new Date(
        this.clock.now().getTime() + AVATAR_URL_TTL_SECONDS * 1000,
      ).toISOString();
      for (const item of data)
        if (item.path && !item.error && item.signedUrl)
          result.set(item.path, { url: item.signedUrl, expiresAt });
    } catch (error) {
      this.logger.warn(
        `Không ký được ${unique.length} ảnh đại diện: ${(error as Error).message}`,
      );
    }
    return result;
  }

  /** Ảnh dạng data URL cho tệp "Dữ liệu của tôi" (RB-66); không đọc được thì null. */
  async readDataUrl(path: string | null): Promise<string | null> {
    if (!path) return null;
    try {
      const { data, error } = await this.bucket().download(path);
      if (error || !data) throw new Error(error?.message ?? 'không có tệp');
      const body = Buffer.from(await data.arrayBuffer());
      return `data:image/webp;base64,${body.toString('base64')}`;
    } catch (error) {
      this.logger.warn(
        `Không đọc được ảnh đại diện: ${(error as Error).message}`,
      );
      return null;
    }
  }

  /** Xoá ảnh; không ném lỗi để thao tác chính không hỏng vì kho ảnh. Trả false khi còn tệp chưa xoá được. */
  async remove(paths: readonly string[]): Promise<boolean> {
    if (paths.length === 0) return true;
    try {
      const { error } = await this.bucket().remove([...paths]);
      if (error) throw new Error(error.message);
      return true;
    } catch (error) {
      this.logger.warn(
        `Không xoá được ảnh đại diện ${paths.join(', ')}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  private bucket(): StorageBucket {
    return this.r2.isConfigured
      ? this.r2.bucket(AVATAR_BUCKET)
      : this.supabase.bucket(AVATAR_BUCKET);
  }

  private async toSquareWebp(image: Buffer): Promise<Buffer> {
    const options = { limitInputPixels: AVATAR_MAX_INPUT_PIXELS };
    try {
      const { format } = await sharp(image, options).metadata();
      if (format && AVATAR_FORMATS.has(format))
        return await sharp(image, options)
          .rotate()
          .resize({ width: AVATAR_EDGE, height: AVATAR_EDGE, fit: 'cover' })
          .webp({ quality: 82 })
          .toBuffer();
    } catch {
      // Tệp hỏng hoặc quá nhiều điểm ảnh: báo như sai định dạng.
    }
    throw new AppError('ACCOUNT_AVATAR_INVALID', AVATAR_INVALID_MESSAGE);
  }
}

/** Mã đã bỏ khỏi AVATAR_PRESETS thì coi như không có ảnh. */
function isAvatarPreset(value: string | null): value is AvatarPreset {
  return (AVATAR_PRESETS as readonly (string | null)[]).includes(value);
}
