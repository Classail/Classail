import type { PaperSheetView } from '@classail/contracts';
import { ApiError, NETWORK_ERROR } from '../lib/api';
import {
  classifyError,
  dropMessage,
  expiringSoon,
  MIN_WAKE_MS,
  QUEUE_MAX_AGE_MS,
  retryDelayMs,
  retryWaitMs,
  UploadQueue,
  type QueueItem,
  type Uploader,
  type QueueStore,
  type ScanOutcome,
} from './queue';

jest.mock('../lib/supabase', () => ({
  getAccessToken: jest.fn(async () => null),
}));

const EXAM = '0e000000-0000-4000-8000-000000000001';
const sheet = (id: string): PaperSheetView => ({
  id,
  examId: EXAM,
  status: 'CONFIRMED',
  source: 'CAMERA',
  studentId: '20120001',
  accountId: 'sv-1',
  studentName: 'Trần Minh',
  versionCode: '101',
  result: null,
  issues: [],
  scannedAt: '2026-11-21T08:00:00.000Z',
  reviewedAt: null,
});

function memoryStore(initial: QueueItem[] = []) {
  let saved = [...initial];
  const files = new Set(initial.map((i) => i.fileUri));
  const store: QueueStore = {
    load: jest.fn(async () => [...saved]),
    save: jest.fn(async (items: QueueItem[]) => {
      saved = [...items];
    }),
    adopt: jest.fn(async (_src: string, id: string) => {
      files.add(`queue/${id}.jpg`);
      return `queue/${id}.jpg`;
    }),
    deleteFile: jest.fn(async (uri: string) => {
      files.delete(uri);
    }),
  };
  return { store, saved: () => saved, files };
}

