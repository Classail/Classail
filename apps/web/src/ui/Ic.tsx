'use client';

import type { LucideIcon } from 'lucide-react';

/** Icon Lucide theo DESIGN.md §3b: nét 2.5, trang trí nên ẩn khỏi trình đọc. */
export function Ic({
  i: Icon,
  size = 16,
  className,
  stroke = 2.5,
  style,
}: {
  i: LucideIcon;
  size?: number;
  className?: string;
  stroke?: number;
  style?: React.CSSProperties;
}) {
  return (
    <Icon
      aria-hidden="true"
      size={size}
      strokeWidth={stroke}
      className={className}
      style={{ flex: 'none', ...style }}
    />
  );
}
