'use client';

import { useSyncExternalStore } from 'react';
import {
  Bird,
  CloudSnow,
  Flower,
  Flower2,
  Leaf,
  type LucideIcon,
  Moon,
  MountainSnow,
  Sailboat,
  Shell,
  Snowflake,
  Sprout,
  Star,
  Sun,
  TreePine,
  Waves,
  Wind,
} from 'lucide-react';

export type Season = 'xuan' | 'ha' | 'thu' | 'dong';

/** Giờ Việt Nam là UTC+7 quanh năm (không đổi giờ mùa hè). */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Mùa theo tháng dương lịch của ngày `date` tính theo giờ Việt Nam, dù máy đặt múi giờ nào: Xuân tháng 2–4, Hạ 5–7,
 * Thu 8–10, Đông 11–1.
 */
export function seasonOf(date: Date): Season {
  const month = new Date(date.getTime() + VN_OFFSET_MS).getUTCMonth() + 1;
  if (month >= 2 && month <= 4) return 'xuan';
  if (month >= 5 && month <= 7) return 'ha';
  if (month >= 8 && month <= 10) return 'thu';
  return 'dong';
}

/** Bốn icon mỗi mùa (canvas bản 163); 12 vị trí dùng lại theo chỉ số `icon` của `SLOTS`. */
const ICONS: Record<Season, readonly LucideIcon[]> = {
  xuan: [Flower, Sprout, Bird, Flower2],
  ha: [Sun, Waves, Sailboat, Shell],
  thu: [Leaf, Moon, Star, Wind],
  dong: [Snowflake, TreePine, CloudSnow, MountainSnow],
};

/**
 * 12 vị trí lấy đúng theo canvas: `gap` là khoảng cách từ mép form 400px (bên trái tính bằng `right`, bên phải bằng
 * `left`), `top` theo phần trăm chiều cao cột, cỡ 28–44px, xoay −14° đến 14°. `far` (cách mép form từ 84px) ẩn khi cột
 * hẹp hơn 640px.
 */
const SLOTS: readonly {
  side: 'left' | 'right';
  gap: number;
  top: number;
  size: number;
  rotate: number;
  icon: number;
  far?: boolean;
}[] = [
  { side: 'left', gap: 40, top: 8, size: 40, rotate: -12, icon: 0 },
  { side: 'left', gap: 96, top: 22, size: 28, rotate: 10, icon: 1, far: true },
  { side: 'left', gap: 24, top: 38, size: 32, rotate: 6, icon: 2 },
  { side: 'left', gap: 88, top: 55, size: 44, rotate: -8, icon: 3, far: true },
  { side: 'left', gap: 36, top: 72, size: 28, rotate: 14, icon: 0 },
  { side: 'left', gap: 100, top: 86, size: 36, rotate: -6, icon: 1, far: true },
  { side: 'right', gap: 32, top: 12, size: 32, rotate: 8, icon: 2 },
  {
    side: 'right',
    gap: 92,
    top: 28,
    size: 44,
    rotate: -10,
    icon: 0,
    far: true,
  },
  { side: 'right', gap: 28, top: 47, size: 28, rotate: 12, icon: 3 },
  {
    side: 'right',
    gap: 84,
    top: 63,
    size: 36,
    rotate: -14,
    icon: 1,
    far: true,
  },
  { side: 'right', gap: 44, top: 80, size: 40, rotate: 6, icon: 2 },
  {
    side: 'right',
    gap: 104,
    top: 92,
    size: 28,
    rotate: -4,
    icon: 3,
    far: true,
  },
];

const noSubscribe = () => () => undefined;

/**
 * Mùa của hôm nay, chỉ tính ở trình duyệt. Trang đăng nhập, đăng ký dựng sẵn lúc build nên server không biết hôm nay;
 * lúc hydrate dùng `null` giống HTML của server (không có icon), ngay sau đó mới vẽ icon theo mùa, nên không lệch khi
 * hydrate. Mở bằng điều hướng trong app thì có icon ngay từ lần vẽ đầu.
 */
function useSeason(): Season | null {
  return useSyncExternalStore(
    noSubscribe,
    () => seasonOf(new Date()),
    () => null,
  );
}

/**
 * Lớp icon nét chìm theo bốn mùa ở nền cột form đăng nhập, đăng ký trên desktop (DESIGN.md §5, chốt 12/12/2026):
 * 12 icon lucide, mỗi bên form 6 icon, không icon nào nằm dưới form. Chỉ để trang trí nên ẩn với trình đọc màn hình và
 * không nhận chuột; nằm trong khung nên trượt xuống cùng khung khi vào trang.
 */
export function AuthSeason() {
  const season = useSeason();
  if (!season) return null;
  const icons = ICONS[season];
  return (
    <div className={`auth-season season-${season}`} aria-hidden="true">
      {SLOTS.map((s, i) => {
        const Icon = icons[s.icon];
        const edge = `calc(50% + 200px + ${s.gap}px)`;
        return (
          <Icon
            key={i}
            className={s.far ? 'si far' : 'si'}
            size={s.size}
            strokeWidth={1.5}
            style={{
              ...(s.side === 'left' ? { right: edge } : { left: edge }),
              top: `${s.top}%`,
              transform: `rotate(${s.rotate}deg)`,
            }}
          />
        );
      })}
    </div>
  );
}
