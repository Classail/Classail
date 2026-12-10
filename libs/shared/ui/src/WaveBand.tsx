import { useId } from 'react';
import { PaperBoat } from './Brand';

/**
 * Dải sóng của theme "Sóng biển & cát trắng" (DESIGN.md §2b; sóng hình học theo artboard `WaveBand-Geo-0912`, chốt
 * 09/12/2026). Chỉ dùng ở 3 màn web: T-01 (Quiz của tôi), S-01 (trang chính người học, máy tính), C-01 (trang vào,
 * máy tính); đầu email dùng ảnh PNG vẽ cùng hình (`public/email/header.png`). Trên điện thoại chưa có thiết kế nên
 * các màn không vẽ dải này.
 *
 * Dựng hình: nền xanh biển #0B5471, đáy là 3 lớp nước #1478A0, #40C2FB, #CDEFF8 và lớp cát. Mép trên mỗi lớp là chuỗi
 * cung tròn bán kính 200, dây cung 120, lần lượt lồi lên và võng xuống (chu kỳ 240px); mỗi lớp lùi 1/4 chu kỳ. Sóng
 * lặp ngang bằng `<pattern>` rộng 240, không kéo giãn, nên cung luôn tròn ở mọi bề rộng. Mỗi chu kỳ có một gợn trắng
 * (6 nửa vòng tròn bán kính 3, như sóng của logo) giữa lớp #40C2FB. Thuyền gấp phẳng của logo trôi trên sóng. Lớp cát
 * lấy màu nền trang (`--bg`) để nối liền phần dưới, nên ở chế độ Tối chỉ lớp cát đổi sang nền tối, nước giữ nguyên.
 */

/** Vị trí một chiếc thuyền trôi trên sóng (px, tính từ mép dưới dải). */
export type WaveBoat = {
  size: number;
  bottom: number;
  left?: number;
  right?: number;
  /** Độ nghiêng, độ (−6° theo thiết kế; âm là nghiêng trái). */
  rotate: number;
  /** Lật ngang (thuyền nhỏ bên phải ở C-01). */
  flip?: boolean;
};

/** Chiều cao phần sóng: 110 ở T-01, S-01; 150 ở C-01. */
export type WaveHeight = 110 | 150;

/** Chu kỳ sóng (px): một cung lồi và một cung võng, mỗi cung dây 120. */
const PERIOD = 240;
const CHORD = 120;
const RADIUS = 200;
/** Độ nhô, võng của cung quanh đường giữa: R − √(R² − 60²) ≈ 9,2. */
const SAG = RADIUS - Math.sqrt(RADIUS ** 2 - (CHORD / 2) ** 2);

/** Đường giữa mép trên ba lớp nước và lớp cát theo chiều cao khung (y tính từ mép trên khung). */
const LINES: Record<WaveHeight, readonly [number, number, number, number]> = {
  110: [30, 50, 70, 90],
  150: [40, 68, 96, 124],
};
const WATER = ['#1478A0', '#40C2FB', '#CDEFF8'] as const;
/**
 * Ô lặp cao hơn khung `PAD` px ở cả trên và dưới. Khi trang bị thu phóng, trình duyệt lấy mẫu ô lặp vòng qua mép đối
 * diện (hàng trên cùng trộn màu cát của hàng dưới cùng), thành vệt sáng ngang ở mép trên và vệt tối ở đáy; đệm để
 * các hàng mép nằm ngoài vùng vẽ. Theo chiều ngang sóng liền chu kỳ nên mép trái phải khớp nhau.
 */
const PAD = 4;

/**
 * Một lớp sóng trong ô lặp: bắt đầu bằng cung lồi tại x = −lệch pha, nối các nửa chu kỳ tới quá mép phải ô lặp rồi
 * khép xuống đáy khung. Lớp thứ i lệch pha 60 × i.
 */
function layerPath(mid: number, phase: number, height: number) {
  let d = `M${-phase} ${mid}`;
  let x = -phase;
  let convex = true;
  while (x <= PERIOD) {
    d += ` a${RADIUS} ${RADIUS} 0 0 ${convex ? 1 : 0} ${CHORD} 0`;
    x += CHORD;
    convex = !convex;
  }
  return `${d} L${x} ${height} L${-phase} ${height} Z`;
}

/** Gợn trắng: 6 nửa vòng tròn bán kính 3 bắt đầu ở x = 42 của mỗi chu kỳ. */
function ripplePath(y: number) {
  const pair = ' a3 3 0 0 0 6 0 a3 3 0 0 1 6 0';
  return `M42 ${Math.round(y * 100) / 100}${pair.repeat(3)}`;
}

export function WaveBand({
  children,
  boats = [],
  waveHeight = 110,
  className = '',
  style,
  ...rest
}: {
  children: React.ReactNode;
  boats?: WaveBoat[];
  /** Chiều cao phần sóng ở đáy (px). */
  waveHeight?: WaveHeight;
  className?: string;
  style?: React.CSSProperties;
} & Pick<
  React.HTMLAttributes<HTMLElement>,
  'aria-label' | 'aria-labelledby' | 'id'
>) {
  const patternId = `wave-${useId().replace(/[^\w-]/g, '')}`;
  const lines = LINES[waveHeight];
  const sand = lines[3];
  // Gợn nằm giữa lớp #40C2FB: giữa mép lớp 2 và chỗ võng sâu nhất của mép lớp 3.
  const rippleY = (lines[1] + lines[2] + SAG) / 2;
  return (
    <section className={`wave-band ${className}`} style={style} {...rest}>
      <svg
        className="wave-band-sea"
        width="100%"
        height={waveHeight}
        aria-hidden
        focusable="false"
        style={{ height: waveHeight }}
      >
        <defs>
          <pattern
            id={patternId}
            y={-PAD}
            width={PERIOD}
            height={waveHeight + 2 * PAD}
            patternUnits="userSpaceOnUse"
          >
            <g transform={`translate(0 ${PAD})`}>
              {WATER.map((fill, i) => (
                <path
                  key={fill}
                  d={layerPath(lines[i] ?? 0, 60 * i, waveHeight + PAD)}
                  fill={fill}
                />
              ))}
              <path
                d={layerPath(sand, 180, waveHeight + PAD)}
                style={{ fill: 'var(--bg)' }}
              />
              <path
                d={ripplePath(rippleY)}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
      {boats.map((b) => (
        <PaperBoat
          key={`${b.left ?? ''}-${b.right ?? ''}-${b.size}`}
          size={b.size}
          style={{
            position: 'absolute',
            left: b.left,
            right: b.right,
            bottom: b.bottom,
            transform: `rotate(${b.rotate}deg)${b.flip ? ' scaleX(-1)' : ''}`,
          }}
        />
      ))}
      <div className="wave-band-body">{children}</div>
    </section>
  );
}
