import { openPhoto, photoErrorText } from './photo';

// Mất mạng lúc tải bộ giải mã: import() ném lỗi.
jest.mock('heic-to/csp', () => {
  throw new Error('ChunkLoadError');
});

it('không tải được bộ giải mã HEIC thì báo kiểm tra mạng, không nói ảnh hỏng', async () => {
  URL.createObjectURL = jest.fn(() => 'blob:anh');
  URL.revokeObjectURL = jest.fn();
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value: async () => {
      throw new Error('EncodingError');
    },
  });
  const file = new File(['x'], 'a.heic');
  file.slice = () =>
    ({
      arrayBuffer: async () =>
        Uint8Array.from('ftypheic', (c) => c.charCodeAt(0)).buffer,
    }) as Blob;
  const error = await openPhoto(file).catch((e: unknown) => e);
  expect(photoErrorText(error)).toContain('Kiểm tra mạng');
});
