import sharp from 'sharp';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { R2StorageService } from '../../infrastructure/r2/r2-storage.service';
import type { SupabaseAdminService } from '../../infrastructure/supabase/supabase-admin.service';
import {
  AVATAR_BUCKET,
  AvatarImageStore,
  type AvatarFields,
} from './avatar.image-store';
import { GoogleAvatarSource, googleAvatarUrl } from './google-avatar.source';

const NOW = new Date('2026-12-27T08:00:00.000Z');
const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';

const account = (patch: Partial<AvatarFields> = {}): AvatarFields => ({
  avatarChoice: 'PROVIDER',
  avatarPreset: null,
  avatarImagePath: null,
  providerAvatarPath: null,
  ...patch,
});

function setup({ r2 = true } = {}) {
  const bucket = {
    upload: jest.fn().mockResolvedValue({ error: null }),
    createSignedUrls: jest.fn((paths: string[]) =>
      Promise.resolve({
        data: paths.map((path) => ({
          path,
          signedUrl: `https://kho.test/${path}`,
          error: null as string | null,
        })) as unknown[] | null,
        error: null as { message: string } | null,
      }),
    ),
    remove: jest.fn().mockResolvedValue({ error: null }),
    download: jest.fn(),
  };
  const r2Service = { isConfigured: r2, bucket: jest.fn(() => bucket) };
  const supabase = { bucket: jest.fn(() => bucket) };
  const store = new AvatarImageStore(
    supabase as unknown as SupabaseAdminService,
    r2Service as unknown as R2StorageService,
    { now: () => NOW } as ClockService,
  );
  return { store, bucket, r2Service, supabase };
}

const picture = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 11, g: 92, b: 191 },
    },
  });

