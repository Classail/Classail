import 'reflect-metadata';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import { validateEnv } from '../../config/env.validation';
import type { ClockService } from '../clock/clock.service';
import { R2StorageService, stableSigning } from './r2-storage.service';

const ACCOUNT_ID = '0123456789abcdef0123456789abcdef';

const R2_ENV = {
  R2_ACCOUNT_ID: ACCOUNT_ID,
  R2_ACCESS_KEY_ID: 'AKIDTEST',
  R2_SECRET_ACCESS_KEY: 'secret-test',
  R2_BUCKET: 'classail-staging',
};

/** Giờ máy chủ giả, đổi được giữa chừng để thử URL ký ổn định trong một khung giờ. */
const clock = { now: () => new Date('2026-12-10T03:05:00Z') };

function service(values: Partial<typeof R2_ENV> = R2_ENV): R2StorageService {
  return new R2StorageService(
    {
      get: (key: keyof typeof R2_ENV) => values[key],
    } as unknown as ConfigService<Env, true>,
    clock as ClockService,
  );
}

/** Lưu ảnh bìa quiz trên Cloudflare R2 (F88): khoá có tiền tố, URL ký ổn định trong một khung giờ. */
describe('R2StorageService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    clock.now = () => new Date('2026-12-10T03:05:00Z');
  });

  it('chỉ coi là đã cấu hình khi có đủ bốn biến R2', () => {
    expect(service().isConfigured).toBe(true);
    expect(service({ ...R2_ENV, R2_BUCKET: undefined }).isConfigured).toBe(
      false,
    );
    expect(service({}).isConfigured).toBe(false);
  });

  it('ghi tệp vào bucket của môi trường với khoá `<tiền tố>/<đường dẫn>`', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValue({} as never);
    const { error } = await service()
      .bucket('quiz-covers')
      .upload('q1/a.webp', Buffer.from('x'), {
        contentType: 'image/webp',
        upsert: false,
      });
    expect(error).toBeNull();
    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'classail-staging',
      Key: 'quiz-covers/q1/a.webp',
      ContentType: 'image/webp',
    });
  });

  it('lỗi từ R2 trả về `error` thay vì ném, để kho ảnh đổi thành FILE_STORAGE_UNAVAILABLE', async () => {
    jest
      .spyOn(S3Client.prototype, 'send')
      .mockRejectedValue(new Error('NoSuchBucket') as never);
    const { error } = await service()
      .bucket('quiz-covers')
      .upload('q1/a.webp', Buffer.from('x'), {
        contentType: 'image/webp',
        upsert: false,
      });
    expect(error).toEqual({ message: 'NoSuchBucket' });
  });

  it('chép tệp trong cùng bucket, nguồn có tên bucket và khoá đã mã hoá', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValue({} as never);
    const { data } = await service()
      .bucket('quiz-covers')
      .copy('q1/a.webp', 'q2/b.webp');
    expect(data).toEqual({ path: 'q2/b.webp' });
    const command = send.mock.calls[0][0] as CopyObjectCommand;
    expect(command.input).toMatchObject({
      Bucket: 'classail-staging',
      CopySource: 'classail-staging/quiz-covers/q1/a.webp',
      Key: 'quiz-covers/q2/b.webp',
    });
  });

  it('xoá từng tệp; một tệp lỗi thì báo lỗi nhưng vẫn xoá các tệp còn lại', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error('AccessDenied') as never);
    const { error } = await service()
      .bucket('quiz-covers')
      .remove(['q1/a.webp', 'q1/b.webp']);
    expect(send).toHaveBeenCalledTimes(2);
    expect((send.mock.calls[1][0] as DeleteObjectCommand).input.Key).toBe(
      'quiz-covers/q1/b.webp',
    );
    expect(error?.message).toContain('1/2');
  });

  it('ký URL trên địa chỉ R2 của tài khoản theo giờ máy chủ (ClockService), cùng một URL trong cả khung giờ', async () => {
    const bucket = service().bucket('quiz-covers');
    const first = await bucket.createSignedUrl('q1/a.webp', 3600);
    clock.now = () => new Date('2026-12-10T03:55:00Z');
    const later = await bucket.createSignedUrl('q1/a.webp', 3600);
    expect(first.error).toBeNull();
    expect(first.data?.signedUrl).toContain(
      `https://${ACCOUNT_ID}.r2.cloudflarestorage.com/classail-staging/quiz-covers/q1/a.webp`,
    );
    expect(first.data?.signedUrl).toContain('X-Amz-Date=20261210T030000Z');
    expect(first.data?.signedUrl).toContain('X-Amz-Expires=7200');
    expect(later.data?.signedUrl).toBe(first.data?.signedUrl);

    // Sang khung giờ sau thì URL đổi: không "đóng băng" chữ ký mãi.
    clock.now = () => new Date('2026-12-10T04:00:00Z');
    const nextWindow = await bucket.createSignedUrl('q1/a.webp', 3600);
    expect(nextWindow.data?.signedUrl).toContain('X-Amz-Date=20261210T040000Z');

    const batch = await bucket.createSignedUrls(
      ['q1/a.webp', 'q2/b.webp'],
      3600,
    );
    expect(batch.data?.map((item) => item.path)).toEqual([
      'q1/a.webp',
      'q2/b.webp',
    ]);
    expect(batch.data?.[0].signedUrl).toBe(nextWindow.data?.signedUrl);
  });

  it('stableSigning: URL luôn còn hiệu lực ít nhất một khung kể từ lúc ký', () => {
    const now = new Date('2026-12-10T03:59:59Z');
    const { signingDate, expiresIn } = stableSigning(now, 3600);
    expect(signingDate.toISOString()).toBe('2026-12-10T03:00:00.000Z');
    const validUntil = signingDate.getTime() + expiresIn * 1000;
    expect(validUntil - now.getTime()).toBeGreaterThanOrEqual(3600 * 1000);
  });
});

describe('validateEnv: biến R2', () => {
  const base = { NODE_ENV: 'development' };

  it('bỏ trống cả bốn biến R2 thì hợp lệ (dùng Supabase Storage)', () => {
    expect(() => validateEnv(base)).not.toThrow();
  });

  it('đặt đủ cả bốn biến R2 thì hợp lệ', () => {
    expect(() => validateEnv({ ...base, ...R2_ENV })).not.toThrow();
  });

  it('đặt thiếu thì báo tên biến còn thiếu', () => {
    expect(() =>
      validateEnv({ ...base, ...R2_ENV, R2_SECRET_ACCESS_KEY: '' }),
    ).toThrow(/R2_SECRET_ACCESS_KEY: thiếu/);
  });

  it('R2_ACCOUNT_ID không phải 32 ký tự hex thì báo lỗi (dán nhầm tên tài khoản hay địa chỉ)', () => {
    expect(() =>
      validateEnv({ ...base, ...R2_ENV, R2_ACCOUNT_ID: 'acc123' }),
    ).toThrow(/R2_ACCOUNT_ID: mã tài khoản Cloudflare gồm 32 ký tự hex/);
    expect(() =>
      validateEnv({ ...base, ...R2_ENV, R2_ACCOUNT_ID: ACCOUNT_ID }),
    ).not.toThrow();
  });
});
