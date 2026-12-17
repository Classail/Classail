/**
 * ChibiButton — bộ nút phong cách Chibi / Playful 3D-Tactile (prototype cho Classail).
 *
 * Stack: React 18 + TypeScript + Tailwind CSS 3 + lucide-react (strokeWidth 2.5–3).
 * Font: Baloo 2 cho mọi chữ (có subset tiếng Việt; Fredoka thì không). Khai báo trong tailwind.config:
 *   fontFamily: { chibi: ['"Baloo 2"', 'system-ui', 'sans-serif'], display: ['"Baloo 2"', 'system-ui', 'sans-serif'] }
 * Keyframes dùng ở đây (thêm vào tailwind.config → theme.extend):
 *   squish: '0%{transform:translateY(var(--depth)) scale(1.04,.92)} 55%{transform:translateY(-3px) scale(.97,1.05)} 100%{transform:none}'
 *   pop:    '0%{opacity:1;transform:translate(-50%,0) scale(.6)} 100%{opacity:0;transform:translate(-50%,-36px) scale(1.2)}'
 *
 * Ý tưởng kỹ thuật: mỗi nút nhận 4 biến CSS (--face, --shade, --ink, --depth) qua `style`,
 * còn mọi class Tailwind đọc biến đó. Nhờ vậy 5 variant × 4 size chỉ cần một chuỗi class.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Heart,
  Lightbulb,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

/* =====================================================================
 * 1. DESIGN TOKENS
 * ===================================================================== */
export type ChibiVariant =
  'primary' | 'success' | 'danger' | 'info' | 'purple' | 'neutral';
export type ChibiSize = 'sm' | 'md' | 'lg' | 'icon';

/** face = mặt nút, shade = tone tối làm bóng 3D đáy, text = màu chữ trên mặt nút */
export const CHIBI_COLORS: Record<
  ChibiVariant | 'disabled',
  { face: string; shade: string; text: string }
> = {
  primary: { face: '#FFC53D', shade: '#D98E00', text: '#2B2340' }, // vàng chanh → cam
  success: { face: '#58CC02', shade: '#3E9A00', text: '#2B2340' }, // xanh lá
  danger: { face: '#FF5C8A', shade: '#C92A5C', text: '#2B2340' }, // hồng san hô / đỏ
  info: { face: '#1CC8EE', shade: '#0E8FB0', text: '#2B2340' }, // mint / cyan
  purple: { face: '#A66CFF', shade: '#6E3BCC', text: '#2B2340' }, // tím kẹo
  neutral: { face: '#FFFFFF', shade: '#CFCBE0', text: '#2B2340' }, // nút phụ
  disabled: { face: '#E6E3F0', shade: '#B9B4CC', text: '#9A95B0' }, // xám, không nảy
};

/** Viền cartoon dùng chung cho mọi nút */
export const CHIBI_INK = '#2B2340';

/** Độ sâu bóng cứng (px). Cũng chính là khoảng lún translate-y khi :active */
export const CHIBI_DEPTH: Record<ChibiSize, number> = {
  sm: 4,
  md: 6,
  lg: 8,
  icon: 5,
};

/** Màu cố định cho 4 đáp án A–D (chữ cái + màu, không chỉ màu) */
export const CHOICE_VARIANT = {
  A: 'info',
  B: 'purple',
  C: 'primary',
  D: 'success',
} as const;
export type ChoiceLetter = keyof typeof CHOICE_VARIANT;

/* =====================================================================
 * 2. PHẢN HỒI KHI BẤM: tiếng "pop" ảo (WebAudio) + hạt sao bay lên
 * ===================================================================== */
export const chibiSound = { enabled: true };
let audioCtx: AudioContext | null = null;
export function playPop(pitch = 520) {
  if (!chibiSound.enabled) return;
  try {
    audioCtx =
      audioCtx ??
      new (window.AudioContext || (window as any).webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(pitch, audioCtx.currentTime);
    o.frequency.exponentialRampToValueAtTime(
      pitch * 1.6,
      audioCtx.currentTime + 0.06,
    );
    g.gain.setValueAtTime(0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.12);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.13);
  } catch {
    /* trình duyệt chặn audio: bỏ qua, vẫn còn phản hồi hình ảnh */
  }
}

