/**
 * Bộ minh hoạ nét vẽ tay (canvas Claude Design "Aquora — Bộ minh hoạ nét vẽ tay", chốt 27/11/2026).
 * Đồ vật lớp học Việt Nam: nét mực màu `--ink`, khối màu đặc đặt lệch, không gradient. Màu nét và nền giấy lấy
 * từ token theme nên tự đổi theo Sáng, Tối, Sân khấu; class `ill-*` ở styles/clay.css.
 * Hình đi kèm tiêu đề và mô tả nên để aria-hidden (chữ đã nói nghĩa).
 */

type IllProps = { size?: number };

function Svg({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <svg
      className="ill"
      viewBox="0 0 200 200"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Bảng xanh vừa lau sạch, viên phấn và bông lau trên gờ bảng: chưa có quiz. */
export function IllNoQuizzes({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <rect
        className="ill-board"
        x="26"
        y="34"
        width="160"
        height="100"
        rx="6"
      />
      <rect className="ill-ln" x="20" y="28" width="160" height="100" rx="6" />
      <path className="ill-chalk" d="M130 48 H170 M144 58 H170" />
      <path className="ill-chalk" d="M38 56 C46 46 56 62 66 50" />
      <path className="ill-chalk ill-ds" d="M44 106 H118" />
      <rect className="ill-y" x="30" y="132" width="154" height="7" rx="3" />
      <path className="ill-ln" d="M24 134 H180" />
      <rect
        className="ill-lt ill-paper"
        x="56"
        y="124"
        width="20"
        height="7"
        rx="3"
      />
      <rect className="ill-y" x="122" y="118" width="36" height="9" rx="3" />
      <rect className="ill-lt" x="122" y="118" width="36" height="9" rx="3" />
      <rect className="ill-ink" x="122" y="127" width="36" height="5" rx="2" />
      <rect className="ill-y" x="44" y="170" width="128" height="10" rx="3" />
      <path className="ill-ln" d="M36 166 H164 M48 166 V196 M152 166 V196" />
    </Svg>
  );
}

/** Phòng học trống, hai dãy bàn gỗ chưa có ai: chưa có lớp. */
export function IllNoClasses({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <rect
        className="ill-board"
        x="46"
        y="20"
        width="120"
        height="40"
        rx="4"
      />
      <rect className="ill-ln" x="40" y="14" width="120" height="40" rx="4" />
      <path className="ill-chalk" d="M54 28 H84" />
      <rect
        className="ill-lt ill-paper"
        x="44"
        y="80"
        width="50"
        height="8"
        rx="2"
      />
      <path className="ill-lt" d="M48 88 V108 M90 88 V108" />
      <rect
        className="ill-lt ill-paper"
        x="106"
        y="80"
        width="50"
        height="8"
        rx="2"
      />
      <path className="ill-lt" d="M110 88 V108 M152 88 V108" />
      <rect className="ill-y" x="28" y="130" width="72" height="10" rx="2" />
      <rect
        className="ill-ln ill-paper"
        x="22"
        y="124"
        width="72"
        height="10"
        rx="2"
      />
      <path className="ill-ln" d="M28 134 V166 M88 134 V166" />
      <path className="ill-lt ill-ds" d="M32 152 H84" />
      <rect className="ill-y" x="112" y="130" width="72" height="10" rx="2" />
      <rect
        className="ill-ln ill-paper"
        x="106"
        y="124"
        width="72"
        height="10"
        rx="2"
      />
      <path className="ill-ln" d="M112 134 V166 M172 134 V166" />
      <path className="ill-lt ill-ds" d="M116 152 H168" />
      <circle className="ill-ln ill-paper" cx="166" cy="180" r="15" />
      <path className="ill-ln" d="M166 173 V187 M159 180 H173" />
    </Svg>
  );
}

/** Cặp sách mở, bên trong trống: chưa có bài được giao. */
export function IllNoAssignments({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <rect
        className="ill-ln ill-ds"
        x="72"
        y="8"
        width="56"
        height="60"
        rx="6"
        transform="rotate(-6 100 38)"
      />
      <rect className="ill-g" x="48" y="94" width="120" height="88" rx="14" />
      <rect
        className="ill-ln ill-paper"
        x="40"
        y="86"
        width="120"
        height="88"
        rx="14"
      />
      <path
        className="ill-ln ill-paper"
        d="M46 88 C46 62 60 52 80 52 H120 C140 52 154 62 154 88 Z"
      />
      <path
        className="ill-lt"
        d="M60 84 C62 70 72 64 84 64 H116 C128 64 138 70 140 84"
      />
      <rect
        className="ill-ln ill-paper"
        x="92"
        y="92"
        width="16"
        height="12"
        rx="3"
      />
      <path className="ill-lt" d="M56 126 H144 M56 150 H144" />
    </Svg>
  );
}

/** Lịch bloc treo tường, vài tờ đã xé: chưa có lịch sử. */
export function IllNoHistory({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <path className="ill-lt" d="M84 26 L100 8 L116 26" />
      <rect className="ill-g" x="54" y="34" width="108" height="140" rx="8" />
      <rect
        className="ill-ln ill-paper"
        x="46"
        y="26"
        width="108"
        height="140"
        rx="8"
      />
      <rect className="ill-ink" x="46" y="26" width="108" height="26" rx="8" />
      <circle className="ill-paper" cx="72" cy="39" r="4" />
      <circle className="ill-paper" cx="100" cy="39" r="4" />
      <circle className="ill-paper" cx="128" cy="39" r="4" />
      <path className="ill-ln" d="M72 92 H128" />
      <path className="ill-lt" d="M80 116 H120 M88 132 H112" />
      <path className="ill-lt ill-ds" d="M150 150 C164 146 172 156 184 150" />
      <rect
        className="ill-lt ill-ds"
        x="150"
        y="160"
        width="30"
        height="24"
        rx="3"
        transform="rotate(18 165 172)"
      />
    </Svg>
  );
}

/** Cửa lớp đóng, biển phòng chỉ có dấu hỏi: không tìm thấy trang. */
export function IllNotFound({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <rect className="ill-y" x="68" y="48" width="80" height="142" />
      <rect className="ill-ln" x="60" y="40" width="80" height="150" rx="4" />
      <rect
        className="ill-ln ill-paper"
        x="74"
        y="56"
        width="52"
        height="36"
        rx="4"
      />
      <path className="ill-lt" d="M100 56 V92" />
      <circle className="ill-ink" cx="126" cy="124" r="4.5" />
      <rect
        className="ill-ln ill-paper"
        x="70"
        y="8"
        width="60"
        height="24"
        rx="5"
      />
      <path
        className="ill-lt"
        style={{ strokeWidth: '2.6' }}
        d="M95 16 C95 12 105 12 105 16.5 C105 20 100 20 100 24"
      />
      <circle className="ill-ink" cx="100" cy="28" r="1.8" />
      <path className="ill-lt" d="M8 190 H192" />
      <ellipse className="ill-ink" cx="46" cy="182" rx="5" ry="2.8" />
      <ellipse className="ill-ink" cx="34" cy="176" rx="5" ry="2.8" />
      <ellipse className="ill-ink" cx="22" cy="182" rx="5" ry="2.8" />
      <ellipse className="ill-ink" cx="10" cy="176" rx="5" ry="2.8" />
      <path
        className="ill-g"
        d="M176 162 C168 146 170 134 176 128 C182 134 184 146 176 162 Z"
      />
      <path
        className="ill-lt"
        d="M172 160 C164 144 166 132 172 126 C178 132 180 144 172 160 M172 158 C162 152 156 152 152 146 M172 156 C182 150 188 150 192 144"
      />
      <path className="ill-ln ill-paper" d="M160 160 H184 L180 190 H164 Z" />
    </Svg>
  );
}

/** Bảng treo chìa khoá còn một móc trống: không có quyền. */
export function IllForbidden({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <circle className="ill-ink" cx="100" cy="14" r="3.5" />
      <path className="ill-lt" d="M74 34 L100 14 L126 34" />
      <rect className="ill-p" x="38" y="42" width="140" height="110" rx="8" />
      <rect
        className="ill-ln ill-paper"
        x="30"
        y="34"
        width="140"
        height="110"
        rx="8"
      />
      <path
        className="ill-lt"
        d="M56 52 V60 C56 65 62 65 62 60 M84 52 V60 C84 65 90 65 90 60 M112 52 V60 C112 65 118 65 118 60 M140 52 V60 C140 65 146 65 146 60"
      />
      <circle className="ill-lt ill-paper" cx="59" cy="76" r="8" />
      <path className="ill-ln" d="M59 84 V118 M59 106 H66 M59 113 H65" />
      <circle className="ill-lt ill-paper" cx="87" cy="76" r="8" />
      <path className="ill-ln" d="M87 84 V118 M87 106 H94 M87 113 H93" />
      <circle
        className="ill-lt ill-ds"
        style={{ strokeDasharray: '4 5' }}
        cx="115"
        cy="76"
        r="8"
      />
      <path
        className="ill-lt ill-ds"
        style={{ strokeDasharray: '4 5' }}
        d="M115 84 V118 M115 106 H122"
      />
      <circle className="ill-lt ill-paper" cx="143" cy="76" r="8" />
      <path className="ill-ln" d="M143 84 V118 M143 106 H150 M143 113 H149" />
      <path className="ill-lt" d="M60 132 H140" />
    </Svg>
  );
}

/** Phích cắm tuột khỏi ổ điện: mất kết nối. */
export function IllOffline({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <rect className="ill-c" x="26" y="128" width="124" height="34" rx="10" />
      <rect
        className="ill-ln ill-paper"
        x="20"
        y="122"
        width="124"
        height="34"
        rx="10"
      />
      <circle className="ill-lt" cx="44" cy="139" r="10" />
      <circle className="ill-lt" cx="76" cy="139" r="10" />
      <circle className="ill-lt" cx="108" cy="139" r="10" />
      <circle className="ill-ink" cx="40" cy="139" r="2.4" />
      <circle className="ill-ink" cx="48" cy="139" r="2.4" />
      <circle className="ill-ink" cx="72" cy="139" r="2.4" />
      <circle className="ill-ink" cx="80" cy="139" r="2.4" />
      <circle className="ill-ink" cx="104" cy="139" r="2.4" />
      <circle className="ill-ink" cx="112" cy="139" r="2.4" />
      <rect className="ill-ink" x="126" y="132" width="10" height="14" rx="3" />
      <path className="ill-ln" d="M20 139 C4 139 4 172 18 182" />
      <g transform="rotate(-18 140 64)">
        <rect className="ill-c" x="128" y="52" width="36" height="30" rx="10" />
        <rect
          className="ill-ln ill-paper"
          x="122"
          y="46"
          width="36"
          height="30"
          rx="10"
        />
        <path className="ill-ln" d="M132 76 V88 M148 76 V88" />
        <path className="ill-ln" d="M140 46 C140 26 160 16 184 20" />
      </g>
      <path
        className="ill-lt"
        d="M100 98 L106 110 M126 104 L120 114 M114 92 V104"
      />
    </Svg>
  );
}

/** Trống trường đánh báo hết giờ: bài đã đóng. */
export function IllClosed({ size = 176 }: IllProps) {
  return (
    <Svg size={size}>
      <path
        className="ill-g"
        d="M52 78 V138 C52 150 78 158 108 158 C138 158 164 150 164 138 V78 Z"
      />
      <path
        className="ill-ln"
        d="M44 70 V130 C44 142 70 150 100 150 C130 150 156 142 156 130 V70"
      />
      <ellipse className="ill-ln ill-paper" cx="100" cy="70" rx="56" ry="16" />
      <path
        className="ill-lt"
        d="M44 94 C44 104 70 112 100 112 C130 112 156 104 156 94"
      />
      <circle className="ill-ink" cx="58" cy="104" r="2.5" />
      <circle className="ill-ink" cx="78" cy="110" r="2.5" />
      <circle className="ill-ink" cx="100" cy="112" r="2.5" />
      <circle className="ill-ink" cx="122" cy="110" r="2.5" />
      <circle className="ill-ink" cx="142" cy="104" r="2.5" />
      <path className="ill-ln" d="M56 144 L46 190 M144 144 L154 190" />
      <path className="ill-ln" d="M170 14 L118 60" />
      <circle className="ill-ink" cx="116" cy="62" r="6" />
      <path
        className="ill-lt"
        d="M70 44 C60 38 58 28 62 20 M86 38 C80 30 82 18 88 12 M136 40 C144 34 150 36 156 42"
      />
    </Svg>
  );
}
