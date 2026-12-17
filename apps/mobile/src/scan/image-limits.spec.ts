import { PAPER_LIMITS } from '@classail/contracts';
import {
  IMAGE_TOO_LARGE_MESSAGE,
  imageTooLarge,
  MAX_PICTURE_SIDE,
  pickPictureSize,
  readImageBytes,
} from './image-limits';

const mockFiles = new Map<string, number>();
jest.mock('expo-file-system', () => ({
  File: class MockFile {
    uri: string;
    constructor(uri: string) {
      if (uri === 'bad://')
        throw new Error('this.validatePath is not a function');
      this.uri = uri;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    get size() {
      return mockFiles.get(this.uri) ?? 0;
    }
  },
}));

describe('giới hạn ảnh chụp (413)', () => {
  it('ảnh quá PAPER_LIMITS.maxImageBytes thì chặn; không biết dung lượng thì cho qua', () => {
    expect(imageTooLarge(PAPER_LIMITS.maxImageBytes)).toBe(false);
    expect(imageTooLarge(PAPER_LIMITS.maxImageBytes + 1)).toBe(true);
    expect(imageTooLarge(null)).toBe(false);
    expect(imageTooLarge(undefined)).toBe(false);
    expect(IMAGE_TOO_LARGE_MESSAGE).toContain('10 MB');
    expect(IMAGE_TOO_LARGE_MESSAGE).toContain('Chụp lại');
  });

  it('đọc dung lượng tệp qua expo-file-system; tệp không có hay lỗi thì null', async () => {
    mockFiles.set('file:///cache/a.jpg', 12 * 1024 * 1024);
    await expect(readImageBytes('file:///cache/a.jpg')).resolves.toBe(
      12 * 1024 * 1024,
    );
    await expect(
      readImageBytes('file:///cache/missing.jpg'),
    ).resolves.toBeNull();
    await expect(readImageBytes('bad://')).resolves.toBeNull();
  });
});

describe('pickPictureSize', () => {
  it('chọn cỡ lớn nhất có cạnh dài không quá 2048', () => {
    const sizes = [
      '640x480',
      '1920x1080',
      '2048x1536',
      '4032x3024',
      '8000x6000',
    ];
    expect(pickPictureSize(sizes)).toBe('2048x1536');
    expect(pickPictureSize(sizes, 1920)).toBe('1920x1080');
    expect(MAX_PICTURE_SIDE).toBe(2048);
  });

  it('mọi cỡ đều quá lớn hay danh sách lạ thì undefined (dùng mặc định)', () => {
    expect(pickPictureSize(['4032x3024'])).toBeUndefined();
    expect(pickPictureSize(['Photo', ''])).toBeUndefined();
    expect(pickPictureSize([])).toBeUndefined();
  });
});
