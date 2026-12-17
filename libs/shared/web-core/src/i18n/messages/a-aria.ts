import { defineMessages } from '../core';

/**
 * Chuỗi dựng sẵn của React Aria (ADR-0011): nhãn đọc cho trình đọc màn hình mà thư viện tự chèn, ví dụ nút ẩn
 * "Đóng" cuối mỗi bảng nổi. Thư viện không có bộ tiếng Việt nên `AriaProvider` (@classail/ui) lấy chuỗi ở đây.
 *
 * Mỗi nhóm khớp một gói của React Aria: `overlays` là `@react-aria/overlays`, `menu` là `@react-aria/menu`; khoá giữ
 * đúng tên khoá của thư viện. Dùng thêm component cần chuỗi (Select, Table, kéo thả, chọn ngày) thì thêm nhóm mới ở
 * đây và tên gói trong `ARIA_PACKAGES` của `AriaProvider`; thiếu thì React Aria báo lỗi ngay khi vẽ component đó.
 * Chỗ chèn viết `{tên}` như mọi câu khác.
 */
export const aAria = defineMessages(
  {
    overlays: {
      dismiss: 'Đóng',
    },
    menu: {
      longPressMessage: 'Nhấn giữ hoặc nhấn Alt + Mũi tên xuống để mở menu',
    },
  },
  {
    overlays: {
      dismiss: 'Dismiss',
    },
    menu: {
      longPressMessage: 'Long press or press Alt + ArrowDown to open menu',
    },
  },
);
