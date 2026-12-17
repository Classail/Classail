'use client';

import type { LucideIcon } from 'lucide-react';
import { Link } from '@classail/web-core/router';
import { Ic } from './Ic';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'deep'
  | 'ghost'
  | 'danger'
  | 'danger-flat'
  | 'quiet'
  | 'dark'
  | 'success'
  | 'purple'
  | 'info';

type Common = {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  full?: boolean;
  /** Nút chỉ có icon: bắt buộc có aria-label. */
  iconOnly?: boolean;
  className?: string;
  children?: React.ReactNode;
};

type ButtonProps = Common &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    to?: undefined;
  };
type LinkProps = Common & {
  to: string;
  replace?: boolean;
  state?: unknown;
  'aria-label'?: string;
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
};

export function btnClass({
  variant = 'primary',
  size = 'md',
  full,
  iconOnly,
  className,
}: Pick<Common, 'variant' | 'size' | 'full' | 'iconOnly' | 'className'>) {
  return [
    'btn',
    `btn-${variant}`,
    size === 'sm' && 'btn-sm',
    size === 'lg' && 'btn-lg',
    full && 'btn-full',
    iconOnly && 'btn-icon',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Nút v3.0 (DESIGN.md §3b, artboard `Buttons-0912`). Mỗi màn và mỗi hộp thoại có nhiều nhất một nút nổi:
 * - Nút nổi (viền mực, bóng đặc, nhấc khi hover, lún khi bấm): `primary` Sóng (hành động chính của màn), `deep` Khơi
 *   (thay Sóng khi hành động chính là bước chốt trên nền sáng), `danger` San hô (chỉ là nút xác nhận của hộp thoại phá
 *   huỷ).
 * - Nút phẳng (viền 1px, không bóng): `secondary` Bọt (nút phụ), `soft` Trời (hành động nhẹ, công tắc; đang bật khi
 *   `aria-pressed`), `danger-flat` (nút trên trang mở hộp thoại phá huỷ, chữ `danger`), `quiet` Lặng (không viền, chữ
 *   phụ), `ghost` Chữ.
 * `dark`, `purple` (như Khơi), `info` (như Trời), `success` là tên cũ, giữ để màn hình cũ không vỡ.
 */
export function Button(props: ButtonProps | LinkProps) {
  const { variant, size, icon, full, iconOnly, className, children } = props;
  const cls = btnClass({ variant, size, full, iconOnly, className });
  const inner = (
    <>
      {icon && <Ic i={icon} size={size === 'sm' ? 16 : 18} />}
      {children}
    </>
  );
  if ('to' in props && props.to !== undefined) {
    if (props.disabled)
      return (
        <span className={`${cls} btn-disabled`} aria-disabled="true">
          {inner}
        </span>
      );
    return (
      <Link
        to={props.to}
        replace={props.replace}
        state={props.state}
        className={cls}
        aria-label={props['aria-label']}
        onClick={props.onClick}
      >
        {inner}
      </Link>
    );
  }
  const {
    variant: _v,
    size: _s,
    icon: _i,
    full: _f,
    iconOnly: _io,
    className: _c,
    children: _ch,
    to: _to,
    ...rest
  } = props as ButtonProps;
  void [_v, _s, _i, _f, _io, _c, _ch, _to];
  return (
    <button type="button" {...rest} className={cls}>
      {inner}
    </button>
  );
}
