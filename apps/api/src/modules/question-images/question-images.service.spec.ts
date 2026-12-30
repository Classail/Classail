import { Logger } from '@nestjs/common';
import { QUESTION_IMAGE_MAX_BYTES } from '@classail/contracts';
import { AppError } from '../../common/errors/app-error';
import type { ClockService } from '../../infrastructure/clock/clock.service';
import type { QuestionImageStore } from './question-images.image-store';
import type { QuestionImageFile } from './question-images.repository';
import {
  CACHE_MAX_ENTRIES,
  CLEANUP_INTERVAL_MS,
  CLEANUP_MAX_BATCHES,
  LIVE_READ_IMAGE_WAIT_MS,
  QuestionImagesService,
  SIGN_FAILURE_MEMO_MS,
  RENEW_TIMEOUT_MS,
  SIGN_TIMEOUT_MS,
} from './question-images.service';

const HOUR = 3_600_000;
const START = Date.parse('2027-01-04T01:00:00Z');
const QUIZ_ID = '33333333-3333-4333-8333-333333333333';
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const address = (path: string) => `https://kho.test/question-images/${path}`;

function setup() {
  const time = { now: START };
  const first = { path: 'a.webp', width: 1600, height: 900 };
  const rows = new Map<string, QuestionImageFile>([
    [A, first],
    [B, { path: 'b.webp', width: 640, height: 480 }],
  ]);
  const repo = {
    create: jest.fn(async () => ({ id: A })),
    findFiles: jest.fn(
      async (ids: string[]) =>
        new Map([...rows].filter(([id]) => ids.includes(id))),
    ),
    deleteUnused: jest.fn(async () => ({
      deleted: 0,
      orphanPaths: [] as string[],
    })),
  };
  let turn = 0;
  const sign = async (paths: string[]) => {
    turn += 1;
    return new Map(
      paths.map((path) => [
        path,
        {
          url: `${address(path)}?chu-ky=${turn}`,
          expiresAt: new Date(time.now + 4 * HOUR),
        },
      ]),
    );
  };
  const store = {
    put: jest.fn(async () => first),
    isConfigured: true,
    remove: jest.fn(async () => true),
    signedUrls: jest.fn(sign),
    unsignedUrl: jest.fn(address),
  };
  const service = new QuestionImagesService(
    repo,
    store as unknown as QuestionImageStore,
    { now: () => new Date(time.now) } as ClockService,
  );
  return { service, repo, store, time, rows };
}

const file = (patch = {}) => ({
  buffer: Buffer.from('anh'),
  mimetype: 'image/png',
  size: 3,
  ...patch,
});