function setup(upload: Uploader, initial: QueueItem[] = []) {
  let now = new Date('2026-11-21T08:00:00.000Z');
  let n = 0;
  const mem = memoryStore(initial);
  const queue = new UploadQueue(
    mem.store,
    jest.fn(upload),
    () => now,
    () => `id-${++n}`,
  );
  const outcomes: ScanOutcome[] = [];
  queue.onOutcome((o) => outcomes.push(o));
  return {
    queue,
    mem,
    outcomes,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
}

describe('UploadQueue', () => {
  it('chụp xong lưu hàng đợi ngay, trước khi tải lên (tắt app không mất, RB-73)', async () => {
    const { queue, mem } = setup(async (i) => sheet(i.id));
    const item = await queue.enqueue(EXAM, 'cache/photo.jpg');
    expect(mem.saved()).toEqual([
      expect.objectContaining({
        id: item.id,
        examId: EXAM,
        fileUri: 'queue/id-1.jpg',
      }),
    ]);
  });

  it('tải lên xong thì xoá ảnh trên máy và báo kết quả', async () => {
    const { queue, mem, outcomes } = setup(async (i) => sheet(i.id));
    await queue.enqueue(EXAM, 'cache/photo.jpg');
    await queue.process();
    expect(mem.saved()).toEqual([]);
    expect(mem.files.size).toBe(0);
    expect(outcomes).toEqual([
      expect.objectContaining({ kind: 'uploaded', id: 'id-1' }),
    ]);
  });

  it('trang tự luận (F30): lưu loại ảnh, báo kết quả essay-uploaded', async () => {
    const page = {
      pageId: 'p1',
      scriptId: 's1',
      studentId: '22120001',
      page: 1,
      status: 'MATCHED' as const,
    };
    const { queue, mem, outcomes } = setup(async () => page);
    await queue.enqueue(EXAM, 'cache/trang.jpg', 'essay');
    expect(mem.saved()).toEqual([expect.objectContaining({ kind: 'essay' })]);
    await queue.process();
    expect(outcomes).toEqual([
      { kind: 'essay-uploaded', id: 'id-1', examId: EXAM, page },
    ]);
  });

  it('mất mạng: giữ ảnh, hẹn thử lại, dừng các ảnh sau', async () => {
    const upload = jest.fn(async () => {
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR);
    });
    const { queue, mem } = setup(upload);
    await queue.enqueue(EXAM, 'a.jpg');
    await queue.enqueue(EXAM, 'b.jpg');
    await queue.process();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(mem.saved()).toHaveLength(2);
    expect(mem.saved()[0]).toMatchObject({
      attempts: 1,
      nextAttemptAt: '2026-11-21T08:00:02.000Z',
    });
    expect(queue.nextWakeMs()).toBe(0);
  });

  it('chưa đến hạn thử lại thì không gửi; đến hạn thì gửi lại cùng mã ảnh', async () => {
    let fail = true;
    const upload = jest.fn(async (i: QueueItem) => {
      if (fail) throw new ApiError(503, 'INTERNAL_ERROR', 'Máy chủ bận');
      return sheet(i.id);
    });
    const { queue, advance, outcomes } = setup(upload);
    await queue.enqueue(EXAM, 'a.jpg');
    await queue.process();
    fail = false;
    await queue.process();
    expect(upload).toHaveBeenCalledTimes(1);
    advance(2_000);
    await queue.process();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1][0].id).toBe('id-1');
    expect(outcomes.at(-1)).toMatchObject({ kind: 'uploaded' });
  });

  it('ảnh không đọc được mốc góc: bỏ ảnh, báo chụp lại, không thử lại', async () => {
    const { queue, mem, outcomes } = setup(async () => {
      throw new ApiError(422, 'PAPER_SHEET_UNREADABLE', 'Không thấy mốc góc');
    });
    await queue.enqueue(EXAM, 'a.jpg');
    await queue.process();
    expect(mem.saved()).toEqual([]);
    expect(outcomes[0]).toMatchObject({
      kind: 'dropped',
      code: 'PAPER_SHEET_UNREADABLE',
    });
    expect((outcomes[0] as { message: string }).message).toContain('Chụp lại');
  });

  it('ảnh quá 7 ngày chưa gửi được thì bị xoá khi mở lại app', async () => {
    const old: QueueItem = {
      id: 'cu',
      examId: EXAM,
      fileUri: 'queue/cu.jpg',
      createdAt: new Date(
        Date.parse('2026-11-21T08:00:00.000Z') - QUEUE_MAX_AGE_MS,
      ).toISOString(),
      attempts: 9,
      nextAttemptAt: null,
      lastError: 'mất mạng',
    };
    const { queue, mem, outcomes } = setup(async (i) => sheet(i.id), [old]);
    await queue.load();
    expect(mem.saved()).toEqual([]);
    expect(mem.files.has('queue/cu.jpg')).toBe(false);
    expect(outcomes).toEqual([{ kind: 'expired', id: 'cu', examId: EXAM }]);
  });

  it('429 có Retry-After: hẹn thử lại đúng số giây máy chủ yêu cầu', async () => {
    const upload = jest.fn(async () => {
      throw new ApiError(429, 'RATE_LIMITED', 'Gọi quá nhiều lần', [], 30);
    });
    const { queue, mem } = setup(upload);
    await queue.enqueue(EXAM, 'a.jpg');
    await queue.process();
    expect(mem.saved()[0]).toMatchObject({
      attempts: 1,
      nextAttemptAt: '2026-11-21T08:00:30.000Z',
    });
    expect(retryWaitMs(new ApiError(503, 'INTERNAL_ERROR', ''), 1)).toBe(2000);
  });

  it('ảnh quá lớn (413 của multer hay PAPER_SHEET_IMAGE_INVALID): bỏ ảnh, báo tiếng Việt', async () => {
    const { queue, mem, outcomes } = setup(async () => {
      throw new ApiError(413, 'VALIDATION_FAILED', 'File too large');
    });
    await queue.enqueue(EXAM, 'a.jpg');
    await queue.process();
    expect(mem.saved()).toEqual([]);
    expect(outcomes[0]).toMatchObject({
      kind: 'dropped',
      message: expect.stringContaining('Ảnh quá lớn'),
    });
    expect(
      dropMessage(new ApiError(422, 'PAPER_SHEET_IMAGE_INVALID', 'x')),
    ).toContain('Ảnh quá lớn');
  });

  it('gọi process chồng nhau thì chỉ chạy một lượt (không gửi một ảnh hai lần)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const upload = jest.fn(async (i: QueueItem) => {
      await gate;
      return sheet(i.id);
    });
    const { queue } = setup(upload);
    await queue.enqueue(EXAM, 'a.jpg');
    const first = queue.process();
    const second = queue.process();
    release();
    await Promise.all([first, second]);
    expect(upload).toHaveBeenCalledTimes(1);
  });
});

