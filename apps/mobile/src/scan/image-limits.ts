import { PAPER_LIMITS } from '@classail/contracts';
import { File } from 'expo-file-system';

// Giới hạn ảnh chụp trước khi vào hàng đợi: máy chủ nhận tối đa PAPER_LIMITS.maxImageBytes (multer trả 413 với thông
// báo tiếng Anh nếu quá). Máy 48 MP chụp mặc định cho ảnh 12 đến 20 MB, nên chọn cỡ ảnh nhỏ hơn cho camera và kiểm
// tra dung lượng ngay sau khi chụp. (Chưa có expo-image-manipulator để thu nhỏ ảnh trên máy.)

const MAX_MB = Math.round(PAPER_LIMITS.maxImageBytes / (1024 * 1024));

export const IMAGE_TOO_LARGE_MESSAGE = `Ảnh quá lớn (tối đa ${MAX_MB} MB). Chụp lại với độ phân giải thấp hơn.`;

/** Cạnh dài tối đa nên chụp: máy chủ thu nhỏ về 2000 điểm ảnh, chụp lớn hơn chỉ tốn dung lượng và thời gian gửi. */
export const MAX_PICTURE_SIDE = 2048;

/** Ảnh vượt giới hạn máy chủ nhận; không biết dung lượng (null) thì cho qua, máy chủ sẽ kiểm tra. */
export function imageTooLarge(bytes: number | null | undefined): boolean {
  return typeof bytes === 'number' && bytes > PAPER_LIMITS.maxImageBytes;
}

/**
 * Chọn cỡ ảnh lớn nhất có cạnh dài không quá `maxSide` trong danh sách "RỘNGxCAO" camera hỗ trợ
 * (CameraView.getAvailablePictureSizesAsync). Không có cỡ nào phù hợp hay danh sách lạ thì undefined: dùng mặc định
 * của camera và dựa vào kiểm tra dung lượng sau khi chụp.
 */
export function pickPictureSize(
  sizes: readonly string[],
  maxSide = MAX_PICTURE_SIDE,
): string | undefined {
  let best: { size: string; pixels: number } | undefined;
  for (const raw of sizes) {
    const size = raw.trim();
    const m = /^(\d+)x(\d+)$/i.exec(size);
    if (!m) continue;
    const w = Number(m[1]);
    const h = Number(m[2]);
    if (Math.max(w, h) > maxSide) continue;
    const pixels = w * h;
    if (!best || pixels > best.pixels) best = { size, pixels };
  }
  return best?.size;
}

/** Dung lượng tệp ảnh (byte); null khi không đọc được (bản web, đường dẫn lạ). */
export async function readImageBytes(uri: string): Promise<number | null> {
  try {
    const f = new File(uri);
    return f.exists ? f.size : null;
  } catch {
    return null;
  }
}