describe('QuestionImagesService.upload (RB-155, TC-02)', () => {
  it('lưu tệp rồi ghi database; trả ảnh có imageId, URL ký, kích thước đã lưu, alt rỗng', async () => {
    const { service, repo, store } = setup();
    await expect(service.upload(QUIZ_ID, file())).resolves.toEqual({
      imageId: A,
      url: `${address('a.webp')}?chu-ky=1`,
      urlExpiresAt: new Date(START + 4 * HOUR).toISOString(),
      width: 1600,
      height: 900,
      alt: '',
    });
    expect(repo.create).toHaveBeenCalledWith(QUIZ_ID, {
      path: 'a.webp',
      width: 1600,
      height: 900,
    });
    expect(repo.findFiles).not.toHaveBeenCalled();
    expect(store.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['thiếu tệp', undefined],
    ['sai loại', file({ mimetype: 'image/gif' })],
    ['quá 2 MB', file({ size: QUESTION_IMAGE_MAX_BYTES + 1 })],
  ])('%s: QUESTION_IMAGE_INVALID, không gọi kho', async (_label, bad) => {
    const { service, repo, store } = setup();
    await expect(service.upload(QUIZ_ID, bad)).rejects.toMatchObject({
      code: 'QUESTION_IMAGE_INVALID',
    });
    expect(store.put).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('kho lỗi: ném lại FILE_STORAGE_UNAVAILABLE, không ghi database', async () => {
    const { service, repo, store } = setup();
    store.put.mockRejectedValue(new AppError('FILE_STORAGE_UNAVAILABLE', 'x'));
    await expect(service.upload(QUIZ_ID, file())).rejects.toMatchObject({
      code: 'FILE_STORAGE_UNAVAILABLE',
    });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('ghi database lỗi: xoá đúng tệp vừa lưu rồi ném lại lỗi', async () => {
    const { service, repo, store } = setup();
    repo.create.mockRejectedValue(new Error('mất kết nối'));
    await expect(service.upload(QUIZ_ID, file())).rejects.toThrow(
      'mất kết nối',
    );
    expect(store.remove).toHaveBeenCalledWith(['a.webp']);
  });
});

describe('QuestionImagesService.resolve: đệm (TC-12)', () => {
  it('120 lượt cùng lúc: đọc database một lần, ký một lần, mọi người cùng URL', async () => {
    const { service, repo, store } = setup();
    const results = await Promise.all(
      Array.from({ length: 120 }, () => service.resolve([A, B])),
    );
    expect(repo.findFiles).toHaveBeenCalledTimes(1);
    expect(store.signedUrls).toHaveBeenCalledTimes(1);
    expect(new Set(results.map((r) => r.get(A)?.url)).size).toBe(1);
    expect(results[119].get(B)).toMatchObject({ width: 640, height: 480 });
  });

  it('chỉ đọc, chỉ ký phần chưa biết; lượt chờ chung với lượt đang chạy', async () => {
    const { service, repo, store } = setup();
    const [first, second] = await Promise.all([
      service.resolve([A]),
      service.resolve([A, B, B]),
    ]);
    expect(repo.findFiles.mock.calls).toEqual([[[A]], [[B]]]);
    expect(store.signedUrls.mock.calls.flatMap(([paths]) => paths)).toEqual([
      'a.webp',
      'b.webp',
    ]);
    expect(second.get(A)).toEqual(first.get(A));
    await service.resolve([]);
    expect(repo.findFiles).toHaveBeenCalledTimes(2);
  });

  it('URL trả ra luôn còn hạn ít nhất 2 giờ, dùng lại tới sát mốc đó mới ký lại', async () => {
    const { service, repo, store, time } = setup();
    for (let minutes = 0; minutes <= 10 * 60; minutes += 7) {
      time.now = START + minutes * 60_000;
      const image = (await service.resolve([A])).get(A);
      expect(
        Date.parse(image?.urlExpiresAt ?? '') - time.now,
      ).toBeGreaterThanOrEqual(2 * HOUR);
    }
    expect(store.signedUrls).toHaveBeenCalledTimes(5);
    expect(repo.findFiles).toHaveBeenCalledTimes(1);
  });

  it('hai bản ghi dùng chung tệp (quiz nhân bản) chỉ ký một lần', async () => {
    const { service, rows, store } = setup();
    rows.set(B, { path: 'a.webp', width: 1600, height: 900 });
    const images = await service.resolve([A, B]);
    expect(store.signedUrls).toHaveBeenCalledWith(['a.webp']);
    expect(images.get(A)).toEqual(images.get(B));
  });

  it('đệm có giới hạn: đầy thì bỏ mục cũ nhất, một lượt hỏi nhiều hơn giới hạn vẫn đủ', async () => {
    const { service, repo } = setup();
    repo.findFiles.mockImplementation(
      async (ids) =>
        new Map(
          ids.map((id) => [id, { path: `${id}.webp`, width: 1, height: 1 }]),
        ),
    );
    const ids = Array.from({ length: CACHE_MAX_ENTRIES + 1 }, (_, i) => `${i}`);
    const images = await service.resolve(ids);
    expect(ids.every((id) => images.get(id)?.url.includes('?chu-ky'))).toBe(
      true,
    );
    repo.findFiles.mockClear();
    await service.resolve([`${CACHE_MAX_ENTRIES}`]);
    expect(repo.findFiles).not.toHaveBeenCalled();
    await service.resolve(['0']);
    expect(repo.findFiles).toHaveBeenCalledTimes(1);
  });
});

describe('QuestionImagesService.resolve: kho hay database lỗi (RB-156, TC-13, TC-22)', () => {
  const failing = async (): Promise<never> => {
    throw new Error('kho lỗi');
  };

  it('chưa có URL cũ: địa chỉ thật không chữ ký, mốc quá khứ; hồi phục thì phần trước `?` không đổi', async () => {
    const { service, store, time } = setup();
    store.signedUrls.mockImplementationOnce(failing);
    const broken = (await service.resolve([A])).get(A);
    expect(broken).toEqual({
      url: address('a.webp'),
      urlExpiresAt: expect.any(String),
      width: 1600,
      height: 900,
    });
    expect(Date.parse(broken?.urlExpiresAt ?? '')).toBeLessThan(time.now);

    // Trong 5 giây không gọi lại kho.
    time.now += SIGN_FAILURE_MEMO_MS - 1;
    await service.resolve([A]);
    expect(store.signedUrls).toHaveBeenCalledTimes(1);

    time.now += 1;
    const back = (await service.resolve([A])).get(A);
    expect(store.signedUrls).toHaveBeenCalledTimes(2);
    expect(back?.url).toContain('?chu-ky=');
    expect(back?.url.split('?')[0]).toBe(broken?.url);
  });

  it('ký lại lỗi: trả URL cũ kèm hạn thật cho tới khi hết hạn', async () => {
    const { service, store, time } = setup();
    const old = (await service.resolve([A])).get(A);
    store.signedUrls.mockImplementation(failing);
    time.now = START + 4 * HOUR - 1;
    expect((await service.resolve([A])).get(A)).toEqual(old);
    time.now = START + 4 * HOUR;
    expect((await service.resolve([A])).get(A)?.url).toBe(address('a.webp'));
  });

  it('một ảnh ký lỗi không ảnh hưởng ảnh khác trong cùng lượt', async () => {
    const { service, store } = setup();
    store.signedUrls.mockImplementationOnce(
      async () =>
        new Map([
          ['b.webp', { url: 'ky-duoc', expiresAt: new Date(START + 4 * HOUR) }],
        ]),
    );
    const images = await service.resolve([A, B]);
    expect(images.get(A)?.url).toBe(address('a.webp'));
    expect(images.get(B)?.url).toBe('ky-duoc');
  });

  it('kho treo: trả lời sau 3 giây; lượt ký về muộn vẫn dùng được cho lần sau', async () => {
    jest.useFakeTimers();
    try {
      const { service, store } = setup();
      let finish: (
        urls: Awaited<ReturnType<typeof store.signedUrls>>,
      ) => void = () => undefined;
      store.signedUrls.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );
      const waiting = service.resolve([A]);
      await jest.advanceTimersByTimeAsync(SIGN_TIMEOUT_MS);
      expect((await waiting).get(A)?.url).toBe(address('a.webp'));

      finish(
        new Map([
          ['a.webp', { url: 've-muon', expiresAt: new Date(START + 4 * HOUR) }],
        ]),
      );
      await jest.advanceTimersByTimeAsync(0);
      expect((await service.resolve([A])).get(A)?.url).toBe('ve-muon');
      expect(store.signedUrls).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('kho treo mà URL cũ còn hạn: chỉ chờ nửa giây rồi trả URL cũ, không giữ phòng live 3 giây', async () => {
    jest.useFakeTimers();
    try {
      const { service, store, time } = setup();
      const before = (await service.resolve([A])).get(A)?.url;
      time.now += 2 * HOUR + 1000;
      store.signedUrls.mockImplementation(() => new Promise(() => undefined));
      let done: string | undefined;
      void service.resolve([A]).then((map) => (done = map.get(A)?.url));
      await jest.advanceTimersByTimeAsync(RENEW_TIMEOUT_MS - 1);
      expect(done).toBeUndefined();
      await jest.advanceTimersByTimeAsync(1);
      expect(done).toBe(before);
      // Ảnh chưa có URL nào thì vẫn chờ đủ SIGN_TIMEOUT_MS.
      let bare: string | undefined;
      void service.resolve([B]).then((map) => (bare = map.get(B)?.url));
      await jest.advanceTimersByTimeAsync(RENEW_TIMEOUT_MS);
      expect(bare).toBeUndefined();
      await jest.advanceTimersByTimeAsync(SIGN_TIMEOUT_MS);
      expect(bare).toBe(address('b.webp'));
    } finally {
      jest.useRealTimers();
    }
  });

  it('nơi gọi tự đặt hạn chờ: không chờ theo lượt ký đang chạy của nơi khác, URL ký về sau vẫn vào đệm', async () => {
    jest.useFakeTimers();
    try {
      const { service, store } = setup();
      let finish: (
        urls: Awaited<ReturnType<typeof store.signedUrls>>,
      ) => void = () => undefined;
      store.signedUrls.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );
      const patient = service.resolve([A]);
      let url: string | undefined;
      void service
        .resolve([A], LIVE_READ_IMAGE_WAIT_MS)
        .then((map) => (url = map.get(A)?.url));
      await jest.advanceTimersByTimeAsync(499);
      expect(url).toBeUndefined();
      await jest.advanceTimersByTimeAsync(1);
      expect(url).toBe(address('a.webp'));

      const signed = { url: 've-muon', expiresAt: new Date(START + 4 * HOUR) };
      finish(new Map([['a.webp', signed]]));
      await jest.advanceTimersByTimeAsync(0);
      expect((await patient).get(A)?.url).toBe('ve-muon');
      expect(
        (await service.resolve([A], LIVE_READ_IMAGE_WAIT_MS)).get(A)?.url,
      ).toBe('ve-muon');
      expect(store.signedUrls).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('chưa cấu hình kho nào: không ném lỗi, vẫn giữ kích thước', async () => {
    const { service, store } = setup();
    store.signedUrls.mockImplementation(failing);
    store.unsignedUrl.mockImplementation(() => {
      throw new AppError('AUTH_NOT_CONFIGURED', 'x');
    });
    expect((await service.resolve([A])).get(A)).toMatchObject({
      url: 'about:invalid',
      width: 1600,
      height: 900,
    });
  });

  it('ảnh không còn dòng, hay database lỗi: vẫn có mục trong Map để câu giữ imageId, alt', async () => {
    const { service, repo, rows, time } = setup();
    rows.delete(A);
    const images = await service.resolve([A, B]);
    expect([...images.keys()]).toEqual([A, B]);
    expect(images.get(A)?.url).toBe('about:invalid');
    expect(Date.parse(images.get(A)?.urlExpiresAt ?? '')).toBeLessThan(
      time.now,
    );
    expect(images.get(B)?.url).toContain('?chu-ky');

    repo.findFiles.mockRejectedValueOnce(new Error('mất kết nối'));
    expect((await service.resolve([A])).get(A)?.url).toBe('about:invalid');
  });
});

describe('QuestionImagesService dọn ảnh (RB-157, TC-14, TC-21)', () => {
  const batch = (deleted: number, ...orphanPaths: string[]) => ({
    deleted,
    orphanPaths,
  });

  it('lặp tới khi hết; mỗi lượt xoá tệp sau khi database đã xoá dòng', async () => {
    const { service, repo, store } = setup();
    const order: string[] = [];
    const batches = [
      batch(2, 'a.webp'),
      batch(1),
      batch(3, 'b.webp', 'c.webp'),
    ];
    repo.deleteUnused.mockImplementation(async () => {
      order.push('dòng');
      return batches.shift() ?? batch(0);
    });
    store.remove.mockImplementation(async (...args: unknown[]) => {
      order.push(`tệp ${String(args[0])}`);
      return true;
    });
    await expect(service.removeUnused()).resolves.toBe(6);
    expect(order).toEqual([
      'dòng',
      'tệp a.webp',
      'dòng',
      'tệp ',
      'dòng',
      'tệp b.webp,c.webp',
      'dòng',
    ]);
  });

  it('chưa cấu hình kho: không đụng tới database, để bản API có kho dọn', async () => {
    const { service, repo, store } = setup();
    store.isConfigured = false;
    repo.deleteUnused.mockResolvedValue(batch(1, 'a.webp'));
    await expect(service.removeUnused()).resolves.toBe(0);
    expect(repo.deleteUnused).not.toHaveBeenCalled();
  });

  it('kho không xoá được tệp: dừng, không xoá thêm dòng', async () => {
    const { service, repo, store } = setup();
    repo.deleteUnused.mockResolvedValue(batch(1, 'a.webp'));
    store.remove.mockResolvedValue(false);
    await expect(service.removeUnused()).resolves.toBe(1);
    expect(repo.deleteUnused).toHaveBeenCalledTimes(1);
  });

  it('luôn còn dòng để xoá: dừng sau CLEANUP_MAX_BATCHES lượt', async () => {
    const { service, repo } = setup();
    repo.deleteUnused.mockResolvedValue(batch(1));
    await service.removeUnused();
    expect(repo.deleteUnused).toHaveBeenCalledTimes(CLEANUP_MAX_BATCHES);
  });

  it('chạy lúc khởi động mà không chờ, rồi mỗi 6 giờ; lỗi chỉ ghi log; tắt API thì thôi', async () => {
    jest.useFakeTimers();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    try {
      const { service, repo } = setup();
      repo.deleteUnused.mockImplementationOnce(
        () => new Promise(() => undefined),
      );
      expect(service.onModuleInit()).toBeUndefined();
      expect(repo.deleteUnused).toHaveBeenCalledTimes(1);

      repo.deleteUnused.mockRejectedValueOnce(new Error('mất kết nối'));
      await jest.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
      expect(repo.deleteUnused).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('mất kết nối'));

      await jest.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
      expect(repo.deleteUnused).toHaveBeenCalledTimes(3);
      service.onModuleDestroy();
      await jest.advanceTimersByTimeAsync(2 * CLEANUP_INTERVAL_MS);
      expect(repo.deleteUnused).toHaveBeenCalledTimes(3);
    } finally {
      warn.mockRestore();
      jest.useRealTimers();
    }
  });
});
