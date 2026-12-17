import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { Alert } from 'react-native';

/**
 * Bản sửa nhỏ gửi qua EAS Update (OTA, F32): khi mở app, kiểm tra và tải bản mới ở nền; tải xong thì hỏi giảng viên
 * khởi động lại ngay hay để lần mở sau. Ảnh đang chờ tải lên nằm trong hàng đợi trên máy nên khởi động lại không mất
 * (RB-73). Bản dev và bản không bật expo-updates (chưa cấu hình updates.url) thì bỏ qua.
 */
export function useOtaUpdate(): void {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let active = true;
    void (async () => {
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) return;
        const fetched = await Updates.fetchUpdateAsync();
        if (!active || !fetched.isNew) return;
        Alert.alert(
          'Có bản cập nhật',
          'Classail vừa tải bản sửa lỗi mới. Khởi động lại để dùng ngay; ảnh đang chờ gửi vẫn được giữ.',
          [
            { text: 'Để sau', style: 'cancel' },
            {
              text: 'Khởi động lại',
              onPress: () => void Updates.reloadAsync(),
            },
          ],
        );
      } catch {
        // Mất mạng hoặc máy chủ cập nhật lỗi: dùng bản đang có, thử lại lần mở sau.
      }
    })();
    return () => {
      active = false;
    };
  }, []);
}
