'use client';

import { Menu as MenuIcon } from 'lucide-react';
import { Button as AriaButton } from 'react-aria-components/Button';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';
import { Ic } from './Ic';

/**
 * Drawer điều hướng trên điện thoại (DESIGN.md §3b "Drawer mobile"): nút ☰ ở đầu trang mở một ngăn trượt từ trái, rộng
 * 296px (tối đa 85% màn), cao hết màn, phía sau có lớp phủ. Hành vi do React Aria lo (ModalOverlay `isDismissable`,
 * Modal, Dialog): focus nằm trong ngăn khi mở, Esc hay chạm lớp phủ thì đóng, đóng xong focus về lại nút ☰; nút ☰ có
 * `aria-haspopup="dialog"` và `aria-expanded` theo trạng thái.
 *
 * Ngăn gắn vào cuối trang (portal), nên lớp theme của khung (`role-learner`, `theme-stage`) truyền qua `className`.
 * `children` nhận hàm `close` để mục điều hướng tự đóng ngăn khi được chọn. Trạng thái mở có thể điều khiển từ ngoài
 * (`isOpen`, `onOpenChange`), ví dụ đóng ngăn khi hộp Cài đặt mở.
 */
export function Drawer({
  openLabel,
  label,
  isOpen,
  onOpenChange,
  className,
  children,
}: {
  /** Tên đọc của nút ☰ ("Mở menu"). */
  openLabel: string;
  /** Tên đọc của hộp thoại ("Menu"). */
  label: string;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Lớp thêm cho lớp phủ (theme của khung). */
  className?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      <AriaButton
        aria-label={openLabel}
        aria-haspopup="dialog"
        className="btn btn-quiet btn-icon mburger"
      >
        <Ic i={MenuIcon} size={22} />
      </AriaButton>
      <ModalOverlay
        isDismissable
        className={['aq mscrim', className].filter(Boolean).join(' ')}
      >
        <Modal className="mdrawer">
          <Dialog aria-label={label} className="mdrawer-dialog">
            {({ close }) => children(close)}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
