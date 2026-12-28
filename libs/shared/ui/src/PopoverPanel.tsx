'use client';

import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { Popover, type PopoverProps } from 'react-aria-components/Popover';

/**
 * Bảng nổi mở từ một nút, chứa nội dung bất kỳ (danh sách thông báo ở chuông). Nút mở (`trigger`) dùng `MenuButton` với
 * `aria-haspopup="dialog"`. Hành vi do React Aria lo: bấm nút để mở, Esc hay bấm ra ngoài thì đóng, focus nằm trong bảng
 * khi mở và về lại nút khi đóng. Danh sách lệnh thì dùng `Menu`, không dùng thành phần này.
 *
 * Nội dung chỉ gắn vào trang lúc bảng mở, nên truy vấn đặt trong `children` tải lại mỗi lần mở. `children` nhận hàm
 * `close` để tự đóng khi chuyển trang.
 */
export function PopoverPanel({
  trigger,
  label,
  placement = 'bottom end',
  offset = 8,
  maxHeight,
  className,
  children,
}: {
  trigger: React.ReactNode;
  /** Tên đọc của bảng. */
  label: string;
  placement?: PopoverProps['placement'];
  /** Khoảng cách từ nút mở tới bảng (px). */
  offset?: number;
  /** Chiều cao tối đa (px); màn thấp hơn thì tự co theo chỗ còn lại. */
  maxHeight?: number;
  className?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  return (
    <DialogTrigger>
      {trigger}
      <Popover
        placement={placement}
        offset={offset}
        containerPadding={8}
        maxHeight={maxHeight}
        className={['popover-panel', className].filter(Boolean).join(' ')}
      >
        <Dialog aria-label={label} className="popover-panel-dialog">
          {({ close }) => children(close)}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
