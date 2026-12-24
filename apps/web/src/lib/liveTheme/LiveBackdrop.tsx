'use client';

import { memo, useId } from 'react';
import type { LiveTheme } from '@classail/contracts';
import { LIVE_THEME_ICONS, type LiveThemeIcons } from './themes';
import styles from './liveTheme.module.css';

/** Cạnh ô hoạ tiết lặp (px); trùng `--tile` ở liveTheme.module.css. */
const TILE = 560;

/** Vị trí 12 icon trong ô, chép từ bản vẽ: x, y, cỡ, góc xoay, icon thứ mấy trong bộ. Xen kẽ màu chính, màu phụ. */
const SLOTS = [
  [60, 50, 40, -12, 0],
  [316, 36, 28, 10, 1],
  [462, 172, 36, 8, 2],
  [184, 244, 32, 6, 3],
  [398, 398, 44, -10, 4],
  [95, 455, 30, 14, 5],
  [214, 96, 30, -8, 2],
  [26, 262, 38, 12, 3],
  [330, 262, 28, -14, 4],
  [500, 300, 30, 10, 5],
  [262, 470, 36, -6, 0],
  [500, 512, 26, 12, 1],
] as const;

/**
 * Lớp icon chìm sau nội dung màn Phòng Live: ô 560×560 lặp kín màn, trượt xuống đúng một ô rồi lặp lại (DESIGN.md §2c).
 * Đặt làm con đầu tiên của khung gốc `.theme-stage` có class `liveStageRoot`. `memo` vì màn câu hỏi vẽ lại bốn lần mỗi
 * giây theo đồng hồ.
 */
export const LiveBackdrop = memo(function LiveBackdrop({
  theme,
}: {
  theme: LiveTheme;
}) {
  // useId có ký tự không dùng được trong url(#…).
  const id = `live-tile-${useId().replace(/\W/g, '')}`;
  const icons = (LIVE_THEME_ICONS[theme] ??
    LIVE_THEME_ICONS.DEEP_SEA) as LiveThemeIcons;
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg className={styles.fall} focusable="false">
        <defs>
          <pattern
            id={id}
            width={TILE}
            height={TILE}
            patternUnits="userSpaceOnUse"
          >
            {SLOTS.map(([x, y, size, rotate, index], slot) => {
              const Icon = icons[index];
              return (
                <g
                  key={slot}
                  className={slot % 2 ? styles.second : undefined}
                  transform={`rotate(${rotate} ${x + size / 2} ${y + size / 2})`}
                >
                  <Icon x={x} y={y} size={size} strokeWidth={1.5} />
                </g>
              );
            })}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    </div>
  );
});

/** Class và thuộc tính cho khung gốc của một màn Phòng Live; chưa biết chủ đề (đang tải, ngoài phòng) thì giữ như cũ. */
export const liveStageProps = (theme: LiveTheme | undefined) =>
  theme
    ? { className: ` ${styles.liveStageRoot}`, 'data-live-theme': theme }
    : { className: '' };
