'use client';

import { Check, ChevronRight, type LucideIcon } from 'lucide-react';
import { Button as AriaButton } from 'react-aria-components/Button';
import {
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  MenuTrigger,
  SubmenuTrigger,
} from 'react-aria-components/Menu';
import { Popover, type PopoverProps } from 'react-aria-components/Popover';
import { Separator } from 'react-aria-components/Separator';
import { btnClass, type ButtonVariant } from './Button';
import { Ic } from './Ic';

type Placement = NonNullable<PopoverProps['placement']>;

/**
 * Nút mở menu. Hành vi (bấm, bàn phím, `aria-haspopup`, `aria-expanded`) do React Aria lo; hình theo `.btn` khi truyền
 * `variant`, hoặc theo `className`, `style` riêng (hàng tài khoản ở chân thanh bên). Nút chỉ có icon phải có
 * `aria-label`.
 */
export function MenuButton({
  variant,
  size = 'md',
  icon,
  iconOnly,
  className,
  style,
  title,
  children,
  'aria-label': ariaLabel,
  'aria-haspopup': ariaHasPopup,
}: {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  iconOnly?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Chú thích khi rê chuột. */
  title?: string;
  children?: React.ReactNode;
  'aria-label'?: string;
  /** Nút mở `PopoverPanel` truyền "dialog"; mở `Menu` thì React Aria tự đặt. */
  'aria-haspopup'?: 'dialog';
}) {
  const cls = variant
    ? btnClass({ variant, size, iconOnly, className })
    : className;
  return (
    <AriaButton
      aria-label={ariaLabel}
      aria-haspopup={ariaHasPopup}
      className={cls}
      style={style}
      render={
        title ? (props) => <button {...props} title={title} /> : undefined
      }
    >
      {icon && <Ic i={icon} size={size === 'sm' ? 16 : 18} />}
      {children}
    </AriaButton>
  );
}

/**
 * Menu thả (ADR-0011): nút mở (`trigger`, dùng `MenuButton`) và bảng nổi chứa các mục `MenuItem`, `MenuSeparator`,
 * `SubMenu`. Hành vi theo mẫu menu của WAI-ARIA: mũi tên lên, xuống, Home, End chuyển mục, gõ chữ nhảy tới mục, Enter
 * chọn, Esc đóng và trả con trỏ về nút mở, bấm ra ngoài thì đóng. Bảng nổi gắn vào cuối trang (không bị thanh bên cắt),
 * tự lật lên trên khi dưới không đủ chỗ. Menu (và bảng nổi `role="dialog"` bao nó) lấy tên đọc từ nút mở
 * (`aria-labelledby`), nên nút mở phải có tên rõ (chữ hay `aria-label`).
 *
 * Mặc định bảng nổi là modal của React Aria: phủ một lớp trong suốt lên trang, khoá cuộn trang và ẩn phần còn lại khỏi
 * trình đọc màn hình (hợp với menu tài khoản). `isNonModal` bỏ lớp phủ và khoá cuộn: dùng cho menu dòng trong bảng
 * (menu "…" ở Thành viên) để bấm nút của dòng khác không bị lớp phủ nuốt mất lần bấm và trang không bị khoá cuộn;
 * menu vẫn đóng khi bấm ra ngoài.
 *
 * Hình: mặc định `.menu-panel` (bảng nổi nền `surface-raised`); `className`, `style` thay cho bảng nổi khi màn có hình
 * riêng. `width="trigger"` rộng bằng nút mở.
 */
export function Menu({
  trigger,
  placement = 'bottom end',
  offset = 6,
  width,
  isNonModal,
  className = 'menu-panel',
  style,
  header,
  footer,
  onOpenChange,
  children,
}: {
  trigger: React.ReactNode;
  placement?: Placement;
  /** Khoảng cách từ nút mở tới bảng nổi (px). */
  offset?: number;
  width?: number | 'trigger';
  /** Không phủ lớp lên trang, không khoá cuộn (menu dòng trong bảng). */
  isNonModal?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Nội dung không bấm được ở đầu bảng (email tài khoản). */
  header?: React.ReactNode;
  /** Ghi chú không bấm được ở cuối bảng. */
  footer?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <MenuTrigger onOpenChange={onOpenChange}>
      {trigger}
      <Popover
        placement={placement}
        offset={offset}
        isNonModal={isNonModal}
        className={className}
        style={{
          ...(width === 'trigger'
            ? { width: 'var(--trigger-width)' }
            : width
              ? { width }
              : null),
          ...style,
        }}
      >
        {header}
        <AriaMenu className="menu">{children}</AriaMenu>
        {footer}
      </Popover>
    </MenuTrigger>
  );
}

