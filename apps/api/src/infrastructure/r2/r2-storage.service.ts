import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../../common/errors/app-error';
import type { Env } from '../../config/env.validation';
import { ClockService } from '../clock/clock.service';
import type {
  StorageBucket,
  StorageError,
} from '../supabase/supabase-admin.service';

/**
 * Cloudflare R2 qua API tương thích S3, chỉ dùng ở máy chủ bằng khoá API của R2 (F88, SCRUM-343, ADR-0012).
 *
 * Classail dùng song song hai kho tệp (docs/adr/0012-luu-tru-tep-r2-va-supabase.md): R2 cho tệp được tải nhiều lần
 * (ảnh bìa quiz), vì R2 không tính phí băng thông tải xuống; Supabase Storage cho tệp nhỏ, ít khi tải. Mỗi môi trường
 * một bucket R2 riêng tư (`R2_BUCKET`); mỗi loại tệp nằm dưới một tiền tố trùng tên bucket Supabase cũ
 * (`quiz-covers/...`), nên database giữ nguyên đường dẫn. Tệp ở R2 không nằm trong bản sao lưu của Supabase.
 *
 * Trả về cùng kiểu StorageBucket với SupabaseAdminService.bucket để kho ảnh đổi nơi lưu mà không đổi logic.
 */
@Injectable()
export class R2StorageService implements OnModuleDestroy {
  private client: S3Client | null = null;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly clock: ClockService,
  ) {}

  /** Đóng các kết nối HTTP còn giữ để tiến trình dừng gọn khi API tắt (như RedisService). */
  onModuleDestroy(): void {
    this.client?.destroy();
  }

  /** Đủ bốn biến R2 (env.validation chặn trường hợp đặt thiếu). Không đủ thì kho ảnh dùng Supabase Storage. */
  get isConfigured(): boolean {
    return Boolean(
      this.config.get('R2_ACCOUNT_ID', { infer: true }) &&
      this.config.get('R2_ACCESS_KEY_ID', { infer: true }) &&
      this.config.get('R2_SECRET_ACCESS_KEY', { infer: true }) &&
      this.config.get('R2_BUCKET', { infer: true }),
    );
  }

  /** Một "bucket" logic: các khoá `<prefix>/<path>` trong bucket R2 của môi trường. */
  bucket(prefix: string): StorageBucket {
    return new R2PrefixBucket(this.s3, this.bucketName, prefix, this.clock);
  }

  /** Địa chỉ tệp không có chữ ký nên không mở được; trùng phần trước `?` của URL ký. */
  unsignedUrl(prefix: string, path: string): string {
    return `${this.endpoint}/${this.bucketName}/${encodeKey(`${prefix}/${path}`)}`;
  }

  private get endpoint(): string {
    return `https://${this.config.get('R2_ACCOUNT_ID', { infer: true })}.r2.cloudflarestorage.com`;
  }

  private get bucketName(): string {
    return this.config.get('R2_BUCKET', { infer: true }) ?? '';
  }

  private get s3(): S3Client {
    if (!this.client) {
      if (!this.isConfigured)
        throw new AppError(
          'FILE_STORAGE_UNAVAILABLE',
          'Thiếu cấu hình R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET) trong apps/api/.env.',
        );
      this.client = new S3Client({
        region: 'auto',
        endpoint: this.endpoint,
        forcePathStyle: true,
        credentials: {
          accessKeyId:
            this.config.get('R2_ACCESS_KEY_ID', { infer: true }) ?? '',
          secretAccessKey:
            this.config.get('R2_SECRET_ACCESS_KEY', { infer: true }) ?? '',
        },
        // Chỉ gửi checksum khi thao tác bắt buộc: tránh các thuật toán checksum mới của SDK mà R2 có thể chưa nhận.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        // Không treo request của người dùng khi R2 không phản hồi: nối tối đa 5 giây, cả lượt tối đa 15 giây.
        requestHandler: { connectionTimeout: 5_000, requestTimeout: 15_000 },
      });
    }
    return this.client;
  }
}

/**
 * Mốc ký URL làm tròn xuống theo khung `windowSeconds`, hạn ký gấp đôi khung. Nhờ vậy URL của một ảnh giữ nguyên
 * trong cả khung (trình duyệt dùng lại ảnh đã tải thay vì tải lại mỗi lần web gọi danh sách), và luôn còn hiệu lực
 * ít nhất `windowSeconds` kể từ lúc trả cho web.
 */
