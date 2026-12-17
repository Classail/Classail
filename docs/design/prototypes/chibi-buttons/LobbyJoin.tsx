/**
 * LobbyJoin — màn "Vào sảnh & tùy biến nhân vật Chibi" (prototype cho Classail).
 *
 * Dùng lại đúng bộ nút của ChibiButton.tsx: <ChibiButton>, công thức class BASE (viền ink 3px, bóng cứng
 * `0 var(--depth) 0 0 var(--shade), 0 var(--depth) 0 3px ink`, lún khi :active) và chibiVars().
 * Nhân vật vẽ bằng SVG thuần (không ảnh ngoài), toàn bộ state nằm trong React state nội bộ.
 *
 * Keyframes cần thêm vào tailwind.config → theme.extend (xem build artifact):
 *   float  (nhún lơ lửng), shadow (bóng dưới chân co giãn theo float), shake (rung khi lỗi),
 *   blink  (chớp mắt), drift (sao nền trôi), roll (xúc xắc xoay), pop (hạt sao từ ChibiButton).
 *
 * Lưu ý phạm vi: BRD v0.4 chỉ yêu cầu khách vào bằng PIN + tên (BR-GST-01). Avatar là bổ sung ngoài BRD §5.1,
 * chờ chốt ở Q10; DESIGN.md hiện liệt "avatar nhân vật" vào mục không nên.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Dices,
  Hash,
  Rocket,
  Sparkles,
  Star,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BASE,
  CHIBI_INK,
  ChibiButton,
  chibiSound,
  chibiVars,
  playPop,
} from './ChibiButton';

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

const ANIMALS: { id: Animal; label: string }[] = [
  { id: 'cat', label: 'Mèo' },
  { id: 'bear', label: 'Gấu' },
  { id: 'fox', label: 'Cáo' },
  { id: 'penguin', label: 'Cánh cụt' },
  { id: 'slime', label: 'Slime' },
];
/** Màu lông dạng viên kẹo (đủ sáng để viền ink 4px vẫn nổi) */
const COLORS: { hex: string; label: string }[] = [
  { hex: '#FF9A3D', label: 'Cam' },
  { hex: '#FF8FB1', label: 'Hồng' },
  { hex: '#5EE6C0', label: 'Bạc hà' },
  { hex: '#B58CFF', label: 'Tím' },
  { hex: '#4DD0F5', label: 'Xanh trời' },
  { hex: '#FFE14D', label: 'Chanh' },
];
const ACCESSORIES: { id: Accessory; label: string }[] = [
  { id: 'none', label: 'Không' },
  { id: 'wizard', label: 'Nón phù thủy' },
  { id: 'shades', label: 'Kính râm' },
  { id: 'crown', label: 'Vương miện' },
  { id: 'headset', label: 'Tai nghe' },
  { id: 'bow', label: 'Nơ hồng' },
];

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
    <g className="origin-center [transform-box:fill-box] animate-blink">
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
  return (
    <svg
      role="img"
      aria-label={`Nhân vật ${ANIMALS.find((a) => a.id === skin)?.label}, ${ACCESSORIES.find((a) => a.id === accessory)?.label.toLowerCase()}`}
      viewBox={crop === 'head' ? '26 -26 148 148' : '0 -26 200 226'}
      width={size}
      height={crop === 'head' ? size : (size * 226) / 200}
      className={[bounce ? 'animate-float' : '', className].join(' ')}
      style={{ overflow: crop === 'head' ? 'hidden' : 'visible' }}
    >
      <Body skin={skin} c={color} />
      <Hat acc={accessory} top={top} eye={eye} />
    </svg>
  );
};

/* =====================================================================
 * 3. THÀNH PHẦN GIAO DIỆN NHỎ
 * ===================================================================== */
/** Ô nhập chibi: viền ink 3px, bóng lõm, icon tròn ở đầu, rung (shake) khi lỗi */
const ChibiField = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    icon: React.ReactNode;
    iconColor: string;
    error?: string;
    shake?: boolean;
    note?: string;
  }
