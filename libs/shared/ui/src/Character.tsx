'use client';

/**
 * Nhân vật người tham gia (BR-GST-05, RB-35): SVG tự vẽ, hệ toạ độ 200 × 200.
 * Nguồn gốc: docs/design/prototypes/chibi-buttons/LobbyJoin.tsx. Ba thuộc tính chọn từ danh mục cố định.
 */
import React from 'react';
import { tr, useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';

const CHIBI_INK = '#2B2340';

/* =====================================================================
 * 1. DỮ LIỆU TÙY BIẾN
 * ===================================================================== */
export type Animal = 'cat' | 'bear' | 'fox' | 'penguin' | 'slime';
export type Accessory =
  'none' | 'wizard' | 'shades' | 'crown' | 'headset' | 'bow';
export interface AvatarConfig {
  skin: Animal;
  color: string;
  accessory: Accessory;
}

/* Nhãn dịch lúc đọc theo ngôn ngữ hiện tại (getter): đọc `label` trong lúc vẽ, không lưu lại ở cấp module. */
export const ANIMALS: { id: Animal; label: string }[] = (
  ['cat', 'bear', 'fox', 'penguin', 'slime'] as const
).map((id) => ({
  id,
  get label() {
    return tr(aUi, `character.animal.${id}`);
  },
}));
/** Màu lông dạng viên kẹo (đủ sáng để viền ink 4px vẫn nổi) */
export const COLORS: { hex: string; label: string }[] = (
  [
    ['#FF9A3D', 'orange'],
    ['#FF8FB1', 'pink'],
    ['#5EE6C0', 'mint'],
    ['#B58CFF', 'purple'],
    ['#4DD0F5', 'sky'],
    ['#FFE14D', 'lemon'],
  ] as const
).map(([hex, key]) => ({
  hex,
  get label() {
    return tr(aUi, `character.color.${key}`);
  },
}));
export const ACCESSORIES: { id: Accessory; label: string }[] = (
  ['none', 'wizard', 'shades', 'crown', 'headset', 'bow'] as const
).map((id) => ({
  id,
  get label() {
    return tr(aUi, `character.accessory.${id}`);
  },
}));

const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
export function randomAvatar(prev?: AvatarConfig): AvatarConfig {
  for (let i = 0; i < 20; i++) {
    const next: AvatarConfig = {
      skin: pick(ANIMALS).id,
      color: pick(COLORS).hex,
      accessory: pick(ACCESSORIES).id,
    };
    if (
      !prev ||
      next.skin !== prev.skin ||
      next.color !== prev.color ||
      next.accessory !== prev.accessory
    )
      return next;
  }
  return prev as AvatarConfig;
}

/** Trộn hai màu hex: t=0 → a, t=1 → b (dùng cho bóng và phần sáng của nhân vật, tránh color-mix trong thuộc tính SVG) */
function mix(a: string, b: string, t: number): string {
  const n = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = n(a);
  const [r2, g2, b2] = n(b);
  const h = (x: number) => Math.round(x).toString(16).padStart(2, '0');
  return `#${h(r1 + (r2 - r1) * t)}${h(g1 + (g2 - g1) * t)}${h(b1 + (b2 - b1) * t)}`;
}

/* =====================================================================
 * 2. NHÂN VẬT SVG
 * Hệ tọa độ 200 × 200, đầu tâm (100,100). `HEAD` = [đỉnh đầu y, y của mắt] để gắn phụ kiện đúng chỗ.
 * ===================================================================== */
const HEAD: Record<Animal, { top: number; eye: number }> = {
  cat: { top: 44, eye: 100 },
  bear: { top: 44, eye: 100 },
  fox: { top: 44, eye: 100 },
  penguin: { top: 54, eye: 92 },
  slime: { top: 58, eye: 108 },
};
const INK = CHIBI_INK;
const S = {
  stroke: INK,
  strokeWidth: 4,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
} as const;

/** Mặt dùng chung: mắt chớp, má hồng, miệng cười (penguin dùng mỏ riêng nên tắt miệng) */
const Face: React.FC<{ y: number; mouth?: boolean }> = ({
  y,
  mouth = true,
}) => (
  <g>
    <g className="origin-center [transform-box:fill-box] [animation:charBlink_4s_ease-in-out_infinite]">
      <ellipse cx="78" cy={y} rx="8" ry="10" fill={INK} />
      <ellipse cx="122" cy={y} rx="8" ry="10" fill={INK} />
      <circle cx="81" cy={y - 4} r="3" fill="#fff" />
      <circle cx="125" cy={y - 4} r="3" fill="#fff" />
    </g>
    <ellipse cx="62" cy={y + 16} rx="9" ry="6" fill="#FF8FB1" opacity=".75" />
    <ellipse cx="138" cy={y + 16} rx="9" ry="6" fill="#FF8FB1" opacity=".75" />
    {mouth && (
      <path
        d={`M91 ${y + 14} Q100 ${y + 24} 109 ${y + 14}`}
        fill="none"
        {...S}
        strokeWidth={3.5}
      />
    )}
  </g>
);

const Body: React.FC<{ skin: Animal; c: string }> = ({ skin, c }) => {
  const light = mix(c, '#ffffff', 0.55);
  const dark = mix(c, INK, 0.45);
  const pink = '#FF8FB1';
  switch (skin) {
    case 'cat':
      return (
        <g>
          <ellipse cx="100" cy="152" rx="42" ry="34" fill={c} {...S} />
          <ellipse cx="100" cy="160" rx="24" ry="20" fill={light} />
          <ellipse cx="74" cy="184" rx="15" ry="8" fill={c} {...S} />
          <ellipse cx="126" cy="184" rx="15" ry="8" fill={c} {...S} />
          <path d="M50 78 L46 30 L88 54 Z" fill={c} {...S} />
          <path d="M150 78 L154 30 L112 54 Z" fill={c} {...S} />
          <path d="M57 66 L55 43 L76 56 Z" fill={pink} />
          <path d="M143 66 L145 43 L124 56 Z" fill={pink} />
          <circle cx="100" cy="100" r="56" fill={c} {...S} />
          <path
            d="M100 46 L100 60 M86 49 L88 61 M114 49 L112 61"
            fill="none"
            stroke={dark}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <Face y={100} />
          <path
            d="M95 108 L105 108 L100 114 Z"
            fill={pink}
            {...S}
            strokeWidth={2.5}
          />
          <path
            d="M40 106 L58 110 M40 118 L58 116 M160 106 L142 110 M160 118 L142 116"
            fill="none"
            stroke={INK}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );
    case 'bear':
      return (
        <g>
          <ellipse cx="100" cy="152" rx="44" ry="34" fill={c} {...S} />
          <ellipse cx="100" cy="158" rx="26" ry="21" fill={light} />
          <ellipse cx="72" cy="184" rx="16" ry="8" fill={c} {...S} />
          <ellipse cx="128" cy="184" rx="16" ry="8" fill={c} {...S} />
          <circle cx="56" cy="52" r="18" fill={c} {...S} />
          <circle cx="144" cy="52" r="18" fill={c} {...S} />
          <circle cx="56" cy="52" r="8" fill={light} />
          <circle cx="144" cy="52" r="8" fill={light} />
          <circle cx="100" cy="100" r="56" fill={c} {...S} />
          <ellipse
            cx="100"
            cy="118"
            rx="24"
            ry="18"
            fill="#FFF1D6"
            {...S}
            strokeWidth={3}
          />
          <Face y={100} />
          <ellipse cx="100" cy="110" rx="8" ry="6" fill={INK} />
        </g>
      );
    case 'fox':
      return (
        <g>
          <path
            d="M138 164 Q196 160 188 108 Q172 140 136 142 Z"
            fill={c}
            {...S}
          />
          <path d="M184 118 Q192 138 178 148 Q190 146 190 120 Z" fill="#fff" />
          <ellipse cx="100" cy="152" rx="42" ry="34" fill={c} {...S} />
          <ellipse cx="100" cy="160" rx="24" ry="20" fill="#fff" />
          <ellipse cx="74" cy="184" rx="15" ry="8" fill={dark} {...S} />
          <ellipse cx="126" cy="184" rx="15" ry="8" fill={dark} {...S} />
          <path d="M46 78 L38 18 L92 52 Z" fill={c} {...S} />
          <path d="M154 78 L162 18 L108 52 Z" fill={c} {...S} />
          <path d="M54 66 L48 34 L78 52 Z" fill={dark} />
          <path d="M146 66 L152 34 L122 52 Z" fill={dark} />
          <circle cx="100" cy="100" r="56" fill={c} {...S} />
          <path
            d="M46 112 Q74 96 100 118 Q126 96 154 112 Q144 152 100 156 Q56 152 46 112 Z"
            fill="#fff"
          />
          <Face y={100} />
          <ellipse cx="100" cy="112" rx="7" ry="5" fill={INK} />
        </g>
      );
    case 'penguin':
      return (
        <g>
          <ellipse
            cx="46"
            cy="134"
            rx="11"
            ry="27"
            transform="rotate(-18 46 134)"
            fill={c}
            {...S}
          />
          <ellipse
            cx="154"
            cy="134"
            rx="11"
            ry="27"
            transform="rotate(18 154 134)"
            fill={c}
            {...S}
          />
          <ellipse cx="80" cy="190" rx="17" ry="8" fill="#FFB020" {...S} />
          <ellipse cx="120" cy="190" rx="17" ry="8" fill="#FFB020" {...S} />
          <ellipse cx="100" cy="122" rx="54" ry="68" fill={c} {...S} />
          <ellipse cx="100" cy="144" rx="35" ry="44" fill="#fff" />
          <Face y={92} mouth={false} />
          <path
            d="M90 102 L110 102 L100 118 Z"
            fill="#FFB020"
            {...S}
            strokeWidth={3.5}
          />
        </g>
      );
    default:
      return (
        <g>
          <path
            d="M36 158 C28 108 56 56 100 56 C144 56 172 108 164 158 C162 178 140 176 128 170 C116 180 84 180 72 170 C60 176 38 178 36 158 Z"
            fill={c}
            {...S}
          />
          <ellipse
            cx="72"
            cy="82"
            rx="14"
            ry="8"
            transform="rotate(-28 72 82)"
            fill="#fff"
            opacity=".6"
          />
          <circle cx="146" cy="96" r="4" fill="#fff" opacity=".5" />
          <Face y={110} />
        </g>
      );
  }
};

const Hat: React.FC<{ acc: Accessory; top: number; eye: number }> = ({
  acc,
  top: t,
  eye: e,
}) => {
  switch (acc) {
    case 'wizard':
      return (
        <g>
          <path
            d={`M64 ${t + 12} L100 ${t - 62} L136 ${t + 12} Z`}
            fill="#6E3BCC"
            {...S}
          />
          <ellipse cx="100" cy={t + 12} rx="58" ry="12" fill="#8A55E8" {...S} />
          <path
            d={`M82 ${t - 6} l3 6 l7 1 l-5 5 l1 7 l-6 -3 l-6 3 l1 -7 l-5 -5 l7 -1 Z`}
            fill="#FFC53D"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle
            cx="110"
            cy={t - 30}
            r="4.5"
            fill="#FFC53D"
            stroke={INK}
            strokeWidth="2.5"
          />
        </g>
      );
    case 'shades':
      return (
        <g>
          <rect x="56" y={e - 13} width="42" height="28" rx="11" fill={INK} />
          <rect x="102" y={e - 13} width="42" height="28" rx="11" fill={INK} />
          <path
            d={`M98 ${e} L102 ${e} M56 ${e - 2} L46 ${e - 8} M144 ${e - 2} L154 ${e - 8}`}
            stroke={INK}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d={`M64 ${e - 6} L72 ${e - 6} M110 ${e - 6} L118 ${e - 6}`}
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            opacity=".85"
          />
        </g>
      );
    case 'crown':
      return (
        <g>
          <path
            d={`M64 ${t + 8} L66 ${t - 24} L84 ${t - 6} L100 ${t - 34} L116 ${t - 6} L134 ${t - 24} L136 ${t + 8} Z`}
            fill="#FFC53D"
            {...S}
          />
          <circle
            cx="100"
            cy={t - 6}
            r="5"
            fill="#FF5C8A"
            stroke={INK}
            strokeWidth="2.5"
          />
          <circle
            cx="76"
            cy={t + 1}
            r="3.5"
            fill="#1CC8EE"
            stroke={INK}
            strokeWidth="2"
          />
          <circle
            cx="124"
            cy={t + 1}
            r="3.5"
            fill="#1CC8EE"
            stroke={INK}
            strokeWidth="2"
          />
        </g>
      );
    case 'headset':
      return (
        <g>
          <path
            d={`M46 ${e} C46 ${e - 74} 154 ${e - 74} 154 ${e}`}
            fill="none"
            stroke={INK}
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d={`M46 ${e} C46 ${e - 74} 154 ${e - 74} 154 ${e}`}
            fill="none"
            stroke="#A66CFF"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect
            x="34"
            y={e - 18}
            width="24"
            height="42"
            rx="11"
            fill="#1CC8EE"
            {...S}
          />
          <rect
            x="142"
            y={e - 18}
            width="24"
            height="42"
            rx="11"
            fill="#1CC8EE"
            {...S}
          />
          <path
            d={`M44 ${e + 24} Q50 ${e + 46} 78 ${e + 46}`}
            fill="none"
            stroke={INK}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle
            cx="82"
            cy={e + 46}
            r="6"
            fill="#FF5C8A"
            stroke={INK}
            strokeWidth="3"
          />
        </g>
      );
    case 'bow':
      return (
        <g>
          <path
            d={`M138 ${t + 16} L114 ${t + 2} L114 ${t + 30} Z`}
            fill="#FF5C8A"
            {...S}
            strokeWidth={3.5}
          />
          <path
            d={`M138 ${t + 16} L162 ${t + 2} L162 ${t + 30} Z`}
            fill="#FF5C8A"
            {...S}
            strokeWidth={3.5}
          />
          <circle
            cx="138"
            cy={t + 16}
            r="8"
            fill="#FF8FB1"
            {...S}
            strokeWidth={3.5}
          />
        </g>
      );
    default:
      return null;
  }
};

export interface AvatarProps extends AvatarConfig {
  size?: number;
  /** "head": cắt vào đầu để làm ô chọn nhỏ; "full": toàn thân */
  crop?: 'full' | 'head';
  /** nhún lơ lửng liên tục (chỉ dùng cho màn chiếu lớn) */
  bounce?: boolean;
  className?: string;
}
export const Avatar: React.FC<AvatarProps> = ({
  skin,
  color,
  accessory,
  size = 200,
  crop = 'full',
  bounce,
  className = '',
}) => {
  const { top, eye } = HEAD[skin];
  const t = useT(aUi);
  return (
    <svg
      role="img"
      aria-label={t('character.aria', {
        animal: t(`character.animal.${skin}`),
        accessory: t(`character.accessory.${accessory}`).toLowerCase(),
      })}
      viewBox={crop === 'head' ? '26 -26 148 148' : '0 -26 200 226'}
      width={size}
      height={crop === 'head' ? size : (size * 226) / 200}
      className={className}
      style={{
        overflow: crop === 'head' ? 'hidden' : 'visible',
        animation: bounce ? 'charFloat 2.4s ease-in-out infinite' : undefined,
      }}
    >
      <Body skin={skin} c={color} />
      <Hat acc={accessory} top={top} eye={eye} />
    </svg>
  );
};

/** Gán nhân vật ổn định theo tên (dùng cho dữ liệu mẫu). */
export function avatarFor(seed: string): AvatarConfig {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    skin: ANIMALS[h % ANIMALS.length].id,
    color: COLORS[(h >>> 3) % COLORS.length].hex,
    accessory: ACCESSORIES[(h >>> 6) % ACCESSORIES.length].id,
  };
}

export const AvatarFace: React.FC<{ avatar: AvatarConfig; size?: number }> = ({
  avatar,
  size = 32,
}) => <Avatar {...avatar} size={size} crop="head" />;
