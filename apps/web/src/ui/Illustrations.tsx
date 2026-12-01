/**
 * Bộ minh hoạ nét vẽ tay v3.0 "Biển" (canvas Aquora Design, trang Thương hiệu, nhóm "Bộ vẽ tay"; kế hoạch asset duyệt
 * 30/11/2026). Đồ vật lớp học Việt Nam và vài hình biển làm từ đồ dùng lớp học (thuyền gấp từ trang vở, sóng phấn).
 * Nét mực theo `--ink`, nền giấy theo `--surface`, khối màu đặc là màu vật liệu (`--ill-*`), nên tự đổi theo Sáng,
 * Tối và sân khấu. Lớp màu `il-f-*` (tô) và `il-s-*` (nét) ở styles/clay.css.
 * Đường nét chuyển nguyên từ các bảng vẽ tay trên canvas (màu đã đổi sang lớp `il-*`). Sửa hình thì sửa trên canvas
 * trước rồi chép lại đường nét vào đây, để canvas và code không lệch nhau.
 * Hình đi kèm tiêu đề và mô tả để aria-hidden (mặc định); hình mang nghĩa riêng thì truyền `label`.
 */

type IllProps = {
  size?: number;
  /** Có nhãn thì hình mang nghĩa (role="img"); không có thì là trang trí. */
  label?: string;
};