>(
  (
    { label, icon, iconColor, error, shake, note, id, className = '', ...rest },
    ref,
  ) => (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="flex items-baseline justify-between font-chibi text-sm font-extrabold"
      >
        <span>{label}</span>
        {note && (
          <span className="text-xs font-bold text-[#6E6890]">{note}</span>
        )}
      </label>
      <div
        className={[
          'flex h-14 items-center gap-2 rounded-2xl border-[3px] bg-white px-2 shadow-[inset_0_4px_0_0_#EDE9F7] transition-shadow focus-within:ring-4 focus-within:ring-[#EFE6FF]',
          error ? 'border-[#C92A5C] ring-4 ring-[#FFE1EA]' : 'border-[#2B2340]',
          shake ? 'animate-shake' : '',
        ].join(' ')}
      >
        <span
          aria-hidden="true"
          style={{ backgroundColor: iconColor }}
          className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full border-[3px] border-[#2B2340] text-[#2B2340] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:stroke-[3]"
        >
          {icon}
        </span>
        <input
          ref={ref}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          className={[
            'min-w-0 flex-1 bg-transparent font-chibi text-lg font-extrabold text-[#2B2340] outline-none placeholder:font-bold placeholder:text-[#9A95B0] read-only:text-[#6E6890]',
            className,
          ].join(' ')}
          {...rest}
        />
      </div>
      {error && (
        <p
          id={`${id}-err`}
          role="alert"
          className="font-chibi text-sm font-bold text-[#C92A5C]"
        >
          {error}
        </p>
      )}
    </div>
  ),
);
ChibiField.displayName = 'ChibiField';

/** Ô chọn (con vật / phụ kiện): dùng nguyên công thức BASE của nút chibi, đang chọn = mặt vàng + vòng tím */
const PickTile: React.FC<{
  selected: boolean;
  label: string;
  onPick: () => void;
  children: React.ReactNode;
}> = ({ selected, label, onPick, children }) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    aria-label={label}
    style={chibiVars(selected ? 'primary' : 'neutral', 4)}
    className={[
      BASE,
      '!gap-0.5 h-[96px] w-full min-w-0 flex-col rounded-2xl p-0.5 text-[11px]',
      selected ? 'ring-4 ring-[#A66CFF]' : '',
    ].join(' ')}
    onClick={() => {
      playPop(selected ? 520 : 600);
      onPick();
    }}
  >
    {children}
    <span className="max-w-full px-0.5 text-center leading-tight">{label}</span>
  </button>
);

/** Viên kẹo chọn màu: tròn, mặt = màu lông, bóng = màu lông pha mực */
const CandySwatch: React.FC<{
  hex: string;
  label: string;
  selected: boolean;
  onPick: () => void;
}> = ({ hex, label, selected, onPick }) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    aria-label={label}
    title={label}
    style={
      {
        ...chibiVars('neutral', 4),
        '--face': hex,
        '--shade': mix(hex, INK, 0.4),
      } as React.CSSProperties
    }
    className={[
      BASE,
      'h-12 w-12 rounded-full p-0',
      selected ? 'ring-4 ring-[#A66CFF]' : '',
    ].join(' ')}
    onClick={() => {
      playPop(660);
      onPick();
    }}
  >
    {selected && <Check strokeWidth={3.5} className="h-6 w-6 text-[#2B2340]" />}
  </button>
);