/** Hook: trả về [class squish, hạt sao, hàm kích hoạt] để mọi loại nút dùng chung */
function useBounce(pitch: number) {
  const [squish, setSquish] = useState(false);
  const [pops, setPops] = useState<number[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const fire = useCallback(() => {
    playPop(pitch);
    setSquish(false);
    // restart animation ở frame kế tiếp để bấm liên tục vẫn nảy
    requestAnimationFrame(() => setSquish(true));
    const id = Date.now();
    setPops((p) => [...p.slice(-3), id]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPops([]), 600);
  }, [pitch]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { squish, pops, fire, clearSquish: () => setSquish(false) };
}

/** Hạt sao bay lên từ nút (chỉ trang trí, aria-hidden) */
const PopBurst: React.FC<{ pops: number[] }> = ({ pops }) => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute left-1/2 top-0 z-20"
  >
    {pops.map((id, i) => (
      <Sparkles
        key={id}
        strokeWidth={3}
        className="absolute animate-pop text-[#FFC53D] drop-shadow-[0_0_0_#2B2340]"
        style={{
          left: `${(i - 1.5) * 18}px`,
          width: 18,
          height: 18,
          animationDelay: `${i * 40}ms`,
        }}
      />
    ))}
  </span>
);

/* =====================================================================
 * 3. <ChibiButton>
 * ===================================================================== */
export interface ChibiButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ChibiVariant;
  size?: ChibiSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  /** huy hiệu nhỏ góc trên phải (sao, số, "MỚI") */
  badge?: React.ReactNode;
  fullWidth?: boolean;
  /** ép trạng thái lún (để trình bày trạng thái active tĩnh) */
  pressed?: boolean;
}

/** Trả về biến CSS cho một variant/size; dùng lại cho nút đáp án và nút tròn */
export function chibiVars(
  variant: ChibiVariant | 'disabled',
  depth: number,
): React.CSSProperties {
  const c = CHIBI_COLORS[variant];
  return {
    '--face': c.face,
    '--shade': c.shade,
    '--text': c.text,
    '--ink': CHIBI_INK,
    '--depth': `${depth}px`,
  } as React.CSSProperties;
}

/**
 * Các class Tailwind quan trọng (đọc từ biến CSS):
 *  - border-[3px] border-[var(--ink)]  → viền cartoon đậm
 *  - shadow-[0_var(--depth)_0_0_var(--shade),0_var(--depth)_0_3px_var(--ink)]
 *        → bóng CỨNG hai lớp: lớp shade (đáy nút) + lớp ink (viền bao quanh đáy) tạo khối 3D đồ chơi
 *  - hover:-translate-y-0.5                      → nhấc nhẹ khi rê chuột
 *  - active:translate-y-[var(--depth)] active:shadow-[0_0_0_0_var(--shade),0_0_0_3px_var(--ink)]
 *        → khi bấm: lún xuống đúng bằng độ sâu bóng và triệt tiêu bóng (cảm giác nút cơ học)
 *  - disabled:… → giữ bóng xám, bỏ mọi transform (không nảy)
 */
export const BASE =
  'relative inline-flex items-center justify-center gap-2 select-none font-chibi font-extrabold tracking-wide ' +
  'border-[3px] border-[var(--ink)] bg-[var(--face)] text-[var(--text)] ' +
  'shadow-[0_var(--depth)_0_0_var(--shade),0_var(--depth)_0_3px_var(--ink)] ' +
  'transition-[transform,box-shadow,filter] duration-100 ease-out will-change-transform ' +
  'hover:-translate-y-0.5 hover:brightness-105 ' +
  'active:translate-y-[var(--depth)] active:shadow-[0_0_0_0_var(--shade),0_0_0_3px_var(--ink)] active:brightness-95 ' +
  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--shade)] focus-visible:ring-offset-2 ' +
  'disabled:cursor-not-allowed disabled:translate-y-0 disabled:brightness-100 ' +
  'disabled:shadow-[0_var(--depth)_0_0_var(--shade),0_var(--depth)_0_3px_var(--ink)]';

/** Trạng thái lún tĩnh (prop pressed) dùng cùng class với :active */
export const PRESSED =
  'translate-y-[var(--depth)] shadow-[0_0_0_0_var(--shade),0_0_0_3px_var(--ink)] brightness-95';

