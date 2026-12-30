import 'reflect-metadata';
import type { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import type { Env } from '../../config/env.validation';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import { R2StorageService } from '../../infrastructure/r2/r2-storage.service';
import { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import { QuestionImageStore } from './question-images.image-store';

const SUPABASE_ENV = {
  SUPABASE_URL: 'https://hcmus.supabase.co',
  SUPABASE_SECRET_KEY: 'sb-test',
};
const R2_ENV = {
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_ACCESS_KEY_ID: 'AKIDTEST',
  R2_SECRET_ACCESS_KEY: 'secret-test',
  R2_BUCKET: 'classail-staging',
};
const HOUR = 3_600_000;
const UUID_WEBP =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

const image = (width: number, height: number) =>
  sharp({
    create: { width, height, channels: 3, background: { r: 24, g: 99, b: 7 } },
  });

/** Kho với hai dịch vụ thật, chỉ biến môi trường và đồng hồ là giả. */
function realStore(env: Record<string, string>, now: () => Date) {
  const config = {
    get: (key: string) => env[key],
  } as unknown as ConfigService<Env, true>;
  const clock = { now } as ClockService;
  return new QuestionImageStore(
    new SupabaseAdminService(config),
    new R2StorageService(config, clock),
    clock,
  );
}

/** Kho với bucket Supabase giả. */
function fakeStore() {
  const bucket = {
    upload: jest.fn().mockResolvedValue({ error: null }),
    createSignedUrls: jest.fn(),
    remove: jest.fn().mockResolvedValue({ error: null }),
  };
  const supabase = { bucket: jest.fn().mockReturnValue(bucket) };
  const store = new QuestionImageStore(
    supabase as unknown as SupabaseAdminService,
    { isConfigured: false } as R2StorageService,
    { now: () => new Date('2027-01-04T01:00:00Z') } as ClockService,
  );
  return { store, bucket, supabase };
}

describe('QuestionImageStore.put (RB-155, TC-01, TC-02)', () => {
  it.each(['jpeg', 'png', 'webp'] as const)(
    'nhận %s, lưu WebP cạnh dài 1600 và trả đúng kích thước đã lưu',
    async (format) => {
      const { store, bucket, supabase } = fakeStore();
      const saved = await store.put(
        await image(2400, 1200).toFormat(format).toBuffer(),
      );
      expect(supabase.bucket).toHaveBeenCalledWith('question-images');
      expect(saved).toEqual({
        path: expect.stringMatching(UUID_WEBP),
        width: 1600,
        height: 800,
      });
      const [path, body, options] = bucket.upload.mock.calls[0];
      expect(path).toBe(saved.path);
      expect(options).toEqual({ contentType: 'image/webp', upsert: false });
      expect(await sharp(body).metadata()).toMatchObject({
        format: 'webp',
        width: 1600,
        height: 800,
      });
    },
  );

  it('xoay theo EXIF (kích thước trả về là sau khi xoay), bỏ metadata, không phóng to ảnh nhỏ', async () => {
    const { store, bucket } = fakeStore();
    const photo = await image(300, 200)
      .jpeg()
      .withExif({ IFD0: { Copyright: 'HCMUS', Model: 'May chup' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const saved = await store.put(photo);
    expect(saved).toMatchObject({ width: 200, height: 300 });
    const meta = await sharp(bucket.upload.mock.calls[0][1]).metadata();
    expect(meta).toMatchObject({ width: 200, height: 300 });
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it('GIF đổi đuôi, PDF, PNG cụt, ảnh quá 50 triệu điểm: QUESTION_IMAGE_INVALID, không lưu', async () => {
    const { store, bucket } = fakeStore();
    const files = [
      await image(10, 10).gif().toBuffer(),
      Buffer.from('%PDF-1.7 đổi đuôi'),
      (await image(10, 10).png().toBuffer()).subarray(0, 24),
      await image(10_000, 5_001).png().toBuffer(),
    ];
    for (const file of files)
      await expect(store.put(file)).rejects.toMatchObject({
        code: 'QUESTION_IMAGE_INVALID',
        status: 422,
      });
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it('kho báo lỗi, ném lỗi hay chưa cấu hình: FILE_STORAGE_UNAVAILABLE', async () => {
    const { store, bucket } = fakeStore();
    const file = await image(10, 10).png().toBuffer();
    bucket.upload.mockResolvedValueOnce({
      error: { message: 'Bucket not found' },
    });
    bucket.upload.mockRejectedValueOnce(new Error('mất mạng'));
    for (const broken of [store, store, realStore({}, () => new Date())])
      await expect(broken.put(file)).rejects.toMatchObject({
        code: 'FILE_STORAGE_UNAVAILABLE',
        status: 503,
      });
  });
});

describe('QuestionImageStore ký URL (RB-157)', () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  afterAll(() => fetchMock.mockRestore());

  /** Supabase Storage giả ở tầng HTTP: trả URL ký như máy chủ thật. */
  const supabaseSigns = () =>
    fetchMock.mockImplementation(async (_url, init) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      return new Response(
        JSON.stringify(
          paths.map((path) =>
            path === 'hong.webp'
              ? { path, signedURL: null, error: 'Either the object...' }
              : {
                  path,
                  signedURL: `/object/sign/question-images/${path}?token=jwt`,
                  error: null,
                },
          ),
        ),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

  it.each([
    ['Supabase', SUPABASE_ENV],
    ['R2', R2_ENV],
  ])(
    '%s: địa chỉ không chữ ký trùng phần trước `?` của URL ký',
    async (_name, env) => {
      supabaseSigns();
      const store = realStore(env, () => new Date('2027-01-04T01:00:00Z'));
      const signed = (await store.signedUrls(['a.webp'])).get('a.webp');
      const [address, query] = (signed?.url ?? '').split('?');
      expect(query).toBeTruthy();
      expect(store.unsignedUrl('a.webp')).toBe(address);
      expect(address).toMatch(/\/question-images\/a\.webp$/);
    },
  );

  it('Supabase: ký 4 giờ, mốc hết hạn làm tròn xuống giây; ảnh ký lỗi không có trong Map', async () => {
    supabaseSigns();
    const store = realStore(
      SUPABASE_ENV,
      () => new Date('2027-01-04T01:00:00.900Z'),
    );
    const signed = await store.signedUrls(['a.webp', 'hong.webp']);
    expect([...signed.keys()]).toEqual(['a.webp']);
    expect(signed.get('a.webp')?.expiresAt.toISOString()).toBe(
      '2027-01-04T05:00:00.000Z',
    );
    const body = JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body)) as {
      expiresIn: number;
    };
    expect(body.expiresIn).toBe(4 * 3600);
  });

  it.each([
    '2027-01-04T02:00:00.000Z',
    '2027-01-04T02:47:13.512Z',
    '2027-01-04T03:59:59.999Z',
  ])(
    'R2 lúc %s: mốc trả ra đúng hạn trong chữ ký, còn 2 đến 4 giờ',
    async (at) => {
      const now = new Date(at);
      const signed = (
        await realStore(R2_ENV, () => now).signedUrls(['a.webp'])
      ).get('a.webp');
      if (!signed) throw new Error('không ký được');
      const query = new URL(signed.url).searchParams;
      const signedAt = (query.get('X-Amz-Date') ?? '').replace(
        /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,
        '$1-$2-$3T$4:$5:$6Z',
      );
      const real =
        Date.parse(signedAt) + Number(query.get('X-Amz-Expires')) * 1000;
      expect(signed.expiresAt.getTime()).toBe(real);
      const left = real - now.getTime();
      expect(left).toBeGreaterThanOrEqual(2 * HOUR);
      expect(left).toBeLessThanOrEqual(4 * HOUR);
    },
  );

  it('kho lỗi cả lượt thì ném lỗi để service nhớ và dùng URL cũ', async () => {
    const { store, bucket } = fakeStore();
    bucket.createSignedUrls.mockResolvedValue({
      data: null,
      error: { message: 'Bucket not found' },
    });
    await expect(store.signedUrls(['a.webp'])).rejects.toThrow(
      'Bucket not found',
    );
  });
});

describe('QuestionImageStore.remove', () => {
  it('báo có xoá được hay không, không ném lỗi', async () => {
    const { store, bucket } = fakeStore();
    await expect(store.remove(['a.webp'])).resolves.toBe(true);
    bucket.remove.mockResolvedValueOnce({ error: { message: 'lỗi' } });
    await expect(store.remove(['a.webp'])).resolves.toBe(false);
    bucket.remove.mockRejectedValueOnce(new Error('mất mạng'));
    await expect(store.remove(['a.webp'])).resolves.toBe(false);
    bucket.remove.mockClear();
    await expect(store.remove([])).resolves.toBe(true);
    expect(bucket.remove).not.toHaveBeenCalled();
  });
});