describe('AvatarImageStore.put (RB-151)', () => {
  it('cắt vuông 512 px, đổi sang WebP và bỏ thông tin kèm ảnh', async () => {
    const { store, bucket } = setup();
    const photo = await picture(900, 600)
      .withExif({ IFD0: { Make: 'May anh', Copyright: 'HCMUS' } })
      .jpeg()
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const path = await store.put(ACCOUNT_ID, photo);

    expect(path).toMatch(new RegExp(`^${ACCOUNT_ID}/[0-9a-f-]{36}\\.webp$`));
    const [savedPath, body, options] = bucket.upload.mock.calls[0];
    expect(savedPath).toBe(path);
    expect(options).toEqual({ contentType: 'image/webp', upsert: false });
    const saved = await sharp(body).metadata();
    expect(saved).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect(saved.exif).toBeUndefined();
  });

  it.each(['png', 'webp'] as const)('nhận ảnh %s', async (format) => {
    const { store, bucket } = setup();
    await store.put(
      ACCOUNT_ID,
      await picture(40, 40).toFormat(format).toBuffer(),
    );
    expect(bucket.upload).toHaveBeenCalledTimes(1);
  });

  it('từ chối tệp đổi đuôi: GIF, SVG, PDF và tệp hỏng', async () => {
    const { store, bucket } = setup();
    const files = [
      await picture(20, 20).gif().toBuffer(),
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
      ),
      Buffer.from('%PDF-1.7 không phải ảnh'),
      (await picture(200, 200).png().toBuffer()).subarray(0, 60),
    ];
    for (const file of files)
      await expect(store.put(ACCOUNT_ID, file)).rejects.toMatchObject({
        code: 'ACCOUNT_AVATAR_INVALID',
      });
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it('từ chối ảnh nhỏ về dung lượng nhưng quá nhiều điểm ảnh', async () => {
    const { store } = setup();
    const bomb = await picture(8000, 8000).png().toBuffer();
    expect(bomb.length).toBeLessThan(2 * 1024 * 1024);
    await expect(store.put(ACCOUNT_ID, bomb)).rejects.toMatchObject({
      code: 'ACCOUNT_AVATAR_INVALID',
    });
  });

  it('kho lỗi thì FILE_STORAGE_UNAVAILABLE', async () => {
    const { store, bucket } = setup();
    bucket.upload.mockResolvedValue({ error: { message: 'hết chỗ' } });
    await expect(
      store.put(ACCOUNT_ID, await picture(10, 10).png().toBuffer()),
    ).rejects.toMatchObject({ code: 'FILE_STORAGE_UNAVAILABLE' });
  });

  it('không có R2 thì dùng bucket avatars của Supabase', async () => {
    const { store, supabase, r2Service } = setup({ r2: false });
    await store.put(ACCOUNT_ID, await picture(10, 10).png().toBuffer());
    expect(supabase.bucket).toHaveBeenCalledWith(AVATAR_BUCKET);
    expect(r2Service.bucket).not.toHaveBeenCalled();
  });
});

describe('AvatarImageStore.views: thứ tự chọn ảnh (RB-150)', () => {
  it('ảnh người dùng chọn trước, rồi ảnh nhà cung cấp, không có thì null', async () => {
    const { store, bucket } = setup();
    const providerAvatarPath = 'a/google.webp';
    const views = await store.views([
      account({
        avatarChoice: 'UPLOAD',
        avatarImagePath: 'a/tai-len.webp',
        providerAvatarPath,
      }),
      account({
        avatarChoice: 'PRESET',
        avatarPreset: 'avatar-03',
        providerAvatarPath,
      }),
      account({ providerAvatarPath }),
      account({ avatarChoice: 'NONE', providerAvatarPath }),
      account(),
    ]);
    const image = (path: string) => ({
      kind: 'IMAGE',
      url: `https://kho.test/${path}`,
      expiresAt: '2026-12-27T09:00:00.000Z',
    });
    expect(views).toEqual([
      image('a/tai-len.webp'),
      { kind: 'PRESET', preset: 'avatar-03' },
      image('a/google.webp'),
      null,
      null,
    ]);
    // Cả danh sách chỉ ký một lượt.
    expect(bucket.createSignedUrls).toHaveBeenCalledTimes(1);
  });

  it('mã ảnh có sẵn không còn trong danh sách thì null', async () => {
    const { store } = setup();
    await expect(
      store.views([account({ avatarChoice: 'PRESET', avatarPreset: 'cu' })]),
    ).resolves.toEqual([null]);
  });

  it('kho lỗi hay chưa cấu hình thì null, danh sách vẫn trả', async () => {
    const { store, bucket, supabase } = setup({ r2: false });
    const shown = account({ providerAvatarPath: 'a/google.webp' });
    bucket.createSignedUrls.mockResolvedValueOnce({
      data: null,
      error: { message: 'không có bucket' },
    });
    await expect(store.views([shown])).resolves.toEqual([null]);
    supabase.bucket.mockImplementation(() => {
      throw new Error('Thiếu SUPABASE_URL');
    });
    await expect(store.views([shown])).resolves.toEqual([null]);
  });
});

describe('AvatarImageStore: xoá và đọc tệp', () => {
  it('xoá không được thì trả false, không ném lỗi', async () => {
    const { store, bucket } = setup();
    await expect(store.remove([])).resolves.toBe(true);
    expect(bucket.remove).not.toHaveBeenCalled();
    await expect(store.remove(['a/1.webp'])).resolves.toBe(true);
    bucket.remove.mockResolvedValue({ error: { message: 'mất mạng' } });
    await expect(store.remove(['a/1.webp'])).resolves.toBe(false);
  });

  it('đọc ảnh thành data URL; không đọc được thì null', async () => {
    const { store, bucket } = setup();
    bucket.download.mockResolvedValueOnce({
      data: new Blob(['anh']),
      error: null,
    });
    await expect(store.readDataUrl('a/1.webp')).resolves.toBe(
      `data:image/webp;base64,${Buffer.from('anh').toString('base64')}`,
    );
    bucket.download.mockResolvedValueOnce({
      data: null,
      error: { message: 'không có tệp' },
    });
    await expect(store.readDataUrl('a/1.webp')).resolves.toBeNull();
    await expect(store.readDataUrl(null)).resolves.toBeNull();
  });
});

describe('Ảnh hồ sơ Google (RB-151)', () => {
  const GOOGLE = 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c';
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  beforeEach(() => fetchMock.mockReset());
  afterAll(() => fetchMock.mockRestore());

  it('chỉ nhận máy chủ ảnh của Google qua https, xin ảnh 512 px', () => {
    expect(googleAvatarUrl(GOOGLE)).toBe(
      'https://lh3.googleusercontent.com/a/ACg8ocK=s512-c',
    );
    for (const url of [
      'http://lh3.googleusercontent.com/a/x',
      'https://lh3.googleusercontent.com.vi-du.test/a/x',
      'https://lh3.googleusercontent.com@127.0.0.1/a/x',
      'https://lh3.googleusercontent.com:8443/a/x',
      'https://sites.googleusercontent.com/a/x',
      'https://169.254.169.254/latest',
      'khong-phai-dia-chi',
    ])
      expect(googleAvatarUrl(url)).toBeNull();
  });

  it('địa chỉ lạ thì không gọi mạng', async () => {
    await expect(
      new GoogleAvatarSource().download('https://vi-du.test/a.png'),
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('không theo chuyển hướng, dừng khi quá 2 MB', async () => {
    fetchMock.mockResolvedValueOnce(new Response('anh'));
    await expect(new GoogleAvatarSource().download(GOOGLE)).resolves.toEqual(
      Buffer.from('anh'),
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'error' });
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array(2 * 1024 * 1024 + 1)),
    );
    await expect(new GoogleAvatarSource().download(GOOGLE)).rejects.toThrow(
      'quá 2 MB',
    );
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));
    await expect(new GoogleAvatarSource().download(GOOGLE)).rejects.toThrow(
      '404',
    );
  });
});
