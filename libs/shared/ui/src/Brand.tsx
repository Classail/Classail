/**
 * Thương hiệu Classail (canvas Aquora Design bản 188, trang Thương hiệu, artboard `Logo-Sail-2312` hướng B "Buồm bốn
 * ô", chốt 23/12/2026; thay logo thuyền gấp phẳng 09/12).
 *
 * - Logo buồm bốn ô (`BoatMark`): ô 64 × 64 bo góc 15 màu #0B5471, không viền, không bóng. Buồm là phần tư hình tròn
 *   tâm (20, 38) bán kính 28, hai khe rộng 2 chia thành bốn ô như lưới bốn đáp án Phòng Live (trên trái, dưới phải
 *   trắng; trên phải, dưới trái #7FE0F5). Thân hình thang trắng. Không sóng. Dưới 32px buồm liền khối trắng. Trên nền
 *   tối có viền trong 1,5px (token `--brand-logo-edge` trong `styles/tokens.css`, nền sáng là `transparent`).
 * - Chữ "Classail" (`Wordmark`): gõ Be Vietnam Pro 700, cách chữ −0.02em; màu `--brand-word-ink` (#043042 nền sáng,
 *   #F6F0E7 nền tối và sân khấu). Chấm chữ i là buồm phần tư nhỏ cùng dáng logo.
 * - Ô + chữ (`BrandLockup`): chữ bằng ô / 1,5, ô cách chữ 0,42em, giữa chữ hoa canh giữa ô.
 *
 * Hình chép từ tệp gốc trong `apps/web/public/brand/` (logo-boat*.svg, lockup*.svg). Màu ô và buồm cố định ở mọi theme
 * để logo giống nhau ở mọi nơi.
 */

/**
 * Thuyền gấp phẳng (lưới 64) của logo 09/12, nay chỉ dùng cho dải sóng (`WaveBand`, qua `PaperBoat`) và hai hình
 * minh hoạ `IllPaperBoat`, `IllBoatAshore` (`Illustrations.tsx`); logo đã đổi sang buồm bốn ô ngày 23/12. Mỗi hình vẽ
 * cả khối bằng màu nửa phải rồi phủ nửa trái lên trên, để chỗ ghép ở x = 32 không lộ khe khi thuyền nghiêng.
 */
export const FLAT_BOAT = {
  sail: '32,11 44,33 20,33',
  sailLeft: '32,11 32,33 20,33',
  hull: '9,37 55,37 47,48 17,48',
  hullLeft: '9,37 32,37 32,48 17,48',
} as const;

/**
 * Buồm bốn ô của logo (lưới 64): phần tư hình tròn tâm (20, 38) bán kính 28 (cột buồm là cạnh x = 20, chân buồm ở
 * y = 38), hai khe rộng 2 (x 33–35, y 23–25) chia thành bốn ô như lưới đáp án Phòng Live.
 */
export const SAIL_QUARTERS = {
  topLeft: 'M20 23V10A28 28 0 0 1 33 13.2V23Z',
  topRight: 'M35 23V14.36A28 28 0 0 1 43.64 23Z',
  bottomLeft: 'M20 25H33V38H20Z',
  bottomRight: 'M35 38V25H44.8A28 28 0 0 1 48 38Z',
} as const;

/** Buồm liền khối của bản nhỏ (dưới 32px): cùng phần tư hình tròn, không khe. */
export const SAIL_SOLID = 'M20 38V10A28 28 0 0 1 48 38Z';

/** Thân thuyền của logo: hình thang dưới buồm, khe 4 với chân buồm. */
export const SAIL_HULL = '11,42 53,42 45,52 19,52';

const SEA_DEEP = '#0B5471';
const SAIL_SHADE = '#7FE0F5';
const HULL_SHADE = '#CDEFF8';
const WHITE = '#FFFFFF';

/** Thuyền gấp phẳng màu của logo 09/12: nửa trái trắng, buồm phải #7FE0F5, thân phải #CDEFF8. */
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
 * Logo buồm bốn ô. Từ 32px vẽ buồm bốn ô (trên trái, dưới phải trắng; trên phải, dưới trái #7FE0F5); dưới 32px vẽ bản
 * nhỏ, buồm liền khối trắng cho khỏi nhoè ở favicon 16, 24. Thân trắng ở cả hai bản, thuyền không dịch.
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
      data-variant={small ? 'small' : 'regular'}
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
      {small ? (
        <path d={SAIL_SOLID} fill={WHITE} />
      ) : (
        <>
          <path d={SAIL_QUARTERS.topLeft} fill={WHITE} />
          <path d={SAIL_QUARTERS.topRight} fill={SAIL_SHADE} />
          <path d={SAIL_QUARTERS.bottomLeft} fill={SAIL_SHADE} />
          <path d={SAIL_QUARTERS.bottomRight} fill={WHITE} />
        </>
      )}
      <polygon points={SAIL_HULL} fill={WHITE} />
    </svg>
  );
}

/**
 * Thuyền gấp phẳng trôi trên dải sóng (ui/WaveBand.tsx): thuyền của logo 09/12, không ô, không sóng (chưa đổi theo
 * logo buồm bốn ô). Luôn là trang trí (aria-hidden); màu cố định ở mọi theme.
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

/** Ẩn khỏi mắt nhưng trình đọc màn hình vẫn đọc (kiểu `sr-only`, viết sẵn để web và admin không phụ thuộc lớp CSS). */
const VISUALLY_HIDDEN: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/**
 * Chữ "Classail" gõ Be Vietnam Pro 700, cách chữ −0.02em, cao dòng bằng cỡ chữ (với số đo của phông, giữa chữ hoa nằm
 * đúng giữa dòng nên canh giữa theo ô logo được). `size` là cỡ chữ (px).
 *
 * Chấm chữ i là buồm phần tư cùng dáng logo, màu chữ: gõ chữ ı (không chấm) rồi đặt buồm rộng 0,1875em, mép trái lệch
 * 0,075em so với gốc chữ ı, đỉnh cách đỉnh hộp chữ 0,2105em (đáy buồm cách chân chữ 0,602em). Phần nhìn thấy để
 * `aria-hidden` và không chọn được; trình đọc màn hình đọc chữ ẩn "Classail", không đọc chữ ı. `translate="no"` để
 * công cụ dịch trang không dịch tên.
 */
export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span
      translate="no"
      data-wordmark=""
      style={{
        position: 'relative',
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
      <span aria-hidden style={{ userSelect: 'none' }}>
        Classa
        <span style={{ position: 'relative' }}>
          {'\u0131'}
          <span
            data-sail-dot=""
            style={{
              position: 'absolute',
              left: '0.075em',
              top: '0.2105em',
              width: '0.1875em',
              height: '0.1875em',
              background: 'currentColor',
              borderTopRightRadius: '100%',
            }}
          />
        </span>
        l
      </span>
      <span style={VISUALLY_HIDDEN}>Classail</span>
    </span>
  );
}

/** Cỡ chữ "Classail" đi cùng ô logo cỡ `size`: ô cao bằng 1,5 lần cỡ chữ (ô 36 với chữ 24, ô 32 với chữ 21). */
function wordmarkSizeFor(size: number) {
  return Math.round(size / 1.5);
}

/**
 * Ô logo + chữ "Classail" (lockup) ở đầu trang, trang chủ, trang lỗi, admin: chữ bằng ô / 1,5, ô cách chữ 0,42em
 * (10px ở cỡ 24), giữa chữ hoa canh giữa ô. `size` là cỡ ô (px); dưới 32px ô vẽ bản nhỏ buồm liền khối.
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
