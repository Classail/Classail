import {
  Balloon,
  Anchor,
  Bell,
  Bird,
  Cherry,
  Clock12,
  Clover,
  CloudSnow,
  Fish,
  Flower,
  Flower2,
  IceCreamCone,
  Leaf,
  Moon,
  MoonStar,
  MountainSnow,
  PartyPopper,
  Sailboat,
  Shell,
  Snowflake,
  Sparkles,
  Sprout,
  Star,
  Sun,
  TreeDeciduous,
  TreePalm,
  TreePine,
  Umbrella,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { LIVE_THEMES_RELEASED, type LiveTheme } from '@classail/contracts';
import {
  ApricotBlossom,
  BanhChung,
  Firework,
  Lantern,
  LuckyEnvelope,
} from './icons';

/** Sáu icon của một chủ đề, theo thứ tự trên bản vẽ; ba icon đầu là ô xem trước ở hộp chọn. */
export type LiveThemeIcons = readonly [
  LucideIcon,
  LucideIcon,
  LucideIcon,
  LucideIcon,
  LucideIcon,
  LucideIcon,
];

/**
 * Icon nền của từng chủ đề Phòng Live (BRD mục 7.11, DESIGN.md §2c, artboard Live-Themes-2412). Thêm một chủ đề: thêm
 * dòng ở đây, khối màu `[data-live-theme]` ở ui/styles/tokens.css, tên ở b-live-theme.ts và mã trong
 * LIVE_THEMES_RELEASED của contracts; liveTheme.test.tsx báo nếu thiếu chỗ nào.
 */
export const LIVE_THEME_ICONS: Partial<Record<LiveTheme, LiveThemeIcons>> = {
  SPRING: [Flower, Sprout, Bird, Flower2, Cherry, Clover],
  SUMMER: [Sun, Waves, Sailboat, Shell, TreePalm, IceCreamCone],
  AUTUMN: [Leaf, Wind, Moon, TreeDeciduous, Star, Umbrella],
  WINTER: [Snowflake, TreePine, CloudSnow, MountainSnow, Snowflake, MoonStar],
  TET: [
    ApricotBlossom,
    LuckyEnvelope,
    BanhChung,
    Lantern,
    Firework,
    ApricotBlossom,
  ],
  NEW_YEAR: [Firework, Clock12, PartyPopper, Sparkles, Balloon, Bell],
  DEEP_SEA: [Sailboat, Waves, Shell, Fish, Anchor, Waves],
};

/** Nhóm ở hộp chọn, theo thứ tự trên bản vẽ. */
export const LIVE_THEME_GROUPS = [
  {
    id: 'world',
    themes: [
      'CHRISTMAS',
      'NEW_YEAR',
      'WOMENS_DAY',
      'CHILDRENS_DAY',
      'HALLOWEEN',
    ],
  },
  {
    id: 'vietnam',
    themes: [
      'TET',
      'HUNG_KINGS',
      'NATIONAL_DAYS',
      'MID_AUTUMN',
      'TEACHERS_DAY',
    ],
  },
  { id: 'seasons', themes: ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'] },
  {
    id: 'always',
    themes: ['DEEP_SEA', 'SPACE', 'NIGHT_FOREST', 'LABORATORY', 'BLACKBOARD'],
  },
] as const satisfies readonly {
  id: string;
  themes: readonly LiveTheme[];
}[];

/** Các nhóm chỉ còn chủ đề chọn được: đã phát hành và web có giao diện. */
export const selectableThemeGroups = () =>
  LIVE_THEME_GROUPS.map((group) => ({
    id: group.id,
    themes: (group.themes as readonly LiveTheme[]).filter(
      (theme) =>
        LIVE_THEMES_RELEASED.includes(theme) && !!LIVE_THEME_ICONS[theme],
    ),
  })).filter((group) => group.themes.length > 0);

/**
 * Chủ đề để vẽ, từ mã máy chủ trả về. Web không tự tính theo ngày (RB-140); mã web chưa có giao diện (máy chủ mới hơn bản
 * web đang mở) thì dùng Biển đêm.
 */
export const supportedLiveTheme = (theme: LiveTheme): LiveTheme =>
  LIVE_THEME_ICONS[theme] ? theme : 'DEEP_SEA';
