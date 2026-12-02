/**
 * Thương hiệu Aquora (canvas Aquora Design, board Thương hiệu, chốt 01/12/2026 bản 92–93).
 *
 * - Logo "Thuyền giấy" (`BoatMark`): thuyền gấp từ trang vở ô ly lề đỏ trên sóng phấn, trong ô #0B5471 bo lệch tay,
 *   viền và bóng cứng lệch 2,6. Dưới 32px dùng bản nét dày (bỏ kẻ vở và lề đỏ).
 * - Chữ "Aquora" vẽ tay (`Wordmark`): nét đơn 6 đầu tròn, đuôi q cuộn thành sóng phấn dưới chữ u, khối lệch 2,4.
 *   Cao bằng 1,15 × cỡ chữ "Aquora" gõ phông trước đây ở từng chỗ.
 *
 * Nét vẽ chép nguyên từ tệp gốc trong `public/brand/` (logo-boat*.svg, wordmark*.svg), không vẽ lại. Màu đổi theo
 * theme qua token `--brand-*` trong `styles/tokens.css`: Sáng dùng bản thường, Tối và sân khấu (`theme-stage`) dùng
 * bản tối (logo viền, bóng #334D5D; chữ kem #F6F0E7, khối #1D9BCD).
 */

/** Ô nền bo lệch tay của logo (khung 64). */
const TILE =
  'M17 3.5 C30 2.6 43 3.2 45 3.4 C54.5 3.8 59.6 9 59.3 18.6 C59.8 30 59.5 41 59.2 47.5 C58.8 54.8 54.6 59.3 46.8 59.4 C35 60 24 59.6 15.2 59.2 C7.6 58.8 3.6 54.6 3.4 46 C3 35 3.2 25 3.5 16.4 C3.8 8 8.5 3.9 17 3.5 Z';
const SAIL = 'M32 12.5 L43 31.5 L21 31.5 Z';
const HULL = 'M11.5 31.5 L52.5 31.5 L45.2 43.6 L18.8 43.6 Z';
const BOAT_WAVE =
  'M8.5 51 C13 47.4 17.4 47.4 21.8 51 C26.2 54.6 30.6 54.6 35 51 C39.4 47.4 43.8 47.4 48.2 51 C50.8 53 53.2 53.4 55.4 52';

/** Mực của thuyền, cố định ở mọi theme (giống tệp gốc). */
const BOAT_INK = '#043042';
const CHALK = '#7FE0F5';
const edge = 'var(--brand-logo-edge, #043042)';

/**
 * Logo Thuyền giấy. Màu ô và thuyền cố định để logo giống nhau ở mọi nơi; chỉ viền ô và bóng đổi sang #334D5D trên
 * nền tối.
 */
export function BoatMark({
  size = 36,
  label,
}: {
  size?: number;
  /** Có nhãn thì logo mang nghĩa (role="img"); không có thì là trang trí, đi kèm chữ "Aquora". */
  label?: string;
}) {
  const small = size < 32;
  const stroke = small ? 2.8 : 2.2;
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
      <path d={TILE} transform="translate(2.6 2.6)" style={{ fill: edge }} />
      <path d={TILE} fill="#0B5471" strokeWidth={2} style={{ stroke: edge }} />
      <path d={HULL} transform="translate(2.2 2.2)" fill={CHALK} />
      <g
        fill="#FFFFFF"
        stroke={BOAT_INK}
        strokeWidth={stroke}
        strokeLinejoin="round"
      >
        <path d={SAIL} />
        <path d={HULL} />
      </g>
      {!small && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19.5 35.6 L44.6 35.6" stroke="#7CB8E8" strokeWidth={1.3} />
          <path d="M22 39.6 L42 39.6" stroke="#7CB8E8" strokeWidth={1.3} />
          <path d="M27.6 22.5 L27.4 31" stroke="#FFB8A6" strokeWidth={1.4} />
        </g>
      )}
      <path
        d={BOAT_WAVE}
        fill="none"
        stroke={CHALK}
        strokeWidth={small ? 4 : 3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Thuyền giấy trôi trên dải sóng (ui/WaveBand.tsx): hình thuyền của logo, không có ô nền và nét sóng phấn. Luôn là
 * trang trí (aria-hidden); màu cố định ở mọi theme.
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
      <path d={HULL} transform="translate(2.2 2.2)" fill={CHALK} />
      <g
        fill="#FFFFFF"
        stroke={BOAT_INK}
        strokeWidth={2.2}
        strokeLinejoin="round"
      >
        <path d={SAIL} />
        <path d={HULL} />
      </g>
      <g fill="none" strokeLinecap="round">
        <path d="M19.5 35.6 L44.6 35.6" stroke="#7CB8E8" strokeWidth={1.3} />
        <path d="M22 39.6 L42 39.6" stroke="#7CB8E8" strokeWidth={1.3} />
        <path d="M27.6 22.5 L27.4 31" stroke="#FFB8A6" strokeWidth={1.4} />
      </g>
    </svg>
  );
}