export function stableSigning(
  now: Date,
  windowSeconds: number,
): { signingDate: Date; expiresIn: number } {
  const windowMs = windowSeconds * 1000;
  return {
    signingDate: new Date(Math.floor(now.getTime() / windowMs) * windowMs),
    expiresIn: windowSeconds * 2,
  };
}

/** Mã hoá từng đoạn của khoá cho header x-amz-copy-source (giữ dấu `/`). */
function encodeKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

function toError(err: unknown): NonNullable<StorageError> {
  return { message: err instanceof Error ? err.message : String(err) };
}

class R2PrefixBucket implements StorageBucket {
  constructor(
    private readonly s3: S3Client,
    private readonly bucket: string,
    private readonly prefix: string,
    private readonly clock: ClockService,
  ) {}

  private key(path: string): string {
    return `${this.prefix}/${path}`;
  }

  // Đường dẫn luôn có UUID mới (`<id>/<uuid>.webp`) nên không cần chặn ghi đè như `upsert: false` của Supabase.
  async upload(
    path: string,
    body: Buffer,
    options: { contentType: string; upsert: boolean },
  ): Promise<{ error: StorageError }> {
    try {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: this.key(path),
          Body: body,
          ContentType: options.contentType,
          // Tệp không bao giờ bị sửa tại chỗ (đổi ảnh là tệp mới), nhưng URL ký có hạn nên chỉ cho trình duyệt giữ.
          CacheControl: 'private, max-age=3600',
        }),
      );
      return { error: null };
    } catch (err) {
      return { error: toError(err) };
    }
  }

  async createSignedUrl(
    path: string,
    expiresIn: number,
  ): Promise<{ data: { signedUrl: string } | null; error: StorageError }> {
    try {
      return {
        data: { signedUrl: await this.sign(path, expiresIn) },
        error: null,
      };
    } catch (err) {
      return { data: null, error: toError(err) };
    }
  }

  // Ký URL của S3 là phép tính tại máy chủ, không gọi mạng; một đường dẫn ký lỗi không làm hỏng cả lượt.
  async createSignedUrls(
    paths: string[],
    expiresIn: number,
  ): Promise<{
    data: Array<{
      path: string | null;
      signedUrl: string;
      error: string | null;
    }> | null;
    error: StorageError;
  }> {
    const data = await Promise.all(
      paths.map(async (path) => {
        try {
          return {
            path,
            signedUrl: await this.sign(path, expiresIn),
            error: null,
          };
        } catch (err) {
          return { path, signedUrl: '', error: toError(err).message };
        }
      }),
    );
    return { data, error: null };
  }

  async copy(
    fromPath: string,
    toPath: string,
  ): Promise<{ data: { path: string } | null; error: StorageError }> {
    try {
      await this.s3.send(
        new CopyObjectCommand({
          Bucket: this.bucket,
          CopySource: `${this.bucket}/${encodeKey(this.key(fromPath))}`,
          Key: this.key(toPath),
        }),
      );
      return { data: { path: toPath }, error: null };
    } catch (err) {
      return { data: null, error: toError(err) };
    }
  }

  // Xoá từng tệp thay vì DeleteObjects: mỗi lần chỉ vài tệp, và DeleteObjects bắt buộc checksum.
  async remove(paths: string[]): Promise<{ error: StorageError }> {
    const results = await Promise.allSettled(
      paths.map((path) =>
        this.s3.send(
          new DeleteObjectCommand({ Bucket: this.bucket, Key: this.key(path) }),
        ),
      ),
    );
    const failed = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    if (failed.length === 0) return { error: null };
    return {
      error: {
        message: `${failed.length}/${paths.length} tệp: ${toError(failed[0].reason).message}`,
      },
    };
  }

  async download(
    path: string,
  ): Promise<{ data: Blob | null; error: StorageError }> {
    try {
      const res = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: this.key(path) }),
      );
      if (!res.Body) return { data: null, error: { message: 'tệp rỗng' } };
      const bytes = await res.Body.transformToByteArray();
      return { data: new Blob([bytes]), error: null };
    } catch (err) {
      return { data: null, error: toError(err) };
    }
  }

  private sign(path: string, windowSeconds: number): Promise<string> {
    const { signingDate, expiresIn } = stableSigning(
      this.clock.now(),
      windowSeconds,
    );
    return getSignedUrl(
      this.s3,
      new GetObjectCommand({ Bucket: this.bucket, Key: this.key(path) }),
      { signingDate, expiresIn },
    );
  }
}
