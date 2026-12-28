import {
  openPhoto,
  photoErrorText,
  photoProblem,
  photoToUpload,
} from './photo';

const heicTo = jest.fn();
jest.mock('heic-to/csp', () => ({
  heicTo: (...a: unknown[]) => heicTo(...a),
}));

const MB = 1024 * 1024;
const HEIC_HEAD = '\0\0\0\x18ftypheic';
/** jsdom chưa có Blob.arrayBuffer. */
const file = (name: string, type: string, body = 'x', size?: number) => {
  const f = new File([body], name, { type });
  if (size) Object.defineProperty(f, 'size', { value: size });
  f.slice = (from, to) =>
    ({
      arrayBuffer: async () =>
        Uint8Array.from(body.slice(from, to), (c) => c.charCodeAt(0)).buffer,
    }) as Blob;
  return f;
};
const limits = { maxBytes: 2 * MB, maxEdge: 1600 };

/** Trình duyệt không mở được ảnh có nội dung HEIC, mở được mọi ảnh khác. */
let blobs: Map<string, Blob>;
let sizes: number[];
let canvases: { w: number; h: number; quality: number }[];

beforeEach(() => {
  heicTo.mockReset();
  heicTo.mockResolvedValue({ width: 4032, height: 3024, close: jest.fn() });
  blobs = new Map();
  sizes = [];
  canvases = [];
  URL.createObjectURL = jest.fn((blob) => {
    const url = `blob:${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  });
  URL.revokeObjectURL = jest.fn();
  Object.defineProperties(HTMLImageElement.prototype, {
    decode: {
      configurable: true,
      async value(this: HTMLImageElement) {
        const name = (blobs.get(this.src) as File).name ?? '';
        if (/heic|hong/.test(name)) throw new Error('EncodingError');
      },
    },
    naturalWidth: { configurable: true, get: () => 4000 },
    naturalHeight: { configurable: true, get: () => 3000 },
  });
  HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
    fillRect: jest.fn(),
    drawImage: jest.fn(),
  })) as never;
  HTMLCanvasElement.prototype.toBlob = function (done, type, quality) {
    canvases.push({ w: this.width, h: this.height, quality });
    const blob = new Blob(['j'], { type });
    Object.defineProperty(blob, 'size', { value: sizes.shift() ?? 1000 });
    done(blob);
  };
});

describe('Mở ảnh để tải lên (RB-101, RB-151)', () => {
  it('nhận JPEG, PNG, WebP, HEIC tới 15 MB; HEIC không có loại thì xét đuôi', () => {
    expect(photoProblem(file('a.jpg', 'image/jpeg', 'x', 15 * MB))).toBeNull();
    expect(photoProblem(file('a.png', 'image/png'))).toBeNull();
    expect(photoProblem(file('a.webp', 'image/webp'))).toBeNull();
    expect(photoProblem(file('IMG_1.HEIC', ''))).toBeNull();
    expect(photoProblem(file('IMG_1.HEIC', 'image/heic'))).toBeNull();
    expect(photoProblem(file('IMG_1.heif', 'image/heif'))).toBeNull();
    expect(photoProblem(file('a.gif', 'image/gif'))).toContain('ảnh GIF');
    expect(photoProblem(file('a.pdf', 'application/pdf'))).toContain(
      'không phải ảnh',
    );
    expect(photoProblem(file('a', ''))).toContain('không phải ảnh');
    expect(
      photoProblem(file('a.jpg', 'image/jpeg', 'x', 15 * MB + 1)),
    ).toContain('nặng 15,1 MB, quá mức 15 MB');
  });

  it('ảnh trình duyệt mở được thì không tải bộ giải mã', async () => {
    const png = await openPhoto(file('a.png', 'image/png'));
    expect(png).toMatchObject({
      size: { w: 4000, h: 3000 },
      transparent: true,
    });
    // Safari mở thẳng HEIC; ứng dụng chat hay để JPEG mang đuôi .heic.
    const jpeg = await openPhoto(file('doi-ten', 'image/heic', 'ÿØÿà'));
    expect(jpeg.transparent).toBe(false);
    expect(heicTo).not.toHaveBeenCalled();
  });

  it('HEIC mà trình duyệt không mở được thì giải mã, thu về JPEG 2400 px', async () => {
    const source = file('a.heic', '', HEIC_HEAD);
    const opened = await openPhoto(source);
    expect(heicTo).toHaveBeenCalledWith({ blob: source, type: 'bitmap' });
    expect(canvases).toEqual([{ w: 2400, h: 1800, quality: 0.92 }]);
    expect(blobs.get(opened.src)?.type).toBe('image/jpeg');
    expect(opened.transparent).toBe(false);
    // URL của lần mở hỏng đã thu hồi, URL đang dùng thì chưa.
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(opened.src);
  });

  it('ảnh hỏng báo không đọc được, không thử giải mã HEIC', async () => {
    const error = await openPhoto(file('hong.jpg', 'image/jpeg')).catch(
      (e: unknown) => e,
    );
    expect(heicTo).not.toHaveBeenCalled();
    expect(photoErrorText(error)).toContain('Không đọc được ảnh này');
  });

  it('tệp HEIC hỏng báo không đọc được', async () => {
    // Bộ giải mã ném chuỗi, không phải Error.
    heicTo.mockRejectedValue('HEIF image not found');
    const error = await openPhoto(file('a.heic', '', HEIC_HEAD)).catch(
      (e: unknown) => e,
    );
    expect(photoErrorText(error)).toContain('Không đọc được ảnh này');
  });

  it('gửi nguyên tệp API nhận sẵn; tệp mang loại JPEG mà nội dung là HEIC thì đổi', async () => {
    const small = file('a.jpg', 'image/jpeg', 'x', 2 * MB);
    expect(await photoToUpload(small, limits)).toBe(small);
    const renamed = file('heic.jpg', 'image/jpeg', HEIC_HEAD);
    expect((await photoToUpload(renamed, limits)).type).toBe('image/jpeg');
    expect(heicTo).toHaveBeenCalledTimes(1);
  });

  it('ảnh nặng thu về cạnh dài cho phép, còn nặng thì giảm chất lượng', async () => {
    sizes = [3 * MB, 1 * MB];
    const sent = await photoToUpload(
      file('a.jpg', 'image/jpeg', 'x', 9 * MB),
      limits,
    );
    expect(canvases).toEqual([
      { w: 1600, h: 1200, quality: 0.9 },
      { w: 1600, h: 1200, quality: 0.75 },
    ]);
    expect(sent.name).toBe('photo.jpg');
    expect(sent.size).toBeLessThanOrEqual(2 * MB);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });
});