/** Các nét chữ "Aquora" (khung 168 × 62), cùng thứ tự như tệp gốc. */
const LETTERS = [
  'M4.2 44 L16.4 6.8 L28.8 43.6',
  'M10.4 30.6 L23.2 30.1',
  'M57 22.4 C55 19.6 51.2 18 47 18.1 C40 18.3 35.1 23.8 35.2 31.2 C35.3 38.7 40.2 44.3 46.6 44.2 C51.4 44.1 55 41.5 57 37.8',
  'M57.4 18.6 L57.6 50.6 C57.7 55.4 60 57.6 63.4 56.8',
  'M66.2 18.8 L66.1 34 C66 40.6 69.6 44.3 75 44.2 C80.4 44.1 84 40.4 84 33.8',
  'M84.1 18.6 L84.3 44',
  'M104 18 C110.7 17.9 115.6 23.6 115.5 31.2 C115.4 38.9 110.5 44.3 103.9 44.2 C97.3 44.1 92.4 38.6 92.5 31 C92.6 23.5 97.5 18.1 104 18 Z',
  'M124.2 18.7 L124.1 44',
  'M124.2 28.4 C125.8 21.6 129.8 18 135.8 18.7',
  'M160.2 22.4 C158.2 19.6 154.4 18 150.2 18.1 C143.2 18.3 138.3 23.8 138.4 31.2 C138.5 38.7 143.4 44.3 149.8 44.2 C154.6 44.1 158.2 41.5 160.2 37.8',
  'M160.6 18.6 L160.8 44.2',
];
const WORD_WAVE =
  'M63.4 56.8 C67 55.4 69.8 55.4 73 57.4 C76.2 59.4 79 59.4 82.2 57.4 C85.2 55.6 87.8 55.6 90.6 57.2';

/**
 * Chữ "Aquora" vẽ tay. `size` là cỡ chữ gõ phông cũ ở chỗ đặt; SVG cao 1,15 × `size`. Trình đọc màn hình đọc
 * "Aquora" từ nhãn của khung ngoài, phần vẽ bên trong ẩn.
 */
export function Wordmark({ size = 20 }: { size?: number }) {
  const height = Math.round(size * 1.15);
  const width = Math.round(((height * 168) / 62) * 10) / 10;
  const letters = LETTERS.map((d) => <path key={d} d={d} />);
  return (
    <span
      role="img"
      aria-label="Aquora"
      style={{ display: 'inline-flex', flex: 'none' }}
    >
      <svg
        viewBox="0 0 168 62"
        width={width}
        height={height}
        aria-hidden
        focusable="false"
        style={{ display: 'block' }}
      >
        <g
          fill="none"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g
            transform="translate(2.4 2.4)"
            style={{ stroke: 'var(--brand-word-block, #7FE0F5)' }}
          >
            {letters}
          </g>
          <g style={{ stroke: 'var(--brand-word-ink, #043042)' }}>{letters}</g>
        </g>
        <path
          d={WORD_WAVE}
          fill="none"
          stroke={CHALK}
          strokeWidth={4.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
