import { createLucideIcon } from 'lucide-react';

/**
 * Icon tự vẽ cho chủ đề Phòng Live, phần lucide không có (duyệt 24/12/2026, artboard Live-Themes-2412). Cùng lưới 24, nét
 * tròn, không tô như lucide để đứng cạnh icon lucide trong một ô hoạ tiết. Sửa hình trên bản vẽ trước rồi chép lại.
 */

/** Hoa mai. */
export const ApricotBlossom = createLucideIcon('live-hoa-mai', [
  ['circle', { cx: '12', cy: '6.9', r: '3', key: '0' }],
  ['circle', { cx: '16.85', cy: '10.42', r: '3', key: '1' }],
  ['circle', { cx: '15', cy: '16.13', r: '3', key: '2' }],
  ['circle', { cx: '9', cy: '16.13', r: '3', key: '3' }],
  ['circle', { cx: '7.15', cy: '10.42', r: '3', key: '4' }],
  ['circle', { cx: '12', cy: '12', r: '1.5', key: '5' }],
]);

/** Bao lì xì. */
export const LuckyEnvelope = createLucideIcon('live-li-xi', [
  ['rect', { x: '6', y: '2', width: '12', height: '20', rx: '1.8', key: '0' }],
  ['path', { d: 'M6 6.5c3.5 3.3 8.5 3.3 12 0', key: '1' }],
  ['circle', { cx: '12', cy: '14.5', r: '2.6', key: '2' }],
]);

/** Bánh chưng. */
export const BanhChung = createLucideIcon('live-banh-chung', [
  [
    'rect',
    { x: '3.5', y: '3.5', width: '17', height: '17', rx: '1.8', key: '0' },
  ],
  ['path', { d: 'M9 3.5v17M15 3.5v17M3.5 9h17M3.5 15h17', key: '1' }],
]);

/** Đèn lồng. */
export const Lantern = createLucideIcon('live-den-long', [
  [
    'path',
    {
      d: 'M12 1.5v3M9 4.5h6M12 4.5c-5 0-7.5 2.6-7.5 5.75S7 16 12 16s7.5-2.6 7.5-5.75S17 4.5 12 4.5ZM9.5 4.7c-2 3.2-2 7.9 0 11.1M14.5 4.7c2 3.2 2 7.9 0 11.1M9 16h6M12 16v6M9.7 16v4M14.3 16v4',
      key: '0',
    },
  ],
]);

/** Pháo hoa. */
export const Firework = createLucideIcon('live-phao-hoa', [
  ['path', { d: 'M15.2 12L21.6 12', key: '0' }],
  ['path', { d: 'M14.59 13.88L17.34 15.88', key: '1' }],
  ['path', { d: 'M12.99 15.04L14.97 21.13', key: '2' }],
  ['path', { d: 'M11.01 15.04L9.96 18.28', key: '3' }],
  ['path', { d: 'M9.41 13.88L4.23 17.64', key: '4' }],
  ['path', { d: 'M8.8 12L5.4 12', key: '5' }],
  ['path', { d: 'M9.41 10.12L4.23 6.36', key: '6' }],
  ['path', { d: 'M11.01 8.96L9.96 5.72', key: '7' }],
  ['path', { d: 'M12.99 8.96L14.97 2.87', key: '8' }],
  ['path', { d: 'M14.59 10.12L17.34 8.12', key: '9' }],
  ['circle', { cx: '19.77', cy: '17.64', r: '0.4', key: '10' }],
  ['circle', { cx: '9.03', cy: '21.13', r: '0.4', key: '11' }],
  ['circle', { cx: '2.4', cy: '12', r: '0.4', key: '12' }],
  ['circle', { cx: '9.03', cy: '2.87', r: '0.4', key: '13' }],
  ['circle', { cx: '19.77', cy: '6.36', r: '0.4', key: '14' }],
]);

/** Trống đồng. */
export const BronzeDrum = createLucideIcon('live-trong-dong', [
  ['circle', { cx: '12', cy: '12', r: '10', key: '0' }],
  ['circle', { cx: '12', cy: '12', r: '7', key: '1' }],
  [
    'path',
    {
      d: 'M12 7.4L12.69 10.34L15.25 8.75L13.66 11.31L16.6 12L13.66 12.69L15.25 15.25L12.69 13.66L12 16.6L11.31 13.66L8.75 15.25L10.34 12.69L7.4 12L10.34 11.31L8.75 8.75L11.31 10.34Z',
      key: '2',
    },
  ],
  ['path', { d: 'M19 12L22 12', key: '3' }],
  ['path', { d: 'M18.47 14.68L21.24 15.83', key: '4' }],
  ['path', { d: 'M16.95 16.95L19.07 19.07', key: '5' }],
  ['path', { d: 'M14.68 18.47L15.83 21.24', key: '6' }],
  ['path', { d: 'M12 19L12 22', key: '7' }],
  ['path', { d: 'M9.32 18.47L8.17 21.24', key: '8' }],
  ['path', { d: 'M7.05 16.95L4.93 19.07', key: '9' }],
  ['path', { d: 'M5.53 14.68L2.76 15.83', key: '10' }],
  ['path', { d: 'M5 12L2 12', key: '11' }],
  ['path', { d: 'M5.53 9.32L2.76 8.17', key: '12' }],
  ['path', { d: 'M7.05 7.05L4.93 4.93', key: '13' }],
  ['path', { d: 'M9.32 5.53L8.17 2.76', key: '14' }],
  ['path', { d: 'M12 5L12 2', key: '15' }],
  ['path', { d: 'M14.68 5.53L15.83 2.76', key: '16' }],
  ['path', { d: 'M16.95 7.05L19.07 4.93', key: '17' }],
  ['path', { d: 'M18.47 9.32L21.24 8.17', key: '18' }],
]);

