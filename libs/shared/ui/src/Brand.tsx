/**
 * Thương hiệu Classail (canvas Aquora Design, trang Thương hiệu, artboard `Logo-New-0912` hướng A, chốt 09/12/2026).
 *
 * - Logo thuyền gấp phẳng (`BoatMark`): ô 64 × 64 bo góc 15 màu #0B5471, không viền, không bóng; thuyền dựng từ tam giác
 *   (buồm) và hình thang (thân), mỗi hình tách đôi ở x = 32 thành nửa trắng và nửa xanh nhạt; sóng là sáu nửa vòng
 *   tròn bán kính 3. Dưới 32px bỏ sóng, thuyền dịch xuống cho cân giữa ô. Trên nền tối có viền trong 1,5px (token
 *   `--brand-logo-edge` trong `styles/tokens.css`, nền sáng là `transparent`).
 * - Chữ "Classail" (`Wordmark`): gõ Be Vietnam Pro 700, cách chữ −0.02em; màu `--brand-word-ink` (#043042 nền sáng,
 *   #F6F0E7 nền tối và sân khấu).
 * - Ô + chữ (`BrandLockup`): chữ bằng ô / 1,5, ô cách chữ 0,42em, giữa chữ hoa canh giữa ô.
 *
 * Hình chép từ tệp gốc trong `apps/web/public/brand/` (logo-boat*.svg, lockup*.svg). Màu ô và thuyền cố định ở mọi
 * theme để logo giống nhau ở mọi nơi.
 */

/**
 * Thuyền gấp phẳng (lưới 64), dùng chung cho logo, dải sóng (`WaveBand`) và hình vẽ tay (`Illustrations.tsx`). Mỗi
 * hình vẽ cả khối bằng màu nửa phải rồi phủ nửa trái lên trên, để chỗ ghép ở x = 32 không lộ khe khi thuyền nghiêng.
 */
export const FLAT_BOAT = {
  sail: '32,11 44,33 20,33',
  sailLeft: '32,11 32,33 20,33',
  hull: '9,37 55,37 47,48 17,48',
  hullLeft: '9,37 32,37 32,48 17,48',
} as const;

/** Sóng của logo: sáu nửa vòng tròn bán kính 3, từ x = 14 đến x = 50 ở y = 55. */
const MARK_WAVE =
  'M14 55 a3 3 0 0 0 6 0 a3 3 0 0 1 6 0 a3 3 0 0 0 6 0 a3 3 0 0 1 6 0 a3 3 0 0 0 6 0 a3 3 0 0 1 6 0';

const SEA_DEEP = '#0B5471';
const SAIL_SHADE = '#7FE0F5';
const HULL_SHADE = '#CDEFF8';
const WHITE = '#FFFFFF';

/** Thuyền gấp phẳng màu của logo: nửa trái trắng, buồm phải #7FE0F5, thân phải #CDEFF8. */
function Boat() {
  return (
    <>
      <polygon points={FLAT_BOAT.sail} fill={SAIL_SHADE} />
      <polygon points={FLAT_BOAT.sailLeft} fill={WHITE} />
      <polygon points={FLAT_BOAT.hull} fill={HULL_SHADE} />
      <polygon points={FLAT_BOAT.hullLeft} fill={WHITE} />
    </>
  );
}

/**
 * Logo thuyền gấp phẳng. Từ 32px vẽ bản có sóng (thuyền dịch lên 2,5); dưới 32px vẽ bản nhỏ không sóng (thuyền dịch
 * xuống 2,5).
 */
export function BoatMark({
  size = 36,
  label,
}: {
  size?: number;
  /** Có nhãn thì logo mang nghĩa (role="img"); không có thì là trang trí, đi kèm chữ "Classail". */
  label?: string;
}) {
  const small = size < 32;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={{ flex: 'none', display: 'block' }}
    >
      <rect width={64} height={64} rx={15} fill={SEA_DEEP} />
      <rect
        x={0.75}
        y={0.75}
        width={62.5}
        height={62.5}
        rx={14.25}
        fill="none"
        strokeWidth={1.5}
        style={{ stroke: 'var(--brand-logo-edge, transparent)' }}
      />
      <g transform={small ? 'translate(0 2.5)' : 'translate(0 -2.5)'}>
        <Boat />
        {!small && (
          <path
            d={MARK_WAVE}
            fill="none"
            stroke={SAIL_SHADE}
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}
      </g>
    </svg>
  );
}

/**
 * Thuyền gấp phẳng trôi trên dải sóng (ui/WaveBand.tsx): thuyền của logo, không ô, không sóng. Luôn là trang trí
 * (aria-hidden); màu cố định ở mọi theme.
 */
export function PaperBoat({
  size = 84,
  style,
}: {
  size?: number;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden
      focusable="false"
      style={{ flex: 'none', display: 'block', ...style }}
    >
      <Boat />
    </svg>
  );
}

/**
 * Chữ "Classail" gõ Be Vietnam Pro 700, cách chữ −0.02em, cao dòng bằng cỡ chữ (với số đo của phông, giữa chữ hoa nằm
 * đúng giữa dòng nên canh giữa theo ô logo được). `size` là cỡ chữ (px). Là chữ thật nên trình đọc màn hình đọc
 * "Classail"; `translate="no"` để công cụ dịch trang không dịch tên.
 */
export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span
      translate="no"
      style={{
        flex: 'none',
        fontFamily: "var(--font, 'Be Vietnam Pro', system-ui, sans-serif)",
        fontSize: size,
        lineHeight: 1,
        fontWeight: 700,
        letterSpacing: '-0.02em',
        whiteSpace: 'nowrap',
        color: 'var(--brand-word-ink, #043042)',
      }}
    >
      Classail
    </span>
  );
}

/** Cỡ chữ "Classail" đi cùng ô logo cỡ `size`: ô cao bằng 1,5 lần cỡ chữ (ô 36 với chữ 24, ô 32 với chữ 21). */
function wordmarkSizeFor(size: number) {
  return Math.round(size / 1.5);
}

/**
 * Ô logo + chữ "Classail" (lockup) ở đầu trang, trang chủ, trang lỗi, admin: chữ bằng ô / 1,5, ô cách chữ 0,42em
 * (10px ở cỡ 24), giữa chữ hoa canh giữa ô. `size` là cỡ ô (px).
 */
export function BrandLockup({ size = 36 }: { size?: number }) {
  const text = wordmarkSizeFor(size);
  return (
    <span
      style={{
        display: 'inline-flex',
        flex: 'none',
        alignItems: 'center',
        gap: Math.round(text * 0.42),
      }}
    >
      <BoatMark size={size} />
      <Wordmark size={text} />
    </span>
  );
}