const SIZE: Record<ChibiSize, string> = {
  sm: 'h-10 px-4 text-sm rounded-xl [&_svg]:h-4 [&_svg]:w-4',
  md: 'h-12 px-5 text-base rounded-2xl [&_svg]:h-5 [&_svg]:w-5',
  lg: 'h-14 px-7 text-lg rounded-3xl [&_svg]:h-6 [&_svg]:w-6',
  icon: 'h-12 w-12 p-0 rounded-2xl [&_svg]:h-6 [&_svg]:w-6',
};

export const ChibiButton: React.FC<ChibiButtonProps> = ({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  badge,
  fullWidth,
  pressed,
  disabled,
  className = '',
  children,
  onClick,
  ...rest
}) => {
  const { squish, pops, fire } = useBounce(
    variant === 'danger' ? 380 : variant === 'success' ? 640 : 520,
  );
  return (
    <button
      type="button"
      disabled={disabled}
      style={chibiVars(disabled ? 'disabled' : variant, CHIBI_DEPTH[size])}
      className={[
        BASE,
        SIZE[size],
        pressed ? PRESSED : '',
        squish ? 'animate-squish' : '',
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      onClick={(e) => {
        fire();
        onClick?.(e);
      }}
      {...rest}
    >
      {leftIcon && (
        <span className="inline-flex [&_svg]:stroke-[2.75]">{leftIcon}</span>
      )}
      {children && <span className="leading-none">{children}</span>}
      {rightIcon && (
        <span className="inline-flex [&_svg]:stroke-[2.75]">{rightIcon}</span>
      )}
      {badge && (
        <span className="absolute -right-2 -top-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[var(--ink)] bg-white px-1.5 font-chibi text-[11px] font-black text-[#2B2340] shadow-[0_2px_0_0_#CFCBE0] [&_svg]:h-3 [&_svg]:w-3 [&_svg]:fill-[#FFC53D] [&_svg]:text-[#D98E00]">
          {badge}
        </span>
      )}
      <PopBurst pops={pops} />
    </button>
  );
};

/* =====================================================================
 * 4. <QuizOptionButton> — nút đáp án A/B/C/D dạng card ngang
 * ===================================================================== */
export type QuizOptionState =
  'idle' | 'selected' | 'correct' | 'wrong' | 'locked';
export interface QuizOptionButtonProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  letter: ChoiceLetter;
  state?: QuizOptionState;
  children: React.ReactNode;
}

export const QuizOptionButton: React.FC<QuizOptionButtonProps> = ({
  letter,
  state = 'idle',
  children,
  className = '',
  onClick,
  ...rest
}) => {
  const choice = CHOICE_VARIANT[letter];
  const { squish, pops, fire } = useBounce(440 + 'ABCD'.indexOf(letter) * 90);
  const locked = state === 'locked';
  // Mặt card: trắng khi chưa chọn; khi chọn → tint màu đáp án; đúng/sai → xanh/hồng
  const cardVariant: ChibiVariant | 'disabled' = locked
    ? 'disabled'
    : state === 'correct'
      ? 'success'
      : state === 'wrong'
        ? 'danger'
        : state === 'selected'
          ? choice
          : 'neutral';
  const vars = chibiVars(cardVariant, 6);
  // Card chọn/đúng/sai: nền tint nhạt (mix 18% màu + trắng) để chữ đen vẫn đọc được
  if (state === 'selected' || state === 'correct' || state === 'wrong') {
    (vars as any)['--face'] =
      `color-mix(in srgb, ${CHIBI_COLORS[cardVariant].face} 22%, white)`;
    (vars as any)['--text'] = CHIBI_INK;
  }
  const badgeVars = chibiVars(
    locked
      ? 'disabled'
      : state === 'correct'
        ? 'success'
        : state === 'wrong'
          ? 'danger'
          : choice,
    3,
  );
  return (
    <button
      type="button"
      disabled={locked}
      aria-pressed={state === 'selected'}
      style={vars}
      className={[
        BASE,
        'w-full min-h-16 justify-start rounded-3xl px-4 py-3 text-left text-base sm:text-lg',
        squish ? 'animate-squish' : '',
        className,
      ].join(' ')}
      onClick={(e) => {
        fire();
        onClick?.(e);
      }}
      {...rest}
    >
      {/* Badge chữ cái tròn chibi, có bóng cứng riêng 3px */}
      <span
        style={badgeVars}
        className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-full border-[3px] border-[var(--ink)] bg-[var(--face)] font-display text-xl font-bold text-[var(--text)] shadow-[0_3px_0_0_var(--shade),0_3px_0_3px_var(--ink)]"
      >
        {letter}
      </span>
      <span className="min-w-0 flex-1 leading-snug">{children}</span>
      {state === 'correct' && (
        <Check strokeWidth={3} className="h-7 w-7 flex-none text-[#3E9A00]" />
      )}
      {state === 'wrong' && (
        <X strokeWidth={3} className="h-7 w-7 flex-none text-[#C92A5C]" />
      )}
      <PopBurst pops={pops} />
    </button>
  );
};

/* =====================================================================
 * 5. <FloatingButton> — nút tròn nhỏ: pause, mute, hint
 * ===================================================================== */
export interface FloatingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ChibiVariant;
  /** tên cho screen reader, bắt buộc vì nút chỉ có icon */
  label: string;
  size?: 'sm' | 'md';
}

