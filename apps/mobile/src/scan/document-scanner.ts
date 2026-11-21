import { Platform } from 'react-native';

// Trình quét tài liệu của hệ điều hành (VisionKit trên iOS, ML Kit trên Android) qua react-native-document-scanner-plugin:
// tự tìm mép trang, nắn thẳng, chụp nhiều trang liền. Module gốc chỉ có trong bản build (EAS, expo run), không có trong
// Expo Go hay bản web; khi đó trả null để màn chụp dùng camera thường (expo-camera).

interface ScannerModule {
  scanDocument(options: {
    croppedImageQuality?: number;
    maxNumDocuments?: number;
  }): Promise<{ scannedImages?: string[]; status?: string }>;
}

let cached: ScannerModule | null | undefined;

function loadScanner(): ScannerModule | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') return (cached = null);
  try {
    // require trong try: thiếu module gốc thì getEnforcing ném lỗi ngay lúc nạp.
    const mod = require('react-native-document-scanner-plugin') as {
      default: ScannerModule;
    };
    cached = mod.default;
  } catch {
    cached = null;
  }
  return cached;
}

export function documentScannerAvailable(): boolean {
  return loadScanner() !== null;
}

/**
 * Mở trình quét tài liệu, trả đường dẫn ảnh các trang đã quét (theo thứ tự chụp); người dùng huỷ thì mảng rỗng.
 * Chất lượng 90 đủ rõ chữ viết tay mà ảnh nhẹ (máy chủ thu nhỏ về cạnh dài 2000 điểm ảnh).
 */
export async function scanDocumentPages(maxPages?: number): Promise<string[]> {
  const scanner = loadScanner();
  if (!scanner) return [];
  const result = await scanner.scanDocument({
    croppedImageQuality: 90,
    ...(maxPages ? { maxNumDocuments: maxPages } : {}),
  });
  if (result.status === 'cancel') return [];
  return (result.scannedImages ?? []).map((p) =>
    p.startsWith('file://') || p.startsWith('content://') ? p : `file://${p}`,
  );
}
