import { localeTag, tr } from '@classail/web-core/i18n';
import { photo } from './i18n/messages/photo';

/**
 * Mở ảnh người dùng chọn để tải lên (RB-101, RB-151). API chỉ nhận JPEG, PNG, WebP tối đa 2 MB, còn ảnh chụp điện thoại
 * thường nặng hơn và iPhone lưu HEIC; web đổi loại và thu nhỏ trước khi gửi nên người dùng không phải tự chuyển ảnh.
 */

const MB = 1024 * 1024;
/** Ảnh gốc nặng nhất nhận vào: đủ cho ảnh chụp điện thoại, chặn tệp làm trình duyệt hết bộ nhớ. */
export const PHOTO_MAX_BYTES = 15 * MB;

const PLAIN_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const HEIC_TYPES = ['image/heic', 'image/heif'];
/** Có cả đuôi tệp: Chrome trên Windows, Linux không biết loại của HEIC nên lọc theo loại sẽ làm mờ tệp đó. */
export const PHOTO_ACCEPT = [
  ...PLAIN_TYPES,
  ...HEIC_TYPES,
  '.heic',
  '.heif',
].join(',');

const extensionOf = (file: File) =>
  file.name.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toUpperCase();
const hasHeicName = (file: File) =>
  /^HEI[CF]$/.test(extensionOf(file) ?? '') && !file.type;

/** Câu báo lỗi khi tệp sai loại hay quá nặng; null thì mở được tiếp. */
export function photoProblem(file: File): string | null {
  if (
    ![...PLAIN_TYPES, ...HEIC_TYPES].includes(file.type) &&
    !hasHeicName(file)
  )
    return file.type.startsWith('image/')
      ? tr(photo, 'wrongImage', {
          kind:
            extensionOf(file) ?? file.type.slice('image/'.length).toUpperCase(),
        })
      : tr(photo, 'wrongFile');
  if (file.size > PHOTO_MAX_BYTES)
    // Làm tròn lên để ảnh 15,01 MB không thành "15 MB, quá mức 15 MB".
    return tr(photo, 'tooBig', {
      size: (Math.ceil((file.size / MB) * 10) / 10).toLocaleString(localeTag()),
      max: PHOTO_MAX_BYTES / MB,
    });
  return null;
}

/** Không tải được bộ giải mã HEIC (mất mạng), khác với ảnh hỏng. */
class DecoderLoadError extends Error {}

export const photoErrorText = (e: unknown) =>
  tr(photo, e instanceof DecoderLoadError ? 'decoderFailed' : 'unreadable');

export type OpenPhoto = {
  /** URL tạm của ảnh; bên gọi thu hồi bằng `URL.revokeObjectURL` khi dùng xong. */
  src: string;
  element: HTMLImageElement;
  size: { w: number; h: number };
  /** PNG, WebP có thể có nền trong; ảnh khác thì không. */
  transparent: boolean;
};

async function load(blob: Blob): Promise<OpenPhoto> {
  const src = URL.createObjectURL(blob);
  try {
    const element = new Image();
    element.src = src;
    await element.decode();
    const size = { w: element.naturalWidth, h: element.naturalHeight };
    if (!size.w || !size.h) throw new Error('empty image');
    const transparent = ['image/png', 'image/webp'].includes(blob.type);
    return { src, element, size, transparent };
  } catch (e) {
    URL.revokeObjectURL(src);
    throw e;
  }
}

/** Xét nội dung chứ không xét đuôi: ứng dụng chat hay đổi ảnh sang JPEG mà giữ tên `.heic`, và ngược lại. */
async function isHeic(file: Blob): Promise<boolean> {
  const head = String.fromCharCode(
    ...new Uint8Array(await file.slice(4, 12).arrayBuffer()),
  );
  return /^ftyp(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(head);
}

/** Cạnh dài sau khi giải mã HEIC: ảnh bìa lưu 1600 px, ảnh đại diện phóng to 3 lần vẫn đủ nét. */
const DECODED_EDGE = 2400;

/**
 * Chỉ Safari tự mở được HEIC. Trình duyệt khác thì tải bộ giải mã (khoảng 800 KB) khi cần. Dùng bản `csp` vì không chạy
 * `eval`; bộ giải mã chạy trong Worker tạo từ `blob:` nên giao diện không đứng, sau này có CSP thì `worker-src` cần `blob:`.
 */
async function decodeHeic(file: File): Promise<Blob> {
  const { heicTo } = await import('heic-to/csp').catch(() => {
    throw new DecoderLoadError();
  });
  const bitmap = await heicTo({ blob: file, type: 'bitmap' });
  try {
    return await toJpeg(
      bitmap,
      bitmap.width,
      bitmap.height,
      DECODED_EDGE,
      0.92,
    );
  } finally {
    bitmap.close();
  }
}

/** Mở ảnh đã qua `photoProblem`; ảnh hỏng hay thiếu bộ giải mã thì ném lỗi, đổi ra chữ bằng `photoErrorText`. */
export async function openPhoto(file: File): Promise<OpenPhoto> {
  try {
    return await load(file);
  } catch (e) {
    if (!(await isHeic(file))) throw e;
    return load(await decodeHeic(file));
  }
}

async function toJpeg(
  image: CanvasImageSource,
  width: number,
  height: number,
  maxEdge: number,
  quality: number,
): Promise<Blob> {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  // JPEG không có nền trong: không tô trước thì phần trong suốt thành đen.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  );
  if (!blob) throw new Error('canvas');
  return blob;
}

/**
 * Tệp gửi lên API, dưới `maxBytes`. Ảnh API nhận sẵn thì gửi nguyên để không nén hai lần; còn lại thu về `maxEdge` và nén
 * JPEG, còn nặng thì giảm chất lượng.
 */
export async function photoToUpload(
  file: File,
  { maxBytes, maxEdge }: { maxBytes: number; maxEdge: number },
): Promise<File> {
  if (
    PLAIN_TYPES.includes(file.type) &&
    file.size <= maxBytes &&
    !(await isHeic(file))
  )
    return file;
  const opened = await openPhoto(file);
  try {
    const { element, size } = opened;
    for (const quality of [0.9, 0.75, 0.5]) {
      const blob = await toJpeg(element, size.w, size.h, maxEdge, quality);
      if (blob.size <= maxBytes)
        return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
    }
    throw new Error('still too big');
  } finally {
    URL.revokeObjectURL(opened.src);
  }
}
