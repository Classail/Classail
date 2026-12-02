import { PaperBoat } from './Brand';

/**
 * Dải sóng của theme "Sóng biển & cát trắng" (canvas Aquora Design bản 100, DESIGN.md §2b). Chỉ dùng ở 3 màn web:
 * T-01 (Quiz của tôi), S-01 (trang chính người học, máy tính), C-01 (trang vào, máy tính); đầu email dùng ảnh PNG
 * vẽ cùng hình (`public/email/header.png`). Trên điện thoại chưa có thiết kế nên các màn không vẽ dải này.
 *
 * Dựng hình: nền xanh biển #0B5471, đáy là 3 lớp sóng (khung 1200 × 110, kéo giãn ngang) #1478A0, #40C2FB, #CDEFF8,
 * lớp cát viền trên trắng nét 3 và đường bọt trắng chấm đứt "2 7"; thuyền giấy trôi trên sóng. Lớp cát lấy màu nền
 * trang (`--bg`) để nối liền phần dưới, nên ở chế độ Tối chỉ phần cát đổi sang nền tối, nước giữ nguyên.
 */

/** Vị trí một chiếc thuyền giấy trôi trên sóng (px, tính từ mép dưới dải). */
export type WaveBoat = {
  size: number;
  bottom: number;
  left?: number;
  right?: number;
  /** Độ nghiêng, độ (6–8° theo thiết kế; âm là nghiêng trái). */
  rotate: number;
  /** Lật ngang (thuyền nhỏ bên phải ở C-01). */
  flip?: boolean;
};

const WAVES = [
  {
    d: 'M0 34 C70 18 130 44 210 32 C300 18 360 46 450 34 C540 22 600 48 690 33 C780 18 850 46 940 32 C1030 20 1100 44 1200 30 L1200 110 L0 110 Z',
    fill: '#1478A0',
  },
  {
    d: 'M0 54 C80 40 150 64 240 52 C330 40 400 66 490 54 C580 42 650 66 740 52 C830 40 900 64 990 52 C1080 42 1140 62 1200 50 L1200 110 L0 110 Z',
    fill: '#40C2FB',
  },
  {
    d: 'M0 74 C90 62 160 84 250 74 C340 64 410 86 500 74 C590 62 660 86 750 74 C840 62 910 84 1000 74 C1090 64 1150 82 1200 72 L1200 110 L0 110 Z',
    fill: '#CDEFF8',
  },
];
/** Mép trên lớp cát (bờ); lớp cát là mép này khép xuống đáy khung. */
const SHORE =
  'M0 88 C100 78 170 98 270 88 C370 78 440 100 540 89 C640 78 710 98 810 88 C910 78 980 98 1080 88 C1130 83 1170 88 1200 86';
const SAND = `${SHORE} L1200 110 L0 110 Z`;
const FOAM =
  'M14 82 C110 72 176 92 274 82 M330 84 C420 74 470 94 560 84 M620 82 C700 74 760 92 840 83 M900 84 C990 74 1050 92 1140 82';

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
  waveHeight?: number;
  className?: string;
  style?: React.CSSProperties;
} & Pick<
  React.HTMLAttributes<HTMLElement>,
  'aria-label' | 'aria-labelledby' | 'id'
>) {
  return (
    <section className={`wave-band ${className}`} style={style} {...rest}>
      <svg
        className="wave-band-sea"
        viewBox="0 0 1200 110"
        preserveAspectRatio="none"
        aria-hidden
        focusable="false"
        style={{ height: waveHeight }}
      >
        {WAVES.map((w) => (
          <path key={w.fill} d={w.d} fill={w.fill} />
        ))}
        <path d={SAND} style={{ fill: 'var(--bg)' }} />
        {/* Viền trắng chỉ ở mép bờ, không chạy theo cạnh đáy và hai bên (tránh vệt trắng sát nền trang). */}
        <path d={SHORE} fill="none" stroke="#FFFFFF" strokeWidth={3} />
        <path
          d={FOAM}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray="2 7"
        />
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
