import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

/**
 * Dòng phiên bản hiện cuối màn Lớp của tôi để giảng viên báo lỗi: "1.0.0 · preview · bản cập nhật 3f2a9c1d". Bản dev
 * hoặc chưa nhận bản cập nhật OTA nào thì bỏ phần cập nhật.
 */
export function appVersionLabel(): string {
  const parts = [
    Constants.expoConfig?.version ?? '0.0.0',
    Updates.channel || (__DEV__ ? 'dev' : null),
    Updates.updateId && !Updates.isEmbeddedLaunch
      ? `bản cập nhật ${Updates.updateId.slice(0, 8)}`
      : null,
  ];
  return parts.filter(Boolean).join(' · ');
}