export const FloatingButton: React.FC<FloatingButtonProps> = ({
  variant = 'neutral',
  label,
  size = 'md',
  disabled,
  className = '',
  children,
  onClick,
  ...rest
}) => {
  const { squish, pops, fire } = useBounce(700);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      style={chibiVars(disabled ? 'disabled' : variant, 5)}
      className={[
        BASE,
        'rounded-full p-0',
        size === 'sm'
          ? 'h-11 w-11 [&_svg]:h-5 [&_svg]:w-5'
          : 'h-14 w-14 [&_svg]:h-7 [&_svg]:w-7',
        '[&_svg]:stroke-[2.75]',
        squish ? 'animate-squish' : '',
        className,
      ].join(' ')}
      onClick={(e) => {
        fire();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
      <PopBurst pops={pops} />
    </button>
  );
};

/* =====================================================================
 * 6. SHOWCASE — màn demo: bấm thử để xem nảy + nghe pop
 * ===================================================================== */
const QUESTION = 'Trong cây AVL, hệ số cân bằng của một nút được tính bằng…';
const OPTIONS: { letter: ChoiceLetter; text: string }[] = [
  { letter: 'A', text: 'Chiều cao cây con trái trừ chiều cao cây con phải' },
  { letter: 'B', text: 'Chiều cao cây con phải trừ chiều cao cây con trái' },
  { letter: 'C', text: 'Số nút cây con trái trừ số nút cây con phải' },
  { letter: 'D', text: 'Tổng chiều cao hai cây con' },
];
const CORRECT: ChoiceLetter = 'A';

const Section: React.FC<{
  title: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ title, hint, children }) => (
  <section className="flex flex-col gap-4">
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--c-head)]">
        {title}
      </h2>
      {hint && (
        <p className="font-chibi text-sm font-semibold text-[var(--c-muted)]">
          {hint}
        </p>
      )}
    </div>
    {children}
  </section>
);