function Svg({
  size,
  viewBox,
  label,
  children,
}: {
  size: number;
  viewBox: string;
  label?: string;
  children: React.ReactNode;
}) {
  const [, , w, h] = viewBox.split(' ').map(Number);
  return (
    <svg
      className="ill"
      viewBox={viewBox}
      width={size}
      height={Math.round((size * h) / w)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Giọt nước rơi xuống, sóng phấn lan ra: đang tải. Đứng yên khi bật giảm chuyển động. */
export function IllLoadingDrop({ size = 64, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <g className="aq-drop">
        <path
          className="il-f-c"
          d="M55 15 C50 23 37 37 37 49 A18 18 0 0 0 73 49 C73 37 60 23 55 15 Z"
        />
        <path
          className="il-f-paper il-s-ink"
          d="M50 10 C45 18 32 32 32 44 A18 18 0 0 0 68 44 C68 32 55 18 50 10 Z"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-steel"
          d="M40.5 46 C40.5 41 42.5 37 45.5 34"
          fill="none"
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </g>
      <ellipse
        className="il-s-ink aq-rip"
        rx="14"
        ry="4"
        cx="50"
        cy="84"
        fill="none"
        strokeWidth={2.6}
      />
      <ellipse
        className="il-s-ink aq-rip aq-rip2"
        rx="30"
        ry="7.5"
        cx="50"
        cy="84"
        fill="none"
        strokeWidth={2.2}
        strokeDasharray="5 7"
      />
    </Svg>
  );
}

/** Thuyền giấy gấp từ trang vở ô ly, trên nét sóng: khối Mở phòng live, Vào phòng live. */
export function IllPaperBoat({ size = 150, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-y" d="M16 60 H96 L82 80 H30 Z" />
      <path className="il-f-c" d="M36 60 L56 26 L76 60 Z" />
      <path
        className="il-f-paper il-s-ink"
        d="M30 54 L50 20 L70 54 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M10 54 H90 L76 74 H24 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-steel"
        d="M41 40 H59 M37 47 H63 M18 62 H82 M22 68 H78"
        fill="none"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <path
        className="il-s-coral"
        d="M30 57 V71"
        fill="none"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <path
        className="il-s-ink"
        d="M50 23 V52"
        fill="none"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <path
        className="il-s-wave"
        d="M4 86 C14 80 24 92 34 86 S54 80 64 86 S84 92 96 86"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Ly trà đá: giảng viên đã xử lý hết việc. */
export function IllIcedTea({ size = 64, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-c" d="M34 30 H78 L72 96 H40 Z" />
      <path
        className="il-f-paper il-s-ink"
        d="M28 24 H72 L66 90 H34 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M31 40 H69"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M38 48 h11 v11 h-11 Z M52 56 h11 v11 h-11 Z M41 68 h10 v10 h-10 Z"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M58 24 L68 4"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Bông lau bảng: người học chưa nộp bài nào. */
export function IllBoardEraser({ size = 88, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-y" x="22" y="40" width="62" height="22" rx="6" />
      <rect
        className="il-f-paper il-s-ink"
        x="16"
        y="34"
        width="62"
        height="22"
        rx="6"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-ink" x="16" y="56" width="62" height="10" rx="3" />
      <path
        className="il-s-ink"
        d="M30 34 C30 24 64 24 64 34"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M12 84 C26 78 40 90 56 82"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <circle className="il-f-ink" cx="82" cy="76" r="1.8" />
      <circle className="il-f-ink" cx="74" cy="82" r="1.6" />
      <circle className="il-f-ink" cx="88" cy="86" r="1.5" />
    </Svg>
  );
}

/** Máy tính cầm tay: chưa có điểm được công bố. */
export function IllCalculator({ size = 88, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="32" y="14" width="48" height="80" rx="8" />
      <rect
        className="il-f-paper il-s-ink"
        x="26"
        y="8"
        width="48"
        height="80"
        rx="8"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="33"
        y="15"
        width="34"
        height="14"
        rx="3"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M46 22 H62"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="34"
        y="38"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="46"
        y="38"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="58"
        y="38"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="34"
        y="50"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="46"
        y="50"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="58"
        y="50"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="34"
        y="62"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="46"
        y="62"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="58"
        y="62"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="34"
        y="74"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="46"
        y="74"
        width="8"
        height="6"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-ink" x="58" y="74" width="8" height="6" rx="2" />
    </Svg>
  );
}

/** Bảng xanh vừa lau sạch: chưa có quiz. */
export function IllNoQuizzes({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect
        className="il-f-board"
        x="26"
        y="34"
        width="160"
        height="100"
        rx="6"
      />
      <rect
        className="il-s-ink"
        x="20"
        y="28"
        width="160"
        height="100"
        rx="6"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-chalk"
        d="M130 48 H170 M144 58 H170"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-chalk"
        d="M38 56 C46 46 56 62 66 50"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-chalk"
        d="M44 106 H118"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect className="il-f-y" x="30" y="132" width="154" height="7" rx="3" />
      <path
        className="il-s-ink"
        d="M24 134 H180"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="56"
        y="124"
        width="20"
        height="7"
        rx="3"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="122" y="118" width="36" height="9" rx="3" />
      <rect
        className="il-s-ink"
        x="122"
        y="118"
        width="36"
        height="9"
        rx="3"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-ink" x="122" y="127" width="36" height="5" rx="2" />
      <rect className="il-f-y" x="44" y="170" width="128" height="10" rx="3" />
      <path
        className="il-s-ink"
        d="M36 166 H164 M48 166 V196 M152 166 V196"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Phòng học trống, hai dãy bàn gỗ chưa có ai: chưa có lớp. */
export function IllNoClasses({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect
        className="il-f-board"
        x="46"
        y="20"
        width="120"
        height="40"
        rx="4"
      />
      <rect
        className="il-s-ink"
        x="40"
        y="14"
        width="120"
        height="40"
        rx="4"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-chalk"
        d="M54 28 H84"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="44"
        y="80"
        width="50"
        height="8"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M48 88 V108 M90 88 V108"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="106"
        y="80"
        width="50"
        height="8"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M110 88 V108 M152 88 V108"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="28" y="130" width="72" height="10" rx="2" />
      <rect
        className="il-f-paper il-s-ink"
        x="22"
        y="124"
        width="72"
        height="10"
        rx="2"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M28 134 V166 M88 134 V166"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M32 152 H84"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect className="il-f-y" x="112" y="130" width="72" height="10" rx="2" />
      <rect
        className="il-f-paper il-s-ink"
        x="106"
        y="124"
        width="72"
        height="10"
        rx="2"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M112 134 V166 M172 134 V166"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M116 152 H168"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="166"
        cy="180"
        r="15"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M166 173 V187 M159 180 H173"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Cặp sách mở, bên trong trống: chưa có bài được giao. */
export function IllNoAssignments({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect
        className="il-s-ink"
        x="72"
        y="8"
        width="56"
        height="60"
        rx="6"
        transform="rotate(-6 100 38)"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect className="il-f-g" x="48" y="94" width="120" height="88" rx="14" />
      <rect
        className="il-f-paper il-s-ink"
        x="40"
        y="86"
        width="120"
        height="88"
        rx="14"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M46 88 C46 62 60 52 80 52 H120 C140 52 154 62 154 88 Z"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M60 84 C62 70 72 64 84 64 H116 C128 64 138 70 140 84"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="92"
        y="92"
        width="16"
        height="12"
        rx="3"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M56 126 H144 M56 150 H144"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Lịch bloc, vài tờ bay ra: chưa có lịch sử. */
export function IllNoHistory({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <path
        className="il-s-ink"
        d="M84 26 L100 8 L116 26"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-g" x="54" y="34" width="108" height="140" rx="8" />
      <rect
        className="il-f-paper il-s-ink"
        x="46"
        y="26"
        width="108"
        height="140"
        rx="8"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-ink" x="46" y="26" width="108" height="26" rx="8" />
      <circle className="il-f-paper" cx="72" cy="39" r="4" />
      <circle className="il-f-paper" cx="100" cy="39" r="4" />
      <circle className="il-f-paper" cx="128" cy="39" r="4" />
      <path
        className="il-s-ink"
        d="M72 92 H128"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M80 116 H120 M88 132 H112"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M150 150 C164 146 172 156 184 150"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect
        className="il-s-ink"
        x="150"
        y="160"
        width="30"
        height="24"
        rx="3"
        transform="rotate(18 165 172)"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
    </Svg>
  );
}

/** Kệ sách thư viện còn ô trống: không có kết quả tìm kiếm. */
export function IllNoResults({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect className="il-f-p" x="32" y="32" width="152" height="152" rx="6" />
      <rect
        className="il-f-paper il-s-ink"
        x="24"
        y="24"
        width="152"
        height="152"
        rx="6"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="34"
        y="38"
        width="14"
        height="38"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="50"
        y="44"
        width="12"
        height="32"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="64"
        y="34"
        width="16"
        height="42"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="84"
        y="42"
        width="12"
        height="34"
        rx="2"
        transform="rotate(14 90 76)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="106"
        y="46"
        width="14"
        height="30"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="122"
        y="40"
        width="12"
        height="36"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="34"
        y="94"
        width="16"
        height="34"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="52"
        y="88"
        width="12"
        height="40"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="66"
        y="96"
        width="14"
        height="32"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="88"
        y="92"
        width="14"
        height="36"
        rx="2"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="118"
        y="90"
        width="16"
        height="38"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="136"
        y="98"
        width="12"
        height="30"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="34"
        y="142"
        width="14"
        height="34"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="50"
        y="138"
        width="16"
        height="38"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="68"
        y="146"
        width="12"
        height="30"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="114"
        y="156"
        width="44"
        height="10"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="110"
        y="166"
        width="52"
        height="10"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M24 76 H176 M24 128 H176"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Loa phát thanh im lặng: chưa có thông báo. */
export function IllNoNotifications({ size = 88, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-ink"
        d="M30 96 V40"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path className="il-f-p" d="M38 46 L78 26 C86 36 86 60 78 70 L38 54 Z" />
      <path
        className="il-f-paper il-s-ink"
        d="M32 40 L72 20 C80 30 80 54 72 64 L32 48 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-ink" x="24" y="38" width="10" height="12" rx="2" />
      <path
        className="il-s-ink"
        d="M84 30 C90 38 90 48 84 56 M92 22 C100 34 100 52 92 64"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Bàn gỗ hai chỗ còn trống: chưa có thành viên. */
export function IllNoMembers({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-y" d="M16 42 H96 V52 H16 Z M22 52 H90 V62 H22 Z" />
      <rect
        className="il-f-paper il-s-ink"
        x="10"
        y="36"
        width="80"
        height="10"
        rx="2"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M16 46 V58 H84 V46"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M18 58 V90 M82 58 V90"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M22 76 H78"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M50 46 V58"
        fill="none"
        strokeWidth={1.1}
        strokeLinecap="round"
        opacity={0.45}
      />
    </Svg>
  );
}

/** Khay hồ sơ phòng giáo vụ đã trống: hàng chờ duyệt trống. */
export function IllEmptyTray({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect
        className="il-s-ink"
        x="56"
        y="6"
        width="26"
        height="30"
        rx="3"
        transform="rotate(12 69 21)"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <path
        className="il-s-ink"
        d="M62 22 L67 27 L77 16"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="16" y="52" width="76" height="30" rx="6" />
      <path
        className="il-s-ink"
        d="M18 46 L25 36 H71 L78 46"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M10 46 H86 V70 C86 74 83 76 79 76 H17 C13 76 10 74 10 70 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="38"
        y="56"
        width="20"
        height="8"
        rx="2"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M14 90 C30 84 50 96 70 88"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
    </Svg>
  );
}

/** Cửa lớp đóng, dấu chân đi xa: không tìm thấy trang. */
export function IllNotFound({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect className="il-f-y" x="68" y="48" width="80" height="142" />
      <rect
        className="il-s-ink"
        x="60"
        y="40"
        width="80"
        height="150"
        rx="4"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="74"
        y="56"
        width="52"
        height="36"
        rx="4"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M100 56 V92"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="126" cy="124" r="4.5" />
      <rect
        className="il-f-paper il-s-ink"
        x="70"
        y="8"
        width="60"
        height="24"
        rx="5"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M95 16 C95 12 105 12 105 16.5 C105 20 100 20 100 24"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="100" cy="28" r="1.8" />
      <path
        className="il-s-ink"
        d="M8 190 H192"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse className="il-f-ink" rx="5" ry="2.8" cx="46" cy="182" />
      <ellipse className="il-f-ink" rx="5" ry="2.8" cx="34" cy="176" />
      <ellipse className="il-f-ink" rx="5" ry="2.8" cx="22" cy="182" />
      <ellipse className="il-f-ink" rx="5" ry="2.8" cx="10" cy="176" />
      <path
        className="il-f-g"
        d="M176 162 C168 146 170 134 176 128 C182 134 184 146 176 162 Z"
      />
      <path
        className="il-s-ink"
        d="M172 160 C164 144 166 132 172 126 C178 132 180 144 172 160 M172 158 C162 152 156 152 152 146 M172 156 C182 150 188 150 192 144"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M160 160 H184 L180 190 H164 Z"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Bảng treo chìa khoá thiếu một chìa: không có quyền. */
export function IllForbidden({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <circle className="il-f-ink" cx="100" cy="14" r="3.5" />
      <path
        className="il-s-ink"
        d="M74 34 L100 14 L126 34"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-p" x="38" y="42" width="140" height="110" rx="8" />
      <rect
        className="il-f-paper il-s-ink"
        x="30"
        y="34"
        width="140"
        height="110"
        rx="8"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M56 52 V60 C56 65 62 65 62 60 M84 52 V60 C84 65 90 65 90 60 M112 52 V60 C112 65 118 65 118 60 M140 52 V60 C140 65 146 65 146 60"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="59"
        cy="76"
        r="8"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M59 84 V118 M59 106 H66 M59 113 H65"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="87"
        cy="76"
        r="8"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M87 84 V118 M87 106 H94 M87 113 H93"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-s-ink"
        cx="115"
        cy="76"
        r="8"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <path
        className="il-s-ink"
        d="M115 84 V118 M115 106 H122"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="143"
        cy="76"
        r="8"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M143 84 V118 M143 106 H150 M143 113 H149"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M60 132 H140"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Phích cắm tuột khỏi ổ: mất kết nối (vẽ cho nền sân khấu). */
export function IllOffline({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect className="il-f-c" x="26" y="128" width="124" height="34" rx="10" />
      <rect
        className="il-f-deep il-s-cream"
        x="20"
        y="122"
        width="124"
        height="34"
        rx="10"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-s-cream"
        cx="44"
        cy="139"
        r="10"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-s-cream"
        cx="76"
        cy="139"
        r="10"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-s-cream"
        cx="108"
        cy="139"
        r="10"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-cream" cx="40" cy="139" r="2.4" />
      <circle className="il-f-cream" cx="48" cy="139" r="2.4" />
      <circle className="il-f-cream" cx="72" cy="139" r="2.4" />
      <circle className="il-f-cream" cx="80" cy="139" r="2.4" />
      <circle className="il-f-cream" cx="104" cy="139" r="2.4" />
      <circle className="il-f-cream" cx="112" cy="139" r="2.4" />
      <rect
        className="il-f-cream"
        x="126"
        y="132"
        width="10"
        height="14"
        rx="3"
      />
      <path
        className="il-s-cream"
        d="M20 139 C4 139 4 172 18 182"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="rotate(-18 140 64)">
        <rect
          className="il-f-c"
          x="128"
          y="52"
          width="36"
          height="30"
          rx="10"
        />
        <rect
          className="il-f-deep il-s-cream"
          x="122"
          y="46"
          width="36"
          height="30"
          rx="10"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-cream"
          d="M132 76 V88 M148 76 V88"
          fill="none"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-cream"
          d="M140 46 C140 26 160 16 184 20"
          fill="none"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <path
        className="il-s-cream"
        d="M100 98 L106 110 M126 104 L120 114 M114 92 V104"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Trống trường báo hết giờ: bài được giao đã đóng. */
export function IllClosed({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <path
        className="il-f-g"
        d="M52 78 V138 C52 150 78 158 108 158 C138 158 164 150 164 138 V78 Z"
      />
      <path
        className="il-s-ink"
        d="M44 70 V130 C44 142 70 150 100 150 C130 150 156 142 156 130 V70"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse
        className="il-f-paper il-s-ink"
        rx="56"
        ry="16"
        cx="100"
        cy="70"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M44 94 C44 104 70 112 100 112 C130 112 156 104 156 94"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="58" cy="104" r="2.5" />
      <circle className="il-f-ink" cx="78" cy="110" r="2.5" />
      <circle className="il-f-ink" cx="100" cy="112" r="2.5" />
      <circle className="il-f-ink" cx="122" cy="110" r="2.5" />
      <circle className="il-f-ink" cx="142" cy="104" r="2.5" />
      <path
        className="il-s-ink"
        d="M56 144 L46 190 M144 144 L154 190"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M170 14 L118 60"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="116" cy="62" r="6" />
      <path
        className="il-s-ink"
        d="M70 44 C60 38 58 28 62 20 M86 38 C80 30 82 18 88 12 M136 40 C144 34 150 36 156 42"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Đèn huỳnh quang chập chờn: máy chủ lỗi hoặc đang bận. */
export function IllServerError({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <path
        className="il-s-ink"
        d="M64 8 V46 M136 8 V46"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="34" y="52" width="148" height="24" rx="10" />
      <rect
        className="il-f-paper il-s-ink"
        x="26"
        y="44"
        width="148"
        height="24"
        rx="10"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M42 44 V68 M158 44 V68"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-ink" x="92" y="50" width="26" height="12" rx="4" />
      <path
        className="il-s-ink"
        d="M60 84 L52 100 M100 86 V104 M140 84 L148 100"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M120 80 L128 90 L120 95 L129 106"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M76 92 L70 106 M126 112 L132 124"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect className="il-f-y" x="44" y="160" width="124" height="11" rx="3" />
      <rect
        className="il-s-ink"
        x="36"
        y="152"
        width="124"
        height="11"
        rx="3"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M46 163 V194 M150 163 V194"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M54 180 H142"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Biển số phòng để trống: mã PIN sai hoặc phòng đã đóng. */
export function IllEmptyRoomPlate({ size = 176, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <circle className="il-f-ink" cx="100" cy="14" r="4" />
      <path
        className="il-s-ink"
        d="M62 50 L100 16 L138 50"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-c" x="38" y="58" width="140" height="70" rx="12" />
      <rect
        className="il-f-paper il-s-ink"
        x="30"
        y="50"
        width="140"
        height="70"
        rx="12"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="46" cy="64" r="3.5" />
      <circle className="il-f-ink" cx="154" cy="64" r="3.5" />
      <circle className="il-f-ink" cx="46" cy="106" r="3.5" />
      <circle className="il-f-ink" cx="154" cy="106" r="3.5" />
      <rect
        className="il-s-ink"
        x="62"
        y="70"
        width="76"
        height="30"
        rx="6"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="38"
        y="146"
        width="16"
        height="22"
        rx="4"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="60"
        y="146"
        width="16"
        height="22"
        rx="4"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="82"
        y="146"
        width="16"
        height="22"
        rx="4"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="104"
        y="146"
        width="16"
        height="22"
        rx="4"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="126"
        y="146"
        width="16"
        height="22"
        rx="4"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="148"
        y="146"
        width="16"
        height="22"
        rx="4"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="46" cy="157" r="3" />
      <circle className="il-f-ink" cx="68" cy="157" r="3" />
      <circle className="il-f-ink" cx="90" cy="157" r="3" />
      <path
        className="il-s-ink"
        d="M104 182 H164"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
    </Svg>
  );
}

/** Biển số phòng treo cửa lớp: phòng đang chạy, không nhận thêm người. */
export function IllRoomPlate({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-c" x="20" y="36" width="72" height="36" rx="6" />
      <rect
        className="il-f-paper il-s-ink"
        x="14"
        y="30"
        width="72"
        height="36"
        rx="6"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="22" cy="38" r="2" />
      <circle className="il-f-ink" cx="78" cy="38" r="2" />
      <circle className="il-f-ink" cx="22" cy="58" r="2" />
      <circle className="il-f-ink" cx="78" cy="58" r="2" />
      <path
        className="il-s-ink"
        d="M32 44 H68"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M38 54 H62"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Trống trường vừa đánh: hết giờ, hoặc cả phòng đã làm xong. */
export function IllSchoolDrum({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-f-y"
        d="M24 40 V70 C24 76 38 80 54 80 C70 80 84 76 84 70 V40 Z"
      />
      <path
        className="il-s-ink"
        d="M20 34 V64 C20 70 34 74 50 74 C66 74 80 70 80 64 V34"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse
        className="il-f-paper il-s-ink"
        cx="50"
        cy="34"
        rx="30"
        ry="9"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M20 46 C20 52 34 56 50 56 C66 56 80 52 80 46"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M28 72 L20 94 M72 72 L80 94 M66 6 L86 22"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="64" cy="5" r="3.5" />
      <path
        className="il-s-ink"
        d="M38 14 C34 10 34 4 36 2 M48 12 C46 8 48 2 50 0"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Cặp sách đã đóng: bị mời ra khỏi phòng. */
export function IllSchoolBag({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect className="il-f-g" x="26" y="40" width="60" height="54" rx="10" />
      <rect
        className="il-f-paper il-s-ink"
        x="20"
        y="34"
        width="60"
        height="54"
        rx="10"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M20 52 V44 C20 38 26 34 32 34 H68 C74 34 80 38 80 44 V52 C80 58 74 62 68 62 H32 C26 62 20 58 20 52 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="44"
        y="56"
        width="12"
        height="10"
        rx="2"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M38 34 C38 22 62 22 62 34"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Lớp học có máy chiếu, bốn ô đáp án trên bảng: đăng nhập, đăng ký. */
export function IllClassroom({ size = 600, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 300 204" label={label}>
      <path
        className="il-s-ink"
        d="M56 0 V18"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M56 22 C38 16 18 18 12 24 C20 30 38 30 56 22 Z"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M56 22 C74 16 94 18 100 24 C92 30 74 30 56 22 Z"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="56" cy="22" r="6" />
      <path
        className="il-s-ink"
        d="M14 38 C30 44 46 44 58 40"
        fill="none"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="5 6"
      />
      <path
        className="il-s-ink"
        d="M224 0 V12"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="206"
        y="12"
        width="38"
        height="18"
        rx="5"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="212" cy="30" r="4" />
      <path
        className="il-s-ink"
        d="M208 33 L118 68 M214 34 L234 68"
        fill="none"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="5 6"
      />
      <rect
        className="il-f-board"
        x="48"
        y="62"
        width="216"
        height="96"
        rx="6"
      />
      <rect
        className="il-s-ink"
        x="42"
        y="56"
        width="216"
        height="96"
        rx="6"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-proj"
        x="116"
        y="68"
        width="120"
        height="76"
        rx="4"
      />
      <rect className="il-f-c" x="124" y="76" width="48" height="26" rx="7" />
      <rect className="il-f-p" x="180" y="76" width="48" height="26" rx="7" />
      <rect className="il-f-y" x="124" y="110" width="48" height="26" rx="7" />
      <rect className="il-f-g" x="180" y="110" width="48" height="26" rx="7" />
      <path
        className="il-s-chalk"
        d="M58 76 H96 M58 88 H104 M58 100 H86"
        fill="none"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-chalk"
        d="M60 124 C68 114 78 130 88 118"
        fill="none"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M38 154 H262"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path className="il-f-c" d="M104 156 H120 L118 176 H106 Z" />
      <path
        className="il-f-paper il-s-ink"
        d="M98 150 H114 L112 172 H100 Z"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M100 158 H112 M103 162 h4 v4 h-4 Z"
        fill="none"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M108 150 L114 136"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(214 134) scale(0.42)">
        <rect className="il-f-y" x="26" y="40" width="60" height="54" rx="10" />
        <rect
          className="il-f-paper il-s-ink"
          x="20"
          y="34"
          width="60"
          height="54"
          rx="10"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-f-paper il-s-ink"
          d="M20 52 V44 C20 38 26 34 32 34 H68 C74 34 80 38 80 44 V52 C80 58 74 62 68 62 H32 C26 62 20 58 20 52 Z"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M38 34 C38 22 62 22 62 34"
          fill="none"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <rect className="il-f-y" x="26" y="178" width="112" height="12" rx="3" />
      <rect
        className="il-s-ink"
        x="20"
        y="172"
        width="112"
        height="12"
        rx="3"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M30 184 V204 M122 184 V204"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="174" y="178" width="112" height="12" rx="3" />
      <rect
        className="il-s-ink"
        x="168"
        y="172"
        width="112"
        height="12"
        rx="3"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M178 184 V204 M270 184 V204"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Chùm chìa khoá trên móc: quên mật khẩu. */
export function IllKeyRing({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-ink"
        d="M50 2 V12"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="50"
        cy="17"
        r="5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-s-ink"
        cx="50"
        cy="31"
        r="9"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="rotate(40 50 40)">
        <circle className="il-f-c" cx="53" cy="59" r="8" />
        <circle
          className="il-f-paper il-s-ink"
          cx="50"
          cy="56"
          r="8"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          className="il-s-ink"
          cx="50"
          cy="56"
          r="2.6"
          fill="none"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M50 64 V86 M50 76 H56 M50 82 H54"
          fill="none"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g transform="rotate(-40 50 40)">
        <circle className="il-f-y" cx="53" cy="59" r="8" />
        <circle
          className="il-f-paper il-s-ink"
          cx="50"
          cy="56"
          r="8"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          className="il-s-ink"
          cx="50"
          cy="56"
          r="2.6"
          fill="none"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M50 64 V86 M50 74 H55 M50 80 H57"
          fill="none"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <circle
        className="il-s-ink"
        cx="30"
        cy="90"
        r="6"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <path
        className="il-s-ink"
        d="M36 90 H72 M62 90 V96 M68 90 V95"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
    </Svg>
  );
}

/** Thuyền giấy chở phong bì: đã gửi email. */
export function IllMailBoat({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-ink"
        d="M2 46 H10 M4 54 H12 M2 62 H8"
        fill="none"
        strokeWidth={1.2}
        strokeLinecap="round"
        opacity={0.45}
      />
      <path className="il-f-y" d="M16 60 H96 L82 80 H30 Z" />
      <path
        className="il-f-paper il-s-ink"
        d="M30 54 L50 18 L70 54 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-p" x="38" y="34" width="34" height="22" rx="3" />
      <rect
        className="il-f-paper il-s-ink"
        x="33"
        y="29"
        width="34"
        height="22"
        rx="3"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M33 31 L50 43 L67 31"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M10 54 H90 L76 74 H24 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-steel"
        d="M18 62 H82 M22 68 H78"
        fill="none"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <path
        className="il-s-coral"
        d="M30 57 V71"
        fill="none"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <path
        className="il-s-wave"
        d="M4 86 C14 80 24 92 34 86 S54 80 64 86 S84 92 96 86"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Giới thiệu chế độ soạn quiz. */
export function IllModeAuthor({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <path
        className="il-f-y"
        d="M108 58 C92 50 68 48 38 54 V168 C68 162 92 164 108 172 C124 164 148 162 178 168 V54 C148 48 124 50 108 58 Z"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M100 50 C84 42 60 40 30 46 V160 C60 154 84 156 100 164 Z"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M100 50 C116 42 140 40 170 46 V160 C140 154 116 156 100 164 Z"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M108 66 H162 M108 76 H162 M108 86 H162 M108 96 H162 M108 106 H162 M108 116 H162 M108 126 H162 M108 136 H162 M108 146 H162"
        fill="none"
        strokeWidth={1.4}
        strokeLinecap="round"
        opacity={0.4}
      />
      <path
        className="il-s-ink"
        d="M120 58 V152 M132 56 V152 M144 54 V152 M156 54 V152"
        fill="none"
        strokeWidth={1.4}
        strokeLinecap="round"
        opacity={0.4}
      />
      <path
        className="il-s-ink"
        d="M42 68 H88"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-s-ink"
        cx="48"
        cy="90"
        r="5"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="48" cy="108" r="5.5" />
      <circle
        className="il-s-ink"
        cx="48"
        cy="126"
        r="5"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M58 90 H86 M58 108 H80 M58 126 H84"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="rotate(35 140 110)">
        <rect
          className="il-f-paper il-s-ink"
          x="134"
          y="60"
          width="12"
          height="70"
          rx="5"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M134 130 L140 144 L146 130 M146 66 H151 V92 M134 82 H146"
          fill="none"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </Svg>
  );
}

/** Giới thiệu chế độ tổ chức trực tiếp. */
export function IllModeLive({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <path
        className="il-s-ink"
        d="M150 0 V10"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="132"
        y="10"
        width="38"
        height="18"
        rx="5"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="138" cy="28" r="4" />
      <path
        className="il-s-ink"
        d="M134 31 L60 58 M140 32 L170 58"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="7 8"
      />
      <rect
        className="il-f-board"
        x="26"
        y="56"
        width="164"
        height="100"
        rx="6"
      />
      <rect
        className="il-s-ink"
        x="20"
        y="50"
        width="164"
        height="100"
        rx="6"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-proj"
        x="56"
        y="60"
        width="118"
        height="82"
        rx="4"
      />
      <rect className="il-f-c" x="64" y="68" width="48" height="30" rx="7" />
      <rect className="il-f-p" x="118" y="68" width="48" height="30" rx="7" />
      <rect className="il-f-y" x="64" y="106" width="48" height="30" rx="7" />
      <rect className="il-f-g" x="118" y="106" width="48" height="30" rx="7" />
      <path
        className="il-s-chalk"
        d="M28 70 H48 M28 82 H44"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M16 150 H188"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="36"
        y="142"
        width="16"
        height="6"
        rx="2"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="46" y="178" width="124" height="10" rx="3" />
      <rect
        className="il-s-ink"
        x="40"
        y="172"
        width="124"
        height="10"
        rx="3"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M50 182 V200 M154 182 V200"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Giới thiệu chế độ giao bài cho lớp. */
export function IllModeAssign({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <g transform="rotate(8 124 66)">
        <rect
          className="il-f-paper il-s-ink"
          x="96"
          y="26"
          width="56"
          height="72"
          rx="4"
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M106 42 H142 M106 54 H138 M106 66 H134"
          fill="none"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <rect className="il-f-y" x="44" y="92" width="128" height="92" rx="14" />
      <rect
        className="il-f-paper il-s-ink"
        x="36"
        y="84"
        width="128"
        height="92"
        rx="14"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M80 84 C80 66 120 66 120 84"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M36 104 V98 C36 90 42 84 50 84 H150 C158 84 164 90 164 98 V112 C164 120 158 126 150 126 H50 C42 126 36 120 36 112 Z"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="92"
        y="118"
        width="16"
        height="14"
        rx="3"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M48 154 H152"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Quạt trần đang quay: khách chờ giảng viên bắt đầu. */
export function IllCeilingFan({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path
        className="il-s-ink"
        d="M50 4 V30"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-c" x="44" y="34" width="20" height="12" rx="5" />
      <rect
        className="il-f-paper il-s-ink"
        x="40"
        y="30"
        width="20"
        height="12"
        rx="5"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M50 44 C30 38 10 42 6 48 C14 54 32 52 50 44 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M50 44 C70 38 90 42 94 48 C86 54 68 52 50 44 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M50 44 C46 60 48 74 52 80 C58 74 58 60 50 44 Z"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M14 64 C24 74 34 80 42 82 M86 64 C78 74 70 80 62 82"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
    </Svg>
  );
}

/** Giơ tay phát biểu: đã nhận câu trả lời. */
export function IllRaiseHand({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <path
        className="il-f-c"
        d="M79 198 L83 134 C77 126 73 110 75 96 L73 64 C73 56 85 56 86 64 L88 90 L87 46 C87 38 99 38 100 46 L102 86 L103 40 C103 32 115 32 116 40 L117 86 L120 52 C121 44 133 45 132 53 L129 98 L139 88 C145 82 155 90 149 98 L133 124 C127 134 123 140 121 148 L119 198 Z"
      />
      <path
        className="il-s-ink"
        d="M72 198 L76 128 C70 120 66 104 68 90 L66 58 C66 50 78 50 79 58 L81 84 L80 40 C80 32 92 32 93 40 L95 80 L96 34 C96 26 108 26 109 34 L110 80 L113 46 C114 38 126 39 125 47 L122 92 L132 82 C138 76 148 84 142 92 L126 118 C120 128 116 134 114 142 L112 198"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M142 14 H184 C190 14 194 18 194 24 V48 C194 54 190 58 184 58 H164 L152 70 V58 H142 C136 58 132 54 132 48 V24 C132 18 136 14 142 14 Z"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M148 36 L158 46 L178 26"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect className="il-f-y" x="14" y="164" width="184" height="14" rx="3" />
      <rect
        className="il-f-paper il-s-ink"
        x="8"
        y="158"
        width="184"
        height="14"
        rx="3"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M20 172 V200 M180 172 V200"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Giấy khen: bảng xếp hạng cuối phiên. */
export function IllCertificate({ size = 120, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 200 200" label={label}>
      <rect className="il-f-y" x="30" y="42" width="148" height="112" rx="6" />
      <rect
        className="il-f-paper il-s-ink"
        x="22"
        y="34"
        width="148"
        height="112"
        rx="6"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-s-ink"
        x="32"
        y="44"
        width="128"
        height="92"
        rx="3"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M62 66 H130"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M52 86 H140 M64 100 H128"
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-f-paper il-s-ink"
        d="M140 140 L132 178 L144 170 L152 182 L156 146"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="148"
        cy="132"
        r="18"
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polygon
        className="il-f-ink"
        points="148,124 150.1,129.2 155.6,129.5 151.3,133.1 152.7,138.5 148,135.5 143.3,138.5 144.7,133.1 140.4,129.5 145.9,129.2"
      />
    </Svg>
  );
}

/** Thuyền giấy cập bờ: phiên live đã kết thúc. */
export function IllBoatAshore({ size = 150, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <path className="il-f-y" d="M50 82 C64 72 82 70 100 72 V100 H50 Z" />
      <path
        className="il-s-ink"
        d="M46 84 C60 74 80 70 98 72"
        fill="none"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-ink" cx="78" cy="88" r="1.8" />
      <circle className="il-f-ink" cx="88" cy="92" r="1.6" />
      <circle className="il-f-ink" cx="70" cy="94" r="1.5" />
      <g transform="translate(26 16) rotate(-10 40 50) scale(0.66)">
        <path className="il-f-y" d="M16 60 H96 L82 80 H30 Z" />
        <path className="il-f-c" d="M36 60 L56 26 L76 60 Z" />
        <path
          className="il-f-paper il-s-ink"
          d="M30 54 L50 20 L70 54 Z"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-f-paper il-s-ink"
          d="M10 54 H90 L76 74 H24 Z"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-steel"
          d="M41 40 H59 M37 47 H63 M18 62 H82 M22 68 H78"
          fill="none"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        <path
          className="il-s-coral"
          d="M30 57 V71"
          fill="none"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        <path
          className="il-s-ink"
          d="M50 23 V52"
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
      <path
        className="il-s-wave"
        d="M2 88 C10 83 18 93 26 88 S40 83 46 87"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <path
        className="il-s-ink"
        d="M4 96 C12 92 20 99 30 95"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
    </Svg>
  );
}

/** Ống thăm tre đựng que tên: chọn người ngẫu nhiên. */
export function IllDrawSticks({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <g transform="translate(0 6)">
        <path
          className="il-s-ink"
          d="M36 40 L30 14 M44 40 L42 10 M60 40 L66 14"
          fill="none"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M52 34 L58 4"
          fill="none"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          className="il-f-p"
          x="56"
          y="2"
          width="12"
          height="16"
          rx="3"
          transform="rotate(11 62 10)"
        />
        <rect
          className="il-f-paper il-s-ink"
          x="53"
          y="-1"
          width="12"
          height="16"
          rx="3"
          transform="rotate(11 59 7)"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M72 8 L80 4 M74 18 H83"
          fill="none"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="4 5"
        />
        <rect className="il-f-g" x="34" y="46" width="40" height="48" rx="6" />
        <rect
          className="il-f-paper il-s-ink"
          x="28"
          y="40"
          width="40"
          height="50"
          rx="6"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M28 57 H68 M28 74 H68"
          fill="none"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="il-s-ink"
          d="M38 44 V54 M58 60 V70 M44 78 V86"
          fill="none"
          strokeWidth={1.2}
          strokeLinecap="round"
          opacity={0.45}
        />
      </g>
    </Svg>
  );
}

/** Hai bàn gỗ ghép thành nhóm: chia nhóm. */
export function IllGroupDesks({ size = 104, label }: IllProps) {
  return (
    <Svg size={size} viewBox="0 0 100 100" label={label}>
      <rect
        className="il-s-ink"
        x="4"
        y="10"
        width="84"
        height="76"
        rx="14"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="4 5"
      />
      <rect className="il-f-y" x="20" y="40" width="64" height="28" rx="3" />
      <rect
        className="il-f-paper il-s-ink"
        x="14"
        y="34"
        width="32"
        height="28"
        rx="2"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        className="il-f-paper il-s-ink"
        x="46"
        y="34"
        width="32"
        height="28"
        rx="2"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="il-s-ink"
        d="M20 42 H40 M20 48 H36 M52 42 H72 M52 48 H66"
        fill="none"
        strokeWidth={1.2}
        strokeLinecap="round"
        opacity={0.45}
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="22"
        cy="22"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="22"
        cy="74"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="38"
        cy="22"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="38"
        cy="74"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="54"
        cy="22"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="54"
        cy="74"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="70"
        cy="22"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        className="il-f-paper il-s-ink"
        cx="70"
        cy="74"
        r="5.5"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-c" cx="38" cy="22" r="5.5" />
      <circle
        className="il-s-ink"
        cx="38"
        cy="22"
        r="5.5"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="il-f-p" cx="70" cy="74" r="5.5" />
      <circle
        className="il-s-ink"
        cx="70"
        cy="74"
        r="5.5"
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
