import { Injectable } from '@nestjs/common';
import { AVATAR_MAX_BYTES } from '@classail/contracts';

/** Máy chủ ảnh hồ sơ của Google. Chỉ tải từ đây: địa chỉ khác không được API gọi tới. */
const GOOGLE_AVATAR_HOST = /^lh[3-6]\.googleusercontent\.com$/;

/** Thời gian tối đa cho cả lượt tải, tính cả lúc đọc nội dung. */
const DOWNLOAD_TIMEOUT_MS = 5_000;

/** Địa chỉ ảnh Google hợp lệ, đổi cỡ nhỏ mặc định (`=s96-c`) sang 512 px; không phải ảnh của Google thì null. */
export function googleAvatarUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (
    url.protocol !== 'https:' ||
    url.port !== '' ||
    url.username !== '' ||
    url.password !== '' ||
    !GOOGLE_AVATAR_HOST.test(url.hostname)
  )
    return null;
  url.pathname = url.pathname.replace(/=s\d+(-c)?$/, '=s512-c');
  return url.href;
}

/** Tải ảnh hồ sơ Google về để chép vào kho của Classail (RB-151). */
@Injectable()
export class GoogleAvatarSource {
  /** Nội dung ảnh, chưa kiểm định dạng; địa chỉ không phải của Google thì null. Lỗi mạng hay quá 2 MB thì ném lỗi. */
  async download(raw: string): Promise<Buffer | null> {
    const url = googleAvatarUrl(raw);
    if (!url) return null;
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!response.ok || !response.body)
      throw new Error(`Google trả ${response.status}`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    // Đếm khi đọc, không tin content-length; thoát vòng lặp thì luồng tự đóng.
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > AVATAR_MAX_BYTES) throw new Error('ảnh Google quá 2 MB');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