describe('UploadQueue.kick (tự hẹn thử lại)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('sau đăng nhập gặp 503: tự hẹn lần thử lại theo nextAttemptAt, không cần ai gọi lại', async () => {
    let fail = true;
    const upload = jest.fn(async (i: QueueItem) => {
      if (fail) throw new ApiError(503, 'INTERNAL_ERROR', 'Máy chủ bận');
      return sheet(i.id);
    });
    const { queue, advance, outcomes } = setup(upload);
    queue.setAccount('gv-a');
    await queue.enqueue(EXAM, 'a.jpg');
    // Đăng nhập xong: provider gọi kick() (trước đây gọi process() và ảnh lỗi nằm chờ mãi).
    await queue.kick();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(1);

    fail = false;
    advance(retryDelayMs(1));
    await jest.advanceTimersByTimeAsync(retryDelayMs(1));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(outcomes.at(-1)).toMatchObject({ kind: 'uploaded', id: 'id-1' });
    // Hàng đợi rỗng: không hẹn thêm.
    expect(jest.getTimerCount()).toBe(0);
  });

  it('kick khi đang chạy: chạy thêm một lượt ngay sau đó (ảnh vừa chụp thêm)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const upload = jest.fn(async (i: QueueItem) => {
      await gate;
      return sheet(i.id);
    });
    const { queue } = setup(upload);
    await queue.enqueue(EXAM, 'a.jpg');
    const first = queue.kick();
    await queue.enqueue(EXAM, 'b.jpg');
    const second = queue.kick();
    release();
    await Promise.all([first, second]);
    await jest.advanceTimersByTimeAsync(MIN_WAKE_MS);
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('stop() huỷ lần chạy đã hẹn', async () => {
    const upload = jest.fn(async () => {
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR);
    });
    const { queue } = setup(upload);
    await queue.enqueue(EXAM, 'a.jpg');
    await queue.kick();
    expect(jest.getTimerCount()).toBe(1);
    queue.stop();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('quy tắc hàng đợi', () => {
  it('chờ thử lại tăng dần rồi giữ 60 giây', () => {
    expect([1, 2, 3, 4, 5, 9].map(retryDelayMs)).toEqual([
      2000, 5000, 15000, 30000, 60000, 60000,
    ]);
  });

  it('lỗi bài đã công bố là bỏ; lỗi mạng, máy chủ, hết phiên là thử lại', () => {
    expect(classifyError(new ApiError(409, 'PAPER_EXAM_PUBLISHED', ''))).toBe(
      'drop',
    );
    expect(classifyError(new ApiError(0, 'NETWORK_ERROR', ''))).toBe('retry');
    expect(classifyError(new ApiError(401, 'UNAUTHENTICATED', ''))).toBe(
      'retry',
    );
    expect(classifyError(new Error('lạ'))).toBe('retry');
  });

  it('báo trước các ảnh sẽ hết hạn trong 24 giờ', () => {
    const now = new Date('2026-11-28T07:00:00.000Z');
    const item = (createdAt: string) =>
      ({
        id: createdAt,
        examId: EXAM,
        fileUri: '',
        createdAt,
        attempts: 0,
        nextAttemptAt: null,
        lastError: null,
      }) as QueueItem;
    const soon = item('2026-11-21T08:00:00.000Z');
    const fresh = item('2026-11-27T08:00:00.000Z');
    expect(expiringSoon([soon, fresh], now)).toEqual([soon]);
  });
});

describe('UploadQueue theo tài khoản (SCRUM-183)', () => {
  it('chỉ gửi ảnh của tài khoản đang đăng nhập; ảnh của người khác giữ lại, không bị xoá', async () => {
    const upload = jest.fn(async (i: QueueItem) => sheet(i.id));
    const { queue, mem } = setup(upload);
    queue.setAccount('gv-a');
    await queue.enqueue(EXAM, 'a.jpg');
    queue.setAccount('gv-b');
    await queue.enqueue(EXAM, 'b.jpg');
    await queue.process();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0][0]).toMatchObject({ accountId: 'gv-b' });
    expect(mem.saved()).toEqual([
      expect.objectContaining({ accountId: 'gv-a' }),
    ]);
    queue.setAccount('gv-a');
    await queue.process();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(mem.saved()).toEqual([]);
  });

  it('chưa đăng nhập thì không gửi, không hẹn thử lại', async () => {
    const upload = jest.fn(async (i: QueueItem) => sheet(i.id));
    const { queue } = setup(upload);
    queue.setAccount('gv-a');
    await queue.enqueue(EXAM, 'a.jpg');
    queue.setAccount(null);
    await queue.process();
    expect(upload).not.toHaveBeenCalled();
    expect(queue.nextWakeMs()).toBeNull();
  });

  it('ảnh từ bản cũ chưa có tài khoản thì gửi bằng tài khoản đang đăng nhập', async () => {
    const upload = jest.fn(async (i: QueueItem) => sheet(i.id));
    const old: QueueItem = {
      id: 'cu',
      examId: EXAM,
      fileUri: 'queue/cu.jpg',
      createdAt: new Date().toISOString(),
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    };
    const { queue } = setup(upload, [old]);
    queue.setAccount('gv-a');
    await queue.process();
    expect(upload).toHaveBeenCalledTimes(1);
  });
});
