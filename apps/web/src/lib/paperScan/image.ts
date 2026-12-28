import { PAPER_LIMITS } from '@classail/contracts';

/** Cạnh dài nhất của ảnh gửi đi: API thu về 1600 nên hơn nữa chỉ tốn mạng. */
const MAX_SIDE = 2400;
const QUALITY = 0.9;
/** Ảnh JPEG, PNG nhỏ hơn mức này gửi nguyên tệp. */
const KEEP_BYTES = 1.5 * 1024 * 1024;

export interface ReadyImage {
  type: string;
  bytes: ArrayBuffer;
  thumb: string;
}

/** Trình duyệt không mở được tệp (HEIC trên Chrome, TIFF, tệp hỏng). */
export class UnsupportedImageError extends Error {}

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function thumbOf(
  source: CanvasImageSource,
  width: number,
  height: number,
): string {
  const k = 120 / Math.max(width, height);
  const c = canvasOf(width * k, height * k);
  c.getContext('2d')?.drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

export async function canvasToImage(
  canvas: HTMLCanvasElement,
): Promise<ReadyImage> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', QUALITY),
  );
  if (!blob) throw new UnsupportedImageError();
  return {
    type: 'image/jpeg',
    bytes: await blob.arrayBuffer(),
    thumb: thumbOf(canvas, canvas.width, canvas.height),
  };
}

/** Điện thoại hay đặt loại tệp HEIC rỗng nên xét cả đuôi tệp. */
export const isPdf = (file: File) =>
  file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

/**
 * Đưa ảnh người dùng chọn về JPEG hoặc PNG mà API nhận: ảnh quá lớn thì thu nhỏ, ảnh loại khác mà trình duyệt mở được
 * (HEIC trên Safari, WebP) thì đổi sang JPEG. Vẽ lại cũng bỏ luôn vị trí chụp ghi trong ảnh.
 */
export async function prepareImage(file: File): Promise<ReadyImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new UnsupportedImageError());
      img.src = url;
    });
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) throw new UnsupportedImageError();
    if (PAPER_LIMITS.imageTypes.includes(file.type) && file.size <= KEEP_BYTES)
      return {
        type: file.type,
        bytes: await file.arrayBuffer(),
        thumb: thumbOf(img, w, h),
      };
    const k = Math.min(1, MAX_SIDE / Math.max(w, h));
    const canvas = canvasOf(w * k, h * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new UnsupportedImageError();
    // Nền trắng: ảnh PNG trong suốt đổi sang JPEG sẽ thành đen.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await canvasToImage(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
