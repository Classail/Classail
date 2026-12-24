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