/** Công tắc chibi: ray pill viền ink, núm trắng có bóng cứng */
const ChibiSwitch: React.FC<{
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  icon: React.ReactNode;
}> = ({ checked, onChange, label, icon }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => {
      playPop(checked ? 380 : 660);
      onChange(!checked);
    }}
    className="group inline-flex items-center gap-3 rounded-2xl p-1 pr-3 font-chibi text-base font-extrabold text-[#2B2340] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#A66CFF]"
  >
    <span
      className={[
        'relative h-10 w-[68px] flex-none rounded-full border-[3px] border-[#2B2340] transition-colors duration-150',
        checked
          ? 'bg-[#58CC02] shadow-[0_4px_0_0_#3E9A00,0_4px_0_3px_#2B2340]'
          : 'bg-[#E6E3F0] shadow-[0_4px_0_0_#B9B4CC,0_4px_0_3px_#2B2340]',
      ].join(' ')}
    >
      <span
        className={[
          'absolute top-[3px] h-7 w-7 rounded-full border-[3px] border-[#2B2340] bg-white shadow-[0_2px_0_0_#CFCBE0] transition-all duration-150 group-active:scale-90',
          checked ? 'left-[34px]' : 'left-[3px]',
        ].join(' ')}
      />
    </span>
    <span className="inline-flex items-center gap-1.5 [&_svg]:h-5 [&_svg]:w-5 [&_svg]:stroke-[2.75]">
      {icon}
      {label}: {checked ? 'Bật' : 'Tắt'}
    </span>
  </button>
);

/** Sao, chấm bi, tia sáng trôi nhẹ ở nền (chỉ trang trí) */
const DECOR: {
  I: React.ElementType;
  left: string;
  top: string;
  size: number;
  fill: string;
  delay: number;
}[] = [
  { I: Star, left: '6%', top: '8%', size: 34, fill: '#FFC53D', delay: 0 },
  {
    I: Sparkles,
    left: '88%',
    top: '6%',
    size: 30,
    fill: '#1CC8EE',
    delay: 0.8,
  },
  { I: Star, left: '93%', top: '38%', size: 26, fill: '#FF8FB1', delay: 1.6 },
  {
    I: Sparkles,
    left: '3%',
    top: '46%',
    size: 28,
    fill: '#A66CFF',
    delay: 0.4,
  },
  { I: Star, left: '10%', top: '86%', size: 30, fill: '#58CC02', delay: 1.2 },
  {
    I: Sparkles,
    left: '90%',
    top: '84%',
    size: 34,
    fill: '#FFC53D',
    delay: 2.0,
  },
  { I: Star, left: '48%', top: '2%', size: 22, fill: '#A66CFF', delay: 2.4 },
];
const Decor: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
  >
    {DECOR.map((d, i) => (
      <d.I
        key={i}
        strokeWidth={2.5}
        className="absolute animate-drift text-[#2B2340]"
        style={{
          left: d.left,
          top: d.top,
          width: d.size,
          height: d.size,
          fill: d.fill,
          animationDelay: `${d.delay}s`,
        }}
      />
    ))}
  </div>
);

/* =====================================================================
 * 4. MÀN HÌNH: <LobbyJoin>
 * ===================================================================== */
export interface LobbyJoinPayload {
  pin: string;
  name: string;
  avatar: AvatarConfig;
  sfx: boolean;
}
export interface LobbyJoinProps {
  /** PIN cố định khi người chơi vào bằng link; bỏ trống thì cho nhập */
  pinFromLink?: string;
  quizTitle?: string;
  playersInRoom?: number;
  onJoin?: (p: LobbyJoinPayload) => void;
}

const MATES: { name: string; avatar: AvatarConfig }[] = [
  {
    name: 'Minh Anh',
    avatar: { skin: 'cat', color: '#FF8FB1', accessory: 'bow' },
  },
  {
    name: 'Quốc Việt',
    avatar: { skin: 'bear', color: '#FF9A3D', accessory: 'headset' },
  },
  {
    name: 'Lan Chi',
    avatar: { skin: 'penguin', color: '#4DD0F5', accessory: 'crown' },
  },
  {
    name: 'Tuấn Kiệt',
    avatar: { skin: 'slime', color: '#5EE6C0', accessory: 'shades' },
  },
  {
    name: 'Bảo Ngọc',
    avatar: { skin: 'fox', color: '#FFE14D', accessory: 'wizard' },
  },
];