/** Nón lá. */
export const ConicalHat = createLucideIcon('live-non-la', [
  [
    'path',
    {
      d: 'M12 4 2 17c2.6 1.8 6.2 2.6 10 2.6S19.4 18.8 22 17ZM6.6 11c3.4 1.3 7.4 1.3 10.8 0M9.3 7.5c1.7.5 3.7.5 5.4 0',
      key: '0',
    },
  ],
]);

/** Đèn ông sao. */
export const StarLantern = createLucideIcon('live-sao-trung-thu', [
  ['circle', { cx: '12', cy: '10', r: '8.2', key: '0' }],
  [
    'path',
    {
      d: 'M12 1.8L13.88 7.41L19.8 7.47L15.04 10.99L16.82 16.63L12 13.2L7.18 16.63L8.96 10.99L4.2 7.47L10.12 7.41Z',
      key: '1',
    },
  ],
  ['path', { d: 'M12 18.2v4M9.5 20.2l2.5-2 2.5 2', key: '2' }],
]);

/** Bánh trung thu. */
export const Mooncake = createLucideIcon('live-banh-trung-thu', [
  [
    'path',
    {
      d: 'M20.6 12A2.9 2.9 0 0 1 18.96 17.05A2.9 2.9 0 0 1 14.66 20.18A2.9 2.9 0 0 1 9.34 20.18A2.9 2.9 0 0 1 5.04 17.05A2.9 2.9 0 0 1 3.4 12A2.9 2.9 0 0 1 5.04 6.95A2.9 2.9 0 0 1 9.34 3.82A2.9 2.9 0 0 1 14.66 3.82A2.9 2.9 0 0 1 18.96 6.95A2.9 2.9 0 0 1 20.6 12',
      key: '0',
    },
  ],
  ['circle', { cx: '12', cy: '12', r: '5.6', key: '1' }],
  [
    'path',
    {
      d: 'M12 8.6L13.06 10.94L15.4 12L13.06 13.06L12 15.4L10.94 13.06L8.6 12L10.94 10.94Z',
      key: '2',
    },
  ],
]);

/** Quả châu. */
export const Bauble = createLucideIcon('live-chau', [
  [
    'path',
    {
      d: 'M12 2.5v2M10 4.5h4v2.6M10 4.5v2.6M5.2 12.5c4.2 2.2 9.4 2.2 13.6 0M5.6 16.8c4 1.9 8.8 1.9 12.8 0',
      key: '0',
    },
  ],
  ['circle', { cx: '12', cy: '14.3', r: '7.3', key: '1' }],
]);

/** Tất Giáng sinh. */
export const Stocking = createLucideIcon('live-tat', [
  [
    'path',
    {
      d: 'M8 2.5h8.5v4H8ZM9 6.5v6L5.2 15.5a3.7 3.7 0 0 0 4.5 5.9l6-4.4c.5-.4.8-1 .8-1.6V6.5M9 12.5c2 .3 3.6 1.8 3.8 6.4',
      key: '0',
    },
  ],
]);

/** Bí ngô. */
export const Pumpkin = createLucideIcon('live-bi-ngo', [
  [
    'path',
    {
      d: 'M12 7c-1-.9-2.2-1.2-3.4-1.2C5 5.8 2.5 9 2.5 13.2S5 20.5 8.6 20.5c1.2 0 2.4-.3 3.4-1 1 .7 2.2 1 3.4 1 3.6 0 6.1-3.1 6.1-7.3S19 5.8 15.4 5.8c-1.2 0-2.4.3-3.4 1.2ZM12 7c0-2 .8-3.5 2.5-4.5M7 12l1.5-2 1.5 2ZM14 12l1.5-2 1.5 2ZM7 15.5l2 1.5 1.5-1 1.5 1 1.5-1 1.5 1 2-1.5',
      key: '0',
    },
  ],
]);

/** Dơi. */
export const Bat = createLucideIcon('live-doi', [
  [
    'path',
    {
      d: 'M12 9.5c-.9 0-1.5-.3-2-.9L9 6.5l-.7 2.3C6 8 3.5 8.3 1.5 10.5c2 0 3 .9 3.3 2.7 1.5-.7 2.9-.3 3.7 1 1.3-.4 2.5.3 3.5 2.3 1-2 2.2-2.7 3.5-2.3.8-1.3 2.2-1.7 3.7-1 .3-1.8 1.3-2.7 3.3-2.7-2-2.2-4.5-2.5-6.8-1.7L15 6.5l-1 2.1c-.5.6-1.1.9-2 .9Z',
      key: '0',
    },
  ],
]);