export default function ChibiShowcase() {
  const [dark, setDark] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches,
  );
  const [sound, setSound] = useState(true);
  const [paused, setPaused] = useState(false);
  const [presses, setPresses] = useState(0);
  const [picked, setPicked] = useState<ChoiceLetter | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hearts, setHearts] = useState(3);
  chibiSound.enabled = sound;
  const count = () => setPresses((n) => n + 1);

  const optionState = (l: ChoiceLetter): QuizOptionState => {
    if (!revealed) return picked === l ? 'selected' : 'idle';
    if (l === CORRECT) return 'correct';
    if (l === picked) return 'wrong';
    return 'locked';
  };

  const theme = dark
    ? ({
        '--c-bg': '#1E1B33',
        '--c-panel': '#2A2645',
        '--c-head': '#FFFFFF',
        '--c-muted': '#B9B4D6',
        '--c-dots': '#3A3560',
      } as React.CSSProperties)
    : ({
        '--c-bg': '#FFF8E7',
        '--c-panel': '#FFFFFF',
        '--c-head': '#2B2340',
        '--c-muted': '#6E6890',
        '--c-dots': '#F1E7CC',
      } as React.CSSProperties);

  return (
    <div
      style={{
        ...theme,
        backgroundImage: 'radial-gradient(var(--c-dots) 2px, transparent 2px)',
        backgroundSize: '26px 26px',
      }}
      className="min-h-full bg-[var(--c-bg)] font-chibi text-[var(--c-head)] transition-colors"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8 sm:px-6">
        {/* Thanh đầu: tiêu đề + nút tròn nổi */}
        <header className="flex flex-wrap items-center gap-4">
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="font-display text-4xl font-bold tracking-wide">
              Chibi Buttons
            </h1>
            <p className="text-sm font-semibold text-[var(--c-muted)]">
              Bấm thử bất kỳ nút nào: nảy, lún và kêu pop. Đã bấm{' '}
              <span className="tabular-nums text-[var(--c-head)]">
                {presses}
              </span>{' '}
              lần.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <FloatingButton
              label={sound ? 'Tắt âm' : 'Bật âm'}
              variant="info"
              onClick={() => {
                setSound((s) => !s);
                count();
              }}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </FloatingButton>
            <FloatingButton
              label={paused ? 'Tiếp tục' : 'Tạm dừng'}
              variant="purple"
              onClick={() => {
                setPaused((p) => !p);
                count();
              }}
            >
              {paused ? <Play /> : <Pause />}
            </FloatingButton>
            <FloatingButton label="Gợi ý" variant="primary" onClick={count}>
              <Lightbulb />
            </FloatingButton>
            <FloatingButton
              label={dark ? 'Nền sáng' : 'Nền tối'}
              variant="neutral"
              size="sm"
              onClick={() => {
                setDark((d) => !d);
                count();
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </FloatingButton>
          </div>
        </header>

        <Section
          title="Biến thể màu"
          hint="primary · success · danger · info · purple · neutral"
        >
          <div className="flex flex-wrap gap-4">
            <ChibiButton variant="primary" onClick={count} leftIcon={<Zap />}>
              Bắt đầu
            </ChibiButton>
            <ChibiButton variant="success" onClick={count} leftIcon={<Check />}>
              Kiểm tra
            </ChibiButton>
            <ChibiButton variant="danger" onClick={count} leftIcon={<X />}>
              Bỏ qua
            </ChibiButton>
            <ChibiButton
              variant="info"
              onClick={count}
              rightIcon={<ChevronRight />}
            >
              Tiếp theo
            </ChibiButton>
            <ChibiButton
              variant="purple"
              onClick={count}
              leftIcon={<Sparkles />}
            >
              Thưởng
            </ChibiButton>
            <ChibiButton variant="neutral" onClick={count}>
              Để sau
            </ChibiButton>
          </div>
        </Section>

        <Section
          title="Kích thước"
          hint="sm 40px · md 48px · lg 56px · icon 48px — bóng sâu dần 4 / 6 / 8 / 5px"
        >
          <div className="flex flex-wrap items-end gap-4">
            <ChibiButton size="sm" onClick={count}>
              Nhỏ
            </ChibiButton>
            <ChibiButton size="md" onClick={count}>
              Vừa
            </ChibiButton>
            <ChibiButton size="lg" onClick={count} rightIcon={<ChevronRight />}>
              Lớn
            </ChibiButton>
            <ChibiButton
              size="icon"
              variant="danger"
              aria-label="Yêu thích"
              onClick={() => {
                setHearts((h) => Math.max(0, h - 1));
                count();
              }}
            >
              <Heart />
            </ChibiButton>
            <ChibiButton
              size="icon"
              variant="info"
              aria-label="Làm lại"
              onClick={() => {
                setHearts(3);
                count();
              }}
            >
              <RotateCcw />
            </ChibiButton>
            <span className="self-center text-sm font-bold text-[var(--c-muted)]">
              Tim còn:{' '}
              <span className="tabular-nums text-[var(--c-head)]">
                {hearts}
              </span>
            </span>
          </div>
        </Section>

        <Section
          title="Trạng thái"
          hint="normal · hover (rê chuột) · active (giữ chuột, hoặc ép bằng pressed) · disabled"
        >
          <div className="flex flex-wrap items-end gap-6">
            <div className="flex flex-col items-center gap-4">
              <ChibiButton variant="success" onClick={count}>
                Normal
              </ChibiButton>
              <span className="text-xs font-bold text-[var(--c-muted)]">
                normal
              </span>
            </div>
            <div className="flex flex-col items-center gap-4">
              <ChibiButton
                variant="success"
                className="-translate-y-0.5 brightness-105"
                onClick={count}
              >
                Hover
              </ChibiButton>
              <span className="text-xs font-bold text-[var(--c-muted)]">
                hover
              </span>
            </div>
            <div className="flex flex-col items-center gap-4">
              <ChibiButton variant="success" pressed onClick={count}>
                Active
              </ChibiButton>
              <span className="text-xs font-bold text-[var(--c-muted)]">
                active (lún {CHIBI_DEPTH.md}px)
              </span>
            </div>
            <div className="flex flex-col items-center gap-4">
              <ChibiButton variant="success" disabled>
                Disabled
              </ChibiButton>
              <span className="text-xs font-bold text-[var(--c-muted)]">
                disabled
              </span>
            </div>
          </div>
        </Section>

        <Section
          title="Icon và huy hiệu"
          hint="slot leftIcon / rightIcon / badge"
        >
          <div className="flex flex-wrap gap-5">
            <ChibiButton
              variant="primary"
              badge={<Star />}
              onClick={count}
              leftIcon={<Star />}
            >
              Nhiệm vụ ngày
            </ChibiButton>
            <ChibiButton
              variant="purple"
              badge="3"
              onClick={count}
              leftIcon={<Sparkles />}
            >
              Phần thưởng
            </ChibiButton>
            <ChibiButton
              variant="info"
              badge="MỚI"
              size="lg"
              onClick={count}
              rightIcon={<ChevronRight />}
            >
              Chế độ thi đấu
            </ChibiButton>
          </div>
        </Section>

        <Section
          title="Nút đáp án"
          hint="card ngang, chữ cái A–D trong badge tròn; chọn rồi bấm Kiểm tra"
        >
          <div className="rounded-3xl border-[3px] border-[#2B2340] bg-[var(--c-panel)] p-4 shadow-[0_6px_0_0_#CFCBE0,0_6px_0_3px_#2B2340] sm:p-6">
            <p className="mb-4 font-display text-xl font-semibold leading-snug sm:text-2xl">
              {QUESTION}
            </p>
            <div className="flex flex-col gap-4">
              {OPTIONS.map((o) => (
                <QuizOptionButton
                  key={o.letter}
                  letter={o.letter}
                  state={optionState(o.letter)}
                  onClick={() => {
                    if (!revealed) setPicked(o.letter);
                    count();
                  }}
                >
                  {o.text}
                </QuizOptionButton>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <ChibiButton
                variant="success"
                size="lg"
                disabled={!picked || revealed}
                onClick={() => {
                  setRevealed(true);
                  count();
                }}
                leftIcon={<Check />}
              >
                Kiểm tra
              </ChibiButton>
              <ChibiButton
                variant="neutral"
                onClick={() => {
                  setPicked(null);
                  setRevealed(false);
                  count();
                }}
                leftIcon={<RotateCcw />}
              >
                Làm lại
              </ChibiButton>
              {revealed && (
                <span
                  className={`font-display text-lg font-bold ${picked === CORRECT ? 'text-[#58CC02]' : 'text-[#FF5C8A]'}`}
                >
                  {picked === CORRECT
                    ? 'Chính xác! +10'
                    : 'Chưa đúng, đáp án là A'}
                </span>
              )}
            </div>
          </div>
        </Section>

        <Section
          title="Nút tròn nổi"
          hint="pause · mute · hint — 56px, bóng 5px, rounded-full"
        >
          <div className="flex flex-wrap items-center gap-4">
            <FloatingButton label="Tạm dừng" variant="purple" onClick={count}>
              <Pause />
            </FloatingButton>
            <FloatingButton label="Tắt âm" variant="info" onClick={count}>
              <VolumeX />
            </FloatingButton>
            <FloatingButton label="Gợi ý" variant="primary" onClick={count}>
              <Lightbulb />
            </FloatingButton>
            <FloatingButton
              label="Thích"
              variant="danger"
              size="sm"
              onClick={count}
            >
              <Heart />
            </FloatingButton>
            <FloatingButton label="Đã khoá" variant="info" disabled>
              <Lightbulb />
            </FloatingButton>
          </div>
        </Section>

        <footer className="text-xs font-semibold text-[var(--c-muted)]">
          Prototype phong cách chibi cho Classail · React + Tailwind +
          lucide-react · Font Baloo 2. Cùng công thức viền và bóng cứng với
          canvas Design v2 (DESIGN.md §3b).
        </footer>
      </div>
    </div>
  );
}