export const LobbyJoin: React.FC<LobbyJoinProps> = ({
  pinFromLink,
  quizTitle = 'Cây AVL',
  playersInRoom = 12,
  onJoin,
}) => {
  const [pin, setPin] = useState(pinFromLink ?? '');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarConfig>({
    skin: 'cat',
    color: '#FF9A3D',
    accessory: 'wizard',
  });
  const [sfx, setSfx] = useState(true);
  const [rolling, setRolling] = useState(false);
  const [errors, setErrors] = useState<{ pin?: string; name?: string }>({});
  const [shake, setShake] = useState<{ pin: boolean; name: boolean }>({
    pin: false,
    name: false,
  });
  const [joined, setJoined] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  chibiSound.enabled = sfx;
  const locked = pinFromLink !== undefined;
  const set = (patch: Partial<AvatarConfig>) =>
    setAvatar((a) => ({ ...a, ...patch }));

  useEffect(() => {
    setPin(pinFromLink ?? '');
    setErrors({});
  }, [pinFromLink]);
  useEffect(
    () => () => timers.current.forEach((t) => window.clearTimeout(t)),
    [],
  );

  const roll = () => {
    playPop(720);
    setRolling(false);
    requestAnimationFrame(() => setRolling(true));
    timers.current.push(window.setTimeout(() => setRolling(false), 600));
    setAvatar((a) => randomAvatar(a));
  };

  const tryJoin = () => {
    const next: { pin?: string; name?: string } = {};
    if (!locked && !/^\d{6}$/.test(pin)) next.pin = 'Mã PIN gồm đúng 6 số nha.';
    if (name.trim().length === 0)
      next.name = 'Ơ, cậu chưa đặt tên nè! Gõ biệt danh rồi vào sảnh nhé.';
    setErrors(next);
    if (next.pin || next.name) {
      setShake({ pin: false, name: false });
      requestAnimationFrame(() =>
        setShake({ pin: !!next.pin, name: !!next.name }),
      );
      timers.current.push(
        window.setTimeout(() => setShake({ pin: false, name: false }), 600),
      );
      (next.pin ? pinRef.current : nameRef.current)?.focus();
      playPop(300);
      return;
    }
    setJoined(true);
    onJoin?.({ pin, name: name.trim(), avatar, sfx });
  };

  const stageBg = mix(avatar.color, '#ffffff', 0.7);
  const shown = name.trim() || 'Tên của bạn';

  return (
    <div
      className="relative min-h-full overflow-hidden bg-[#FFF8E7] font-chibi text-[#2B2340]"
      style={{
        backgroundImage: 'radial-gradient(#F1E7CC 2px, transparent 2px)',
        backgroundSize: '26px 26px',
      }}
    >
      <Decor />
      <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 pb-12 pt-6 sm:px-6">
        {/* Bảng tên treo: hai dây + banner nghiêng nhẹ */}
        <div aria-hidden="true" className="flex w-40 justify-between px-6">
          <span className="h-8 w-[5px] rounded-full bg-[#2B2340]" />
          <span className="h-8 w-[5px] rounded-full bg-[#2B2340]" />
        </div>
        <h1 className="relative z-20 -mb-7 -rotate-2 rounded-2xl border-[3px] border-[#2B2340] bg-[#FFC53D] px-8 py-2 text-center font-display text-2xl font-bold tracking-wide shadow-[0_5px_0_0_#D98E00,0_5px_0_3px_#2B2340] sm:text-3xl">
          {joined ? 'Đã vào sảnh!' : 'Vào phòng chơi'}
        </h1>

        {/* Bảng sảnh chờ */}
        <section className="relative w-full rounded-3xl border-[3px] border-[#2B2340] bg-[#F3EBFF] px-4 pb-6 pt-12 shadow-[0_8px_0_0_#CBB8F2,0_8px_0_3px_#2B2340] sm:px-8">
          <p className="mb-5 text-center text-sm font-bold text-[#6E6890]">
            Quiz{' '}
            <span className="font-extrabold text-[#2B2340]">{quizTitle}</span> ·{' '}
            <span className="tabular-nums">
              {joined ? playersInRoom + 1 : playersInRoom}
            </span>{' '}
            bạn đang trong sảnh
          </p>

          {joined ? (
            /* ---------- Đã vào sảnh ---------- */
            <div className="flex flex-col items-center gap-5">
              <div
                className="flex flex-col items-center gap-1 rounded-3xl border-[3px] border-[#2B2340] px-10 pb-4 pt-6"
                style={{ background: stageBg }}
              >
                <Avatar {...avatar} size={200} bounce />
                <span
                  aria-hidden="true"
                  className="-mt-2 h-3 w-24 rounded-full bg-[#2B2340]/20 animate-shadow"
                />
                <span className="mt-3 rounded-full border-[3px] border-[#2B2340] bg-white px-5 py-1 font-display text-xl font-bold shadow-[0_3px_0_0_#CFCBE0]">
                  {shown}
                </span>
              </div>
              <p role="status" className="text-center text-lg font-extrabold">
                Chờ cô bắt đầu nhé! Giữ màn hình này mở.
              </p>
              <ul
                className="flex flex-wrap justify-center gap-3"
                aria-label="Các bạn khác trong sảnh"
              >
                {MATES.map((m) => (
                  <li
                    key={m.name}
                    className="flex w-20 flex-col items-center gap-1"
                  >
                    <span className="rounded-2xl border-[3px] border-[#2B2340] bg-white p-1 shadow-[0_3px_0_0_#CFCBE0]">
                      <Avatar {...m.avatar} crop="head" size={52} />
                    </span>
                    <span className="max-w-full truncate text-xs font-extrabold">
                      {m.name}
                    </span>
                  </li>
                ))}
              </ul>
              <ChibiButton
                variant="neutral"
                leftIcon={<ArrowLeft />}
                onClick={() => setJoined(false)}
              >
                Sửa nhân vật
              </ChibiButton>
            </div>
          ) : (
            /* ---------- Form + tùy biến ---------- */
            <div className="flex flex-col gap-6">
              <div className="grid gap-6 md:grid-cols-[300px_1fr]">
                {/* Màn chiếu nhân vật */}
                <div
                  className="relative flex flex-col items-center justify-end gap-1 rounded-3xl border-[3px] border-[#2B2340] px-4 pb-4 pt-10 md:self-start"
                  style={{
                    background: stageBg,
                    transition: 'background-color .2s',
                  }}
                >
                  <div className="absolute right-3 top-3">
                    <ChibiButton
                      size="icon"
                      variant="purple"
                      aria-label="Xúc xắc ngẫu nhiên"
                      title="Xúc xắc ngẫu nhiên"
                      onClick={roll}
                    >
                      <Dices className={rolling ? 'animate-roll' : ''} />
                    </ChibiButton>
                  </div>
                  <Avatar {...avatar} size={210} bounce />
                  <span
                    aria-hidden="true"
                    className="-mt-1 h-3 w-24 rounded-full bg-[#2B2340]/20 animate-shadow"
                  />
                  <span className="mt-3 max-w-full truncate rounded-full border-[3px] border-[#2B2340] bg-white px-5 py-1 font-display text-xl font-bold shadow-[0_3px_0_0_#CFCBE0]">
                    {shown}
                  </span>
                  <p className="text-xs font-bold text-[#6E6890]">
                    Bấm xúc xắc để đổi nhân vật ngẫu nhiên
                  </p>
                </div>

                {/* Ô nhập + bộ chọn */}
                <div className="flex min-w-0 flex-col gap-5">
                  <ChibiField
                    id="lobby-pin"
                    ref={pinRef}
                    label="Mã PIN phòng"
                    note={
                      locked ? 'Lấy từ link của cô' : '6 số trên màn hình lớp'
                    }
                    icon={<Hash />}
                    iconColor="#1CC8EE"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    placeholder="Ví dụ 482913"
                    value={pin}
                    readOnly={locked}
                    error={errors.pin}
                    shake={shake.pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (errors.pin)
                        setErrors((x) => ({ ...x, pin: undefined }));
                    }}
                  />
                  <ChibiField
                    id="lobby-name"
                    ref={nameRef}
                    label="Biệt danh"
                    note={`${name.length}/16`}
                    icon={<UserRound />}
                    iconColor="#FFC53D"
                    autoComplete="off"
                    maxLength={16}
                    placeholder="Biệt danh siêu ngầu…"
                    value={name}
                    error={errors.name}
                    shake={shake.name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name)
                        setErrors((x) => ({ ...x, name: undefined }));
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && tryJoin()}
                  />

                  <div
                    role="radiogroup"
                    aria-label="Chọn bạn đồng hành"
                    className="flex flex-col gap-2"
                  >
                    <span className="text-sm font-extrabold">
                      Bạn đồng hành
                    </span>
                    <div className="grid grid-cols-5 gap-2">
                      {ANIMALS.map((a) => (
                        <PickTile
                          key={a.id}
                          label={a.label}
                          selected={avatar.skin === a.id}
                          onPick={() => set({ skin: a.id })}
                        >
                          <Avatar
                            skin={a.id}
                            color={avatar.color}
                            accessory="none"
                            crop="head"
                            size={50}
                          />
                        </PickTile>
                      ))}
                    </div>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Chọn màu lông"
                    className="flex flex-col gap-2"
                  >
                    <span className="text-sm font-extrabold">Màu lông</span>
                    <div className="flex flex-wrap gap-3 pb-1">
                      {COLORS.map((c) => (
                        <CandySwatch
                          key={c.hex}
                          hex={c.hex}
                          label={c.label}
                          selected={avatar.color === c.hex}
                          onPick={() => set({ color: c.hex })}
                        />
                      ))}
                    </div>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Chọn phụ kiện"
                    className="flex flex-col gap-2"
                  >
                    <span className="text-sm font-extrabold">Phụ kiện</span>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {ACCESSORIES.map((a) => (
                        <PickTile
                          key={a.id}
                          label={a.label}
                          selected={avatar.accessory === a.id}
                          onPick={() => set({ accessory: a.id })}
                        >
                          <Avatar
                            skin={avatar.skin}
                            color={avatar.color}
                            accessory={a.id}
                            crop="head"
                            size={50}
                          />
                        </PickTile>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Khu vực sẵn sàng */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t-[3px] border-dashed border-[#CBB8F2] pt-5">
                <ChibiSwitch
                  checked={sfx}
                  onChange={setSfx}
                  label="Âm thanh"
                  icon={sfx ? <Volume2 /> : <VolumeX />}
                />
                <div className="w-full sm:w-auto sm:min-w-[300px]">
                  <ChibiButton
                    variant="success"
                    size="lg"
                    fullWidth
                    rightIcon={<Rocket />}
                    onClick={tryJoin}
                  >
                    SẴN SÀNG CHIẾN!
                  </ChibiButton>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

/* =====================================================================
 * 5. DEMO: bật/tắt chế độ "vào bằng link" để thử PIN cố định
 * ===================================================================== */
export default function LobbyJoinDemo() {
  const [viaLink, setViaLink] = useState(false);
  return (
    <div className="min-h-full bg-[#FFF8E7]">
      <LobbyJoin
        key={viaLink ? 'link' : 'manual'}
        pinFromLink={viaLink ? '482913' : undefined}
      />
      <div className="fixed bottom-4 left-4 z-30">
        <ChibiButton
          size="sm"
          variant="info"
          leftIcon={<Hash />}
          onClick={() => setViaLink((v) => !v)}
        >
          {viaLink ? 'Thử nhập PIN tay' : 'Thử vào bằng link'}
        </ChibiButton>
      </div>
    </div>
  );
}