/** Một mục của menu: icon Lucide 18px và nhãn, kiểu dòng `.navitem`. `tone="danger"` cho hành động xoá, loại. */
export function MenuItem({
  id,
  icon,
  children,
  onAction,
  href,
  isDisabled,
  tone,
  title,
  textValue,
  style,
}: {
  id?: string;
  icon?: LucideIcon;
  children: React.ReactNode;
  onAction?: () => void;
  /** Mục là liên kết (sang trang khác hay ứng dụng khác). */
  href?: string;
  isDisabled?: boolean;
  tone?: 'danger';
  /** Chú thích khi rê chuột (lý do mục bị khoá). */
  title?: string;
  /** Chữ dùng cho gõ để nhảy tới mục khi nhãn không phải chuỗi. */
  textValue?: string;
  style?: React.CSSProperties;
}) {
  return (
    <AriaMenuItem
      id={id}
      href={href}
      onAction={onAction}
      isDisabled={isDisabled}
      textValue={
        textValue ?? (typeof children === 'string' ? children : undefined)
      }
      className={
        tone === 'danger'
          ? 'navitem menu-item menu-item-danger'
          : 'navitem menu-item'
      }
      style={style}
    >
      {icon && <Ic i={icon} size={18} />}
      <span className="menu-item-label" title={title}>
        {children}
      </span>
    </AriaMenuItem>
  );
}

/** Vạch ngăn giữa hai nhóm mục. */
export function MenuSeparator() {
  return <Separator className="menu-separator" />;
}

/**
 * Mục mở menu con chọn một (Ngôn ngữ, Giao diện): mũi tên phải (hoặc Enter) mở, mũi tên trái đóng; mục đang chọn có dấu
 * tích và `aria-checked`. Chọn xong thì đóng cả menu.
 */
export function SubMenu<K extends string>({
  icon,
  label,
  options,
  value,
  onChange,
  placement = 'end top',
  className = 'menu-panel',
  style,
}: {
  icon?: LucideIcon;
  label: string;
  options: readonly {
    id: K;
    label: string;
    icon?: LucideIcon;
    lang?: string;
  }[];
  value: K;
  onChange: (value: K) => void;
  placement?: Placement;
  className?: string;
  style?: React.CSSProperties;
}) {
  const sideways = /^(start|end|left|right)/.test(placement);
  return (
    <SubmenuTrigger>
      <AriaMenuItem
        textValue={label}
        className={({ isOpen }) =>
          `navitem menu-item ${isOpen ? 'navitem-active' : ''}`
        }
      >
        {icon && <Ic i={icon} size={18} />}
        <span className="menu-item-label">{label}</span>
        <Ic i={ChevronRight} size={16} />
      </AriaMenuItem>
      <Popover
        placement={placement}
        // Bảng con mở ngang: tính từ mép mục (trong bảng cha có đệm 6px, viền 1px), cách mép bảng cha 6px; nâng lên 7px
        // để mục đầu của bảng con thẳng hàng với mục đang mở.
        offset={sideways ? 13 : 6}
        crossOffset={sideways ? -7 : 0}
        className={className}
        style={{ width: 200, ...style }}
      >
        <AriaMenu
          aria-label={label}
          className="menu"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[value]}
          onSelectionChange={(keys) => {
            const next = [...keys][0];
            if (next !== undefined && next !== value) onChange(next as K);
          }}
        >
          {options.map((o) => (
            <AriaMenuItem
              key={o.id}
              id={o.id}
              textValue={o.label}
              className="navitem menu-item"
            >
              {({ isSelected }) => (
                <>
                  {o.icon ? (
                    <Ic i={o.icon} size={18} />
                  ) : (
                    <span style={{ width: 18, flex: 'none' }} />
                  )}
                  <span className="menu-item-label" lang={o.lang}>
                    {o.label}
                  </span>
                  {isSelected && <Ic i={Check} size={16} />}
                </>
              )}
            </AriaMenuItem>
          ))}
        </AriaMenu>
      </Popover>
    </SubmenuTrigger>
  );
}
